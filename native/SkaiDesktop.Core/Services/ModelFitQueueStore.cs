using System.Text.Json;
using SkaiDesktop.Core.Infrastructure;

namespace SkaiDesktop.Core.Services;

public sealed class ModelFitMemoryEvidence
{
    public long? RamBytes { get; set; }
    public string RamEvidence { get; set; } = "unknown";
    public long? VramBytes { get; set; }
    public string VramEvidence { get; set; } = "unknown";
}

public sealed class ModelFitRoleFootprint
{
    public string Role { get; set; } = string.Empty;
    public string Runtime { get; set; } = string.Empty;
    public string ModelId { get; set; } = string.Empty;
    public string Placement { get; set; } = "unknown";
    public int SessionsToAdmit { get; set; } = 1;
    public ModelFitMemoryEvidence Weights { get; set; } = new();
    public ModelFitMemoryEvidence ContextPerSession { get; set; } = new();
    public ModelFitMemoryEvidence PeakBuffersPerSession { get; set; } = new();
}

public sealed class ModelFitResourceAssessment
{
    public string Status { get; set; } = "unknown";
    public long? RequiredBytes { get; set; }
    public long? AvailableBytes { get; set; }
    public string Basis { get; set; } = "unknown";
}

public sealed class ModelFitResourceAssessments
{
    public ModelFitResourceAssessment Ram { get; set; } = new();
    public ModelFitResourceAssessment Vram { get; set; } = new();
}

public sealed class ModelFitBytePair
{
    public long? RamBytes { get; set; }
    public long? VramBytes { get; set; }
}

public sealed class ModelFitIncrementalSummary
{
    public ModelFitBytePair SharedWeights { get; set; } = new();
    public ModelFitBytePair ContextsAndPeakBuffers { get; set; } = new();
    public ModelFitBytePair Total { get; set; } = new();
    public string Basis { get; set; } = string.Empty;
}

public sealed class ModelFitPlanSummary
{
    public string State { get; set; } = "unknown";
    public string Confidence { get; set; } = "unknown";
    public string Suggestion { get; set; } = "hold-for-measurement";
    public bool AdvisoryOnly { get; set; }
    public bool ReservesMemory { get; set; }
    public bool ChangesRuntime { get; set; }
    public ModelFitResourceAssessments Resources { get; set; } = new();
    public ModelFitIncrementalSummary Incremental { get; set; } = new();
    public IReadOnlyList<string> Reasons { get; set; } = [];
}

public sealed class ModelFitQueueRequest
{
    public string WorkType { get; set; } = string.Empty;
    public string Title { get; set; } = string.Empty;
    public string Payload { get; set; } = string.Empty;
    public string Route { get; set; } = string.Empty;
    public string? Endpoint { get; set; }
    public IReadOnlyList<ModelFitRoleFootprint> Roles { get; set; } = [];
    public ModelFitPlanSummary Plan { get; set; } = new();
}

public sealed class ModelFitQueueItem
{
    public string Id { get; set; } = Guid.NewGuid().ToString("N");
    public string WorkType { get; set; } = string.Empty;
    public string Title { get; set; } = string.Empty;
    public string Payload { get; set; } = string.Empty;
    public string Route { get; set; } = string.Empty;
    public string? Endpoint { get; set; }
    public string State { get; set; } = "waiting";
    public string FitState { get; set; } = "unknown";
    public string Confidence { get; set; } = "unknown";
    public string Suggestion { get; set; } = "hold-for-measurement";
    public string Reason { get; set; } = string.Empty;
    public IReadOnlyList<ModelFitRoleFootprint> Roles { get; set; } = [];
    public ModelFitPlanSummary Plan { get; set; } = new();
    public DateTimeOffset CreatedAtUtc { get; set; } = DateTimeOffset.UtcNow;
}

/// <summary>
/// Persists local admission requests for explicit review. Queue entries never start work
/// or reserve RAM/VRAM; a fresh fit check and user action are required to release one.
/// </summary>
public sealed class ModelFitQueueStore
{
    public const int MaxItems = 32;
    public const int MaxTitleCharacters = 160;
    public const int MaxPayloadCharacters = 50_000;
    private const int MaxQueueFileBytes = 4 * 1024 * 1024;
    private static readonly JsonSerializerOptions Options = new(JsonSerializerDefaults.Web) { WriteIndented = true };
    private static readonly string[] AllowedWorkTypes = ["chat", "coding", "subagents", "image", "companionTts"];
    private static readonly string[] AllowedRoutes = ["chat", "coding", "images", "settings"];
    private static readonly string[] AllowedRoleTypes = ["chat", "coding", "subagents", "image", "companionLlm", "companionStt", "companionTts"];
    private static readonly string[] AllowedEvidence = ["measured", "estimated", "unknown"];
    private readonly string _path;

    public ModelFitQueueStore(string? path = null)
    {
        _path = path ?? Environment.GetEnvironmentVariable("SRAI_MODEL_FIT_QUEUE_PATH") ?? Path.Combine(
            Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData, Environment.SpecialFolderOption.Create),
            "ServerRock", "AI", "model-fit-queue.json");
    }

    public IReadOnlyList<ModelFitQueueItem> List()
    {
        if (!File.Exists(_path)) return [];
        try
        {
            var items = JsonSerializer.Deserialize<List<ModelFitQueueItem>>(BoundedFileReader.ReadText(_path, MaxQueueFileBytes), Options) ?? [];
            ValidateItems(items);
            return items.OrderBy(item => item.CreatedAtUtc).ToArray();
        }
        catch (JsonException error)
        {
            throw new InvalidDataException("The local Model Fit queue could not be read. The original file was left untouched.", error);
        }
    }

    public ModelFitQueueItem Enqueue(ModelFitQueueRequest request)
    {
        ArgumentNullException.ThrowIfNull(request);
        ValidateRequest(request);
        var items = List().ToList();
        if (items.Count >= MaxItems) throw new InvalidOperationException("The local Model Fit queue is full.");
        var item = new ModelFitQueueItem
        {
            WorkType = request.WorkType,
            Title = request.Title.Trim(),
            Payload = request.Payload,
            Route = request.Route,
            Endpoint = request.Endpoint,
            State = "waiting",
            FitState = request.Plan.State,
            Confidence = request.Plan.Confidence,
            Suggestion = request.Plan.Suggestion,
            Reason = string.Join(" ", request.Plan.Reasons.Take(8)),
            Roles = request.Roles.ToArray(),
            Plan = request.Plan,
            CreatedAtUtc = DateTimeOffset.UtcNow,
        };
        items.Add(item);
        Save(items);
        return item;
    }

    public bool Cancel(string id)
    {
        ValidateId(id);
        var items = List().ToList();
        if (items.RemoveAll(item => item.Id == id) == 0) return false;
        Save(items);
        return true;
    }

    /// <summary>Releases one waiting request for manual paste only after a fresh fit state is positive.</summary>
    public ModelFitQueueItem? Release(string id, string recheckedFitState, string? endpoint)
    {
        ValidateId(id);
        ValidateEndpoint(endpoint);
        if (!string.Equals(recheckedFitState, "fits", StringComparison.OrdinalIgnoreCase)) return null;
        var items = List().ToList();
        var item = items.SingleOrDefault(value => value.Id == id);
        if (item is null || !string.Equals(item.Endpoint, endpoint, StringComparison.OrdinalIgnoreCase)) return null;
        if (item is null) return null;
        items.Remove(item);
        Save(items);
        return item;
    }

    private static void ValidateRequest(ModelFitQueueRequest request)
    {
        if (!AllowedWorkTypes.Contains(request.WorkType, StringComparer.Ordinal)) throw new InvalidOperationException("The Model Fit work type is unsupported.");
        if (!AllowedRoutes.Contains(request.Route, StringComparer.Ordinal)) throw new InvalidOperationException("The Model Fit destination is unsupported.");
        if (string.IsNullOrWhiteSpace(request.Title) || request.Title.Length > MaxTitleCharacters || request.Title.Any(char.IsControl))
            throw new InvalidOperationException("The queued work title is invalid.");
        if (string.IsNullOrWhiteSpace(request.Payload) || request.Payload.Length > MaxPayloadCharacters || request.Payload.Any(character => char.IsControl(character) && character is not ('\r' or '\n' or '\t')))
            throw new InvalidOperationException("The queued work text is invalid.");
        ValidateEndpoint(request.Endpoint);
        ValidatePlan(request.Plan);
        if (string.Equals(request.Plan.State, "fits", StringComparison.OrdinalIgnoreCase))
            throw new InvalidOperationException("Only pressure, unknown, or unsupported work can be queued.");
        if (request.Roles is null || request.Roles.Count is < 1 or > 7)
            throw new InvalidOperationException("The queued Model Fit request must contain one to seven role estimates.");
        foreach (var role in request.Roles) ValidateRole(role);
    }

    private static void ValidatePlan(ModelFitPlanSummary plan)
    {
        if (plan is null || !new[] { "fits", "pressure", "unknown", "unsupported" }.Contains(plan.State, StringComparer.Ordinal))
            throw new InvalidOperationException("The Model Fit decision state is invalid.");
        if (!new[] { "measured", "estimated", "unknown" }.Contains(plan.Confidence, StringComparer.Ordinal))
            throw new InvalidOperationException("The Model Fit confidence label is invalid.");
        if (plan.Suggestion is not ("start" or "queue" or "hold-for-measurement"))
            throw new InvalidOperationException("The Model Fit suggestion is invalid.");
        if (!plan.AdvisoryOnly || plan.ReservesMemory || plan.ChangesRuntime)
            throw new InvalidOperationException("Model Fit queue requests must remain advisory and cannot reserve memory or change a runtime.");
        ValidateResource(plan.Resources?.Ram);
        ValidateResource(plan.Resources?.Vram);
        ValidatePair(plan.Incremental?.SharedWeights);
        ValidatePair(plan.Incremental?.ContextsAndPeakBuffers);
        ValidatePair(plan.Incremental?.Total);
    }

    private static void ValidateResource(ModelFitResourceAssessment? resource)
    {
        if (resource is null || !new[] { "fits-measured", "fits-estimate", "pressure", "unknown", "not-required" }.Contains(resource.Status, StringComparer.Ordinal))
            throw new InvalidOperationException("A Model Fit RAM/VRAM assessment is invalid.");
        if (resource.RequiredBytes < 0 || resource.AvailableBytes < 0)
            throw new InvalidOperationException("A Model Fit RAM/VRAM value cannot be negative.");
    }

    private static void ValidatePair(ModelFitBytePair? pair)
    {
        if (pair is null || pair.RamBytes < 0 || pair.VramBytes < 0)
            throw new InvalidOperationException("A Model Fit RAM/VRAM total is invalid.");
    }

    private static void ValidateRole(ModelFitRoleFootprint? role)
    {
        if (role is null || !AllowedRoleTypes.Contains(role.Role, StringComparer.Ordinal))
            throw new InvalidOperationException("A Model Fit role is unsupported.");
        ValidateText(role.Runtime, 128, "runtime");
        ValidateText(role.ModelId, 512, "model identity");
        if (role.SessionsToAdmit is < 1 or > 32) throw new InvalidOperationException("The Model Fit session count is invalid.");
        if (role.Placement is not ("cpu" or "gpu" or "hybrid" or "unknown"))
            throw new InvalidOperationException("The Model Fit placement is invalid.");
        ValidateEvidence(role.Weights);
        ValidateEvidence(role.ContextPerSession);
        ValidateEvidence(role.PeakBuffersPerSession);
    }

    private static void ValidateEvidence(ModelFitMemoryEvidence? value)
    {
        if (value is null || !AllowedEvidence.Contains(value.RamEvidence, StringComparer.Ordinal) || !AllowedEvidence.Contains(value.VramEvidence, StringComparer.Ordinal))
            throw new InvalidOperationException("The Model Fit evidence label must be measured, estimated, or unknown.");
        ValidateEvidenceBytes(value.RamBytes, value.RamEvidence);
        ValidateEvidenceBytes(value.VramBytes, value.VramEvidence);
    }

    private static void ValidateEvidenceBytes(long? bytes, string evidence)
    {
        if (bytes < 0) throw new InvalidOperationException("A Model Fit resource estimate cannot be negative.");
        if (evidence == "unknown" && bytes is not null)
            throw new InvalidOperationException("Unknown Model Fit evidence cannot carry a byte estimate.");
        if (evidence is "measured" or "estimated" && bytes is null)
            throw new InvalidOperationException("Measured or estimated Model Fit evidence requires a byte value.");
    }

    private static void ValidateEndpoint(string? endpoint)
    {
        if (!string.IsNullOrWhiteSpace(endpoint) && !LocalEndpoint.IsLocal(endpoint))
            throw new InvalidOperationException("Model Fit requests are local-only and require a loopback endpoint.");
    }

    private static void ValidateText(string value, int maxLength, string label)
    {
        if (string.IsNullOrWhiteSpace(value) || value.Length > maxLength || value.Any(char.IsControl))
            throw new InvalidOperationException($"The Model Fit {label} is invalid.");
    }

    private static void ValidateId(string id)
    {
        if (string.IsNullOrWhiteSpace(id) || id.Length > 64 || id.Any(character => !char.IsAsciiLetterOrDigit(character)))
            throw new InvalidOperationException("The Model Fit queue identity is invalid.");
    }

    private static void ValidateItems(IReadOnlyList<ModelFitQueueItem> items)
    {
        if (items.Count > MaxItems) throw new InvalidDataException("The local Model Fit queue has too many items.");
        foreach (var item in items)
        {
            if (item.State != "waiting" || item.CreatedAtUtc.Offset != TimeSpan.Zero)
                throw new InvalidDataException("The local Model Fit queue contains an unsupported state.");
            var request = new ModelFitQueueRequest
            {
                WorkType = item.WorkType, Title = item.Title, Payload = item.Payload, Route = item.Route,
                Endpoint = item.Endpoint, Roles = item.Roles, Plan = item.Plan,
            };
            ValidateRequest(request);
            ValidateId(item.Id);
        }
    }

    private void Save(IEnumerable<ModelFitQueueItem> items)
    {
        var values = items.ToArray();
        ValidateItems(values);
        var json = BoundedFileReader.EnsureTextSize(JsonSerializer.Serialize(values, Options), "local Model Fit queue", MaxQueueFileBytes);
        AtomicFileWriter.WriteText(_path, json);
    }
}
