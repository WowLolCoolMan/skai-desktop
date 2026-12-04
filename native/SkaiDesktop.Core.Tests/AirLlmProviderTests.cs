using SkaiDesktop.Core.Models;
using SkaiDesktop.Core.Services;
using static TestSupport;

internal static class AirLlmProviderTests
{
    public static void Run()
    {
        Check(AirLlmProvider.IsAirLlmProvider("AirLLM") && AirLlmProvider.IsAirLlmProvider("airllm") && AirLlmProvider.IsHuggingFaceModel("Qwen/Qwen3-32B"), "AirLLM recognizes the optional provider case-insensitively and Hugging Face model IDs");
        Check(!AirLlmProvider.IsHuggingFaceModel("llama3.2") && !AirLlmProvider.IsHuggingFaceModel("https://example.test/model"), "AirLLM rejects endpoint and tag values as model IDs");
        Check(new AirLlmProvider().CanHandle(new AppSettings { Model = "Qwen/Qwen3-32B", AirLlmAutoFallbackEnabled = true }), "AirLLM auto fallback accepts a Hugging Face model");
        Check(!new AppSettings().AirLlmAutoFallbackEnabled && !AirLlmProvider.ShouldAutoFallback(new AppSettings { Model = "Qwen/Qwen3-32B" }, "http://localhost:11434/v1", new InvalidOperationException("model does not fit in memory"), true), "AirLLM auto fallback is opt-in for new settings");
        Check(!new AirLlmProvider().CanHandle(new AppSettings { Model = "llama3.2", AirLlmAutoFallbackEnabled = true }), "AirLLM auto fallback does not guess a mapping for an Ollama tag");
        var status = new AirLlmProvider().GetRuntimeStatus(new AppSettings());
        Check(status.Status is "worker-missing" or "dependencies-missing" or "cpu-fallback" or "ready" && status.Message.Length > 0, "AirLLM readiness status reports accelerator availability and CPU fallback");
        Check(new AirLlmProvider().IsInstalled == status.DependenciesAvailable, "AirLLM IsInstalled reflects dependency readiness rather than staged worker presence");
        Check(status.DependenciesAvailable || status.Message.Contains("Marketplace", StringComparison.Ordinal), "Unavailable AirLLM readiness points to the optional Marketplace setup path");
        var unavailableSettings = new AppSettings { AirLlmPythonPath = "skai-airllm-python-does-not-exist" };
        var unavailableStatus = new AirLlmProvider().GetRuntimeStatus(unavailableSettings);
        Check(!unavailableStatus.DependenciesAvailable && unavailableStatus.Status == "dependencies-missing", "AirLLM readiness detects a missing optional Python environment");
        Check(unavailableStatus.Message.Contains("Marketplace", StringComparison.Ordinal)
            && !unavailableStatus.Message.Contains("services/airllm", StringComparison.OrdinalIgnoreCase)
            && !unavailableStatus.Message.Contains("SKAI_AIRLLM_SCRIPT", StringComparison.Ordinal), "AirLLM missing-runtime guidance keeps Marketplace as the user setup path");
        try
        {
            new AirLlmProvider().EnsureRuntimeAvailable(unavailableSettings);
            Check(false, "Explicit AirLLM use is rejected before starting an unavailable worker");
        }
        catch (InvalidOperationException error)
        {
            Check(error.Message == unavailableStatus.Message && error.Message.Contains("Marketplace", StringComparison.Ordinal), "Unavailable explicit AirLLM use returns Marketplace setup guidance");
        }
        Check(AirLlmProvider.IsCapacityFailure(new InvalidOperationException("CUDA out of memory while loading model")), "AirLLM identifies local capacity failures");
        Check(!AirLlmProvider.IsCapacityFailure(new InvalidOperationException("invalid API key")), "AirLLM does not classify unrelated provider failures as capacity failures");
        Check(AirLlmProvider.ShouldAutoFallback(new AppSettings { Model = "Qwen/Qwen3-32B", AirLlmAutoFallbackEnabled = true }, "http://localhost:11434/v1", new InvalidOperationException("model does not fit in memory"), true), "AirLLM fallback is allowed only for a local known-capacity failure");
        Check(!AirLlmProvider.ShouldAutoFallback(new AppSettings { Model = "Qwen/Qwen3-32B", AirLlmAutoFallbackEnabled = true }, "https://example.test/v1", new InvalidOperationException("model does not fit in memory"), true), "AirLLM fallback never changes a hosted route");
        Check(!AirLlmProvider.ShouldAutoFallback(new AppSettings { Model = "Qwen/Qwen3-32B", AirLlmAutoFallbackEnabled = true }, "http://localhost:11434/v1", new InvalidOperationException("invalid API key"), true), "AirLLM fallback does not retry unrelated failures");
        var managedRoot = AirLlmRuntimeInstaller.GetManagedInstallRoot();
        Check(string.Equals(Path.GetFileName(managedRoot), "AirLLM", StringComparison.OrdinalIgnoreCase)
            && string.Equals(Path.GetFileName(Path.GetDirectoryName(managedRoot) ?? string.Empty), "Skai", StringComparison.OrdinalIgnoreCase), "AirLLM removal is scoped to Skai's managed optional-runtime folder");
        var disposableRoot = Path.Combine(Path.GetTempPath(), $"skai-airllm-removal-{Guid.NewGuid():N}", "Skai", "AirLLM");
        Directory.CreateDirectory(Path.Combine(disposableRoot, "venv", "Scripts"));
        File.WriteAllText(Path.Combine(disposableRoot, "venv", "Scripts", "python.exe"), "disposable runtime fixture");
        var removal = AirLlmRuntimeInstaller.RemoveInstall(disposableRoot);
        Check(removal.Removed && removal.Status == "removed" && !Directory.Exists(disposableRoot), "AirLLM removal deletes the disposable managed runtime root");
    }
}
