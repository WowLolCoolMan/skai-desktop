namespace SkaiDesktop.Core.Models;

public enum SkillApprovalStatus
{
    Pending,
    ReapprovalRequired,
    Approved,
    Denied,
}

public sealed record SkillApprovalStatusView(SkillApprovalStatus Status, string Message, string? Reviewer, string? PackageSha256);
