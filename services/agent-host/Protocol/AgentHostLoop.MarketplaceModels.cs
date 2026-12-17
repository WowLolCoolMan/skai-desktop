using System.Globalization;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using SkaiDesktop.Core.Infrastructure;
using SkaiDesktop.Core.Models;
using SkaiDesktop.Core.Services;

namespace SkaiDesktop.AgentHost.Protocol;

public static partial class AgentHostLoop
{
    private static async Task<AgentResponse> SearchMarketplaceModelsAsync(AgentRequest request)
    {
        var query = OptionalString(request, "query") ?? string.Empty;
        var uncensored = request.Params?.TryGetProperty("uncensored", out var uncensoredValue) == true && uncensoredValue.ValueKind == JsonValueKind.True;
        var providerFilter = (OptionalString(request, "provider") ?? "All providers").Trim();
        // Provider filters come from persisted UI state and external clients, so
        // treat their spelling as case-insensitive while keeping one canonical
        // value for the routing checks below. This is especially important for
        // the optional AirLLM entry, which must remain hidden when unavailable
        // regardless of how a stale client spells the provider id.
        if (string.Equals(providerFilter, "All providers", StringComparison.OrdinalIgnoreCase)) providerFilter = "All providers";
        else if (string.Equals(providerFilter, "Hugging Face", StringComparison.OrdinalIgnoreCase)) providerFilter = "Hugging Face";
        else if (string.Equals(providerFilter, "ModelScope", StringComparison.OrdinalIgnoreCase)) providerFilter = "ModelScope";
        else if (string.Equals(providerFilter, "AirLLM", StringComparison.OrdinalIgnoreCase)) providerFilter = "AirLLM";
        else if (string.Equals(providerFilter, "Ollama", StringComparison.OrdinalIgnoreCase)) providerFilter = "Ollama";
        var curatedOnly = OptionalBoolean(request, "curatedOnly");
        if (providerFilter is not ("All providers" or "Hugging Face" or "ModelScope" or "AirLLM" or "Ollama"))
            throw new InvalidOperationException("Choose a supported model source.");
        var includeHuggingFace = !curatedOnly && (providerFilter is "All providers" or "Hugging Face");
        // AirLLM is an optional Marketplace runtime, not a default model source.
        // Do not query or surface its full-weight catalog until the user has
        // installed the isolated runtime (or explicitly requests the provider
        // after installation). This keeps the default catalog focused on the
        // runtimes that are available out of the box.
        var airLlmReady = new AirLlmProvider().GetRuntimeStatus(CreateSettingsStore().Load()).DependenciesAvailable;
        var includeAirLlm = !curatedOnly && airLlmReady && (providerFilter is "All providers" or "AirLLM");
        var includeModelScope = !curatedOnly && (providerFilter is "All providers" or "ModelScope");
        var includeOllama = providerFilter is "All providers" or "Ollama";
        var library = new ModelLibraryService();
        // A stalled provider should not leave the Marketplace spinner running
        // for the full per-provider HTTP timeout. Share one bounded search budget
        // across the parallel catalog requests and return any results that did arrive.
        using var searchTimeout = new CancellationTokenSource(TimeSpan.FromSeconds(15));
        var huggingFaceTask = includeHuggingFace ? library.SearchHuggingFaceAsync(query, uncensored, searchTimeout.Token) : null;
        var airLlmTask = includeAirLlm ? library.SearchHuggingFaceAirLlmAsync(query, uncensored, searchTimeout.Token) : null;
        var modelScopeTask = includeModelScope ? library.SearchModelScopeGgufAsync(query, uncensored, searchTimeout.Token) : null;
        var providers = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
        var models = new List<object>();

        if (huggingFaceTask is not null) try
        {
            var huggingFace = await huggingFaceTask.ConfigureAwait(false);
            models.AddRange(huggingFace.Select(model => new
            {
                id = $"huggingface:{model.Id}",
                repository = model.Id,
                source = "Hugging Face",
                kind = "llm",
                downloads = model.Downloads,
                likes = model.Likes,
                uncensored = model.IsUncensored,
                tags = model.Tags ?? [],
                sizeBytes = model.SizeBytes,
                contextLength = model.ContextLength,
                license = model.License,
                installRoute = "lm-studio",
                installable = true,
            }));
            providers["Hugging Face"] = "ready";
        }
        catch (Exception error) when (error is HttpRequestException or InvalidDataException or OperationCanceledException)
        {
            providers["Hugging Face"] = error.Message;
        }

        if (airLlmTask is not null) try
        {
            var airLlmModels = await airLlmTask.ConfigureAwait(false);
            models.AddRange(airLlmModels.Select(model => new
            {
                id = $"huggingface-airllm:{model.Id}",
                repository = model.Id,
                source = "Hugging Face",
                kind = "llm",
                downloads = model.Downloads,
                likes = model.Likes,
                uncensored = model.IsUncensored,
                tags = model.Tags ?? [],
                sizeBytes = model.SizeBytes,
                contextLength = model.ContextLength,
                license = model.License,
                installRoute = "airllm",
                requiresAirLlm = true,
                installable = false,
            }));
            providers["Hugging Face · AirLLM"] = "ready";
        }
        catch (Exception error) when (error is HttpRequestException or InvalidDataException or OperationCanceledException)
        {
            providers["Hugging Face · AirLLM"] = error.Message;
        }

        if (modelScopeTask is not null) try
        {
            var modelScope = await modelScopeTask.ConfigureAwait(false);
            models.AddRange(modelScope.Select(model => new
            {
                id = $"modelscope:{model.Repository}:{model.Name}",
                repository = model.Repository,
                name = model.Name,
                source = "ModelScope",
                kind = "llm",
                downloads = model.Downloads,
                likes = 0,
                uncensored = model.IsUncensored,
                tags = Array.Empty<string>(),
                sizeBytes = model.SizeBytes,
                installRoute = "ollama-gguf",
                installable = true,
                files = model.Files.Select(file => new { path = file.Path, sizeBytes = file.SizeBytes, sha256 = file.Sha256 }).ToArray(),
            }));
            providers["ModelScope"] = "ready";
        }
        catch (Exception error) when (error is HttpRequestException or InvalidDataException or OperationCanceledException)
        {
            providers["ModelScope"] = error.Message;
        }

        // Ollama's registry has no stable public search API. Include reviewed official
        // library entries for the user's common local workflows; Ollama resolves tags
        // on confirmation and handles the pull through the configured local endpoint.
        var ollamaCandidatesAdded = false;
        void AddOllamaModel(string tag, long downloads, double sizeGb, int context, string[] tags, long? reportedSizeBytes = null, string? license = null)
        {
            models.Insert(0, new
            {
                id = $"ollama:{tag}", repository = tag, source = "Ollama", kind = "llm", downloads, likes = 0L,
                uncensored = false, tags, sizeBytes = reportedSizeBytes ?? (long)(sizeGb * 1024 * 1024 * 1024), contextLength = context, license,
                installRoute = "ollama-pull", installable = true,
            });
            ollamaCandidatesAdded = true;
        }
        if (includeHuggingFace && uncensored && (string.IsNullOrWhiteSpace(query) || query.Contains("gemma", StringComparison.OrdinalIgnoreCase) || query.Contains("31b", StringComparison.OrdinalIgnoreCase)))
        {
            // Reviewed GGUF build of the dense Gemma 4 31B abliterated model.
            // Keep this in the uncensored lane and route installation through
            // LM Studio, which can import the repository and expose it through
            // Skai's existing loopback OpenAI-compatible provider.
            models.Insert(0, new
            {
                id = "huggingface:Kooten/gemma-4-31b-abliterated-v1.1-GGUF",
                repository = "Kooten/gemma-4-31b-abliterated-v1.1-GGUF",
                source = "Hugging Face",
                kind = "llm",
                downloads = 261L,
                likes = 0L,
                uncensored = true,
                tags = new[] { "text-generation", "gemma4", "31b", "dense", "abliterated", "gguf" },
                sizeBytes = (long)(18.7 * 1024 * 1024 * 1024),
                contextLength = 131072,
                installRoute = "lm-studio",
                installable = true,
                requiresAirLlm = false,
            });
        }
        if (includeOllama && (string.IsNullOrWhiteSpace(query) || query.Contains("qwen", StringComparison.OrdinalIgnoreCase)))
            AddOllamaModel("qwen2.5:0.5b", 0, 0.398, 32_768, ["text-generation", "small", "qwen2", "ollama"], 398_000_000, "Apache-2.0");
        if (includeOllama && (string.IsNullOrWhiteSpace(query) || query.Contains("qwen", StringComparison.OrdinalIgnoreCase) || query.Contains("1m", StringComparison.OrdinalIgnoreCase)))
            AddOllamaModel("org/qwen2.5-1m:7b", 4_111, 4.7, 986_000, ["text-generation", "qwen2", "1m-context", "ollama"]);
        if (includeOllama && (string.IsNullOrWhiteSpace(query) || query.Contains("code", StringComparison.OrdinalIgnoreCase) || query.Contains("coder", StringComparison.OrdinalIgnoreCase)))
            AddOllamaModel("qwen3-coder:30b-a3b-q4_K_M", 11_100_000, 19, 256_000, ["text-generation", "code", "tools", "qwen3", "ollama"]);
        if (includeOllama && (string.IsNullOrWhiteSpace(query) || query.Contains("omni", StringComparison.OrdinalIgnoreCase)))
            AddOllamaModel("lfm3-omni:2b-q4_K_M", 73_000, 2, 125_000, ["text-generation", "vision", "audio", "video", "omni", "ollama"]);
        if (includeOllama && ReviewedGemmaOllamaRows(query) is { Length: > 0 } reviewedGemma)
        {
            models.InsertRange(0, reviewedGemma);
            ollamaCandidatesAdded = true;
        }
        if (ollamaCandidatesAdded) providers["Ollama"] = "ready";

        return new(ProtocolVersion, request.Id, true, new
        {
            query,
            uncensored,
            fetchedAtUtc = DateTimeOffset.UtcNow,
            providers,
            models = models.Take(100).ToArray(),
        });
    }

    private static AgentResponse RemoveMarketplaceModel(AgentRequest request)
    {
        var endpoint = RequiredLocalEndpoint(request, "endpoint", 2_000);
        var model = RequiredBoundedString(request, "model", 512);
        new ModelLibraryService().DeleteOllamaAsync(endpoint, model).GetAwaiter().GetResult();
        return new(ProtocolVersion, request.Id, true, new { removed = true, model, provider = "Ollama" });
    }

    private static AgentResponse StartMarketplaceModelInstall(AgentRequest request)
    {
        var source = RequiredBoundedString(request, "source", 32).Trim().ToLowerInvariant();
        var endpoint = RequiredLocalEndpoint(request, "endpoint", 2_000);
        var repository = RequiredBoundedString(request, "repository", 512);
        var quantization = OptionalString(request, "quantization");
        var operation = new MarketplaceDownloadOperation(Guid.NewGuid().ToString("N"), source, repository, new CancellationTokenSource());
        lock (MarketplaceDownloadsGate)
        {
            if (MarketplaceDownloads.Values.Any(item => item.Source == source && item.Repository.Equals(repository, StringComparison.OrdinalIgnoreCase) && item.State == "running"))
                throw new InvalidOperationException("This marketplace model is already downloading.");
            MarketplaceDownloads[operation.Id] = operation;
        }
        _ = Task.Run(async () =>
        {
            try
            {
                var library = new ModelLibraryService();
                if (source == "huggingface")
                {
                    await library.DownloadFromHuggingFaceAsync(endpoint, repository, quantization, operation.AddProgress, operation.Cancellation.Token).ConfigureAwait(false);
                }
                else if (source == "modelscope")
                {
                    var files = ReadMarketplaceFiles(request);
                    var package = new ModelScopeGgufPackage(repository, OptionalString(request, "name") ?? repository, files, OptionalLong(request, "downloads") ?? 0, OptionalBoolean(request, "uncensored"));
                    await library.DownloadAndImportModelScopeGgufAsync(endpoint, package, operation.AddProgress, operation.Cancellation.Token).ConfigureAwait(false);
                }
                else if (source == "ollama")
                {
                    await library.PullOllamaAsync(endpoint, repository, operation.AddProgress, operation.Cancellation.Token).ConfigureAwait(false);
                }
                else throw new InvalidOperationException("This marketplace provider does not have a verified local installer.");
                operation.Complete();
            }
            catch (OperationCanceledException) when (operation.Cancellation.IsCancellationRequested) { operation.Cancelled(); }
            catch (Exception error) { operation.Fail(error.Message); }
        });
        return MarketplaceDownloadResponse(request, operation);
    }

    private static AgentResponse GetMarketplaceModelInstallStatus(AgentRequest request)
    {
        var id = RequiredBoundedString(request, "id", 64);
        lock (MarketplaceDownloadsGate)
        {
            return MarketplaceDownloads.TryGetValue(id, out var operation)
                ? MarketplaceDownloadResponse(request, operation)
                : throw new KeyNotFoundException("The marketplace model download no longer exists.");
        }
    }

    private static AgentResponse CancelMarketplaceModelInstall(AgentRequest request)
    {
        var id = RequiredBoundedString(request, "id", 64);
        lock (MarketplaceDownloadsGate)
        {
            if (!MarketplaceDownloads.TryGetValue(id, out var operation)) throw new KeyNotFoundException("The marketplace model download no longer exists.");
            operation.Cancellation.Cancel();
            return MarketplaceDownloadResponse(request, operation);
        }
    }

    private static AgentResponse MarketplaceDownloadResponse(AgentRequest request, MarketplaceDownloadOperation operation) => new(ProtocolVersion, request.Id, true, new
    {
        id = operation.Id,
        source = operation.Source,
        repository = operation.Repository,
        status = operation.State,
        progress = operation.Progress.ToArray(),
        error = operation.Error,
    });

    private static IReadOnlyList<ModelScopeGgufFile> ReadMarketplaceFiles(AgentRequest request)
    {
        if (request.Params is not { } parameters || !parameters.TryGetProperty("files", out var files) || files.ValueKind != JsonValueKind.Array)
            throw new InvalidOperationException("ModelScope installs require the verified GGUF file manifest from discovery.");
        var result = files.EnumerateArray().Select(file => new ModelScopeGgufFile(
            RequiredJsonString(file, "path", 512),
            RequiredJsonLong(file, "sizeBytes"),
            OptionalJsonString(file, "sha256"))).ToArray();
        if (result.Length == 0 || result.Length > 128) throw new InvalidOperationException("The model file manifest is empty or too large.");
        return result;
    }
}
