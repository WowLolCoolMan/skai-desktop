using System.Security.Cryptography;
using System.Text;
using SkaiDesktop.Core.Infrastructure;
using SkaiDesktop.Core.Models;

namespace SkaiDesktop.Core.Services;

public sealed record LocalArtifactRunEvent(long Sequence, string Type, DateTimeOffset TimestampUtc, IReadOnlyDictionary<string, string> Payload);

public sealed record LocalArtifactRunSnapshot(
    string RunId,
    string ConversationId,
    string ArtifactType,
    string Format,
    string Status,
    string? ParentRunId,
    string RootRunId,
    IReadOnlyList<LocalArtifactRunEvent> Events,
    ChatArtifact? Artifact,
    string? Error);

/// <summary>Durable local-only run metadata and output storage for the bounded pawn artifact pipeline.</summary>
public sealed class LocalArtifactRunStore
{
    public const int MaxArtifactBytes = ChatArtifactPolicy.MaxArtifactBytes;
    public const int MaxStoredArtifactBytes = 25 * 1024 * 1024;
    public const int MaxStoredArtifactFiles = 128;
    private const string ArtifactTypeName = "chess-pawn";
    private static readonly object Gate = new();
    private readonly OperationJournal _journal;
    private readonly string _outputDirectory;

    public LocalArtifactRunStore(OperationJournal journal, string outputDirectory)
    {
        _journal = journal ?? throw new ArgumentNullException(nameof(journal));
        _outputDirectory = Path.GetFullPath(outputDirectory ?? throw new ArgumentNullException(nameof(outputDirectory)));
    }

    public LocalArtifactRunSnapshot Start(string conversationId, string operationKey, string artifactType, string format)
    {
        var conversation = NormalizeConversationId(conversationId);
        var key = NormalizeOperationKey(operationKey);
        if (string.IsNullOrWhiteSpace(artifactType) || artifactType.Length > 64 || artifactType.Any(char.IsControl))
            throw new ArgumentException("The local artifact type is invalid.", nameof(artifactType));
        var kind = artifactType.Trim().ToLowerInvariant();
        if (kind != ArtifactTypeName) throw new ArgumentException("Only the procedural chess pawn artifact is supported.", nameof(artifactType));
        var normalizedFormat = NormalizeFormat(format);
        var runId = MakeRunId(conversation, key);
        lock (Gate)
        {
            var existing = _journal.Load().Runs.SingleOrDefault(run => run.RunId == runId);
            if (existing is not null)
            {
                var existingMetadata = Metadata(existing.RunId);
                if (existingMetadata.ConversationId != conversation || existingMetadata.Format != normalizedFormat
                    || existingMetadata.ArtifactType != kind || existingMetadata.OperationKeyHash != Hash(key))
                    throw new InvalidOperationException("This operation key was already used for a different local artifact request.");
                return Snapshot(existing.RunId);
            }

            return CreateRun(conversation, key, kind, normalizedFormat, runId, runId, null);
        }
    }

    public LocalArtifactRunSnapshot Retry(string parentRunId, string conversationId, string operationKey)
    {
        lock (Gate)
        {
            var parent = Snapshot(ValidateRunId(parentRunId));
            if (parent.ConversationId != NormalizeConversationId(conversationId))
                throw new InvalidOperationException("The local artifact run belongs to a different conversation.");
            if (parent.Status is not ("interrupted" or OperationRunStatuses.Failed or OperationRunStatuses.Cancelled))
                throw new InvalidOperationException("Only an interrupted, failed, or cancelled local artifact run can be explicitly retried.");
            var key = NormalizeOperationKey(operationKey);
            var childRunId = MakeRunId(parent.ConversationId, key);
            var existingChild = _journal.Load().Runs.SingleOrDefault(run => run.RunId == childRunId);
            if (existingChild is not null)
            {
                var existingMetadata = Metadata(childRunId);
                if (existingMetadata.ConversationId != parent.ConversationId || existingMetadata.Format != parent.Format
                    || existingMetadata.ArtifactType != parent.ArtifactType || existingMetadata.OperationKeyHash != Hash(key)
                    || existingMetadata.ParentRunId != parent.RunId || existingMetadata.RootRunId != parent.RootRunId)
                    throw new InvalidOperationException("This retry key already belongs to a different artifact request or lineage.");
                return Snapshot(childRunId);
            }
            return CreateRun(parent.ConversationId, key, parent.ArtifactType, parent.Format, childRunId, parent.RootRunId, parent.RunId);
        }
    }

    public LocalArtifactRunSnapshot Complete(string runId, string conversationId, ChatArtifact artifact)
    {
        var normalizedRunId = ValidateRunId(runId);
        ArgumentNullException.ThrowIfNull(artifact);
        lock (Gate)
        {
            var current = Snapshot(normalizedRunId);
            RequireConversation(current, conversationId);
            if (current.Status == OperationRunStatuses.Completed)
            {
                if (current.Artifact?.Sha256 != artifact.Sha256) throw new InvalidOperationException("A completed artifact run cannot be replaced with different bytes.");
                ChatArtifactPolicy.Validate([artifact]);
                return current;
            }
            if (current.Status != OperationRunStatuses.Running) throw new InvalidOperationException($"A local artifact run in {current.Status} state cannot be completed.");
            try
            {
                ChatArtifactPolicy.Validate([artifact]);
                var metadata = Metadata(normalizedRunId);
                if (artifact.FileName != $"chess-pawn.{metadata.Format}") throw new InvalidDataException("The artifact format does not match the local run request.");
                var bytes = Convert.FromBase64String(artifact.ContentBase64);
                _journal.Transition(normalizedRunId, OperationRunStatuses.Verifying, actor: "agent-host", correlationId: current.ConversationId);
                Progress(normalizedRunId, "Validating file type, size, structure, and checksum.");

                var outputPath = OutputPath(metadata.RootRunId, metadata.Format);
                Directory.CreateDirectory(_outputDirectory);
                if (File.Exists(outputPath))
                {
                    var existingBytes = File.ReadAllBytes(outputPath);
                    var existingHash = Convert.ToHexStringLower(SHA256.HashData(existingBytes));
                    if (!CryptographicOperations.FixedTimeEquals(Convert.FromHexString(existingHash), Convert.FromHexString(artifact.Sha256)))
                        throw new InvalidDataException("A different artifact is already stored for this logical run.");
                }
                else
                {
                    EnsureOutputCapacity(bytes.Length);
                    AtomicFileWriter.WriteBytes(outputPath, bytes);
                }

                _journal.AppendEvent(normalizedRunId, "artifact.output.persisted", "agent-host", new Dictionary<string, string>(StringComparer.Ordinal)
                {
                    ["fileName"] = artifact.FileName,
                    ["format"] = metadata.Format,
                    ["sha256"] = artifact.Sha256,
                    ["sizeBytes"] = artifact.SizeBytes.ToString(System.Globalization.CultureInfo.InvariantCulture),
                    ["rootRunId"] = metadata.RootRunId,
                }, correlationId: current.ConversationId);
                _journal.Transition(normalizedRunId, OperationRunStatuses.Completed, actor: "agent-host", correlationId: current.ConversationId);
                Progress(normalizedRunId, "The validated file is ready to download.");
                return Snapshot(normalizedRunId);
            }
            catch (Exception error) when (error is InvalidDataException or IOException or UnauthorizedAccessException or ArgumentException)
            {
                FailCore(normalizedRunId, error.Message);
                throw;
            }
        }
    }

    public LocalArtifactRunSnapshot Cancel(string runId, string conversationId)
    {
        lock (Gate)
        {
            var snapshot = Snapshot(ValidateRunId(runId));
            RequireConversation(snapshot, conversationId);
            if (snapshot.Status == OperationRunStatuses.Cancelled) return snapshot;
            if (snapshot.Status is not (OperationRunStatuses.Running or OperationRunStatuses.Queued or OperationRunStatuses.Validating))
                throw new InvalidOperationException($"A local artifact run in {snapshot.Status} state cannot be cancelled.");
            _journal.Transition(snapshot.RunId, OperationRunStatuses.Cancelling, actor: "desktop", correlationId: snapshot.ConversationId);
            Progress(snapshot.RunId, "Local artifact generation cancelled.");
            _journal.Transition(snapshot.RunId, OperationRunStatuses.Cancelled, actor: "desktop", correlationId: snapshot.ConversationId);
            return Snapshot(snapshot.RunId);
        }
    }

    public LocalArtifactRunSnapshot Fail(string runId, string conversationId, string reason)
    {
        lock (Gate)
        {
            var snapshot = Snapshot(ValidateRunId(runId));
            RequireConversation(snapshot, conversationId);
            return FailCore(snapshot.RunId, reason);
        }
    }

    public LocalArtifactRunSnapshot Get(string runId, string conversationId)
    {
        lock (Gate)
        {
            var snapshot = Snapshot(ValidateRunId(runId));
            RequireConversation(snapshot, conversationId);
            return snapshot;
        }
    }

    public IReadOnlyList<string> ReconcileAfterRestart()
    {
        lock (Gate)
        {
            var snapshot = _journal.Load();
            var artifactRunIds = snapshot.Events.Where(item => item.Type == "artifact.run.created").Select(item => item.RunId).ToHashSet(StringComparer.Ordinal);
            var interrupted = new List<string>();
            foreach (var run in snapshot.Runs.Where(item => artifactRunIds.Contains(item.RunId)
                && item.Status is OperationRunStatuses.Draft or OperationRunStatuses.Validating or OperationRunStatuses.Queued or OperationRunStatuses.Running or OperationRunStatuses.Verifying or OperationRunStatuses.Cancelling))
            {
                if (_journal.ReconcileRunAfterRestart(run.RunId, "artifact-recovery", includeQueued: true) is not null)
                {
                    _journal.AppendEvent(run.RunId, "artifact.run.interrupted", "artifact-recovery", new Dictionary<string, string>(StringComparer.Ordinal)
                    {
                        ["reason"] = "The app stopped during artifact work. Generation was not replayed; choose Retry to start a linked run.",
                    }, correlationId: run.RunId);
                    interrupted.Add(run.RunId);
                }
            }
            return interrupted;
        }
    }

    private LocalArtifactRunSnapshot CreateRun(string conversation, string key, string kind, string format, string runId, string rootRunId, string? parentRunId)
    {
        _journal.Create($"conversation:{conversation}", $"Create a local {format.ToUpperInvariant()} chess pawn.",
            actor: "desktop", modelProvider: "local", model: "procedural-pawn-exporter", endpointPrivacy: "local", runId: runId);
        var createdPayload = new Dictionary<string, string>(StringComparer.Ordinal)
        {
            ["conversationId"] = conversation,
            ["artifactType"] = kind,
            ["format"] = format,
            ["operationKeyHash"] = Hash(key),
            ["rootRunId"] = rootRunId,
        };
        if (parentRunId is not null) createdPayload["parentRunId"] = parentRunId;
        _journal.AppendEvent(runId, "artifact.run.created", "desktop", createdPayload, correlationId: conversation);
        _journal.Transition(runId, OperationRunStatuses.Validating, actor: "agent-host", correlationId: conversation);
        Progress(runId, "Validating the local artifact request.");
        _journal.Transition(runId, OperationRunStatuses.Queued, actor: "agent-host", correlationId: conversation);
        Progress(runId, "Local artifact run queued.");
        _journal.Transition(runId, OperationRunStatuses.Running, actor: "agent-host", correlationId: conversation);
        Progress(runId, "Generating the requested file locally.");
        return Snapshot(runId);
    }

    private LocalArtifactRunSnapshot FailCore(string runId, string reason)
    {
        var snapshot = Snapshot(runId);
        if (snapshot.Status == OperationRunStatuses.Failed) return snapshot;
        if (snapshot.Status is not (OperationRunStatuses.Running or OperationRunStatuses.Verifying or OperationRunStatuses.Queued or OperationRunStatuses.Validating))
            throw new InvalidOperationException($"A local artifact run in {snapshot.Status} state cannot be marked failed.");
        var bounded = string.IsNullOrWhiteSpace(reason) ? "Local artifact generation failed." : reason.Trim();
        if (bounded.Length > 800) bounded = bounded[..800];
        _journal.AppendEvent(runId, "artifact.run.failed", "agent-host", new Dictionary<string, string> { ["reason"] = bounded }, correlationId: runId);
        _journal.Transition(runId, OperationRunStatuses.Failed, actor: "agent-host", correlationId: runId);
        return Snapshot(runId);
    }

    private LocalArtifactRunSnapshot Snapshot(string runId)
    {
        var journal = _journal.Load();
        var run = journal.Runs.SingleOrDefault(item => item.RunId == runId) ?? throw new KeyNotFoundException("The local artifact run does not exist.");
        var metadata = Metadata(runId, journal.Events);
        var state = run.Status switch
        {
            OperationRunStatuses.Draft or OperationRunStatuses.Validating or OperationRunStatuses.Queued => "queued",
            OperationRunStatuses.Running or OperationRunStatuses.Verifying or OperationRunStatuses.Cancelling => "running",
            OperationRunStatuses.NeedsReconciliation => "interrupted",
            _ => run.Status,
        };
        var events = journal.Events.Where(item => item.RunId == runId)
            .OrderBy(item => item.Sequence)
            .Select(item => new LocalArtifactRunEvent(item.Sequence, item.Type, item.TimestampUtc, item.Payload))
            .ToArray();
        ChatArtifact? artifact = null;
        if (run.Status == OperationRunStatuses.Completed)
        {
            var saved = events.LastOrDefault(item => item.Type == "artifact.output.persisted") ?? throw new InvalidDataException("A completed artifact run has no persisted output record.");
            var outputPath = OutputPath(metadata.RootRunId, metadata.Format);
            var bytes = File.ReadAllBytes(outputPath);
            var digest = Convert.ToHexStringLower(SHA256.HashData(bytes));
            if (digest != saved.Payload["sha256"]) throw new InvalidDataException("The persisted artifact checksum does not match its run record.");
            artifact = new ChatArtifact("download", saved.Payload["fileName"], metadata.Format == "obj" ? "model/obj" : "model/gltf-binary", Convert.ToBase64String(bytes), bytes.Length, digest);
            ChatArtifactPolicy.Validate([artifact]);
        }
        var error = events.LastOrDefault(item => item.Type == "artifact.run.failed")?.Payload.GetValueOrDefault("reason");
        return new(run.RunId, metadata.ConversationId, metadata.ArtifactType, metadata.Format, state, metadata.ParentRunId, metadata.RootRunId, events, artifact, error);
    }

    private (string ConversationId, string ArtifactType, string Format, string OperationKeyHash, string RootRunId, string? ParentRunId) Metadata(string runId) => Metadata(runId, _journal.Load().Events);

    private static (string ConversationId, string ArtifactType, string Format, string OperationKeyHash, string RootRunId, string? ParentRunId) Metadata(string runId, IReadOnlyList<OperationEvent> events)
    {
        var created = events.LastOrDefault(item => item.RunId == runId && item.Type == "artifact.run.created") ?? throw new InvalidDataException("The operation is not a local artifact run.");
        return (created.Payload["conversationId"], created.Payload["artifactType"], created.Payload["format"], created.Payload["operationKeyHash"],
            created.Payload["rootRunId"], created.Payload.GetValueOrDefault("parentRunId"));
    }

    private string OutputPath(string rootRunId, string format) => Path.Combine(_outputDirectory, $"{ValidateRunId(rootRunId)}.{NormalizeFormat(format)}");

    private void EnsureOutputCapacity(int incomingBytes)
    {
        if (!Directory.Exists(_outputDirectory)) return;
        var files = Directory.EnumerateFiles(_outputDirectory, "artifact-*.*", SearchOption.TopDirectoryOnly)
            .Where(path => Path.GetExtension(path).Equals(".obj", StringComparison.OrdinalIgnoreCase) || Path.GetExtension(path).Equals(".glb", StringComparison.OrdinalIgnoreCase))
            .Select(path => new FileInfo(path)).ToArray();
        long totalBytes = 0;
        foreach (var file in files)
        {
            if (file.Length > MaxStoredArtifactBytes - totalBytes) { totalBytes = MaxStoredArtifactBytes; break; }
            totalBytes += file.Length;
        }
        if (files.Length >= MaxStoredArtifactFiles || incomingBytes > MaxStoredArtifactBytes - totalBytes)
            throw new IOException("Skai local artifact storage is full. Remove older generated files from the Skai artifact folder before creating another.");
    }

    private void Progress(string runId, string message) => _journal.AppendEvent(runId, "artifact.progress", "agent-host", new Dictionary<string, string> { ["message"] = message }, correlationId: runId);

    private static void RequireConversation(LocalArtifactRunSnapshot snapshot, string conversationId)
    {
        if (snapshot.ConversationId != NormalizeConversationId(conversationId)) throw new InvalidOperationException("The local artifact run belongs to a different conversation.");
    }

    private static string NormalizeConversationId(string value)
    {
        if (string.IsNullOrWhiteSpace(value) || value.Length > 128 || value.Any(char.IsControl)) throw new ArgumentException("The conversation identity is invalid.", nameof(value));
        return value.Trim();
    }

    private static string NormalizeOperationKey(string value)
    {
        if (string.IsNullOrWhiteSpace(value) || value.Length > 128 || value.Any(character => !char.IsAsciiLetterOrDigit(character) && character is not ('-' or '_' or '.')))
            throw new ArgumentException("The operation key is invalid.", nameof(value));
        return value;
    }

    private static string NormalizeFormat(string value)
    {
        if (string.IsNullOrWhiteSpace(value) || value.Length > 8 || value.Any(char.IsControl)) throw new ArgumentException("The local artifact format is invalid.", nameof(value));
        var format = value.Trim().ToLowerInvariant();
        if (format is not ("obj" or "glb")) throw new ArgumentException("Only OBJ and binary GLB artifacts are supported.", nameof(value));
        return format;
    }

    private static string ValidateRunId(string value)
    {
        if (string.IsNullOrWhiteSpace(value) || value.Length != 73 || !value.StartsWith("artifact-", StringComparison.Ordinal)
            || value.AsSpan("artifact-".Length).IndexOfAnyExcept("0123456789abcdef") >= 0) throw new ArgumentException("The artifact run ID is invalid.", nameof(value));
        return value;
    }

    private static string MakeRunId(string conversationId, string operationKey) => $"artifact-{Hash($"{conversationId}\n{operationKey}")}";

    private static string Hash(string value) => Convert.ToHexStringLower(SHA256.HashData(Encoding.UTF8.GetBytes(value)));
}
