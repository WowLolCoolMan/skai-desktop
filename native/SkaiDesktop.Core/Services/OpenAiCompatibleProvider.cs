// HTTP client for OpenAI-compatible chat servers: streams /chat/completions (SSE)
// and lists /models. Also shapes image attachments for vision models.
// Depends on: AppSettings, ChatMessage, ChatAttachmentPolicy, BoundedHttpContent.
// Used by: Agent Host chat, connection checks, prompt rewriting, and model benchmarks.

using System.Net;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;
using SkaiDesktop.Core.Infrastructure;
using SkaiDesktop.Core.Models;

namespace SkaiDesktop.Core.Services;

/// <summary>Transport for local and compatible chat-completions servers.</summary>
public sealed class OpenAiCompatibleProvider(HttpClient? httpClient = null, bool includeChatErrorDetails = true)
{
    private const int MaxMessages = 500;
    private const int MaxMessageCharacters = 1_000_000;
    private const int MaxStreamedResponseCharacters = 1_000_000;
    private const int ContextCompactionBytes = 8_000_000;
    private const int MaxRequestBytes = 32_000_000;
    private const int MaxPlanningCharacters = 32_000_000;

    // The planner budgets characters but the limit is UTF-8 bytes; multi-byte text (accented, Cyrillic,
    // CJK) needs up to 4 bytes per character. Plan, measure the serialized request, and shrink the
    // character budget by the measured ratio until it fits. ASCII histories fit on the first pass.
    private static (IReadOnlyList<ChatMessage> Messages, string Json) CompactToRequestLimit(IReadOnlyList<ChatMessage> messages, Func<IReadOnlyList<ChatMessage>, string> serialize)
    {
        var budget = ContextCompactionBytes - 1_000_000;
        for (var attempt = 0; attempt < 6 && budget > 0; attempt++)
        {
            var planned = ConversationContextPlanner.Plan(messages, budget).Messages;
            var json = serialize(planned);
            var bytes = Encoding.UTF8.GetByteCount(json);
            if (bytes <= MaxRequestBytes) return (planned, json);
            budget = (int)(budget * ((double)MaxRequestBytes / bytes) * 0.9);
        }
        throw new InvalidOperationException("The model request exceeds the 32 MB payload limit after bounded context compaction.");
    }
    private const int MaxModelCharacters = 512;
    private static readonly HttpClient SharedHttp = new() { Timeout = Timeout.InfiniteTimeSpan };
    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web);
    private readonly HttpClient _http = httpClient ?? SharedHttp;

    /// <summary>Completes one native Ollama tool-calling turn and returns parsed tool calls.</summary>
    public async Task<OllamaToolChatResponse> CompleteOllamaToolChatAsync(
        AppSettings settings,
        IReadOnlyList<OllamaToolChatMessage> messages,
        IReadOnlyList<object> tools,
        CancellationToken cancellationToken,
        int maxTokens = 2048,
        string? apiKey = null)
    {
        ArgumentNullException.ThrowIfNull(settings);
        ArgumentNullException.ThrowIfNull(messages);
        ArgumentNullException.ThrowIfNull(tools);
        RetiredModelSelection.RequireSupported(settings.ModelProvider, settings.Model);
        if (!settings.ModelProvider.Equals("Ollama", StringComparison.OrdinalIgnoreCase))
            throw new InvalidOperationException("Native tool calling requires the Ollama provider.");
        if (!LocalEndpoint.IsLocal(settings.Endpoint))
            throw new InvalidOperationException("Native Ollama tool calling is limited to a local endpoint.");
        if (messages.Count is < 1 or > MaxMessages || tools.Count is < 1 or > 32)
            throw new InvalidOperationException("The Ollama tool request exceeds its bounded message or tool limit.");

        var nativeOptions = new Dictionary<string, object?>
        {
            ["num_predict"] = Math.Clamp(maxTokens, 1, 8192),
            ["temperature"] = settings.Temperature,
        };
        if (settings.OllamaContextWindowTokens > 0) nativeOptions["num_ctx"] = settings.OllamaContextWindowTokens;
        var payload = new Dictionary<string, object?>
        {
            ["model"] = settings.Model,
            ["messages"] = messages.Select(message => BuildOllamaToolMessage(message)).ToArray(),
            ["tools"] = tools,
            ["stream"] = false,
            ["options"] = nativeOptions,
        };
        if (IsQwenThinkingModel(settings.Model)) payload["think"] = false;
        var requestJson = JsonSerializer.Serialize(payload, JsonOptions);
        if (Encoding.UTF8.GetByteCount(requestJson) > MaxRequestBytes)
            throw new InvalidOperationException("The local tool request exceeds the 32 MB payload limit.");

        using var timeout = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);
        timeout.CancelAfter(TimeSpan.FromMinutes(5));
        var endpoint = new Uri(settings.Endpoint.TrimEnd('/') + "/");
        var chatUri = new UriBuilder(endpoint) { Path = "/api/chat", Query = "", Fragment = "" }.Uri;
        using var request = new HttpRequestMessage(HttpMethod.Post, chatUri)
        {
            Content = new StringContent(requestJson, Encoding.UTF8, "application/json"),
        };
        AddApiKey(request, apiKey);
        using var response = await _http.SendAsync(request, HttpCompletionOption.ResponseHeadersRead, timeout.Token).ConfigureAwait(false);
        if (!response.IsSuccessStatusCode)
        {
            var body = await BoundedHttpContent.ReadTextAsync(response.Content, timeout.Token, "Ollama tool error", BoundedHttpContent.MaxTextBytes).ConfigureAwait(false);
            throw new HttpRequestException($"Ollama returned {(int)response.StatusCode} {response.ReasonPhrase}. {body}", null, response.StatusCode);
        }
        using var document = await BoundedHttpContent.ReadJsonAsync(response.Content, timeout.Token, "Ollama tool response");
        if (!document.RootElement.TryGetProperty("message", out var messageElement))
            throw new InvalidDataException("Ollama returned a response without a message.");
        var content = messageElement.TryGetProperty("content", out var contentElement) && contentElement.ValueKind == JsonValueKind.String
            ? contentElement.GetString() ?? string.Empty
            : string.Empty;
        var toolCalls = new List<OllamaToolFunctionCall>();
        if (messageElement.TryGetProperty("tool_calls", out var callsElement) && callsElement.ValueKind == JsonValueKind.Array)
        {
            foreach (var call in callsElement.EnumerateArray().Take(32))
            {
                if (!call.TryGetProperty("function", out var function)
                    || !function.TryGetProperty("name", out var nameElement)
                    || nameElement.ValueKind != JsonValueKind.String
                    || !function.TryGetProperty("arguments", out var arguments))
                    throw new InvalidDataException("Ollama returned a tool call with an invalid function payload.");
                var argumentsJson = arguments.ValueKind == JsonValueKind.String
                    ? arguments.GetString() ?? "{}"
                    : arguments.GetRawText();
                using var argumentDocument = JsonDocument.Parse(argumentsJson);
                if (argumentDocument.RootElement.ValueKind != JsonValueKind.Object)
                    throw new InvalidDataException("Ollama returned tool arguments that were not a JSON object.");
                var id = call.TryGetProperty("id", out var idElement) && idElement.ValueKind == JsonValueKind.String ? idElement.GetString() : null;
                toolCalls.Add(new OllamaToolFunctionCall(nameElement.GetString()!, argumentsJson, id));
            }
        }
        return new OllamaToolChatResponse(content, toolCalls);
    }

    public static bool IsNativeToolCallFormatFailure(HttpRequestException error) =>
        error.StatusCode == HttpStatusCode.InternalServerError
        && error.Message.Contains("invalid tool call arguments", StringComparison.OrdinalIgnoreCase);

    private static object BuildOllamaToolMessage(OllamaToolChatMessage message)
    {
        var result = new Dictionary<string, object?>
        {
            ["role"] = message.Role,
            ["content"] = message.Content,
        };
        if (!string.IsNullOrWhiteSpace(message.Name)) result["name"] = message.Name;
        if (!string.IsNullOrWhiteSpace(message.ToolCallId)) result["tool_call_id"] = message.ToolCallId;
        if (message.ToolCalls is { Count: > 0 } calls)
        {
            result["tool_calls"] = calls.Select(call =>
            {
                using var arguments = JsonDocument.Parse(call.ArgumentsJson);
                return new
                {
                    type = "function",
                    id = call.Id,
                    function = new { name = call.Name, arguments = arguments.RootElement.Clone() },
                };
            }).ToArray();
        }
        return result;
    }

    public async Task StreamChatAsync(
        AppSettings settings,
        IReadOnlyList<ChatMessage> messages,
        Action<string> onText,
        CancellationToken cancellationToken,
        int? maxTokens = null,
        string? apiKey = null,
        Action<string>? onPublicSummary = null,
        Action<string>? onStatus = null,
        bool requireReportedModel = false)
    {
        ValidateRequest(settings, messages);
        var modelMessages = ChatAttachmentPrompt.PrepareMessagesForModel(messages);
        ValidateRequest(settings, modelMessages);
        if (settings.ModelProvider.Equals("Ollama", StringComparison.OrdinalIgnoreCase) && settings.OllamaContextWindowTokens > 0)
        {
            await StreamOllamaNativeChatAsync(settings, modelMessages, onText, cancellationToken, maxTokens, apiKey, onPublicSummary, onStatus, requireReportedModel).ConfigureAwait(false);
            return;
        }
        using var timeout = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);
        timeout.CancelAfter(TimeSpan.FromMinutes(5));
        var requestMessages = modelMessages;
        var requestJson = SerializeRequest(settings, requestMessages, maxTokens);
        if (Encoding.UTF8.GetByteCount(requestJson) > ContextCompactionBytes)
            (requestMessages, requestJson) = CompactToRequestLimit(modelMessages, compacted => SerializeRequest(settings, compacted, maxTokens));
        using var request = new HttpRequestMessage(HttpMethod.Post, BuildChatUri(settings.Endpoint))
        {
            Content = new StringContent(requestJson, Encoding.UTF8, "application/json")
        };
        AddApiKey(request, apiKey);
        using var response = await _http.SendAsync(request, HttpCompletionOption.ResponseHeadersRead, timeout.Token);
        if (!response.IsSuccessStatusCode)
        {
            if (!includeChatErrorDetails) throw RedactedChatHttpError(response);
            var body = await BoundedHttpContent.ReadTextAsync(response.Content, timeout.Token, "Model server error", BoundedHttpContent.MaxTextBytes);
            throw new HttpRequestException(
                $"The model server returned {(int)response.StatusCode} {response.ReasonPhrase}. {body}",
                null,
                response.StatusCode);
        }

        onStatus?.Invoke("Connected to the local model endpoint");

        await using var stream = await response.Content.ReadAsStreamAsync(timeout.Token);
        using var reader = new StreamReader(stream);
        var lineReader = BoundedHttpContent.CreateLineReader(reader);
        var receivedContent = false;
        var receivedCharacters = 0;
        var verifiedModel = false;
        while (await lineReader.ReadLineAsync(timeout.Token) is { } line)
        {
            timeout.Token.ThrowIfCancellationRequested();
            if (!line.StartsWith("data:", StringComparison.Ordinal)) continue;
            var data = line[5..].Trim();
            if (data is "[DONE]" or "") continue;

            using var chunk = JsonDocument.Parse(data);
            if (requireReportedModel) verifiedModel |= CheckReportedModel(chunk.RootElement, settings.Model);
            if (!chunk.RootElement.TryGetProperty("choices", out var choices)
                || choices.ValueKind != JsonValueKind.Array
                || choices.GetArrayLength() == 0
                || !choices[0].TryGetProperty("delta", out var delta)) continue;

            // Only explicitly public summary fields may enter the activity UI.
            // Never surface provider fields named "reasoning", "thinking", or
            // "analysis"; those can contain private chain-of-thought.
            if (TryGetPublicSummary(delta, out var summary)) onPublicSummary?.Invoke(summary);
            if (!delta.TryGetProperty("content", out var content)) continue;

            var text = content.ValueKind switch
            {
                JsonValueKind.String => content.GetString(),
                JsonValueKind.Array => string.Join("", content.EnumerateArray()
                    .Where(part => part.TryGetProperty("text", out _))
                    .Select(part => part.GetProperty("text").GetString())),
                _ => null
            };
            if (string.IsNullOrEmpty(text)) continue;
            if (text.Length > MaxStreamedResponseCharacters - receivedCharacters)
                throw new InvalidDataException($"The model response exceeds the {MaxStreamedResponseCharacters:N0}-character limit.");
            receivedCharacters += text.Length;
            receivedContent = true;
            if (receivedCharacters == text.Length) onStatus?.Invoke("The model is streaming its reply");
            onText(text);
        }
        if (requireReportedModel && !verifiedModel) throw new InvalidDataException("The selected runtime did not identify the model that replied.");
        if (!receivedContent) throw new InvalidOperationException("The model server closed the stream without returning a response.");
    }

    private static bool CheckReportedModel(JsonElement chunk, string selectedModel)
    {
        if (chunk.ValueKind != JsonValueKind.Object || !chunk.TryGetProperty("model", out var reported)) return false;
        if (reported.ValueKind != JsonValueKind.String || !string.Equals(reported.GetString(), selectedModel, StringComparison.Ordinal))
            throw new InvalidDataException("The selected runtime reported a different model or an invalid model ID.");
        return true;
    }

    private static object BuildModelContent(ChatMessage message, bool ollamaImageUrlString)
    {
        var images = message.Attachments?.Where(attachment => attachment.IsImage).ToArray() ?? [];
        if (images.Length == 0) return message.Content;
        long totalImageBytes = 0;
        foreach (var image in images)
        {
            if (!ChatAttachmentPolicy.IsAllowedImageMediaType(image.MediaType) ||
                ChatAttachmentPolicy.GetImageMediaType(image.FileName) != image.MediaType)
                throw new InvalidOperationException("An attached image has an unsupported media type. Add a PNG or JPEG image and try again.");
            byte[] bytes;
            try { bytes = Convert.FromBase64String(image.Content); }
            catch (FormatException error) { throw new InvalidOperationException("An attached image is not valid base64 data. Remove it and attach the image again.", error); }
            if (bytes.Length > ChatAttachmentPolicy.MaxFileBytes)
                throw new InvalidOperationException("An attached image exceeds the 2 MB per-image limit. Remove it and attach a smaller image.");
            if (!ChatAttachmentPolicy.HasValidImageSignature(image.MediaType, bytes))
                throw new InvalidOperationException($"{image.FileName} does not contain valid {image.MediaType} image data. Remove it and attach the image again.");
            totalImageBytes += bytes.Length;
        }
        if (totalImageBytes > ChatAttachmentPolicy.MaxTotalImageBytes)
            throw new InvalidOperationException("Attached images exceed the 6 MB total limit. Remove one or more images and try again.");
        var parts = new List<object>();
        if (!string.IsNullOrWhiteSpace(message.Content)) parts.Add(new { type = "text", text = message.Content });
        parts.AddRange(images.Select(image => ollamaImageUrlString
            ? (object)new { type = "image_url", image_url = $"data:{image.MediaType};base64,{image.Content}" }
            : new { type = "image_url", image_url = new { url = $"data:{image.MediaType};base64,{image.Content}", detail = "auto" } }));
        return parts;
    }

    private static string SerializeRequest(AppSettings settings, IReadOnlyList<ChatMessage> messages, int? maxTokens)
    {
        var requestBody = new Dictionary<string, object?>
        {
            ["model"] = settings.Model,
            ["temperature"] = settings.Temperature,
            ["stream"] = true,
            ["messages"] = messages.Select(message => new
            {
                message.Role,
                content = BuildModelContent(message, UsesOllamaImageUrlString(settings))
            }).ToArray()
        };
        if (maxTokens is > 0) requestBody["max_tokens"] = Math.Clamp(maxTokens.Value, 1, 8192);
        if (IsQwenThinkingModel(settings.Model)) requestBody["think"] = false;
        if (ParseResponseSchema(settings) is { } schema)
            requestBody["response_format"] = new Dictionary<string, object?> { ["type"] = "json_schema", ["json_schema"] = new Dictionary<string, object?> { ["name"] = "structured_reply", ["strict"] = true, ["schema"] = schema } };
        return JsonSerializer.Serialize(requestBody, JsonOptions);
    }

    private async Task StreamOllamaNativeChatAsync(AppSettings settings, IReadOnlyList<ChatMessage> messages, Action<string> onText, CancellationToken cancellationToken, int? maxTokens, string? apiKey, Action<string>? onPublicSummary, Action<string>? onStatus, bool requireReportedModel)
    {
        using var timeout = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);
        timeout.CancelAfter(TimeSpan.FromMinutes(5));
        var requestMessages = messages;
        var requestJson = SerializeOllamaNativeRequest(settings, requestMessages, maxTokens);
        if (Encoding.UTF8.GetByteCount(requestJson) > ContextCompactionBytes)
            (requestMessages, requestJson) = CompactToRequestLimit(messages, compacted => SerializeOllamaNativeRequest(settings, compacted, maxTokens));
        var endpoint = new Uri(settings.Endpoint.TrimEnd('/') + "/");
        var chatUri = new UriBuilder(endpoint) { Path = "/api/chat", Query = "", Fragment = "" }.Uri;
        using var request = new HttpRequestMessage(HttpMethod.Post, chatUri) { Content = new StringContent(requestJson, Encoding.UTF8, "application/json") };
        AddApiKey(request, apiKey);
        using var response = await _http.SendAsync(request, HttpCompletionOption.ResponseHeadersRead, timeout.Token).ConfigureAwait(false);
        if (!response.IsSuccessStatusCode)
        {
            if (!includeChatErrorDetails) throw RedactedChatHttpError(response);
            var body = await BoundedHttpContent.ReadTextAsync(response.Content, timeout.Token, "Ollama error", BoundedHttpContent.MaxTextBytes).ConfigureAwait(false);
            throw new HttpRequestException($"Ollama returned {(int)response.StatusCode} {response.ReasonPhrase}. {body}", null, response.StatusCode);
        }
        onStatus?.Invoke("Connected to the local Ollama model");
        await using var stream = await response.Content.ReadAsStreamAsync(timeout.Token).ConfigureAwait(false);
        using var reader = new StreamReader(stream);
        var lineReader = BoundedHttpContent.CreateLineReader(reader);
        var receivedCharacters = 0;
        var receivedContent = false;
        var verifiedModel = false;
        while (await lineReader.ReadLineAsync(timeout.Token).ConfigureAwait(false) is { } line)
        {
            timeout.Token.ThrowIfCancellationRequested();
            if (string.IsNullOrWhiteSpace(line)) continue;
            using var chunk = JsonDocument.Parse(line);
            if (chunk.RootElement.TryGetProperty("error", out var error) && error.ValueKind == JsonValueKind.String)
                throw new InvalidOperationException(includeChatErrorDetails
                    ? $"Ollama could not run this context window: {error.GetString()}"
                    : "The local model reported a streaming error. Try again or check the local model service.");
            if (requireReportedModel) verifiedModel |= CheckReportedModel(chunk.RootElement, settings.Model);
            if (!chunk.RootElement.TryGetProperty("message", out var message)) continue;
            if (TryGetPublicSummary(message, out var summary)) onPublicSummary?.Invoke(summary);
            // Ollama's "thinking" field can be private chain-of-thought. It is
            // deliberately ignored; only message.content is rendered as reply.
            if (!message.TryGetProperty("content", out var content) || content.ValueKind != JsonValueKind.String) continue;
            var text = content.GetString();
            if (string.IsNullOrEmpty(text)) continue;
            if (text.Length > MaxStreamedResponseCharacters - receivedCharacters)
                throw new InvalidDataException($"The model response exceeds the {MaxStreamedResponseCharacters:N0}-character limit.");
            receivedCharacters += text.Length;
            receivedContent = true;
            if (receivedCharacters == text.Length) onStatus?.Invoke("The model is streaming its reply");
            onText(text);
        }
        if (requireReportedModel && !verifiedModel) throw new InvalidDataException("The selected runtime did not identify the model that replied.");
        if (!receivedContent) throw new InvalidOperationException("Ollama closed the stream without returning a response.");
    }

    private static HttpRequestException RedactedChatHttpError(HttpResponseMessage response) =>
        new($"The local model server returned HTTP {(int)response.StatusCode}. Try again or check the local model service.",
            null, response.StatusCode);

    private static bool TryGetPublicSummary(JsonElement source, out string summary)
    {
        summary = string.Empty;
        foreach (var name in new[] { "reasoning_summary", "reasoning_summary_text" })
        {
            if (!source.TryGetProperty(name, out var value) || value.ValueKind != JsonValueKind.String) continue;
            var candidate = value.GetString();
            if (string.IsNullOrWhiteSpace(candidate)) continue;
            summary = candidate.Length > 2_000 ? candidate[..2_000] : candidate;
            return true;
        }
        return false;
    }

    private static string SerializeOllamaNativeRequest(AppSettings settings, IReadOnlyList<ChatMessage> messages, int? maxTokens)
    {
        var options = new Dictionary<string, object?> { ["temperature"] = settings.Temperature };
        if (settings.OllamaContextWindowTokens > 0) options["num_ctx"] = settings.OllamaContextWindowTokens;
        if (maxTokens is > 0) options["num_predict"] = Math.Clamp(maxTokens.Value, 1, 4096);
        var payload = new Dictionary<string, object?>
        {
            ["model"] = settings.Model,
            ["messages"] = messages.Select(BuildOllamaNativeMessage).ToArray(),
            ["stream"] = true,
            ["options"] = options,
        };
        // Qwen3 and Qwen4 expose internal reasoning on a separate "thinking" channel and
        // enables it by default. Skai streams only message.content, so a short
        // completion budget can be spent entirely on hidden reasoning and look
        // like an empty or failed chat. Keep responses directly usable here;
        // users can still choose a dedicated reasoning model when needed.
        if (IsQwenThinkingModel(settings.Model)) payload["think"] = false;
        // Ollama's structured outputs: constrained decoding makes even small models return valid JSON.
        if (ParseResponseSchema(settings) is { } schema) payload["format"] = schema;
        return JsonSerializer.Serialize(payload, JsonOptions);
    }

    private static JsonElement? ParseResponseSchema(AppSettings settings)
    {
        if (string.IsNullOrWhiteSpace(settings.ResponseJsonSchema)) return null;
        using var document = JsonDocument.Parse(settings.ResponseJsonSchema);
        return document.RootElement.ValueKind == JsonValueKind.Object ? document.RootElement.Clone() : null;
    }

    // Ollama's downloaded Hugging Face IDs put the model family after a publisher
    // path (for example hf.co/vendor/Qwen3.8-27B), so do not only inspect a prefix.
    private static bool IsQwenThinkingModel(string model) =>
        model.Contains("qwen3", StringComparison.OrdinalIgnoreCase)
        || model.Contains("qwen4", StringComparison.OrdinalIgnoreCase);

    private static object BuildOllamaNativeMessage(ChatMessage message)
    {
        var images = message.Attachments?.Where(attachment => attachment.IsImage).ToArray() ?? [];
        if (images.Length == 0) return new { message.Role, message.Content };
        long totalImageBytes = 0;
        foreach (var image in images)
        {
            if (!ChatAttachmentPolicy.IsAllowedImageMediaType(image.MediaType) || ChatAttachmentPolicy.GetImageMediaType(image.FileName) != image.MediaType)
                throw new InvalidOperationException("An attached image has an unsupported media type. Add a PNG or JPEG image and try again.");
            byte[] bytes;
            try { bytes = Convert.FromBase64String(image.Content); }
            catch (FormatException error) { throw new InvalidOperationException("An attached image is not valid base64 data. Remove it and attach it again.", error); }
            if (bytes.Length > ChatAttachmentPolicy.MaxFileBytes || !ChatAttachmentPolicy.HasValidImageSignature(image.MediaType, bytes))
                throw new InvalidOperationException($"{image.FileName} is invalid or exceeds the per-image size limit.");
            totalImageBytes += bytes.Length;
        }
        if (totalImageBytes > ChatAttachmentPolicy.MaxTotalImageBytes)
            throw new InvalidOperationException("Attached images exceed the 6 MB total limit. Remove one or more images and try again.");
        return new { message.Role, message.Content, images = images.Select(image => image.Content).ToArray() };
    }

    private static void ValidateRequest(AppSettings settings, IReadOnlyList<ChatMessage> messages)
    {
        ArgumentNullException.ThrowIfNull(settings);
        ArgumentNullException.ThrowIfNull(messages);
        RetiredModelSelection.RequireSupported(settings.ModelProvider, settings.Model);
        ModelCapabilityResolver.ValidateMessageCapabilities(settings, messages);
        if (messages.Count is < 1 or > MaxMessages)
            throw new InvalidOperationException($"A chat request must contain between 1 and {MaxMessages} messages.");
        if (string.IsNullOrWhiteSpace(settings.Model) || settings.Model.Length > MaxModelCharacters || settings.Model.Any(char.IsControl))
            throw new InvalidOperationException("The selected model identifier is invalid.");

        var totalCharacters = 0L;
        foreach (var message in messages)
        {
            if (message is null || string.IsNullOrWhiteSpace(message.Role) || message.Role.Length > 64 || message.Role.Any(char.IsControl))
                throw new InvalidOperationException("A chat message contains an invalid role.");
            if (message.Content is null)
                throw new InvalidOperationException("A chat message must contain text.");
            if (message.Content.Length > MaxMessageCharacters)
                throw new InvalidOperationException("A chat message exceeds the 1 MB content limit.");
            totalCharacters += message.Role.Length + message.Content.Length;
            if (message.Attachments is { Count: > ChatAttachmentPolicy.MaxFiles })
                throw new InvalidOperationException($"A chat message can contain at most {ChatAttachmentPolicy.MaxFiles} attachments.");
            foreach (var attachment in message.Attachments ?? [])
            {
                var maxAttachmentCharacters = attachment?.IsImage == true
                    ? ((ChatAttachmentPolicy.MaxFileBytes + 2) / 3) * 4 + 4
                    : ChatAttachmentPolicy.MaxCharactersPerFile;
                if (attachment is null || attachment.Content is null || attachment.Content.Length > maxAttachmentCharacters)
                    throw new InvalidOperationException("A chat attachment exceeds its supported content limit.");
                totalCharacters += attachment.Content.Length;
            }
            if (totalCharacters > MaxPlanningCharacters)
                throw new InvalidOperationException("The model request exceeds the bounded planning limit.");
        }
    }

    private static bool UsesOllamaImageUrlString(AppSettings settings)
    {
        if (settings.VisionApiFormat.Equals("ollama", StringComparison.OrdinalIgnoreCase)) return true;
        if (settings.VisionApiFormat.Equals("openai", StringComparison.OrdinalIgnoreCase)) return false;
        return Uri.TryCreate(settings.Endpoint.Trim().TrimEnd('/'), UriKind.Absolute, out var endpoint) &&
            endpoint.IsLoopback && endpoint.Port == 11434;
    }

    public async Task<IReadOnlyList<string>> DiscoverModelsAsync(string endpoint, CancellationToken cancellationToken = default, string? apiKey = null)
    {
        var profiles = await DiscoverModelProfilesAsync(endpoint, cancellationToken, apiKey);
        return profiles.Select(profile => profile.Model).ToArray();
    }

    public async Task<IReadOnlyList<ProviderModelDescriptor>> DiscoverModelProfilesAsync(string endpoint, CancellationToken cancellationToken = default, string? apiKey = null)
    {
        var modelsUri = BuildModelsUri(endpoint);
        using var timeout = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);
        timeout.CancelAfter(TimeSpan.FromSeconds(15));
        using var request = new HttpRequestMessage(HttpMethod.Get, modelsUri);
        AddApiKey(request, apiKey);
        using var response = await _http.SendAsync(request, timeout.Token);
        response.EnsureSuccessStatusCode();
        using var json = await BoundedHttpContent.ReadJsonAsync(response.Content, timeout.Token, "Model server model list");
        if (!json.RootElement.TryGetProperty("data", out var data) || data.ValueKind != JsonValueKind.Array)
            throw new InvalidOperationException("The provider response did not include a model list.");
        var models = data.EnumerateArray()
            .Select(ParseModelDescriptor)
            .Where(profile => profile is not null)
            .Cast<ProviderModelDescriptor>()
            .DistinctBy(profile => profile.Model, StringComparer.Ordinal)
            .ToArray();
        if (models.Length == 0) throw new InvalidOperationException("The provider returned no models.");
        return models;
    }

    private static ProviderModelDescriptor? ParseModelDescriptor(JsonElement item)
    {
        if (!item.TryGetProperty("id", out var idElement) || idElement.ValueKind != JsonValueKind.String) return null;
        var model = idElement.GetString();
        if (string.IsNullOrWhiteSpace(model) || model.Length > MaxModelCharacters || model.Any(char.IsControl)) return null;
        var capabilities = new List<string>();
        foreach (var propertyName in new[] { "capabilities", "modalities" })
        {
            if (!item.TryGetProperty(propertyName, out var values) || values.ValueKind != JsonValueKind.Array) continue;
            foreach (var value in values.EnumerateArray().Take(16))
            {
                if (value.ValueKind != JsonValueKind.String) continue;
                var capability = value.GetString()?.Trim().ToLowerInvariant();
                if (!string.IsNullOrWhiteSpace(capability) && capability.Length <= 64 && !capability.Any(char.IsControl) && !capabilities.Contains(capability, StringComparer.Ordinal))
                    capabilities.Add(capability);
            }
        }
        var vision = item.TryGetProperty("supports_vision", out var supportsVision) && supportsVision.ValueKind is JsonValueKind.True
            ? CapabilitySupport.Supported
            : capabilities.Any(capability => capability is "vision" or "image" or "images" or "image_input")
                ? CapabilitySupport.Supported
                : CapabilitySupport.Unknown;
        return new(model, vision, capabilities);
    }

    /// <summary>Resolve the configured local OpenAI-compatible model-list URI.</summary>
    public static Uri BuildModelsUri(string endpoint)
    {
        var root = BuildBaseUri(endpoint);
        var path = root.AbsolutePath.TrimEnd('/');
        if (!path.EndsWith("/v1", StringComparison.OrdinalIgnoreCase)) path += "/v1";
        return new UriBuilder(root) { Path = path + "/models", Query = "" }.Uri;
    }

    private static Uri BuildChatUri(string endpoint)
    {
        var uri = BuildBaseUri(endpoint);
        var path = uri.AbsolutePath.TrimEnd('/');
        if (!path.EndsWith("/chat/completions", StringComparison.OrdinalIgnoreCase))
        {
            if (!path.EndsWith("/v1", StringComparison.OrdinalIgnoreCase)) path += "/v1";
            path += "/chat/completions";
        }
        return new UriBuilder(uri) { Path = path, Query = "" }.Uri;
    }

    private static Uri BuildBaseUri(string endpoint)
    {
        if (!Uri.TryCreate(endpoint.Trim().TrimEnd('/'), UriKind.Absolute, out var uri)
            || uri.Scheme is not ("http" or "https")
            || !uri.IsLoopback
            || !string.IsNullOrEmpty(uri.UserInfo)
            || !string.IsNullOrEmpty(uri.Fragment))
            throw new InvalidOperationException("Skai Desktop only accepts a local loopback model endpoint without embedded credentials or a URL fragment.");
        return uri;
    }

    private static void AddApiKey(HttpRequestMessage request, string? apiKey)
    {
        if (string.IsNullOrWhiteSpace(apiKey)) return;
        var value = apiKey.Trim();
        if (value.Length > 512 || value.Any(char.IsControl) || value.Contains(' '))
            throw new InvalidOperationException("The provider API key has an invalid format.");
        request.Headers.Authorization = new System.Net.Http.Headers.AuthenticationHeaderValue("Bearer", value);
    }
}

/// <summary>A native Ollama chat message used by bounded local tool-calling turns.</summary>
public sealed record OllamaToolChatMessage(
    string Role,
    string Content,
    IReadOnlyList<OllamaToolFunctionCall>? ToolCalls = null,
    string? Name = null,
    string? ToolCallId = null);

/// <summary>A function call returned by Ollama's native chat API.</summary>
public sealed record OllamaToolFunctionCall(string Name, string ArgumentsJson, string? Id = null);

/// <summary>Text and function calls returned by one Ollama chat turn.</summary>
public sealed record OllamaToolChatResponse(string Content, IReadOnlyList<OllamaToolFunctionCall> ToolCalls);
