namespace SkaiDesktop.Core.Models;

public static class AgentTaskStatuses
{
    public const string Proposed = "proposed";
    public const string Queued = "queued";
    public const string AwaitingApproval = "awaiting_approval";
    public const string Running = "running";
    public const string Verifying = "verifying";
    public const string Completed = "completed";
    public const string Failed = "failed";
    public const string Cancelled = "cancelled";
    public const string Blocked = "blocked";
}

/// <summary>Bounded local metadata for a planned agent task; it does not authorize execution.</summary>
public sealed class AgentTaskArtifact
{
    public string Id { get; set; } = Guid.NewGuid().ToString("N");
    public string? ParentRunId { get; set; }
    public string? ProjectId { get; set; }
    public string? ConversationId { get; set; }
    public string? GitHubIssueUrl { get; set; }
    public string? AcceptanceCriteria { get; set; }
    public string Title { get; set; } = string.Empty;
    public string Instruction { get; set; } = string.Empty;
    public List<string> FollowUpInstructions { get; set; } = [];
    public string ResponseMode { get; set; } = ChatResponseModes.Coding;
    public string Environment { get; set; } = "local";
    public string? Model { get; set; }
    public string? ModelProvider { get; set; }
    public long? ModelSizeBytes { get; set; }
    public int? ModelContextLength { get; set; }
    public bool AirLlmCompatible { get; set; }
    public string Role { get; set; } = "specialist";
    public string Status { get; set; } = AgentTaskStatuses.Proposed;
    public string? CapacityWaitReason { get; set; }
    public bool RequiresApproval { get; set; }
    public List<string> DependsOn { get; set; } = [];
    public string? ResultSummary { get; set; }
    public List<string> ArtifactLabels { get; set; } = [];
    public List<string> ChangedFiles { get; set; } = [];
    public ProjectCheckEvidence? VerificationEvidence { get; set; }
    public string? WorktreePath { get; set; }
    public string? WorktreeBranch { get; set; }
    public string? WorktreeRepositoryRoot { get; set; }
    public DateTimeOffset CreatedAtUtc { get; set; } = DateTimeOffset.UtcNow;
    public DateTimeOffset? ExecutionStartedAtUtc { get; set; }
    public DateTimeOffset? ExecutionCompletedAtUtc { get; set; }
    public DateTimeOffset UpdatedAtUtc { get; set; } = DateTimeOffset.UtcNow;
}
