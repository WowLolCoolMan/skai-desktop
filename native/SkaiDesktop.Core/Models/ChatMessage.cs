// One chat message (role, text, attachments, web sources).
// Depends on: ChatAttachment, ChatSource.
// Used by: ChatSession, OpenAiCompatibleProvider (request body), ConversationArchive, and the Electron chat surface.

using System.Text.Json.Serialization;

namespace SkaiDesktop.Core.Models;

public sealed record ChatMessage(
    string Role,
    string Content,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] List<ChatAttachment>? Attachments = null,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] List<ChatSource>? Sources = null,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] DateTimeOffset? CreatedAtUtc = null,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] string? Model = null,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] string? ModelDisplayName = null,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] string? ModelProvider = null,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] List<ChatArtifact>? Artifacts = null,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] string? ArtifactRunId = null,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] string? ArtifactRunStatus = null,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] string? RequestedModel = null,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] string? RequestedModelProvider = null,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingDefault)] bool ModelFallback = false)
{
    /// <summary>Creates the provider payload version without local-only UI metadata.</summary>
    public ChatMessage ForModel(string content) => new(Role, content, Attachments?.ToList());
}

public sealed record ChatArtifact(
    string Kind,
    string FileName,
    string MediaType,
    string ContentBase64,
    long SizeBytes,
    string Sha256);
