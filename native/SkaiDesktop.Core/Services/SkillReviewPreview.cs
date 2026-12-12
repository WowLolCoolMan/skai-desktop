using SkaiDesktop.Core.Models;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;

namespace SkaiDesktop.Core.Services;

/// <summary>Read-only review projection for a staged skill. It performs no persistence or activation.</summary>
public sealed record SkillCapabilityView(string Permission, string State, bool ReadOnly);

public sealed record SkillCapabilitySummaryView(int RequestedCount, int EffectiveCount, int BlockedCount, bool Complete, bool ReadOnly);

public sealed record SkillPolicyDifferenceView(string Kind, string? ReviewedValue, string? CurrentValue, bool ReadOnly);

public sealed record SkillEffectivePolicyView(string State, bool CanEnable, bool RequiresReapproval, bool ReadOnly);

public sealed record SkillPolicySummaryView(int ReviewedCount, int CurrentCount, int AddedCount, int RemovedCount, int DifferenceCount, bool AnyCapabilityEffective, bool ReadOnly);

public sealed record SkillReviewPacket(string Schema, string FixtureKind, SkillReviewPreview Preview, IReadOnlyList<string> ValidationErrors, IReadOnlyList<string> DeclaredCapabilities, string PacketSha256, bool ReadOnly);

public enum SkillReviewPacketLoadStatus { Loaded, InvalidJson, InvalidPacket, OversizedOrEmpty }

public sealed record SkillReviewPacketLoadResult(SkillReviewPacketLoadStatus Status, SkillReviewPacket? Packet, string Message, bool ReadOnly);

public sealed record SkillReviewInspectorView(string SkillId, SkillApprovalStatus Status, string StatusMessage, string PolicyState, bool CanEnable, bool RequiresReapproval, int CurrentCapabilityCount, int PolicyDifferenceCount, string PacketSha256, IReadOnlyList<string> DeclaredCapabilities, IReadOnlyList<SkillCapabilityView> EffectiveCapabilities, SkillCapabilitySummaryView CapabilitySummary, bool ReadOnly);

public static class SkillReviewPacketBuilder
{
    public const string Schema = "skai.skill-review.v1";
    public const int MaxValidationErrors = 3;
    public const int MaxErrorCharacters = 1_000;
    public const int MaxInspectorCapabilities = 64;
    public const int MaxCapabilityCharacters = 256;
    public const int MaxPolicyDifferences = 64;
    public const int MaxPolicyValueCharacters = 512;
    public const int MaxStatusMessageCharacters = 512;
    public const int MaxSkillIdCharacters = 128;
    public const int MaxPermissionEntries = 64;
    public const int MaxReviewerCharacters = 256;

    public static SkillReviewPacket Build(SkillReviewPreview preview, SkillDraftValidationResult? validation)
    {
        var errors = BoundErrors(validation?.Errors);
        var declaredCapabilities = new[] { "read-only-review", "local-fixture" };
        var material = JsonSerializer.Serialize(new { Schema, FixtureKind = "local-validation", Preview = preview, ValidationErrors = errors, DeclaredCapabilities = declaredCapabilities });
        var digest = Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(material)));
        return new(Schema, "local-validation", preview, errors, declaredCapabilities, digest, true);
    }

    public static bool IsValid(SkillReviewPacket? packet)
    {
        if (packet is not { Schema: Schema, FixtureKind: "local-validation", ReadOnly: true, Preview.ReadOnly: true }
            || packet.Preview.StatusView is null || packet.Preview.Policy is null || packet.Preview.Summary is null
            || packet.ValidationErrors.Count > MaxValidationErrors
            || !packet.DeclaredCapabilities.SequenceEqual(["read-only-review", "local-fixture"], StringComparer.Ordinal)
            || packet.PacketSha256 is not { Length: 64 } || !packet.PacketSha256.All(Uri.IsHexDigit)
            || packet.ValidationErrors.Any(error => string.IsNullOrWhiteSpace(error) || error.Length > MaxErrorCharacters || error.Any(char.IsControl))
            || packet.Preview.Capabilities is null || packet.Preview.Capabilities.Any(capability => capability is null || string.IsNullOrWhiteSpace(capability.Permission) || capability.Permission.Length > MaxCapabilityCharacters || capability.Permission.Any(char.IsControl) || capability.State is not ("added" or "removed" or "unchanged") || !capability.ReadOnly)) return false;
        if (!IsConsistentPolicy(packet.Preview)) return false;
        if (packet.Preview.PolicyDifferences.Count > SkillReviewPreviewBuilder.MaxPolicyDifferences || packet.Preview.PolicyDifferences.Any(IsInvalidDifference)) return false;
        return packet.PacketSha256.Equals(ComputeFingerprint(packet.Schema, packet.FixtureKind, packet.Preview, packet.ValidationErrors, packet.DeclaredCapabilities), StringComparison.OrdinalIgnoreCase);
    }

    public static SkillReviewPacket Load(string json)
    {
        if (string.IsNullOrWhiteSpace(json) || json.Length > 256 * 1024) throw new InvalidDataException("The skill review packet is empty or exceeds the bounded size limit.");
        SkillReviewPacket? packet;
        try { packet = JsonSerializer.Deserialize<SkillReviewPacket>(json, new JsonSerializerOptions(JsonSerializerDefaults.Web)); }
        catch (JsonException error) { throw new InvalidDataException("The skill review packet is not valid JSON.", error); }
        if (!IsValid(packet)) throw new InvalidDataException("The skill review packet failed schema, bounds, read-only, or fingerprint validation.");
        return packet!;
    }

    public static SkillReviewPacketLoadResult TryLoad(string json)
    {
        if (string.IsNullOrWhiteSpace(json) || json.Length > 256 * 1024)
            return new(SkillReviewPacketLoadStatus.OversizedOrEmpty, null, "Provide a non-empty review packet within the size limit before inspection.", true);
        try { return new(SkillReviewPacketLoadStatus.Loaded, Load(json), "Review packet loaded for read-only inspection.", true); }
        catch (InvalidDataException error) when (error.Message.Contains("not valid JSON", StringComparison.Ordinal)) { return new(SkillReviewPacketLoadStatus.InvalidJson, null, "Repair the review packet JSON before inspection.", true); }
        catch (InvalidDataException) { return new(SkillReviewPacketLoadStatus.InvalidPacket, null, "The review packet failed its read-only integrity checks.", true); }
    }

    public static SkillReviewInspectorView ToInspectorView(SkillReviewPacket packet)
    {
        if (!IsValid(packet)) throw new InvalidDataException("The review packet must pass validation before inspection.");
        var capabilities = packet.Preview.Capabilities.ToArray();
        var effectiveCount = packet.Preview.Status == SkillApprovalStatus.Approved && packet.Preview.Policy.CanEnable
            ? capabilities.Count(capability => capability.State == "unchanged")
            : 0;
        var requestedCount = packet.Preview.Summary.CurrentCount;
        var blockedCount = Math.Max(0, requestedCount - effectiveCount);
        return new(packet.Preview.SkillId, packet.Preview.Status, packet.Preview.StatusMessage, packet.Preview.Policy.State, packet.Preview.Policy.CanEnable, packet.Preview.Policy.RequiresReapproval, requestedCount, packet.Preview.PolicyDifferences.Count, packet.PacketSha256, packet.DeclaredCapabilities.ToArray(), capabilities, new(requestedCount, effectiveCount, blockedCount, true, true), true);
    }

    private static string ComputeFingerprint(string schema, string fixtureKind, SkillReviewPreview preview, IReadOnlyList<string> errors, IReadOnlyList<string> declaredCapabilities)
    {
        var material = JsonSerializer.Serialize(new { Schema = schema, FixtureKind = fixtureKind, Preview = preview, ValidationErrors = errors, DeclaredCapabilities = declaredCapabilities });
        return Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(material)));
    }

    private static bool IsInvalidDifference(SkillPolicyDifferenceView difference)
    {
        if (!difference.ReadOnly || difference.Kind is not ("validation" or "package-digest" or "source-reference" or "permission-added" or "permission-removed" or "truncated")) return true;
        if ((difference.ReviewedValue?.Length ?? 0) > MaxPolicyValueCharacters || (difference.CurrentValue?.Length ?? 0) > MaxPolicyValueCharacters) return true;
        if (difference.ReviewedValue?.Any(char.IsControl) == true || difference.CurrentValue?.Any(char.IsControl) == true) return true;
        return difference.Kind switch
        {
            "permission-added" or "package-digest" or "source-reference" or "truncated" => difference.CurrentValue is null || difference.ReviewedValue is not null && difference.Kind is "permission-added" or "truncated",
            "permission-removed" => difference.ReviewedValue is null || difference.CurrentValue is not null,
            "validation" => difference.CurrentValue is null || difference.ReviewedValue is not null,
            _ => true
        };
    }

    private static bool IsConsistentPolicy(SkillReviewPreview preview)
    {
        if (string.IsNullOrWhiteSpace(preview.SkillId) || preview.SkillId.Length > MaxSkillIdCharacters || preview.SkillId.Any(char.IsControl) || string.IsNullOrWhiteSpace(preview.StatusMessage) || preview.StatusMessage.Length > MaxStatusMessageCharacters || preview.StatusMessage.Any(char.IsControl) || string.IsNullOrWhiteSpace(preview.EffectivePolicy) || preview.EffectivePolicy.Length > MaxPolicyValueCharacters || preview.EffectivePolicy.Any(char.IsControl) || preview.RepairGuidance?.Length > MaxErrorCharacters || preview.RepairGuidance?.Any(char.IsControl) == true || !preview.ReadOnly || !preview.Policy.ReadOnly || !preview.Summary.ReadOnly) return false;
        if (preview.StatusView.Status != preview.Status || string.IsNullOrWhiteSpace(preview.StatusView.Message) || preview.StatusView.Message.Length > MaxStatusMessageCharacters || preview.StatusView.Message.Any(char.IsControl) || preview.StatusView.Message != preview.StatusMessage || preview.StatusView.Reviewer?.Length > MaxReviewerCharacters || preview.StatusView.Reviewer?.Any(char.IsControl) == true || preview.StatusView.PackageSha256 is not null && preview.StatusView.PackageSha256 != preview.CurrentDigest && preview.StatusView.PackageSha256 != preview.ReviewedDigest) return false;
        if (!ValidDigest(preview.ReviewedDigest) || !ValidDigest(preview.CurrentDigest)) return false;
        if (!ValidPermissionList(preview.ReviewedPermissions) || !ValidPermissionList(preview.CurrentPermissions) || !ValidPermissionList(preview.AddedPermissions) || !ValidPermissionList(preview.RemovedPermissions)) return false;
        if (preview.Summary.ReviewedCount != preview.ReviewedPermissions.Count || preview.Summary.CurrentCount != preview.CurrentPermissions.Count || preview.Summary.AddedCount != preview.AddedPermissions.Count || preview.Summary.RemovedCount != preview.RemovedPermissions.Count) return false;
        if (preview.Summary.ReviewedCount < 0 || preview.Summary.CurrentCount < 0 || preview.Summary.AddedCount < 0 || preview.Summary.RemovedCount < 0 || preview.Summary.DifferenceCount < 0 || preview.Summary.DifferenceCount != preview.PolicyDifferences.Count || preview.Summary.AnyCapabilityEffective != (preview.Policy.CanEnable && preview.Status == SkillApprovalStatus.Approved)) return false;
        var reviewed = preview.ReviewedPermissions.ToHashSet(StringComparer.Ordinal);
        var current = preview.CurrentPermissions.ToHashSet(StringComparer.Ordinal);
        var added = preview.AddedPermissions.ToHashSet(StringComparer.Ordinal);
        var removed = preview.RemovedPermissions.ToHashSet(StringComparer.Ordinal);
        if (!added.SetEquals(current.Except(reviewed)) || !removed.SetEquals(reviewed.Except(current))) return false;
        if (preview.Capabilities.Any(capability => capability.State == "added" && !added.Contains(capability.Permission) || capability.State == "removed" && !removed.Contains(capability.Permission) || capability.State == "unchanged" && (added.Contains(capability.Permission) || removed.Contains(capability.Permission)))) return false;
        if (preview.SourceRef is not null)
        {
            try { _ = SkillSourceReference.Validate(preview.SourceRef); }
            catch (ArgumentException) { return false; }
        }
        return preview.Status switch
        {
            SkillApprovalStatus.Approved => preview.Policy is { State: "approved", CanEnable: true, RequiresReapproval: false } && preview.Summary.AnyCapabilityEffective,
            SkillApprovalStatus.Denied => preview.Policy is { State: "denied", CanEnable: false, RequiresReapproval: false } && !preview.Summary.AnyCapabilityEffective,
            SkillApprovalStatus.ReapprovalRequired => preview.Policy is { State: "reapproval-required", CanEnable: false, RequiresReapproval: true } && !preview.Summary.AnyCapabilityEffective,
            SkillApprovalStatus.Pending => preview.Policy is { State: "pending", CanEnable: false, RequiresReapproval: true } && !preview.Summary.AnyCapabilityEffective,
            _ => false
        };
    }

    private static bool ValidDigest(string? value) => value is null || value.Length == 64 && value.All(Uri.IsHexDigit);

    private static bool ValidPermissionList(IReadOnlyList<string> values) => values.Count <= MaxPermissionEntries && values.All(value => !string.IsNullOrWhiteSpace(value) && value.Length <= MaxCapabilityCharacters && !value.Any(char.IsControl)) && values.Distinct(StringComparer.Ordinal).Count() == values.Count;

    private static IReadOnlyList<string> BoundErrors(IReadOnlyList<string>? errors) =>
        errors?.Select(error => error.Trim()).Where(error => error.Length > 0).Take(MaxValidationErrors).Select(error => error.Length <= MaxErrorCharacters ? error : error[..(MaxErrorCharacters - 1)].TrimEnd() + "…").ToArray() ?? [];
}

public sealed record SkillReviewPreview(string SkillId, SkillApprovalStatus Status, SkillApprovalStatusView StatusView, string StatusMessage, string? RepairGuidance, string? SourceRef, string? ReviewedDigest, string? CurrentDigest, IReadOnlyList<string> ReviewedPermissions, IReadOnlyList<string> CurrentPermissions, IReadOnlyList<string> AddedPermissions, IReadOnlyList<string> RemovedPermissions, IReadOnlyList<SkillCapabilityView> Capabilities, IReadOnlyList<SkillPolicyDifferenceView> PolicyDifferences, SkillEffectivePolicyView Policy, SkillPolicySummaryView Summary, string EffectivePolicy, string? Reviewer, bool ReadOnly);

public static class SkillReviewPreviewBuilder
{
    public const int MaxRepairGuidanceCharacters = 1_000;
    public const int MaxPolicyDifferences = SkillReviewPacketBuilder.MaxPolicyDifferences;
    public const int MaxPolicyValueCharacters = SkillReviewPacketBuilder.MaxPolicyValueCharacters;
    public static SkillReviewPreview Build(SkillApprovalRecord? approval, SkillDraftValidationResult? validation)
    {
        var status = SkillApprovalStatusProjector.Project(approval, validation);
        var current = validation?.Preview;
        var reviewed = approval?.AllowedPermissions ?? [];
        var currentPermissions = current?.RequiredPermissions ?? [];
        var added = currentPermissions.Where(permission => !reviewed.Contains(permission, StringComparer.Ordinal)).ToArray();
        var removed = reviewed.Where(permission => !currentPermissions.Contains(permission, StringComparer.Ordinal)).ToArray();
        var capabilities = reviewed.Concat(currentPermissions)
            .Distinct(StringComparer.Ordinal)
            .OrderBy(permission => permission, StringComparer.Ordinal)
            .Select(permission => new SkillCapabilityView(
                permission,
                added.Contains(permission, StringComparer.Ordinal) ? "added"
                    : removed.Contains(permission, StringComparer.Ordinal) ? "removed"
                    : "unchanged",
                true))
            .ToArray();
        var policyDifferences = new List<SkillPolicyDifferenceView>();
        if (approval is not null && current is not null && !string.Equals(approval.PackageSha256, current.PackageSha256, StringComparison.OrdinalIgnoreCase))
            policyDifferences.Add(new("package-digest", BoundValue(approval.PackageSha256), BoundValue(current.PackageSha256), true));
        if (approval is not null && validation?.SourceRef is not null && !string.Equals(approval.SourceRef, validation.SourceRef, StringComparison.Ordinal))
            policyDifferences.Add(new("source-reference", BoundValue(approval.SourceRef), BoundValue(validation.SourceRef), true));
        foreach (var permission in added.Take(MaxPolicyDifferences))
            policyDifferences.Add(new("permission-added", null, BoundValue(permission), true));
        foreach (var permission in removed.Take(MaxPolicyDifferences))
            policyDifferences.Add(new("permission-removed", BoundValue(permission), null, true));
        if (validation is { IsValid: false })
            policyDifferences.Add(new("validation", null, "invalid-draft", true));
        if (policyDifferences.Count > MaxPolicyDifferences)
            policyDifferences = policyDifferences.Take(MaxPolicyDifferences - 1).Append(new("truncated", null, "more-differences", true)).ToList();
        policyDifferences = policyDifferences
            .OrderBy(difference => DifferenceOrder(difference.Kind))
            .ThenBy(difference => difference.CurrentValue ?? difference.ReviewedValue ?? string.Empty, StringComparer.Ordinal)
            .ToList();
        var repairGuidance = validation is { IsValid: false } && validation.Errors.Count > 0
            ? BoundRepairGuidance(validation.Errors)
            : null;
        var effectivePolicy = status.Status switch
        {
            SkillApprovalStatus.Approved => "Reviewed permissions match the current package; capability use remains explicit and separately gated.",
            SkillApprovalStatus.Denied => "Denied: no capability may be enabled from this review.",
            SkillApprovalStatus.ReapprovalRequired => "Reapproval required: changed or invalid capability requests are not effective.",
            _ => "Pending review: requested capabilities are visible for inspection but are not effective."
        };
        var policy = status.Status switch
        {
            SkillApprovalStatus.Approved => new SkillEffectivePolicyView("approved", true, false, true),
            SkillApprovalStatus.Denied => new SkillEffectivePolicyView("denied", false, false, true),
            SkillApprovalStatus.ReapprovalRequired => new SkillEffectivePolicyView("reapproval-required", false, true, true),
            _ => new SkillEffectivePolicyView("pending", false, true, true)
        };
        var summary = new SkillPolicySummaryView(reviewed.Count(), currentPermissions.Count(), added.Count(), removed.Count(), policyDifferences.Count(), policy.CanEnable && status.Status == SkillApprovalStatus.Approved, true);
        return new(current?.Id ?? approval?.SkillId ?? "unknown", status.Status, status, status.Message, repairGuidance, validation?.SourceRef, approval?.PackageSha256, current?.PackageSha256, reviewed, currentPermissions, added, removed, capabilities, policyDifferences, policy, summary, effectivePolicy, approval?.Reviewer, true);
    }

    private static string? BoundRepairGuidance(IReadOnlyList<string> errors)
    {
        var normalized = errors.Select(error => error.Trim()).Where(error => error.Length > 0).Take(3).ToArray();
        if (normalized.Length == 0) return null;
        var joined = string.Join(" ", normalized);
        return joined.Length <= MaxRepairGuidanceCharacters
            ? joined
            : joined[..(MaxRepairGuidanceCharacters - 1)].TrimEnd() + "…";
    }

    private static string BoundValue(string value) => value.Length <= MaxPolicyValueCharacters
        ? value
        : value[..(MaxPolicyValueCharacters - 1)].TrimEnd() + "…";

    private static int DifferenceOrder(string kind) => kind switch
    {
        "validation" => 0,
        "package-digest" => 1,
        "source-reference" => 2,
        "permission-added" => 3,
        "permission-removed" => 4,
        "truncated" => 5,
        _ => 6
    };
}
