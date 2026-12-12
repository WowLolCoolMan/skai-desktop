// Editing an earlier turn and the model-facing message shape
// (ConversationTurnEditor, ChatMessage.ForModel).
// Uses TestSupport (Check, StubHandler, …). Run by Program.cs.

using SkaiDesktop.Core.Infrastructure;
using SkaiDesktop.Core.Models;
using SkaiDesktop.Core.Services;
using System.Buffers.Binary;
using System.Text.Json;
using static TestSupport;

internal static class ChatMessageTests
{
    public static void Run()
    {
        var editedTurn = ConversationTurnEditor.ReplaceUserTurn(
            [new ChatMessage("user", "Original question"), new ChatMessage("assistant", "Old answer"), new ChatMessage("user", "Later question"), new ChatMessage("assistant", "Later answer")],
            0,
            "Revised question",
            [new ChatAttachment("notes.md", "context")]);
        Check(editedTurn.Count == 1 && editedTurn[0].Content == "Revised question", "editing an earlier turn drops only that turn and its later branch");
        Check(editedTurn[0].Attachments is [{ FileName: "notes.md", Content: "context" }], "editing a turn keeps its selected attachment context");
        var laterTurnEdit = ConversationTurnEditor.ReplaceUserTurn(
            [new ChatMessage("user", "First"), new ChatMessage("assistant", "First answer"), new ChatMessage("user", "Second"), new ChatMessage("assistant", "Second answer")],
            2,
            "Revised second");
        Check(laterTurnEdit.Count == 3 && laterTurnEdit[0].Content == "First" && laterTurnEdit[^1].Content == "Revised second", "editing a later turn preserves earlier conversation context");
        try
        {
            ConversationTurnEditor.ReplaceUserTurn([new ChatMessage("assistant", "Not editable")], 0, "replacement");
            throw new Exception("Expected assistant messages to be rejected by the turn editor.");
        }
        catch (ArgumentException)
        {
            Check(true, "turn editor rejects attempts to edit assistant messages");
        }
        var localOnlyMessage = new ChatMessage("assistant", "With references", Sources: [new ChatSource("Docs", "https://example.org", "A snippet")]);
        Check(localOnlyMessage.ForModel(localOnlyMessage.Content).Sources is null, "web source metadata stays out of model requests");
        var pngSignature = new byte[] { 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A };
        var modelImageMessage = new ChatMessage("user", "Describe this", [new ChatAttachment("sample.png", Convert.ToBase64String(pngSignature), "image/png")]).ForModel("Describe this");
        Check(modelImageMessage.Attachments is [{ IsImage: true }], "model messages retain image attachments for vision handling");
        var modelTextMessage = new ChatMessage("user", "Review this", [new ChatAttachment("notes.md", "private note")], [new ChatSource("Docs", "https://example.org", "A snippet")]).ForModel("Review this");
        Check(modelTextMessage.Attachments is [{ IsImage: false }] && modelTextMessage.Sources is null,
            "model messages preserve content attachments for provider prompt construction while stripping web source metadata");
        var fallbackMessage = new ChatMessage("assistant", "Fallback reply", CreatedAtUtc: DateTimeOffset.UtcNow,
            Model: "local/model-a", ModelDisplayName: "AirLLM · local/model-a", ModelProvider: "AirLLM",
            RequestedModel: "local/model-a", RequestedModelProvider: "Ollama", ModelFallback: true);
        var jsonOptions = new System.Text.Json.JsonSerializerOptions(System.Text.Json.JsonSerializerDefaults.Web);
        var persistedFallback = System.Text.Json.JsonSerializer.Deserialize<ChatMessage>(System.Text.Json.JsonSerializer.Serialize(fallbackMessage, jsonOptions), jsonOptions);
        Check(persistedFallback?.ModelProvider == "AirLLM" && persistedFallback.RequestedModelProvider == "Ollama" && persistedFallback.ModelFallback,
            "conversation serialization preserves actual and requested model routes for fallback replies");
        var fallbackForModel = persistedFallback!.ForModel(persistedFallback.Content);
        Check(fallbackForModel.Model is null && fallbackForModel.ModelProvider is null && fallbackForModel.RequestedModelProvider is null,
            "actual and requested route metadata stays out of provider context");
        var attributedReply = new ChatMessage("assistant", "Reply from the original model", Model: "local/old", ModelDisplayName: "Old Local Model", ModelProvider: "Ollama");
        var serializedReply = JsonSerializer.Serialize(attributedReply, new JsonSerializerOptions(JsonSerializerDefaults.Web));
        var restoredReply = JsonSerializer.Deserialize<ChatMessage>(serializedReply, new JsonSerializerOptions(JsonSerializerDefaults.Web));
        Check(restoredReply is { Model: "local/old", ModelDisplayName: "Old Local Model", ModelProvider: "Ollama" },
            "assistant model attribution survives conversation serialization and reload");
        var modelFacingReply = restoredReply!.ForModel(restoredReply.Content);
        Check(modelFacingReply.Model is null && modelFacingReply.ModelDisplayName is null && modelFacingReply.ModelProvider is null,
            "local assistant model attribution is stripped from provider-facing chat messages");

        var objBytes = System.Text.Encoding.ASCII.GetBytes("# bounded fixture\n");
        var objArtifact = new ChatArtifact("download", "chess-pawn.obj", "model/obj", Convert.ToBase64String(objBytes), objBytes.Length, Convert.ToHexStringLower(System.Security.Cryptography.SHA256.HashData(objBytes)));
        ChatArtifactPolicy.Validate([objArtifact]);
        var artifactMessage = new ChatMessage("assistant", "Generated locally", Artifacts: [objArtifact], ArtifactRunId: "artifact-fixture", ArtifactRunStatus: "completed");
        var restoredArtifact = JsonSerializer.Deserialize<ChatMessage>(JsonSerializer.Serialize(artifactMessage, new JsonSerializerOptions(JsonSerializerDefaults.Web)), new JsonSerializerOptions(JsonSerializerDefaults.Web));
        Check(restoredArtifact?.Artifacts is [{ FileName: "chess-pawn.obj" }] && restoredArtifact.ForModel(restoredArtifact.Content).Artifacts is null,
            "download artifacts survive conversation reload but remain outside model context");
        Check(restoredArtifact is { ArtifactRunId: "artifact-fixture", ArtifactRunStatus: "completed" }
            && restoredArtifact.ForModel(restoredArtifact.Content).ArtifactRunId is null,
            "local run identity and lifecycle persist in chat but never enter provider context");
        try
        {
            ChatArtifactPolicy.Validate([objArtifact with { Sha256 = new string('0', 64) }]);
            throw new Exception("Expected a tampered local artifact to be rejected.");
        }
        catch (InvalidDataException) { Check(true, "conversation storage rejects artifact checksum mismatch"); }
        var glbBytes = CreateTriangleGlb();
        var glbArtifact = new ChatArtifact("download", "chess-pawn.glb", "model/gltf-binary", Convert.ToBase64String(glbBytes), glbBytes.Length, Convert.ToHexStringLower(System.Security.Cryptography.SHA256.HashData(glbBytes)));
        ChatArtifactPolicy.Validate([glbArtifact]);
        var restoredGlb = JsonSerializer.Deserialize<ChatMessage>(JsonSerializer.Serialize(new ChatMessage("assistant", "Generated locally", Artifacts: [glbArtifact]), new JsonSerializerOptions(JsonSerializerDefaults.Web)), new JsonSerializerOptions(JsonSerializerDefaults.Web));
        Check(restoredGlb?.Artifacts is [{ FileName: "chess-pawn.glb" }] && restoredGlb.ForModel(restoredGlb.Content).Artifacts is null,
            "binary GLB survives local conversation reload and remains out of model context");
        var brokenGlb = glbBytes.ToArray();
        BinaryPrimitives.WriteUInt32LittleEndian(brokenGlb.AsSpan(8), (uint)(brokenGlb.Length - 4));
        var brokenGlbArtifact = glbArtifact with { ContentBase64 = Convert.ToBase64String(brokenGlb), Sha256 = Convert.ToHexStringLower(System.Security.Cryptography.SHA256.HashData(brokenGlb)) };
        try
        {
            ChatArtifactPolicy.Validate([brokenGlbArtifact]);
            throw new Exception("Expected a structurally invalid GLB to be rejected.");
        }
        catch (InvalidDataException) { Check(true, "conversation storage rejects invalid GLB structure even with a matching hash"); }

        // Fixed model instruction text (moved from the former desktop shell into Core).
        Check(ModelInstructions.CodingAgent.StartsWith("You are the Coding Agent", StringComparison.Ordinal)
            && ModelInstructions.Chat.StartsWith("You are the Chat assistant", StringComparison.Ordinal)
            && ModelInstructions.UntrustedAttachments.Contains("untrusted", StringComparison.Ordinal)
            && ModelInstructions.UntrustedProjectExcerpts.Contains("untrusted project file data", StringComparison.Ordinal)
            && ModelInstructions.DocumentsOnly.Contains("attached documents", StringComparison.Ordinal)
            && ModelInstructions.DocumentsOnly.Contains("outside knowledge", StringComparison.Ordinal),
            "model instructions keep the workspace prompts and untrusted-data warnings");
    }

    private static byte[] CreateTriangleGlb()
    {
        var binary = new byte[44];
        var vertices = new[] { 0f, 0f, 0f, 1f, 0f, 0f, 0f, 1f, 0f };
        for (var index = 0; index < vertices.Length; index++) BinaryPrimitives.WriteSingleLittleEndian(binary.AsSpan(index * 4), vertices[index]);
        BinaryPrimitives.WriteUInt16LittleEndian(binary.AsSpan(36), 0);
        BinaryPrimitives.WriteUInt16LittleEndian(binary.AsSpan(38), 1);
        BinaryPrimitives.WriteUInt16LittleEndian(binary.AsSpan(40), 2);
        var document = JsonSerializer.SerializeToUtf8Bytes(new
        {
            asset = new { version = "2.0" },
            meshes = new[] { new { primitives = new[] { new { attributes = new { POSITION = 0 }, indices = 1 } } } },
            buffers = new[] { new { byteLength = 42 } },
            bufferViews = new[] { new { buffer = 0, byteOffset = 0, byteLength = 36, target = 34962 }, new { buffer = 0, byteOffset = 36, byteLength = 6, target = 34963 } },
            accessors = new object[] { new { bufferView = 0, componentType = 5126, count = 3, type = "VEC3", min = new[] { 0f, 0f, 0f }, max = new[] { 1f, 1f, 0f } }, new { bufferView = 1, componentType = 5123, count = 3, type = "SCALAR" } },
        });
        var jsonLength = (document.Length + 3) & ~3;
        var glb = new byte[12 + 8 + jsonLength + 8 + binary.Length];
        BinaryPrimitives.WriteUInt32LittleEndian(glb.AsSpan(0), 0x46546c67);
        BinaryPrimitives.WriteUInt32LittleEndian(glb.AsSpan(4), 2);
        BinaryPrimitives.WriteUInt32LittleEndian(glb.AsSpan(8), (uint)glb.Length);
        BinaryPrimitives.WriteUInt32LittleEndian(glb.AsSpan(12), (uint)jsonLength);
        BinaryPrimitives.WriteUInt32LittleEndian(glb.AsSpan(16), 0x4e4f534a);
        glb.AsSpan(20, jsonLength).Fill(0x20);
        document.CopyTo(glb.AsSpan(20));
        var binaryOffset = 20 + jsonLength;
        BinaryPrimitives.WriteUInt32LittleEndian(glb.AsSpan(binaryOffset), (uint)binary.Length);
        BinaryPrimitives.WriteUInt32LittleEndian(glb.AsSpan(binaryOffset + 4), 0x004e4942);
        binary.CopyTo(glb.AsSpan(binaryOffset + 8));
        return glb;
    }
}
