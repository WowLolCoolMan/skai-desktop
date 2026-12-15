using System.Text.Json;
using SkaiDesktop.Core.Models;

namespace SkaiDesktop.Core.Services;

/// <summary>Validates a skill draft without executing or importing its instructions.</summary>
public static class SkillDraftValidator
{
    public static SkillDraftValidationResult Validate(string sourceDirectory, string sourceRef)
    {
        var errors = new List<string>();
        string? normalizedSourceRef = null;
        try { normalizedSourceRef = SkillSourceReference.Validate(sourceRef); }
        catch (ArgumentException error) { errors.Add(error.Message); }

        try
        {
            var preview = new SkillPackageInstaller(Path.Combine(Path.GetTempPath(), "skai-skill-validation", Guid.NewGuid().ToString("N"))).Preview(sourceDirectory);
            if (preview.RequiredPermissions.Any(permission => !IsKnownPermission(permission)))
                errors.Add("The draft requests an unknown permission.");
            if (!File.Exists(Path.Combine(Path.GetFullPath(sourceDirectory), "SKILL.md"))) errors.Add("The draft must contain a root SKILL.md file.");
            return new SkillDraftValidationResult(errors.Count == 0, preview, errors, errors.Count == 0 ? normalizedSourceRef : null);
        }
        catch (Exception error) when (error is IOException or UnauthorizedAccessException or InvalidDataException or ArgumentException or DirectoryNotFoundException)
        {
            errors.Add(error.Message);
            return new SkillDraftValidationResult(false, null, errors, null);
        }
    }

    private static bool IsKnownPermission(string permission) => permission is "project.read" or "project.write" or "project.command" or "network.read" or "mcp.read" or "mcp.write";
}

public sealed record SkillDraftValidationResult(bool IsValid, SkillPackagePreview? Preview, IReadOnlyList<string> Errors, string? SourceRef = null);

public static class SkillApprovalPolicy
{
    public static SkillApprovalRecord Approve(SkillDraftValidationResult validation, string reviewer, string notes)
    {
        if (!validation.IsValid || validation.Preview is null) throw new InvalidOperationException("Only a valid draft can be approved.");
        if (string.IsNullOrWhiteSpace(reviewer)) throw new ArgumentException("A reviewer is required.", nameof(reviewer));
        if (string.IsNullOrWhiteSpace(validation.SourceRef)) throw new InvalidOperationException("Only a pinned source reference can be approved.");
        return new SkillApprovalRecord(validation.Preview.Id, validation.Preview.PackageSha256, validation.SourceRef, reviewer.Trim(), DateTimeOffset.UtcNow, "approved", validation.Preview.RequiredPermissions.ToArray(), notes.Trim());
    }

    public static bool CanEnable(SkillApprovalRecord approval, SkillDraftValidationResult validation, string sourceRef) =>
        approval.Decision.Equals("approved", StringComparison.OrdinalIgnoreCase)
        && validation.IsValid
        && validation.Preview is not null
        && approval.SkillId == validation.Preview.Id
        && approval.PackageSha256.Equals(validation.Preview.PackageSha256, StringComparison.OrdinalIgnoreCase)
        && approval.AllowedPermissions.SequenceEqual(validation.Preview.RequiredPermissions, StringComparer.Ordinal)
        && SkillSourceReference.Validate(sourceRef) is string normalizedSourceRef
        && approval.SourceRef.Equals(normalizedSourceRef, StringComparison.Ordinal);
}
