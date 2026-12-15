using System.Text.Json;
using SkaiDesktop.Core.Models;
using SkaiDesktop.Core.Services;

internal static class SkillReviewPreviewExport
{
    public static void Run()
    {
        var root = Path.Combine(Path.GetTempPath(), "skai-skill-preview-export-" + Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(root);
        var source = Path.Combine(root, "draft");
        Directory.CreateDirectory(source);
        File.WriteAllText(Path.Combine(source, "skill.json"), JsonSerializer.Serialize(new { id = "preview-skill", name = "Preview skill", version = "1.0.0", publisher = "Fixture", requiredPermissions = new[] { "project.read" } }));
        File.WriteAllText(Path.Combine(source, "SKILL.md"), "# Preview\n\nRead-only fixture.");
        var validation = SkillDraftValidator.Validate(source, "https://github.com/example/preview-skill@abc123");
        var preview = SkillReviewPreviewBuilder.Build(null, validation);
        var export = Path.Combine(root, "preview.json");
        var packet = SkillReviewPacketBuilder.Build(preview, validation);
        File.WriteAllText(export, JsonSerializer.Serialize(packet, new JsonSerializerOptions(JsonSerializerDefaults.Web) { WriteIndented = true }));
        TestSupport.Check(validation.IsValid && preview.Status == SkillApprovalStatus.Pending && preview.StatusView.Status == SkillApprovalStatus.Pending && preview.Policy is { State: "pending", CanEnable: false, RequiresReapproval: true, ReadOnly: true } && preview.Summary is { ReviewedCount: 0, CurrentCount: 1, AddedCount: 1, RemovedCount: 0, AnyCapabilityEffective: false, ReadOnly: true } && preview.EffectivePolicy.Contains("not effective", StringComparison.Ordinal) && preview.SourceRef == "https://github.com/example/preview-skill@abc123" && preview.CurrentDigest?.Length == 64 && preview.CurrentPermissions.SequenceEqual(["project.read"]) && preview.ReadOnly && preview.AddedPermissions.Count == 1 && preview.AddedPermissions[0] == "project.read" && preview.Capabilities.Count == 1 && preview.Capabilities[0] is { Permission: "project.read", State: "added", ReadOnly: true } && preview.PolicyDifferences.All(difference => difference.Kind != "validation"), "native preview export contains pinned provenance, digest, permissions, and read-only capability delta");
        var invalidPreview = SkillReviewPreviewBuilder.Build(null, new SkillDraftValidationResult(false, null, ["The draft must contain a root SKILL.md file.", "The draft requests an unknown permission."]));
        TestSupport.Check(invalidPreview.RepairGuidance == "The draft must contain a root SKILL.md file. The draft requests an unknown permission.", "native preview export preserves bounded repair guidance");
        var exportedPacket = JsonSerializer.Deserialize<SkillReviewPacket>(File.ReadAllText(export), new JsonSerializerOptions(JsonSerializerDefaults.Web));
        TestSupport.Check(exportedPacket is { Schema: "skai.skill-review.v1", FixtureKind: "local-validation", ReadOnly: true } && SkillReviewPacketBuilder.IsValid(exportedPacket) && exportedPacket.PacketSha256.Length == 64 && exportedPacket.DeclaredCapabilities.SequenceEqual(["read-only-review", "local-fixture"]) && exportedPacket.Preview.Policy.ReadOnly && exportedPacket.ValidationErrors.Count == 0, "native review packet is a versioned local fixture artifact");
        var loadedPacket = SkillReviewPacketBuilder.Load(File.ReadAllText(export));
        TestSupport.Check(loadedPacket.PacketSha256 == packet.PacketSha256 && loadedPacket.Preview.SkillId == preview.SkillId, "native review packet loader returns the validated read-only packet");
        var recoveredPacket = SkillReviewPacketBuilder.TryLoad(File.ReadAllText(export));
        TestSupport.Check(recoveredPacket is { Status: SkillReviewPacketLoadStatus.Loaded, Packet: not null, ReadOnly: true } && recoveredPacket.Packet!.PacketSha256 == packet.PacketSha256, "native review packet recovers a persisted valid packet after restart");
        var inspector = SkillReviewPacketBuilder.ToInspectorView(loadedPacket);
        TestSupport.Check(inspector is { SkillId: "preview-skill", Status: SkillApprovalStatus.Pending, PolicyState: "pending", CanEnable: false, RequiresReapproval: true, CurrentCapabilityCount: 1, CapabilitySummary: { RequestedCount: 1, EffectiveCount: 0, BlockedCount: 1, Complete: true, ReadOnly: true }, ReadOnly: true } && inspector.DeclaredCapabilities.SequenceEqual(["read-only-review", "local-fixture"]) && inspector.EffectiveCapabilities is [{ Permission: "project.read", State: "added", ReadOnly: true }], "exported packet preserves the complete requested/effective/blocked capability summary");
        var boundedCapabilities = Enumerable.Range(0, SkillReviewPacketBuilder.MaxInspectorCapabilities).Select(index => $"project.read.{index:D3}").ToArray();
        var boundedPreview = preview with { CurrentPermissions = boundedCapabilities, AddedPermissions = boundedCapabilities, Summary = preview.Summary with { CurrentCount = boundedCapabilities.Length, AddedCount = boundedCapabilities.Length }, Capabilities = boundedCapabilities.Select(permission => new SkillCapabilityView(permission, "added", true)).ToArray() };
        var boundedInspector = SkillReviewPacketBuilder.ToInspectorView(SkillReviewPacketBuilder.Build(boundedPreview, validation));
        TestSupport.Check(boundedInspector.EffectiveCapabilities.Count == SkillReviewPacketBuilder.MaxInspectorCapabilities && boundedInspector.CapabilitySummary.Complete, "inspector capability projection remains complete at its declared limit");
        TestSupport.Check(!SkillReviewPacketBuilder.IsValid(packet with { Preview = preview with { CurrentPermissions = Enumerable.Range(0, SkillReviewPacketBuilder.MaxPermissionEntries + 1).Select(index => $"project.read.{index:D3}").ToArray() } }), "inspector packet rejects capability inventories beyond the declared hard limit");
        TestSupport.Check(!SkillReviewPacketBuilder.IsValid(packet with { Preview = preview with { Capabilities = [new SkillCapabilityView("bad\npermission", "added", true)] } }), "native review packet rejects malformed capability entries");
        TestSupport.Check(!SkillReviewPacketBuilder.IsValid(packet with { Preview = preview with { PolicyDifferences = [new SkillPolicyDifferenceView("unknown-kind", null, "bad\nvalue", true)] } }), "native review packet rejects malformed policy differences");
        TestSupport.Check(!SkillReviewPacketBuilder.IsValid(packet with { Preview = preview with { StatusMessage = new string('x', SkillReviewPacketBuilder.MaxStatusMessageCharacters + 1) } }), "native review packet rejects oversized status messages");
        TestSupport.Check(!SkillReviewPacketBuilder.IsValid(packet with { Preview = preview with { EffectivePolicy = new string('x', SkillReviewPacketBuilder.MaxPolicyValueCharacters + 1) } }), "native review packet rejects oversized effective-policy text");
        TestSupport.Check(!SkillReviewPacketBuilder.IsValid(packet with { Preview = preview with { Policy = new SkillEffectivePolicyView("approved", true, false, true) } }), "native review packet rejects inconsistent status and effective policy");
        TestSupport.Check(!SkillReviewPacketBuilder.IsValid(packet with { Preview = preview with { StatusView = preview.StatusView with { Status = SkillApprovalStatus.Approved } } }), "native review packet rejects mirrored status mismatches");
        TestSupport.Check(!SkillReviewPacketBuilder.IsValid(packet with { Preview = preview with { ReadOnly = false } }), "native review packet rejects a non-read-only preview boundary");
        TestSupport.Check(!SkillReviewPacketBuilder.IsValid(packet with { Preview = preview with { Summary = preview.Summary with { ReadOnly = false } } }), "native review packet rejects a non-read-only nested summary");
        TestSupport.Check(!SkillReviewPacketBuilder.IsValid(packet with { Preview = preview with { Summary = preview.Summary with { DifferenceCount = 7 } } }), "native review packet rejects inconsistent policy-difference counts");
        TestSupport.Check(!SkillReviewPacketBuilder.IsValid(packet with { Preview = preview with { Summary = preview.Summary with { AnyCapabilityEffective = true } } }), "native review packet rejects forged effective-capability summaries");
        TestSupport.Check(!SkillReviewPacketBuilder.IsValid(packet with { Preview = preview with { CurrentDigest = "not-a-digest" } }), "native review packet rejects malformed package digests");
        TestSupport.Check(!SkillReviewPacketBuilder.IsValid(packet with { Preview = preview with { SourceRef = "https://example.com/unpinned" } }), "native review packet rejects unpinned source references");
        TestSupport.Check(!SkillReviewPacketBuilder.IsValid(packet with { Preview = preview with { Summary = preview.Summary with { CurrentCount = 99 } } }), "native review packet rejects inconsistent permission counts");
        TestSupport.Check(!SkillReviewPacketBuilder.IsValid(packet with { Preview = preview with { CurrentPermissions = ["project.read", "project.read"] } }), "native review packet rejects duplicate permission entries");
        TestSupport.Check(!SkillReviewPacketBuilder.IsValid(packet with { Preview = preview with { AddedPermissions = [] } }), "native review packet rejects permission-delta set mismatches");
        TestSupport.Check(!SkillReviewPacketBuilder.IsValid(packet with { Preview = preview with { Capabilities = [new SkillCapabilityView("project.read", "unchanged", true)] } }), "native review packet rejects capability-state mismatches");
        var forgedApproved = preview with { Status = SkillApprovalStatus.Approved, Policy = new SkillEffectivePolicyView("approved", true, false, true), Summary = preview.Summary with { AnyCapabilityEffective = true }, Capabilities = [new SkillCapabilityView("project.read", "added", true)] };
        TestSupport.Check(!SkillReviewPacketBuilder.IsValid(packet with { Preview = forgedApproved }), "native review packet rejects approved summaries whose capabilities are not unchanged");
        if (exportedPacket is not null) TestSupport.Check(exportedPacket.PacketSha256 == packet.PacketSha256 && SkillReviewPacketBuilder.Build(preview, validation).PacketSha256 == packet.PacketSha256, "native review packet fingerprint is deterministic");
        TestSupport.Check(!SkillReviewPacketBuilder.IsValid(packet with { Preview = preview with { EffectivePolicy = "tampered" } }), "native review packet rejects content tampering despite a valid-shaped fingerprint");
        var malformedPacket = packet with { Schema = "skai.skill-review.v0", PacketSha256 = "bad", DeclaredCapabilities = ["run-skill"], ValidationErrors = [new string('x', SkillReviewPacketBuilder.MaxErrorCharacters + 2)] };
        TestSupport.Check(!SkillReviewPacketBuilder.IsValid(malformedPacket), "native review packet rejects unsupported schema and oversized errors");
        try { SkillReviewPacketBuilder.Load("{broken json"); throw new Exception("Expected malformed packet JSON to be rejected."); }
        catch (InvalidDataException error) { TestSupport.Check(error.Message.Contains("not valid JSON", StringComparison.Ordinal), "native review packet loader rejects malformed JSON"); }
        TestSupport.Check(SkillReviewPacketBuilder.TryLoad("{broken json") is { Status: SkillReviewPacketLoadStatus.InvalidJson, Packet: null, ReadOnly: true }, "native review packet exposes bounded malformed-JSON recovery status");
        TestSupport.Check(SkillReviewPacketBuilder.TryLoad("") is { Status: SkillReviewPacketLoadStatus.OversizedOrEmpty, Packet: null, ReadOnly: true } && SkillReviewPacketBuilder.TryLoad(new string('x', 256 * 1024 + 1)).Message.Contains("size limit", StringComparison.OrdinalIgnoreCase), "native review packet distinguishes empty or oversized persistence recovery");
        TestSupport.Check(SkillReviewPacketBuilder.TryLoad(JsonSerializer.Serialize(malformedPacket)) is { Status: SkillReviewPacketLoadStatus.InvalidPacket, Packet: null, ReadOnly: true }, "native review packet exposes bounded integrity recovery status");
        var missingNestedPacket = "{\"schema\":\"skai.skill-review.v1\",\"fixtureKind\":\"local-validation\",\"preview\":null,\"validationErrors\":[],\"declaredCapabilities\":[\"read-only-review\",\"local-fixture\"],\"packetSha256\":\"" + new string('0', 64) + "\",\"readOnly\":true}";
        TestSupport.Check(SkillReviewPacketBuilder.TryLoad(missingNestedPacket) is { Status: SkillReviewPacketLoadStatus.InvalidPacket, Packet: null, ReadOnly: true }, "native review packet rejects missing nested preview data without leaking an exception");
        File.WriteAllText(export, JsonSerializer.Serialize(packet with { PacketSha256 = new string('0', 64) }));
        var damagedPersistedPacket = SkillReviewPacketBuilder.TryLoad(File.ReadAllText(export));
        TestSupport.Check(damagedPersistedPacket is { Status: SkillReviewPacketLoadStatus.InvalidPacket, Packet: null, ReadOnly: true } && damagedPersistedPacket.Message.Contains("integrity", StringComparison.OrdinalIgnoreCase), "native review packet requires reinspection after persisted fingerprint damage");
        TestSupport.Check(!File.Exists(Path.Combine(root, "runner-started")), "native preview export does not start a runner");
    }
}

