using System.Text.Json;
using SkaiDesktop.Core.Services;
using static TestSupport;

internal static class ModelFitCapacityAdapterTests
{
    private const long GiB = 1024L * 1024 * 1024;

    public static async Task RunAsync()
    {
        var now = DateTimeOffset.UtcNow;
        var goodProvider = new FixtureProvider(Good(now));
        var good = await new ModelFitCapacityAdapter(goodProvider).ReadSnapshotAsync();
        Check(good.RamAvailableBytes == 40 * GiB && good.Evidence.RamAvailable == "measured", "fresh OS RAM remains measured");
        Check(good.CpuUtilizationPercent == 21 && good.Evidence.CpuUtilization == "measured", "fresh CPU utilization remains measured");
        Check(good.Gpu?.AvailableBytes == 12 * GiB && good.Evidence.GpuAvailable == "measured", "fresh system-free VRAM remains measured");
        Check(good.Runtime.LoadedModelsKnown && good.Evidence.LoadedModelIdentity == "measured", "fresh Ollama loaded identities are measured");
        Check(good.Runtime.LoadedModels[0].RamBytes is null && good.Runtime.LoadedModels[0].RamEvidence == "unknown", "Ollama total model size is not misreported as host RAM");
        Check(good.Runtime.LoadedModels[0].GpuEvidence == "estimated" && good.Runtime.LoadedModels[0].Placement == "unknown", "Ollama size_vram is estimated and does not infer placement");

        var stale = ModelFitCapacityAdapter.Normalize(Good(now - TimeSpan.FromMinutes(1)), now);
        Check(stale.RamAvailableBytes is null && stale.Evidence.RamAvailable == "unknown", "stale device readings become unknown");
        Check(!stale.Runtime.LoadedModelsKnown && stale.Evidence.LoadedModelIdentity == "unknown", "stale runtime residency becomes unknown");

        var missingSample = new ModelFitProviderSnapshot(
            now, null, ModelFitMeasurementEvidence.Unknown, null, ModelFitMeasurementEvidence.Unknown,
            null, ModelFitMeasurementEvidence.Unknown, null,
            now, false, null, "fixture: no device telemetry", "fixture: no runtime telemetry");
        var missing = await new ModelFitCapacityAdapter(new FixtureProvider(missingSample)).ReadSnapshotAsync();
        Check(missing.RamAvailableBytes is null && missing.Gpu?.AvailableBytes is null && missing.Evidence.GpuAvailable == "unknown", "missing device telemetry stays unknown");
        Check(!missing.Runtime.LoadedModelsKnown && missing.Evidence.LoadedModelIdentity == "unknown", "missing runtime telemetry stays unknown");

        var malformedSample = Good(now) with
        {
            RamTotalBytes = 8 * GiB,
            RamAvailableBytes = 12 * GiB,
            CpuUtilizationPercent = double.NaN,
            Gpu = new("Fixture GPU", 4 * GiB, ModelFitMeasurementEvidence.Measured, 8 * GiB,
                ModelFitMeasurementEvidence.Measured, 101, ModelFitMeasurementEvidence.Measured, "fixture", "system-free"),
            LoadedModels = [new("Ollama", "bad-model", 8 * GiB, -1)],
        };
        var malformed = ModelFitCapacityAdapter.Normalize(malformedSample, now);
        Check(malformed.RamTotalBytes is null && malformed.RamAvailableBytes is null && malformed.Evidence.RamAvailable == "unknown", "inconsistent RAM counters become unknown");
        Check(malformed.CpuUtilizationPercent is null && malformed.Evidence.CpuUtilization == "unknown", "out-of-range CPU data becomes unknown");
        Check(malformed.Gpu?.AvailableBytes is null && malformed.Evidence.GpuAvailable == "unknown", "impossible VRAM headroom becomes unknown");
        Check(!malformed.Runtime.LoadedModelsKnown && malformed.Evidence.LoadedModelIdentity == "unknown", "malformed model telemetry cannot claim residency");
        using var validJson = JsonDocument.Parse("""{"models":[{"name":"qwen:32b","size":10737418240,"size_vram":6442450944}]}""");
        var parsed = ModelFitOllamaPsAdapter.Parse(validJson.RootElement);
        Check(parsed.Known && parsed.Models.Count == 1 && parsed.Models[0].ReportedModelBytes == 10 * GiB && parsed.Models[0].ReportedVramBytes == 6 * GiB,
            "fixture Ollama /api/ps reports bounded loaded identities and raw sizes");
        using var absentJson = JsonDocument.Parse("{}");
        Check(!ModelFitOllamaPsAdapter.Parse(absentJson.RootElement).Known, "missing Ollama process data stays unknown");
        using var malformedJson = JsonDocument.Parse("""{"models":["not-an-object"]}""");
        Check(!ModelFitOllamaPsAdapter.Parse(malformedJson.RootElement).Known, "malformed Ollama rows stay unknown");
        using var malformedBytesJson = JsonDocument.Parse("""{"models":[{"name":"bad-size","size_vram":-1}]}""");
        Check(!ModelFitOllamaPsAdapter.Parse(malformedBytesJson.RootElement).Known, "malformed Ollama byte counts stay unknown");
    }

    private static ModelFitProviderSnapshot Good(DateTimeOffset capturedAt) => new(
        capturedAt,
        64 * GiB, ModelFitMeasurementEvidence.Measured,
        40 * GiB, ModelFitMeasurementEvidence.Measured,
        21, ModelFitMeasurementEvidence.Measured,
        new("Fixture GPU", 16 * GiB, ModelFitMeasurementEvidence.Measured,
            12 * GiB, ModelFitMeasurementEvidence.Measured, 35, ModelFitMeasurementEvidence.Measured,
            "fixture", "system-free"),
        capturedAt,
        true,
        [new("Ollama", "qwen:32b", 10 * GiB, 6 * GiB)],
        null,
        null);

    private sealed class FixtureProvider(ModelFitProviderSnapshot snapshot) : IModelFitCapacityProvider
    {
        public Task<ModelFitProviderSnapshot> ReadAsync(CancellationToken cancellationToken = default)
        {
            cancellationToken.ThrowIfCancellationRequested();
            return Task.FromResult(snapshot);
        }
    }
}