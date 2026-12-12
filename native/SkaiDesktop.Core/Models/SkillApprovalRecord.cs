namespace SkaiDesktop.Core.Models;

/// <summary>Human review decision for a staged skill package. Approval is metadata only.</summary>
public sealed record SkillApprovalRecord(
    string SkillId,
    string PackageSha256,
    string SourceRef,
    string Reviewer,
    DateTimeOffset ReviewedAtUtc,
    string Decision,
    IReadOnlyList<string> AllowedPermissions,
    string? Notes);
