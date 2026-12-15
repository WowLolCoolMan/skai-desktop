using SkaiDesktop.Core.Models;

namespace SkaiDesktop.Core.Services;

/// <summary>Pure UX status projection for staged skill review. It never enables or executes a skill.</summary>
public static class SkillApprovalStatusProjector
{
    public static SkillApprovalStatusView Project(SkillApprovalRecord? approval, SkillDraftValidationResult? validation)
    {
        if (approval is null || validation?.Preview is null)
            return new(SkillApprovalStatus.Pending, "Review this skill before enabling it.", null, validation?.Preview?.PackageSha256);
        if (!validation.IsValid || !Matches(approval, validation))
            return new(SkillApprovalStatus.ReapprovalRequired, "The skill changed or its permissions changed; review and approve again.", approval.Reviewer, validation.Preview.PackageSha256);
        if (approval.Decision.Equals("denied", StringComparison.OrdinalIgnoreCase))
            return new(SkillApprovalStatus.Denied, "This skill was denied and cannot be enabled.", approval.Reviewer, approval.PackageSha256);
        if (approval.Decision.Equals("approved", StringComparison.OrdinalIgnoreCase))
            return new(SkillApprovalStatus.Approved, "Approved for the validated package and permissions.", approval.Reviewer, approval.PackageSha256);
        return new(SkillApprovalStatus.Pending, "Review this skill before enabling it.", approval.Reviewer, approval.PackageSha256);
    }

    private static bool Matches(SkillApprovalRecord approval, SkillDraftValidationResult validation) =>
        validation.IsValid
        && validation.Preview is not null
        && approval.SkillId == validation.Preview.Id
        && approval.PackageSha256.Equals(validation.Preview.PackageSha256, StringComparison.OrdinalIgnoreCase)
        && approval.AllowedPermissions.SequenceEqual(validation.Preview.RequiredPermissions, StringComparer.Ordinal);
}
