using System.Net;
using System.Text.Json;
using SkaiDesktop.Core.Infrastructure;
using SkaiDesktop.Core.Models;
using SkaiDesktop.Core.Services;
using static TestSupport;

internal static class RetiredModelSelectionTests
{
    public static async Task RunAsync()
    {
        const string retired = "retired-local-selection";
        const string legacyModel = "example/synthetic-model";
        const string rejection = "This local model runtime is no longer supported. Choose a supported model and provider.";
        var route = ModelRuntimeRouter.Route("  aIrLlM  ", legacyModel, files: ["model.safetensors"], capabilities: ["text-generation"]);
        Check(route.Runtime == "Unavailable local runtime" && route.Format == ModelFormat.Unknown,
            "a retired runtime cannot still advertise a model format or executable adapter");

        var temp = Path.Combine(Path.GetTempPath(), "skai-retired-runtime-" + Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(temp);
        var file = Path.Combine(temp, "fixture.json");
        var store = new JsonSettingsStore(file);
        try
        {
            const string legacyJson = """
                {"modelProvider":" AirLLM ","model":"example/synthetic-model",
                 "endpoint":"https://example.invalid/v1","codingModel":"user/old-coder",
                 "subagentModelProvider":"airLLM","subagentModel":"user/old-worker",
                 "airLlmAutoFallbackEnabled":true,"airLlmCachePath":"unread-fixture",
                 "themeMode":"dark"}
                """;
            File.WriteAllText(file, legacyJson);
            var migrated = store.Load();
            Check(migrated.ModelProvider == retired && migrated.Model == legacyModel &&
                migrated.CodingModelProvider == retired && migrated.SubagentModelProvider == retired &&
                migrated.CodingModel == "user/old-coder" && migrated.SubagentModel == "user/old-worker" &&
                migrated.ThemeMode == "dark" && LocalEndpoint.IsLocal(migrated.Endpoint),
                "all legacy model roles preserve the selected identity but not a usable fallback route");
            Check(File.ReadAllText(file) == legacyJson, "loading legacy preferences never rewrites the original file");
            var serialized = JsonSerializer.Serialize(migrated, new JsonSerializerOptions(JsonSerializerDefaults.Web));
            Check(!serialized.Contains("airllm", StringComparison.OrdinalIgnoreCase),
                "the removed runtime has no persisted optional fallback or sidecar configuration");
            File.WriteAllText(file, """{"model":"example/synthetic-model"}""");
            Check(store.Load().ModelProvider == retired, "a providerless historical repository ID does not become Ollama on load");
            File.WriteAllText(file, """{"model":"E:/synthetic/old-weights"}""");
            Check(store.Load().ModelProvider == retired, "a providerless retired folder selection is not probed or routed");
            File.WriteAllText(file, """{"modelProvider":"Ollama","model":"example/synthetic-model"}""");
            Check(store.Load().ModelProvider == "Ollama", "an explicitly selected supported runtime keeps its namespaced ID");
            File.WriteAllText(file, """{"model":"hf.co/example/synthetic-model:Q4_K_M"}""");
            Check(store.Load().ModelProvider == "Ollama", "the explicit Ollama Hugging Face GGUF proxy ID remains valid");
        }
        finally
        {
            File.Delete(file);
            Directory.Delete(temp);
        }

        var stored = new AppSettings { Model = legacyModel, ModelProvider = retired };
        try
        {
            _ = RetiredModelSelection.ResolveRequestProvider(stored, "Ollama", legacyModel);
            throw new Exception("An old saved identity was silently rebound");
        }
        catch (InvalidOperationException error) when (error.Message == rejection) { }
        try
        {
            RetiredModelSelection.ValidatePreferenceChange((retired, legacyModel), ("Ollama", legacyModel),
                providedProvider: true, providedModel: false);
            throw new Exception("A provider-only preference silently rebound an old selected model");
        }
        catch (InvalidOperationException error) when (error.Message == rejection) { }
        RetiredModelSelection.ValidatePreferenceChange((retired, legacyModel), ("Ollama", "explicit:fixture"),
            providedProvider: true, providedModel: true);
        RetiredModelSelection.ValidatePreferenceChange((retired, legacyModel), ("", ""),
            providedProvider: true, providedModel: true, optional: true);
        Check(RetiredModelSelection.ResolveRequestProvider(stored, "Ollama", "explicit:fixture") == "Ollama",
            "the retired identity cannot be rebound implicitly; an explicit different local model or cleared optional pair works");

        var requests = 0;
        using var http = new HttpClient(new StubHandler((_, _) =>
        {
            requests++;
            return Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK)
            {
                Content = new StringContent("data: {\"choices\":[{\"delta\":{\"content\":\"fixture\"}}]}\n\ndata: [DONE]\n\n"),
            });
        }));
        var provider = new OpenAiCompatibleProvider(http);
        foreach (var (id, name) in new[] {
            ("AirLLM", legacyModel), (retired, legacyModel), ("", legacyModel),
            ("Ollama", "huggingface-airllm:" + legacyModel), ("Local API", "airllm:" + legacyModel)
        })
        {
            var settings = new AppSettings { Endpoint = "http://127.0.0.1:18425/v1", ModelProvider = id, Model = name };
            try
            {
                await provider.StreamChatAsync(settings, [new("user", "Synthetic fixture")], _ => { }, CancellationToken.None);
                throw new Exception("Removed selection reached the local provider");
            }
            catch (InvalidOperationException error) when (error.Message == rejection) { }
        }
        Check(requests == 0, "retired selections fail before any HTTP transport");
        var output = "";
        await provider.StreamChatAsync(new() { ModelProvider = "Ollama", Model = legacyModel },
            [new("user", "Synthetic fixture")], chunk => output += chunk, CancellationToken.None);
        Check(requests == 1 && output == "fixture", "a manually selected supported namespaced model still streams on its exact route");
    }
}
