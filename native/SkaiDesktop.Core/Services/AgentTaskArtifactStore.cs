using System.Text.Json;
using System.Text.RegularExpressions;
using SkaiDesktop.Core.Infrastructure;
using SkaiDesktop.Core.Models;

namespace SkaiDesktop.Core.Services;

/// <summary>Persists a bounded, reviewable local task list without dispatching agents or tools.</summary>
public sealed class AgentTaskArtifactStore
{
    public const int MaxTasks = 256;
    public const int MaxTitleCharacters = 200;
    public const int MaxInstructionCharacters = 4_000;
    public const int MaxFollowUpInstructions = 16;
    public const int MaxRoleCharacters = 80;
    public const int MaxResultCharacters = 2_000;
    public const int MaxArtifactLabelCharacters = 160;
    public const int MaxDependencies = 8;
    public const int MaxArtifactLabels = 8;
    public const int MaxChangedFiles = 128;
    public const int MaxWorktreePathCharacters = 4_096;
    public const int MaxWorktreeBranchCharacters = 256;
    private static readonly JsonSerializerOptions Options = new(JsonSerializerDefaults.Web) { WriteIndented = true, MaxDepth = 12 };
    private static readonly object StoreGate = new();
    private readonly string _path;

    public AgentTaskArtifactStore(string? path = null)
    {
        _path = path ?? Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData, Environment.SpecialFolderOption.Create), "SkaiDesktop", "AI", "agent-tasks.json");
    }

    public IReadOnlyList<AgentTaskArtifact> Load()
    {
        lock (StoreGate)
        {
            if (!File.Exists(_path)) return [];
            try
            {
                var tasks = JsonSerializer.Deserialize<List<AgentTaskArtifact>>(BoundedFileReader.ReadText(_path), Options) ?? [];
                Validate(tasks);
                return tasks.Select(Copy).OrderByDescending(task => task.UpdatedAtUtc).ToArray();
            }
            catch (JsonException error)
            {
                throw new InvalidDataException("Agent task artifacts could not be read. The original file was left untouched.", error);
            }
        }
    }

    public AgentTaskArtifact Create(string title, string instruction, string role = "specialist", string? parentRunId = null, IEnumerable<string>? dependsOn = null, bool requiresApproval = false, string? projectId = null, string? conversationId = null, string responseMode = ChatResponseModes.Coding, string? model = null, string? modelProvider = null, long? modelSizeBytes = null, int? modelContextLength = null, bool airLlmCompatible = false, string environment = "local", string? gitHubIssueUrl = null, string? acceptanceCriteria = null)
    {
        var now = DateTimeOffset.UtcNow;
        var task = new AgentTaskArtifact
        {
            Title = Normalize(title, MaxTitleCharacters, "task title"),
            Instruction = NormalizeMultiline(instruction, MaxInstructionCharacters, "task instruction"),
            ResponseMode = ChatResponseModes.IsValid(responseMode) ? responseMode : throw new ArgumentException("The response mode is invalid.", nameof(responseMode)),
            Environment = NormalizeEnvironment(environment),
            Model = NormalizeOptional(model, 512, "model"),
            ModelProvider = NormalizeOptional(modelProvider, 128, "model provider"),
            ModelSizeBytes = modelSizeBytes,
            ModelContextLength = modelContextLength,
            AirLlmCompatible = airLlmCompatible,
            Role = Normalize(role, MaxRoleCharacters, "task role"),
            RequiresApproval = requiresApproval,
            ParentRunId = NormalizeOptional(parentRunId, 128, "parent run ID"),
            ProjectId = NormalizeOptional(projectId, 128, "project ID"),
            ConversationId = NormalizeOptional(conversationId, 128, "conversation ID"),
            GitHubIssueUrl = NormalizeGitHubIssueUrl(gitHubIssueUrl),
            AcceptanceCriteria = NormalizeOptional(acceptanceCriteria, MaxInstructionCharacters, "acceptance criteria"),
            DependsOn = NormalizeIds(dependsOn),
            CreatedAtUtc = now,
            UpdatedAtUtc = now
        };
        var tasks = Load().ToList();
        if (tasks.Count >= MaxTasks) throw new InvalidOperationException($"At most {MaxTasks} agent tasks can be saved.");
        var knownIds = tasks.Select(item => item.Id).ToHashSet(StringComparer.Ordinal);
        if (task.DependsOn.Any(id => !knownIds.Contains(id))) throw new ArgumentException("Every task dependency must reference an existing task.", nameof(dependsOn));
        if (task.DependsOn.Contains(task.Id, StringComparer.Ordinal)) throw new ArgumentException("A task cannot depend on itself.", nameof(dependsOn));
        tasks.Add(task);
        Save(tasks);
        return Copy(task);
    }

    public AgentTaskArtifact Queue(string id)
    {
        var task = Load().SingleOrDefault(item => item.Id == id) ?? throw new KeyNotFoundException("The agent task does not exist.");
        return task.RequiresApproval ? Transition(id, AgentTaskStatuses.Proposed, AgentTaskStatuses.AwaitingApproval) : Transition(id, AgentTaskStatuses.Proposed, AgentTaskStatuses.Queued);
    }

    public AgentTaskArtifact Approve(string id) => Transition(id, AgentTaskStatuses.AwaitingApproval, AgentTaskStatuses.Queued, "Approval granted locally; ready for execution.");

    public AgentTaskArtifact Deny(string id) => Transition(id, AgentTaskStatuses.AwaitingApproval, AgentTaskStatuses.Cancelled, "Approval denied locally; no execution was started.");

    public AgentTaskArtifact Get(string id) => Copy(Load().SingleOrDefault(item => item.Id == id) ?? throw new KeyNotFoundException("The agent task does not exist."));

    /// <summary>Records the resolved local model once execution starts, including inherited profile assignments.</summary>
    public AgentTaskArtifact RecordEffectiveModel(string id, string? model, string? provider, long? modelSizeBytes = null, int? modelContextLength = null, bool airLlmCompatible = false)
    {
        lock (StoreGate)
        {
            var tasks = Load().ToList();
            var task = tasks.SingleOrDefault(item => item.Id == id) ?? throw new KeyNotFoundException("The agent task does not exist.");
            if (task.Status != AgentTaskStatuses.Running) throw new InvalidOperationException("The effective model can only be recorded for a running task.");
            task.Model = NormalizeOptional(model, 512, "effective model");
            task.ModelProvider = NormalizeOptional(provider, 128, "effective model provider");
            if (modelSizeBytes is < 0 or > (1L << 50)) throw new ArgumentOutOfRangeException(nameof(modelSizeBytes));
            if (modelContextLength is < 0 or > 16_777_216) throw new ArgumentOutOfRangeException(nameof(modelContextLength));
            task.ModelSizeBytes = modelSizeBytes;
            task.ModelContextLength = modelContextLength;
            task.AirLlmCompatible = airLlmCompatible;
            task.UpdatedAtUtc = DateTimeOffset.UtcNow;
            Save(tasks);
            return Copy(task);
        }
    }

    /// <summary>Persists a user steering message for a task that is actively running.</summary>
    public AgentTaskArtifact AddFollowUpInstruction(string id, string instruction)
    {
        lock (StoreGate)
        {
            var tasks = Load().ToList();
            var task = tasks.SingleOrDefault(item => item.Id == id) ?? throw new KeyNotFoundException("The agent task does not exist.");
            if (task.Status != AgentTaskStatuses.Running) throw new InvalidOperationException("Follow-up instructions can only be added while a task is running.");
            var normalized = NormalizeFollowUpInstruction(instruction);
            if (task.FollowUpInstructions.Count >= MaxFollowUpInstructions) throw new InvalidOperationException($"A task can have at most {MaxFollowUpInstructions} follow-up instructions.");
            task.FollowUpInstructions.Add(normalized);
            task.UpdatedAtUtc = DateTimeOffset.UtcNow;
            Save(tasks);
            return Copy(task);
        }
    }

    /// <summary>Atomically enters verification only when every accepted steering message was applied.</summary>
    public bool TryBeginVerificationAfterFollowUps(string id, int appliedFollowUpCount, string resultSummary, IEnumerable<string>? artifactLabels = null)
    {
        lock (StoreGate)
        {
            var tasks = Load().ToList();
            var task = tasks.SingleOrDefault(item => item.Id == id) ?? throw new KeyNotFoundException("The agent task does not exist.");
            if (task.Status != AgentTaskStatuses.Running) throw new InvalidOperationException("Only a running task can enter verification.");
            if (appliedFollowUpCount < 0 || appliedFollowUpCount > task.FollowUpInstructions.Count) throw new ArgumentOutOfRangeException(nameof(appliedFollowUpCount));
            if (appliedFollowUpCount != task.FollowUpInstructions.Count) return false;
            task.Status = AgentTaskStatuses.Verifying;
            task.ResultSummary = Normalize(resultSummary, MaxResultCharacters, "task result");
            task.ArtifactLabels = NormalizeLabels(artifactLabels);
            task.UpdatedAtUtc = DateTimeOffset.UtcNow;
            Save(tasks);
            return true;
        }
    }

    /// <summary>Persists a successfully edited project path while the task is still running so it can be reviewed immediately.</summary>
    public AgentTaskArtifact RecordChangedFile(string id, string relativePath)
    {
        lock (StoreGate)
        {
            var tasks = Load().ToList();
            var task = tasks.SingleOrDefault(item => item.Id == id) ?? throw new KeyNotFoundException("The agent task does not exist.");
            if (task.Status != AgentTaskStatuses.Running) throw new InvalidOperationException("Changed files can only be recorded for a running task.");
            var normalized = Normalize(relativePath, MaxWorktreePathCharacters, "changed file path");
            if (task.ChangedFiles.Contains(normalized, StringComparer.Ordinal)) return Copy(task);
            if (task.ChangedFiles.Count >= MaxChangedFiles) throw new InvalidOperationException($"A task can record at most {MaxChangedFiles} changed files.");
            task.ChangedFiles.Add(normalized);
            task.UpdatedAtUtc = DateTimeOffset.UtcNow;
            Save(tasks);
            return Copy(task);
        }
    }

    public AgentTaskArtifact AttachWorktree(string id, string repositoryRoot, string path, string branch)
    {
        var tasks = Load().ToList();
        var task = tasks.SingleOrDefault(item => item.Id == id) ?? throw new KeyNotFoundException("The agent task does not exist.");
        if (task.Status != AgentTaskStatuses.Running) throw new InvalidOperationException("A worktree can only be attached to a running task.");
        task.WorktreeRepositoryRoot = Normalize(repositoryRoot, MaxWorktreePathCharacters, "worktree repository root");
        task.WorktreePath = Normalize(path, MaxWorktreePathCharacters, "worktree path");
        task.WorktreeBranch = Normalize(branch, MaxWorktreeBranchCharacters, "worktree branch");
        task.UpdatedAtUtc = DateTimeOffset.UtcNow;
        Save(tasks);
        return Copy(task);
    }

    public AgentTaskArtifact ClearWorktree(string id)
    {
        var tasks = Load().ToList();
        var task = tasks.SingleOrDefault(item => item.Id == id) ?? throw new KeyNotFoundException("The agent task does not exist.");
        if (task.Status == AgentTaskStatuses.Running) throw new InvalidOperationException("A running task cannot release its worktree.");
        task.WorktreePath = null;
        task.WorktreeBranch = null;
        task.WorktreeRepositoryRoot = null;
        task.UpdatedAtUtc = DateTimeOffset.UtcNow;
        Save(tasks);
        return Copy(task);
    }

    /// <summary>Cancels a proposed or queued plan before any future executor can claim it.</summary>
    public AgentTaskArtifact CancelPlanned(string id, string reason = "Cancelled before execution.")
    {
        var tasks = Load().ToList();
        var task = tasks.SingleOrDefault(item => item.Id == id) ?? throw new KeyNotFoundException("The agent task does not exist.");
        if (task.Status is not (AgentTaskStatuses.Proposed or AgentTaskStatuses.Queued))
            throw new InvalidOperationException($"A task in {task.Status} state cannot be cancelled before execution.");
        task.Status = AgentTaskStatuses.Cancelled;
        task.ResultSummary = Normalize(reason, MaxResultCharacters, "task cancellation reason");
        task.UpdatedAtUtc = DateTimeOffset.UtcNow;
        Save(tasks);
        return Copy(task);
    }

    /// <summary>Stops a proposed or queued task when its instructions conflict before any tool can run.</summary>
    public AgentTaskArtifact BlockPlanned(string id, string reason)
    {
        lock (StoreGate)
        {
            var tasks = Load().ToList();
            var task = tasks.SingleOrDefault(item => item.Id == id) ?? throw new KeyNotFoundException("The agent task does not exist.");
            if (task.Status is not (AgentTaskStatuses.Proposed or AgentTaskStatuses.Queued))
                throw new InvalidOperationException($"A task in {task.Status} state cannot be blocked before execution.");
            task.Status = AgentTaskStatuses.Blocked;
            task.ResultSummary = Normalize(reason, MaxResultCharacters, "task blocking reason");
            task.UpdatedAtUtc = DateTimeOffset.UtcNow;
            Save(tasks);
            return Copy(task);
        }
    }

    /// <summary>
    /// Re-queues a blocked task only after an explicit user decision. Retained
    /// worktrees must be reviewed or released first; retry never starts work.
    /// </summary>
    public AgentTaskArtifact RetryBlocked(string id)
    {
        var tasks = Load().ToList();
        var task = tasks.SingleOrDefault(item => item.Id == id) ?? throw new KeyNotFoundException("The agent task does not exist.");
        if (task.Status != AgentTaskStatuses.Blocked)
            throw new InvalidOperationException($"A task in {task.Status} state cannot be retried from the blocked state.");
        if (task.WorktreePath is not null)
            throw new InvalidOperationException("Review or release the retained worktree before retrying this task.");
        task.Status = AgentTaskStatuses.Queued;
        task.ResultSummary = "Retry approved locally; waiting for an explicit executor.";
        task.ArtifactLabels = [];
        task.UpdatedAtUtc = DateTimeOffset.UtcNow;
        Save(tasks);
        return Copy(task);
    }

    /// <summary>Returns the oldest dependency-ready queued task without changing local state or dispatching work.</summary>
    public AgentTaskArtifact? GetNextReady()
    {
        var tasks = Load();
        return tasks
            .Where(task => IsReady(task, tasks))
            .OrderBy(task => task.CreatedAtUtc)
            .Select(Copy)
            .FirstOrDefault();
    }

    /// <summary>Persists the current local-capacity wait explanation without changing task state.</summary>
    public void SetCapacityWaitReason(string id, string? reason)
    {
        lock (StoreGate)
        {
            var tasks = Load().ToList();
            var task = tasks.SingleOrDefault(item => item.Id == id) ?? throw new KeyNotFoundException("The agent task does not exist.");
            if (task.Status != AgentTaskStatuses.Queued) return;
            var normalized = NormalizeOptional(reason, 320, "capacity wait reason");
            if (string.Equals(task.CapacityWaitReason, normalized, StringComparison.Ordinal)) return;
            task.CapacityWaitReason = normalized;
            task.UpdatedAtUtc = DateTimeOffset.UtcNow;
            Save(tasks);
        }
    }

    /// <summary>
    /// Reconciles tasks that were running or verifying when the process stopped. This is a
    /// local metadata transition only: it does not retry handlers, release
    /// worktrees, or invoke tools. Retained worktrees remain attached for an
    /// explicit review decision.
    /// </summary>
    public IReadOnlyList<AgentTaskArtifact> ReconcileAfterRestart()
    {
        var tasks = Load().ToList();
        var interrupted = tasks.Where(task => task.Status is AgentTaskStatuses.Running or AgentTaskStatuses.Verifying).ToList();
        if (interrupted.Count == 0) return [];
        var now = DateTimeOffset.UtcNow;
        foreach (var task in interrupted)
        {
            var wasVerifying = task.Status == AgentTaskStatuses.Verifying;
            var recoveryNotice = wasVerifying
                ? "Verification was interrupted by an application restart; review recorded changes before retrying."
                : "Execution was interrupted by an application restart; review the task before retrying.";
            if (wasVerifying && !string.IsNullOrWhiteSpace(task.ResultSummary))
            {
                const string separator = " — ";
                var previousSummary = task.ResultSummary.Trim();
                var maxPreviousLength = MaxResultCharacters - recoveryNotice.Length - separator.Length;
                if (previousSummary.Length > maxPreviousLength) previousSummary = previousSummary[..maxPreviousLength];
                task.ResultSummary = Normalize($"{previousSummary}{separator}{recoveryNotice}", MaxResultCharacters, "task recovery summary");
            }
            else
            {
                task.ResultSummary = recoveryNotice;
            }
            task.Status = AgentTaskStatuses.Blocked;
            task.UpdatedAtUtc = now;
        }
        Save(tasks);
        return interrupted.Select(Copy).ToArray();
    }

    /// <summary>Claims one ready queued task for a future executor; this method performs no external work.</summary>
    public AgentTaskArtifact? TryClaimReady(DateTimeOffset? now = null, string queuePolicy = "fifo")
    {
        var tasks = Load().ToList();
        var current = now ?? DateTimeOffset.UtcNow;
        var ready = tasks.Where(item => IsReady(item, tasks));
        var task = queuePolicy.Equals("oldest-project-first", StringComparison.OrdinalIgnoreCase)
            ? ready.OrderBy(item => item.ProjectId is null ? 1 : 0).ThenBy(item => item.CreatedAtUtc).FirstOrDefault()
            : ready.OrderBy(item => item.CreatedAtUtc).FirstOrDefault();
        if (task is null) return null;
        return Claim(tasks, task, current);
    }

    /// <summary>Claims one specific dependency-ready queued task for explicit execution.</summary>
    public AgentTaskArtifact TryClaim(string id, DateTimeOffset? now = null)
    {
        lock (StoreGate)
        {
        ArgumentException.ThrowIfNullOrWhiteSpace(id);
        var tasks = Load().ToList();
        var task = tasks.SingleOrDefault(item => item.Id == id)
            ?? throw new KeyNotFoundException("The agent task does not exist.");
        if (task.Status != AgentTaskStatuses.Queued)
            throw new InvalidOperationException($"A task in {task.Status} state cannot be executed.");
        if (!IsReady(task, tasks))
            throw new InvalidOperationException("The task is waiting for a dependency to complete.");
        return Claim(tasks, task, now ?? DateTimeOffset.UtcNow);
        }
    }

    private AgentTaskArtifact Claim(List<AgentTaskArtifact> tasks, AgentTaskArtifact task, DateTimeOffset now)
    {
        task.Status = AgentTaskStatuses.Running;
        task.CapacityWaitReason = null;
        task.ExecutionStartedAtUtc ??= now;
        task.UpdatedAtUtc = now;
        Save(tasks);
        return Copy(task);
    }

    private static bool IsReady(AgentTaskArtifact task, IReadOnlyList<AgentTaskArtifact> tasks) =>
        task.Status == AgentTaskStatuses.Queued && task.DependsOn.All(dependencyId =>
            tasks.Any(dependency => dependency.Id == dependencyId && dependency.Status == AgentTaskStatuses.Completed));

    public AgentTaskArtifact Complete(string id, string resultSummary, IEnumerable<string>? artifactLabels = null) =>
        Finish(id, AgentTaskStatuses.Completed, resultSummary, artifactLabels);

    public AgentTaskArtifact BeginVerification(string id, string resultSummary, IEnumerable<string>? artifactLabels = null)
    {
        lock (StoreGate)
        {
        var tasks = Load().ToList();
        var task = tasks.SingleOrDefault(item => item.Id == id) ?? throw new KeyNotFoundException("The agent task does not exist.");
        if (task.Status != AgentTaskStatuses.Running) throw new InvalidOperationException("Only a running task can enter verification.");
        task.Status = AgentTaskStatuses.Verifying;
        task.ResultSummary = Normalize(resultSummary, MaxResultCharacters, "task result");
        task.ArtifactLabels = NormalizeLabels(artifactLabels);
        task.UpdatedAtUtc = DateTimeOffset.UtcNow;
        Save(tasks);
        return Copy(task);
        }
    }

    public AgentTaskArtifact Verify(string id)
    {
        lock (StoreGate)
        {
        var tasks = Load().ToList();
        var task = tasks.SingleOrDefault(item => item.Id == id) ?? throw new KeyNotFoundException("The agent task does not exist.");
        if (task.Status != AgentTaskStatuses.Verifying) throw new InvalidOperationException("Only a task in verification can be completed.");
        if (string.IsNullOrWhiteSpace(task.ResultSummary)) throw new InvalidOperationException("Verification failed because the task returned no result.");
        if (task.ArtifactLabels.Count == 0) throw new InvalidOperationException("Verification failed because the task returned no artifact record.");
        task.Status = AgentTaskStatuses.Completed;
        task.ExecutionCompletedAtUtc ??= DateTimeOffset.UtcNow;
        task.UpdatedAtUtc = task.ExecutionCompletedAtUtc.Value;
        Save(tasks);
        return Copy(task);
        }
    }

    public AgentTaskArtifact AttachVerificationEvidence(string id, ProjectCheckEvidence evidence)
    {
        ArgumentNullException.ThrowIfNull(evidence);
        var tasks = Load().ToList();
        var task = tasks.SingleOrDefault(item => item.Id == id) ?? throw new KeyNotFoundException("The agent task does not exist.");
        if (task.Status is not (AgentTaskStatuses.Verifying or AgentTaskStatuses.Completed or AgentTaskStatuses.Failed))
            throw new InvalidOperationException("Verification evidence can only be attached after agent work has produced a reviewable result.");
        if (evidence.Output.Length > 120_000) throw new ArgumentException("Verification output exceeds the safety limit.", nameof(evidence));
        task.VerificationEvidence = evidence with { Output = evidence.Output.Trim() };
        task.UpdatedAtUtc = DateTimeOffset.UtcNow;
        Save(tasks);
        return Copy(task);
    }

    public AgentTaskArtifact Fail(string id, string resultSummary) => Finish(id, AgentTaskStatuses.Failed, resultSummary, null);

    public AgentTaskArtifact Cancel(string id, string resultSummary) => Finish(id, AgentTaskStatuses.Cancelled, resultSummary, null);

    public IReadOnlyList<AgentTaskArtifact> Search(string? query)
    {
        var normalized = query?.Trim() ?? string.Empty;
        if (normalized.Length > 512 || normalized.Any(char.IsControl)) throw new ArgumentException("The task search query is invalid.", nameof(query));
        return Load().Where(task => normalized.Length == 0 || task.Title.Contains(normalized, StringComparison.OrdinalIgnoreCase) || task.Instruction.Contains(normalized, StringComparison.OrdinalIgnoreCase) || task.Role.Contains(normalized, StringComparison.OrdinalIgnoreCase) || task.Status.Contains(normalized, StringComparison.OrdinalIgnoreCase)).ToArray();
    }

    /// <summary>Prunes only old terminal tasks without retained worktrees or live dependents.</summary>
    public int RemoveTerminalTasksBefore(DateTimeOffset cutoff)
    {
        lock (StoreGate)
        {
            var tasks = Load().ToList();
            var candidates = tasks.Where(task => task.UpdatedAtUtc < cutoff
                && (task.Status is AgentTaskStatuses.Completed or AgentTaskStatuses.Failed or AgentTaskStatuses.Cancelled or AgentTaskStatuses.Blocked)
                && task.WorktreePath is null && task.WorktreeRepositoryRoot is null).Select(task => task.Id).ToHashSet(StringComparer.Ordinal);
            if (candidates.Count == 0) return 0;

            // Keep old records while any retained record points at them as a parent or dependency.
            var retained = tasks.Where(task => !candidates.Contains(task.Id)).ToArray();
            var required = retained.SelectMany(task => task.DependsOn.Append(task.ParentRunId ?? "")).Where(candidates.Contains).ToHashSet(StringComparer.Ordinal);
            while (true)
            {
                var newlyRequired = tasks.Where(task => required.Contains(task.Id))
                    .SelectMany(task => task.DependsOn.Append(task.ParentRunId ?? ""))
                    .Where(candidates.Contains).ToArray();
                var added = false;
                foreach (var id in newlyRequired) added |= required.Add(id);
                if (!added) break;
            }

            var remove = candidates.Except(required, StringComparer.Ordinal).ToHashSet(StringComparer.Ordinal);
            if (remove.Count == 0) return 0;
            Save(tasks.Where(task => !remove.Contains(task.Id)));
            return remove.Count;
        }
    }

    private AgentTaskArtifact Transition(string id, string expected, string next, string? summary = null)
    {
        lock (StoreGate)
        {
        var tasks = Load().ToList();
        var task = tasks.SingleOrDefault(item => item.Id == id) ?? throw new KeyNotFoundException("The agent task does not exist.");
        if (task.Status != expected) throw new InvalidOperationException($"A task in {task.Status} state cannot be changed to {next}.");
        task.Status = next;
        task.ResultSummary = summary;
        task.UpdatedAtUtc = DateTimeOffset.UtcNow;
        Save(tasks);
        return Copy(task);
        }
    }

    private AgentTaskArtifact Finish(string id, string status, string resultSummary, IEnumerable<string>? artifactLabels)
    {
        lock (StoreGate)
        {
        var tasks = Load().ToList();
        var task = tasks.SingleOrDefault(item => item.Id == id) ?? throw new KeyNotFoundException("The agent task does not exist.");
        if (task.Status is not (AgentTaskStatuses.Running or AgentTaskStatuses.Verifying)) throw new InvalidOperationException("Only a claimed running or verifying task can be finished.");
        task.Status = status;
        task.ResultSummary = Normalize(resultSummary, MaxResultCharacters, "task result");
        task.ArtifactLabels = NormalizeLabels(artifactLabels);
        task.ExecutionCompletedAtUtc ??= DateTimeOffset.UtcNow;
        task.UpdatedAtUtc = task.ExecutionCompletedAtUtc.Value;
        Save(tasks);
        return Copy(task);
        }
    }

    private void Save(IEnumerable<AgentTaskArtifact> tasks)
    {
        lock (StoreGate)
        {
            var list = tasks.Select(Copy).ToList();
            Validate(list);
            AtomicFileWriter.WriteText(_path, BoundedFileReader.EnsureTextSize(JsonSerializer.Serialize(list, Options), "agent tasks"));
        }
    }

    private static void Validate(IReadOnlyList<AgentTaskArtifact> tasks)
    {
        if (tasks.Count > MaxTasks) throw new InvalidDataException("The agent task store exceeds its safety bound.");
        var ids = tasks.Select(task => task.Id).ToHashSet(StringComparer.Ordinal);
        if (ids.Count != tasks.Count || tasks.Any(task => string.IsNullOrWhiteSpace(task.Id))) throw new InvalidDataException("The agent task store contains invalid or duplicate IDs.");
        foreach (var task in tasks)
        {
            Normalize(task.Title, MaxTitleCharacters, "task title");
            NormalizeMultiline(task.Instruction, MaxInstructionCharacters, "task instruction");
            task.FollowUpInstructions ??= [];
            if (task.FollowUpInstructions.Count > MaxFollowUpInstructions) throw new InvalidDataException("The agent task has too many follow-up instructions.");
            task.FollowUpInstructions = task.FollowUpInstructions.Select(NormalizeFollowUpInstruction).ToList();
            if (!ChatResponseModes.IsValid(task.ResponseMode)) task.ResponseMode = ChatResponseModes.Coding;
            task.Environment = NormalizeEnvironment(task.Environment);
            Normalize(task.Role, MaxRoleCharacters, "task role");
            NormalizeOptional(task.Model, 512, "model");
            NormalizeOptional(task.ModelProvider, 128, "model provider");
            if (task.ModelSizeBytes is < 0 or > (1L << 50)) throw new InvalidDataException("The agent task model size is invalid.");
            if (task.ModelContextLength is < 0 or > 16_777_216) throw new InvalidDataException("The agent task model context is invalid.");
            NormalizeOptional(task.ParentRunId, 128, "parent run ID");
            NormalizeOptional(task.ProjectId, 128, "project ID");
            NormalizeOptional(task.ConversationId, 128, "conversation ID");
            task.GitHubIssueUrl = NormalizeGitHubIssueUrl(task.GitHubIssueUrl);
            NormalizeOptional(task.AcceptanceCriteria, MaxInstructionCharacters, "acceptance criteria");
            NormalizeIds(task.DependsOn);
            if (task.VerificationEvidence is { } evidence)
            {
                if (evidence.CheckId.Length > 128 || evidence.CheckLabel.Length > 200 || evidence.Command.Length > 2_000 || evidence.RelativeWorkingDirectory.Length > 512 || evidence.Source.Length > 200 || evidence.Output.Length > 120_000 || evidence.Output.Any(character => char.IsControl(character) && character is not ('\r' or '\n' or '\t')))
                    throw new InvalidDataException("The task verification evidence exceeds its safety limit.");
            }
            if (task.DependsOn.Any(id => !ids.Contains(id)) || task.DependsOn.Contains(task.Id, StringComparer.Ordinal)) throw new InvalidDataException("The agent task store contains an invalid dependency.");
            if (task.Status is not (AgentTaskStatuses.Proposed or AgentTaskStatuses.Queued or AgentTaskStatuses.AwaitingApproval or AgentTaskStatuses.Running or AgentTaskStatuses.Verifying or AgentTaskStatuses.Completed or AgentTaskStatuses.Failed or AgentTaskStatuses.Cancelled or AgentTaskStatuses.Blocked)) throw new InvalidDataException("The agent task store contains an invalid status.");
            if (task.ResultSummary is not null) Normalize(task.ResultSummary, MaxResultCharacters, "task result");
            NormalizeLabels(task.ArtifactLabels);
            if (task.ChangedFiles.Count > MaxChangedFiles) throw new InvalidDataException("The agent task has too many changed files.");
            task.ChangedFiles = task.ChangedFiles.Select(path => Normalize(path, MaxWorktreePathCharacters, "changed file path")).Distinct(StringComparer.Ordinal).ToList();
            NormalizeOptional(task.WorktreeRepositoryRoot, MaxWorktreePathCharacters, "worktree repository root");
            NormalizeOptional(task.WorktreePath, MaxWorktreePathCharacters, "worktree path");
            NormalizeOptional(task.WorktreeBranch, MaxWorktreeBranchCharacters, "worktree branch");
            var hasRepositoryRoot = task.WorktreeRepositoryRoot is not null;
            var hasWorktreePath = task.WorktreePath is not null;
            var hasWorktreeBranch = task.WorktreeBranch is not null;
            if (hasRepositoryRoot != hasWorktreePath || hasWorktreePath != hasWorktreeBranch) throw new InvalidDataException("The agent task store contains an incomplete worktree lease.");
        }
    }

    private static string Normalize(string value, int maxLength, string label)
    {
        if (string.IsNullOrWhiteSpace(value) || value.Length > maxLength || value.Any(char.IsControl)) throw new ArgumentException($"The {label} is invalid.", label);
        return value.Trim();
    }

    private static string NormalizeMultiline(string value, int maxLength, string label)
    {
        if (string.IsNullOrWhiteSpace(value) || value.Length > maxLength || value.Any(character => char.IsControl(character) && character is not ('\r' or '\n' or '\t')))
            throw new ArgumentException($"The {label} is invalid.", label);
        return value.Trim();
    }

    private static string NormalizeFollowUpInstruction(string value)
    {
        if (string.IsNullOrWhiteSpace(value) || value.Length > MaxInstructionCharacters || value.Any(character => char.IsControl(character) && character is not ('\r' or '\n' or '\t')))
            throw new ArgumentException("The follow-up instruction is invalid.", nameof(value));
        return value.Trim();
    }

    private static string? NormalizeOptional(string? value, int maxLength, string label)
    {
        if (string.IsNullOrWhiteSpace(value)) return null;
        return Normalize(value, maxLength, label);
    }

    private static string? NormalizeGitHubIssueUrl(string? value)
    {
        var normalized = NormalizeOptional(value, 512, "GitHub issue URL");
        if (normalized is null) return null;
        if (!Uri.TryCreate(normalized, UriKind.Absolute, out var uri)
            || uri.Scheme != Uri.UriSchemeHttps
            || !uri.Host.Equals("github.com", StringComparison.OrdinalIgnoreCase)
            || uri.Port != 443
            || uri.UserInfo.Length > 0
            || uri.Query.Length > 0
            || uri.Fragment.Length > 0
            || !Regex.IsMatch(uri.AbsolutePath, @"^/[A-Za-z0-9_.-]{1,100}/[A-Za-z0-9_.-]{1,100}/issues/[1-9][0-9]{0,15}/?$", RegexOptions.CultureInvariant))
            throw new ArgumentException("Use a GitHub issue link in the form https://github.com/owner/repository/issues/123.", nameof(value));
        return $"https://github.com{uri.AbsolutePath.TrimEnd('/')}";
    }

    private static string NormalizeEnvironment(string? value)
    {
        if (string.Equals(value, "local", StringComparison.OrdinalIgnoreCase)) return "local";
        if (string.Equals(value, "worktree", StringComparison.OrdinalIgnoreCase)) return "worktree";
        throw new ArgumentException("The task environment must be local or worktree.", nameof(value));
    }

    private static List<string> NormalizeIds(IEnumerable<string>? values)
    {
        var result = (values ?? []).Select(value => Normalize(value, 128, "task dependency ID")).Distinct(StringComparer.Ordinal).ToList();
        if (result.Count > MaxDependencies) throw new ArgumentException($"A task can have at most {MaxDependencies} dependencies.");
        return result;
    }

    private static List<string> NormalizeLabels(IEnumerable<string>? values)
    {
        var result = (values ?? []).Select(value => Normalize(value, MaxArtifactLabelCharacters, "artifact label")).Distinct(StringComparer.OrdinalIgnoreCase).ToList();
        if (result.Count > MaxArtifactLabels) throw new ArgumentException($"A task can have at most {MaxArtifactLabels} artifact labels.");
        return result;
    }

    private static AgentTaskArtifact Copy(AgentTaskArtifact source) => new()
    {
        Id = source.Id,
        ParentRunId = source.ParentRunId,
        ProjectId = source.ProjectId,
        ConversationId = source.ConversationId,
        GitHubIssueUrl = source.GitHubIssueUrl,
        AcceptanceCriteria = source.AcceptanceCriteria,
        Title = source.Title,
        Instruction = source.Instruction,
        FollowUpInstructions = source.FollowUpInstructions.ToList(),
        ResponseMode = source.ResponseMode,
        Environment = source.Environment,
        Model = source.Model,
        ModelProvider = source.ModelProvider,
        ModelSizeBytes = source.ModelSizeBytes,
        ModelContextLength = source.ModelContextLength,
        AirLlmCompatible = source.AirLlmCompatible,
        Role = source.Role,
        Status = source.Status,
        CapacityWaitReason = source.CapacityWaitReason,
        RequiresApproval = source.RequiresApproval,
        DependsOn = source.DependsOn.ToList(),
        ResultSummary = source.ResultSummary,
        ArtifactLabels = source.ArtifactLabels.ToList(),
        ChangedFiles = source.ChangedFiles.ToList(),
        VerificationEvidence = source.VerificationEvidence,
        WorktreePath = source.WorktreePath,
        WorktreeBranch = source.WorktreeBranch,
        WorktreeRepositoryRoot = source.WorktreeRepositoryRoot,
        CreatedAtUtc = source.CreatedAtUtc,
        ExecutionStartedAtUtc = source.ExecutionStartedAtUtc,
        ExecutionCompletedAtUtc = source.ExecutionCompletedAtUtc,
        UpdatedAtUtc = source.UpdatedAtUtc
    };
}
