using System.Text.Json;
using SkaiDesktop.Core.Models;
using SkaiDesktop.Core.Services;

internal static class SkillPackageInstallerTests
{
    public static void Run()
    {
        var root = Path.Combine(Path.GetTempPath(), "skai-skills-" + Guid.NewGuid().ToString("N"));
        var source = Path.Combine(root, "source");
        Directory.CreateDirectory(source);
        File.WriteAllText(Path.Combine(source, "skill.json"), JsonSerializer.Serialize(new { id = "review-skill", name = "Review skill", version = "1.0.0", publisher = "Test publisher", requiredPermissions = new[] { "project.read" } }));
        File.WriteAllText(Path.Combine(source, "SKILL.md"), "# Review\n\nRead-only review instructions.");
        var installer = new SkillPackageInstaller(Path.Combine(root, "installed"));
        var validation = SkillDraftValidator.Validate(source, "https://github.com/example/review-skill@abc123");
        TestSupport.Check(validation.IsValid && validation.SourceRef == "https://github.com/example/review-skill@abc123" && validation.Preview?.PackageSha256.Length == 64, "skill draft validation produces pinned provenance and a reviewable digest without executing instructions");
        var approval = SkillApprovalPolicy.Approve(validation, "synthetic-reviewer", "Read-only fixture approval.");
        TestSupport.Check(approval.SourceRef == validation.SourceRef && SkillApprovalPolicy.CanEnable(approval, validation, "https://github.com/example/review-skill@abc123"), "approved skill binds enablement to the validated pinned source");
        TestSupport.Check(!SkillApprovalPolicy.CanEnable(approval, validation, "https://github.com/example/review-skill@def456"), "approved skill refuses a different pinned source");
        TestSupport.Check(SkillApprovalStatusProjector.Project(null, validation).Status == SkillApprovalStatus.Pending, "unreviewed skill exposes pending approval status");
        var approvalPath = Path.Combine(root, "approvals.json");
        new SkillApprovalStore(approvalPath).Save(approval);
        try { new SkillApprovalStore(approvalPath).Save(approval with { Notes = new string('n', 4_001) }); throw new Exception("Expected oversized approval notes to be rejected."); }
        catch (InvalidDataException error) { TestSupport.Check(error.Message.Contains("oversized", StringComparison.OrdinalIgnoreCase), "oversized approval records are rejected before save"); }
        try { new SkillApprovalStore(approvalPath).Save(approval with { PackageSha256 = "not-a-digest" }); throw new Exception("Expected malformed approval digest to be rejected."); }
        catch (InvalidDataException) { TestSupport.Check(true, "approval records require a SHA-256 digest"); }
        try { new SkillApprovalStore(approvalPath).Save(approval with { ReviewedAtUtc = DateTimeOffset.UtcNow.AddHours(1) }); throw new Exception("Expected future approval timestamp to be rejected."); }
        catch (InvalidDataException) { TestSupport.Check(true, "approval records reject implausible future review timestamps"); }
        var reloadedApproval = new SkillApprovalStore(approvalPath).Load(approval.SkillId);
        TestSupport.Check(reloadedApproval is not null && reloadedApproval.PackageSha256 == approval.PackageSha256, "versioned skill approval reloads after restart");
        TestSupport.Check(SkillApprovalPolicy.CanEnable(reloadedApproval!, validation, "https://github.com/example/review-skill@abc123"), "reloaded approval still requires the matching validated digest");
        File.WriteAllText(approvalPath, "{broken json");
        try { _ = new SkillApprovalStore(approvalPath).Load(approval.SkillId); throw new Exception("Expected corrupt approval state to be rejected."); }
        catch (InvalidDataException error) { TestSupport.Check(error.Message.Contains("not valid JSON", StringComparison.Ordinal), "corrupt approval state is rejected with a bounded recovery message"); }
        File.WriteAllText(approvalPath, "{\"Version\":1,\"Records\":[{\"SkillId\":\"review-skill\",\"PackageSha256\":\"abc\"}]}" );
        try { _ = new SkillApprovalStore(approvalPath).Load(approval.SkillId); throw new Exception("Expected incomplete approval state to be rejected."); }
        catch (InvalidDataException error) { TestSupport.Check(error.Message.Contains("incomplete", StringComparison.OrdinalIgnoreCase), "incomplete approval state is rejected before use"); }
        new SkillApprovalStore(approvalPath).Save(approval);
        TestSupport.Check(SkillApprovalStatusProjector.Project(reloadedApproval, validation).Status == SkillApprovalStatus.Approved, "reloaded approval exposes approved status after restart");
        var approvedPreview = SkillReviewPreviewBuilder.Build(reloadedApproval, validation);
        TestSupport.Check(approvedPreview.Status == SkillApprovalStatus.Approved && approvedPreview.ReviewedDigest == approvedPreview.CurrentDigest && approvedPreview.CurrentPermissions.SequenceEqual(approvedPreview.ReviewedPermissions), "read-only review preview shows matching approved digest and permissions");
        File.WriteAllText(Path.Combine(source, "SKILL.md"), "# Review\n\nSENTINEL_DO_NOT_EXECUTE: process.start");
        var editedValidation = SkillDraftValidator.Validate(source, "https://github.com/example/review-skill@abc123");
        TestSupport.Check(!SkillApprovalPolicy.CanEnable(approval, editedValidation, "https://github.com/example/review-skill@abc123"), "editing a skill invalidates the prior approval digest");
        TestSupport.Check(SkillApprovalStatusProjector.Project(approval, editedValidation).Status == SkillApprovalStatus.ReapprovalRequired, "edited skill exposes reapproval-required status");
        var editedPreview = SkillReviewPreviewBuilder.Build(approval, editedValidation);
        TestSupport.Check(editedPreview.Status == SkillApprovalStatus.ReapprovalRequired && editedPreview.ReviewedDigest != editedPreview.CurrentDigest && editedPreview.ReviewedPermissions.SequenceEqual(editedPreview.CurrentPermissions), "review preview explains content reapproval with reviewed and current digests");
        var changedPermissions = approval with { AllowedPermissions = ["project.write"] };
        TestSupport.Check(!SkillApprovalPolicy.CanEnable(changedPermissions, validation, "https://github.com/example/review-skill@abc123"), "changed approval permissions cannot bypass validation");
        TestSupport.Check(SkillApprovalStatusProjector.Project(changedPermissions, validation).Status == SkillApprovalStatus.ReapprovalRequired, "changed permissions expose reapproval-required status");
        var permissionPreview = SkillReviewPreviewBuilder.Build(changedPermissions, validation);
        TestSupport.Check(permissionPreview.Status == SkillApprovalStatus.ReapprovalRequired && permissionPreview.Policy is { State: "reapproval-required", CanEnable: false, RequiresReapproval: true, ReadOnly: true } && permissionPreview.StatusView.Message.Contains("review", StringComparison.OrdinalIgnoreCase) && permissionPreview.EffectivePolicy.Contains("Reapproval required", StringComparison.Ordinal) && permissionPreview.PolicyDifferences.All(difference => difference.ReadOnly) && permissionPreview.PolicyDifferences.Any(difference => difference.Kind == "permission-added" && difference.CurrentValue == "project.read") && permissionPreview.PolicyDifferences.Any(difference => difference.Kind == "permission-removed" && difference.ReviewedValue == "project.write") && !permissionPreview.ReviewedPermissions.SequenceEqual(permissionPreview.CurrentPermissions) && permissionPreview.Capabilities.Any(capability => capability.Permission == "project.read" && capability.State == "added" && capability.ReadOnly) && permissionPreview.Capabilities.Any(capability => capability.Permission == "project.write" && capability.State == "removed" && capability.ReadOnly), "review preview exposes permission reapproval difference");
        TestSupport.Check(permissionPreview.Summary is { ReviewedCount: 1, CurrentCount: 1, AddedCount: 1, RemovedCount: 1, AnyCapabilityEffective: false, ReadOnly: true }, "policy summary exposes bounded non-effective capability counts");
        var changedPacket = SkillReviewPacketBuilder.Build(permissionPreview, validation);
        var changedInspector = SkillReviewPacketBuilder.ToInspectorView(changedPacket);
        TestSupport.Check(changedInspector.CapabilitySummary is { RequestedCount: 1, EffectiveCount: 0, BlockedCount: 1, ReadOnly: true }, "inspector distinguishes requested from blocked capabilities after permission drift");
        var approvedPacket = SkillReviewPacketBuilder.Build(approvedPreview, validation);
        var approvedInspector = SkillReviewPacketBuilder.ToInspectorView(approvedPacket);
        TestSupport.Check(approvedInspector.CapabilitySummary is { RequestedCount: 1, EffectiveCount: 1, BlockedCount: 0, ReadOnly: true }, "inspector reports approved capability as effective without adding an activation path");
        var denied = approval with { Decision = "denied" };
        TestSupport.Check(!SkillApprovalPolicy.CanEnable(denied, validation, "https://github.com/example/review-skill@abc123"), "denied skill cannot enable");
        TestSupport.Check(SkillApprovalStatusProjector.Project(denied, validation).Status == SkillApprovalStatus.Denied, "denied skill exposes denied status");
        var deniedPreview = SkillReviewPreviewBuilder.Build(denied, validation);
        var deniedPacket = SkillReviewPacketBuilder.Load(JsonSerializer.Serialize(SkillReviewPacketBuilder.Build(deniedPreview, validation)));
        var deniedInspector = SkillReviewPacketBuilder.ToInspectorView(deniedPacket);
        TestSupport.Check(deniedInspector.Status == SkillApprovalStatus.Denied && deniedInspector.CapabilitySummary is { RequestedCount: 1, EffectiveCount: 0, BlockedCount: 1, ReadOnly: true }, "serialized denied review remains fully blocked in the inspector");
        var statusBefore = SkillApprovalStatusProjector.Project(approval, validation);
        var statusAfter = SkillApprovalStatusProjector.Project(approval, validation);
        TestSupport.Check(statusBefore == statusAfter && statusAfter.Status == SkillApprovalStatus.Approved, "read-only status projection is deterministic and does not mutate approval state");
        var beforePreview = SkillReviewPreviewBuilder.Build(approval, validation);
        var afterPreview = SkillReviewPreviewBuilder.Build(approval, validation);
        TestSupport.Check(beforePreview.Status == afterPreview.Status && beforePreview.Capabilities.SequenceEqual(afterPreview.Capabilities) && beforePreview.ReadOnly && afterPreview.ReadOnly && SkillApprovalPolicy.CanEnable(approval, validation, "https://github.com/example/review-skill@abc123"), "viewing review preview is side-effect free and does not authorize execution");
        var invalidSource = Path.Combine(root, "invalid-draft");
        Directory.CreateDirectory(invalidSource);
        File.WriteAllText(Path.Combine(invalidSource, "skill.json"), JsonSerializer.Serialize(new { id = "repair-skill", name = "Repair skill", version = "1.0.0", publisher = "Test publisher", requiredPermissions = new[] { "process.execute" } }));
        var invalidValidation = SkillDraftValidator.Validate(invalidSource, "https://github.com/example/repair-skill@abc123");
        TestSupport.Check(!invalidValidation.IsValid && invalidValidation.Errors.Any(error => error.Contains("SKILL.md", StringComparison.OrdinalIgnoreCase) || error.Contains("permission", StringComparison.OrdinalIgnoreCase)), "invalid draft returns a deterministic repair message");
        var invalidPreview = SkillReviewPreviewBuilder.Build(null, invalidValidation);
        TestSupport.Check(invalidPreview.Status == SkillApprovalStatus.Pending && invalidPreview.RepairGuidance?.Contains("SKILL.md", StringComparison.OrdinalIgnoreCase) == true && !SkillApprovalPolicy.CanEnable(approval, invalidValidation, "https://github.com/example/review-skill@abc123"), "invalid draft preview exposes bounded repair guidance and cannot confer approval");
        var floatingValidation = SkillDraftValidator.Validate(source, "https://github.com/example/review-skill@main");
        TestSupport.Check(!floatingValidation.IsValid && floatingValidation.SourceRef is null && floatingValidation.Errors.Count > 0, "floating source refs are rejected without reviewable provenance");
        File.WriteAllText(Path.Combine(invalidSource, "SKILL.md"), "# Repaired\n\nRead-only fixture instructions.");
        File.WriteAllText(Path.Combine(invalidSource, "skill.json"), JsonSerializer.Serialize(new { id = "repair-skill", name = "Repair skill", version = "1.0.0", publisher = "Test publisher", requiredPermissions = new[] { "project.read" } }));
        var repairedValidation = SkillDraftValidator.Validate(invalidSource, "https://github.com/example/repair-skill@abc123");
        TestSupport.Check(repairedValidation.IsValid && SkillReviewPreviewBuilder.Build(null, repairedValidation).Status == SkillApprovalStatus.Pending, "corrected draft validates and returns to pending review");
        var malformedPreview = SkillReviewPreviewBuilder.Build(approval, new SkillDraftValidationResult(false, null, ["Malformed manifest."]));
        TestSupport.Check(malformedPreview.Status == SkillApprovalStatus.Pending && malformedPreview.RepairGuidance == "Malformed manifest." && !SkillApprovalPolicy.CanEnable(approval, new SkillDraftValidationResult(false, null, ["Malformed manifest."]), "https://github.com/example/review-skill@abc123"), "malformed validation exposes repair guidance and cannot remain approved");
        var oversizedGuidance = SkillReviewPreviewBuilder.Build(null, new SkillDraftValidationResult(false, null, [new string('x', SkillReviewPreviewBuilder.MaxRepairGuidanceCharacters + 200)]));
        TestSupport.Check(oversizedGuidance.RepairGuidance?.Length == SkillReviewPreviewBuilder.MaxRepairGuidanceCharacters && oversizedGuidance.RepairGuidance.EndsWith('…'), "repair guidance is bounded with an explicit truncation marker");
        var boundedDifferences = SkillReviewPreviewBuilder.Build(approval with { AllowedPermissions = Enumerable.Range(0, 100).Select(index => $"reviewed.{index}").ToArray() }, validation);
        TestSupport.Check(boundedDifferences.PolicyDifferences.Count <= SkillReviewPreviewBuilder.MaxPolicyDifferences && boundedDifferences.PolicyDifferences.All(difference => difference.ReadOnly), "policy differences remain bounded and read-only");
        var oversizedPolicyValue = SkillReviewPreviewBuilder.Build(approval with { SourceRef = new string('s', SkillReviewPreviewBuilder.MaxPolicyValueCharacters + 50) }, validation);
        TestSupport.Check(oversizedPolicyValue.PolicyDifferences.All(difference => difference.ReviewedValue is null || difference.ReviewedValue.Length <= SkillReviewPreviewBuilder.MaxPolicyValueCharacters) && oversizedPolicyValue.PolicyDifferences.All(difference => difference.CurrentValue is null || difference.CurrentValue.Length <= SkillReviewPreviewBuilder.MaxPolicyValueCharacters), "policy difference values remain bounded");
        var boundedDifferencesAgain = SkillReviewPreviewBuilder.Build(approval with { AllowedPermissions = Enumerable.Range(0, 100).Select(index => $"reviewed.{index}").ToArray() }, validation);
        TestSupport.Check(boundedDifferences.PolicyDifferences.SequenceEqual(boundedDifferencesAgain.PolicyDifferences), "policy differences have deterministic ordering");
        var mismatched = approval with { PackageSha256 = new string('a', 64) };
        var mismatchedPreview = SkillReviewPreviewBuilder.Build(mismatched, validation);
        TestSupport.Check(mismatchedPreview.Status == SkillApprovalStatus.ReapprovalRequired && !SkillApprovalPolicy.CanEnable(mismatched, validation, "https://github.com/example/review-skill@abc123"), "mismatched digest requires reapproval");
        TestSupport.Check(!File.Exists(Path.Combine(root, "sentinel-executed")), "skill validation does not execute instruction-shaped sentinel");
        File.WriteAllText(Path.Combine(source, "skill.json"), JsonSerializer.Serialize(new { id = "review-skill", name = "Review skill", version = "1.0.0", publisher = "Test publisher", requiredPermissions = new[] { "project.read" } }));
        File.WriteAllText(Path.Combine(source, "SKILL.md"), "# Review\n\nRead-only instructions.");
        var preview = installer.Preview(source);
        TestSupport.Check(!preview.IsUpdate && preview.PackageSha256.Length == 64 && preview.RequiredPermissions.Contains("project.read"), "skill preview reports digest and permissions before install");
        var installed = installer.Install(source, "https://github.com/example/review-skill@abc123", expectedPackageSha256: null);
        TestSupport.Check(installed.SourceRef.Contains("@abc123", StringComparison.Ordinal), "skill installation records pinned provenance");
        var installedAtUtc = installed.InstalledAtUtc;
        TestSupport.Check(installedAtUtc.HasValue && installed.UpdatedAtUtc.HasValue && installed.SizeBytes > 0, "skill inventory exposes install/update dates and local package size");
        TestSupport.Check(!installed.Enabled, "new skill packages require explicit enablement");
        installed = installer.SetEnabled(installed.Id, true);
        TestSupport.Check(installed.Enabled, "skill enablement is explicit and durable");
        TestSupport.Check(installer.ListInstalled().Single().PackageSha256.Length == 64, "skill installation records a package digest");
        File.WriteAllText(Path.Combine(source, "SKILL.md"), "# Review v2\n\nUpdated read-only instructions.");
        preview = installer.Preview(source);
        TestSupport.Check(preview.IsUpdate && preview.ExistingVersion == "1.0.0", "skill preview identifies an update before activation");
        installer.Install(source, "https://github.com/example/review-skill@def456");
        TestSupport.Check(installer.ListInstalled().Single().Version == "1.0.0", "skill update atomically activates the replacement");
        TestSupport.Check(installer.ListInstalled().Single().InstalledAtUtc == installedAtUtc, "skill update preserves its original installation date");
        var rolledBack = installer.Rollback("review-skill");
        TestSupport.Check(rolledBack.SourceRef.Contains("@abc123", StringComparison.Ordinal) && rolledBack.Enabled, "skill rollback restores the previous pinned package and grant");
        File.WriteAllText(Path.Combine(source, "run.ps1"), "Write-Output unsafe");
        try { installer.Install(source, "https://github.com/example/review-skill@bad123"); throw new Exception("Expected executable skill content to be rejected."); }
        catch (InvalidDataException) { TestSupport.Check(true, "skill installer rejects executable package content"); }
        try { installer.Install(source, "https://github.com/example/review-skill@main"); throw new Exception("Expected floating skill ref to be rejected."); }
        catch (ArgumentException) { TestSupport.Check(true, "skill installer rejects floating GitHub refs"); }
        TestSupport.Check(installer.Remove("review-skill") && installer.ListInstalled().Count == 0, "skill removal deletes the active package and rollback copies");
        try { installer.Remove("review-skill"); throw new Exception("Expected removal of a missing skill to be rejected."); }
        catch (InvalidOperationException) { TestSupport.Check(true, "skill removal reports missing packages without touching other items"); }
    }
}
