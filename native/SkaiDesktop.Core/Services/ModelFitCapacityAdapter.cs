using System.Text.Json;

namespace SkaiDesktop.Core.Services;

public enum ModelFitMeasurementEvidence
{
    Measured,
    Estimated,
    Unknown,
}

public sealed record ModelFitProviderGpuReading(
    string? Name,
    long? TotalBytes,
    ModelFitMeasurementEvidence TotalEvidence,
    long? AvailableBytes,
    ModelFitMeasurementEvidence AvailableEvidence,
    double? UtilizationPercent,
    ModelFitMeasurementEvidence UtilizationEvidence,
    string? MeasurementSource,
    string? AvailabilityScope,
    long? BudgetBytes = null,
    long? ProcessUsageBytes = null);

/// <param name="ReportedModelBytes">Runtime-reported total size. It is deliberately not treated as host RAM.</param>
/// <param name="ReportedVramBytes">Ollama size_vram; treated as an estimate and never used to infer placement.</param>
public sealed record ModelFitProviderLoadedModel(
    string Runtime,
    string Model,
    long? ReportedModelBytes,
    long? ReportedVramBytes);

public sealed record ModelFitProviderSnapshot(
    DateTimeOffset? DeviceCapturedAtUtc,
    long? RamTotalBytes,
    ModelFitMeasurementEvidence RamTotalEvidence,
    long? RamAvailableBytes,
    ModelFitMeasurementEvidence RamAvailableEvidence,
    double? CpuUtilizationPercent,
    ModelFitMeasurementEvidence CpuUtilizationEvidence,
    ModelFitProviderGpuReading? Gpu,
    DateTimeOffset? RuntimeCapturedAtUtc,
    bool? LoadedModelsKnown,
    IReadOnlyList<ModelFitProviderLoadedModel>? LoadedModels,
    string? DeviceNote,
    string? RuntimeNote);

public sealed record ModelFitOllamaPsModel(string Model, long? ReportedModelBytes, long? ReportedVramBytes);
public sealed record ModelFitOllamaPsSnapshot(bool Known, IReadOnlyList<ModelFitOllamaPsModel> Models, string? Note);

/// <summary>Strict, inert parser for Ollama /api/ps payloads; it never infers RAM or placement.</summary>
public static class ModelFitOllamaPsAdapter
{
    private const int MaximumModels = 32;
    private const long MaximumBytes = 1L << 50;

    public static ModelFitOllamaPsSnapshot Parse(JsonElement response)
    {
        if (response.ValueKind != JsonValueKind.Object || !response.TryGetProperty("models", out var rows) || rows.ValueKind != JsonValueKind.Array)
            return new(false, [], "Ollama returned no loaded-model telemetry.");
        var values = rows.EnumerateArray().Take(MaximumModels + 1).ToArray();
        if (values.Length > MaximumModels) return new(false, [], "Ollama returned too many loaded models to validate safely.");
        var result = new List<ModelFitOllamaPsModel>(values.Length);
        foreach (var row in values)
        {
            if (row.ValueKind != JsonValueKind.Object || !TryReadName(row, out var name)
                || !TryReadBytes(row, "size", out var size) || !TryReadBytes(row, "size_vram", out var vram))
                return new(false, [], "Ollama returned malformed loaded-model telemetry.");
            result.Add(new(name, size, vram));
        }
        var unknown = result.Any(item => item.ReportedModelBytes is null && item.ReportedVramBytes is null);
        return new(true, result, unknown ? "Ollama reported a loaded model without a bounded size." : null);
    }

    private static bool TryReadName(JsonElement row, out string name)
    {
        name = string.Empty;
        foreach (var property in new[] { "name", "model" })
        {
            if (!row.TryGetProperty(property, out var value)) continue;
            if (value.ValueKind != JsonValueKind.String) return false;
            var candidate = value.GetString()?.Trim() ?? string.Empty;
            if (candidate.Length is 0 or > 512 || candidate.Any(char.IsControl)) return false;
            name = candidate;
            return true;
        }
        return false;
    }

    private static bool TryReadBytes(JsonElement row, string property, out long? bytes)
    {
        bytes = null;
        if (!row.TryGetProperty(property, out var value)) return true;
        if (value.ValueKind != JsonValueKind.Number || !value.TryGetInt64(out var parsed) || parsed < 0 || parsed > MaximumBytes) return false;
        if (parsed > 0) bytes = parsed;
        return true;
    }
}
public interface IModelFitCapacityProvider
{
    Task<ModelFitProviderSnapshot> ReadAsync(CancellationToken cancellationToken = default);
}

public sealed record ModelFitLoadedModelSnapshot(
    string Runtime,
    string Model,
    long? RamBytes,
    string RamEvidence,
    long? GpuBytes,
    string GpuEvidence,
    string Placement,
    string IdentityEvidence);

public sealed record ModelFitCapacityEvidenceSnapshot(
    string RamTotal,
    string RamAvailable,
    string CpuUtilization,
    string GpuTotal,
    string GpuAvailable,
    string GpuUtilization,
    string LoadedModelIdentity,
    string LoadedModelVramUsage,
    string ModelPlacement);

/// <summary>
/// Normalizes local provider readings into a fresh, explicit evidence contract. It does not
/// estimate model placement, convert model package size into RAM, or infer missing telemetry.
/// </summary>
public sealed class ModelFitCapacityAdapter(IModelFitCapacityProvider provider)
{
    private static readonly TimeSpan MaximumAge = TimeSpan.FromSeconds(15);
    private static readonly TimeSpan MaximumFutureSkew = TimeSpan.FromSeconds(5);
    private const long MaximumReportedBytes = 1L << 50;

    public async Task<LocalModelFitCapacitySnapshot> ReadSnapshotAsync(CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(provider);
        var sample = await provider.ReadAsync(cancellationToken).ConfigureAwait(false);
        return Normalize(sample, DateTimeOffset.UtcNow);
    }

    public static LocalModelFitCapacitySnapshot Normalize(ModelFitProviderSnapshot sample, DateTimeOffset nowUtc)
    {
        ArgumentNullException.ThrowIfNull(sample);
        var deviceFresh = IsFresh(sample.DeviceCapturedAtUtc, nowUtc);
        var runtimeFresh = IsFresh(sample.RuntimeCapturedAtUtc, nowUtc);

        var ramTotal = NormalizeBytes(sample.RamTotalBytes, sample.RamTotalEvidence, deviceFresh, allowZero: false);
        var ramAvailable = NormalizeBytes(sample.RamAvailableBytes, sample.RamAvailableEvidence, deviceFresh, allowZero: true);
        if (ramTotal.Value is { } total && ramAvailable.Value is { } available && available > total)
        {
            ramTotal = UnknownBytes();
            ramAvailable = UnknownBytes();
        }
        var cpu = NormalizePercent(sample.CpuUtilizationPercent, sample.CpuUtilizationEvidence, deviceFresh);
        var gpu = NormalizeGpu(sample.Gpu, deviceFresh);
        var runtime = NormalizeRuntime(sample, runtimeFresh);

        var noteParts = new List<string>();
        if (!deviceFresh) noteParts.Add("Device readings are missing, stale, or timestamped in the future; their values are unknown.");
        if (!runtimeFresh || sample.LoadedModelsKnown != true) noteParts.Add(runtime.Note ?? "Loaded-model residency is unknown.");
        if (runtimeFresh && sample.LoadedModelsKnown == true)
            noteParts.Add("Ollama reports loaded identities; size_vram is estimated, host RAM use and CPU/GPU placement remain unknown.");
        if (gpu.AvailableEvidence == ModelFitMeasurementEvidence.Unknown)
            noteParts.Add("Usable VRAM is unknown without a fresh system-free reading or application budget.");
        if (!string.IsNullOrWhiteSpace(sample.DeviceNote)) noteParts.Add(sample.DeviceNote);

        var evidence = new ModelFitCapacityEvidenceSnapshot(
            EvidenceName(ramTotal.Evidence), EvidenceName(ramAvailable.Evidence), EvidenceName(cpu.Evidence),
            EvidenceName(gpu.TotalEvidence), EvidenceName(gpu.AvailableEvidence), EvidenceName(gpu.UtilizationEvidence),
            runtime.IdentityEvidence, runtime.GpuUsageEvidence, "unknown");
        var capturedAt = sample.DeviceCapturedAtUtc ?? nowUtc;
        return new LocalModelFitCapacitySnapshot(
            capturedAt,
            ramTotal.Value,
            ramAvailable.Value,
            cpu.Value,
            gpu.Snapshot,
            noteParts.Count == 0 ? null : string.Join(" ", noteParts.Distinct(StringComparer.Ordinal)),
            new ModelFitSchedulerSnapshot(null, null, null, null, null, "No shared execution budget is currently measured."),
            runtime.Snapshot,
            evidence);
    }

    private static (long? Value, ModelFitMeasurementEvidence Evidence) NormalizeBytes(
        long? value, ModelFitMeasurementEvidence evidence, bool fresh, bool allowZero)
    {
        if (!fresh || value is null || evidence == ModelFitMeasurementEvidence.Unknown || !Enum.IsDefined(evidence))
            return UnknownBytes();
        if (value < (allowZero ? 0 : 1) || value > MaximumReportedBytes) return UnknownBytes();
        return (value, evidence);
    }

    private static (double? Value, ModelFitMeasurementEvidence Evidence) NormalizePercent(
        double? value, ModelFitMeasurementEvidence evidence, bool fresh)
    {
        if (!fresh || value is null || !double.IsFinite(value.Value) || value < 0 || value > 100
            || evidence == ModelFitMeasurementEvidence.Unknown || !Enum.IsDefined(evidence))
            return UnknownPercent();
        return (value, evidence);
    }

    private static (ModelFitGpuSnapshot? Snapshot, ModelFitMeasurementEvidence TotalEvidence,
        ModelFitMeasurementEvidence AvailableEvidence, ModelFitMeasurementEvidence UtilizationEvidence) NormalizeGpu(
        ModelFitProviderGpuReading? source, bool fresh)
    {
        if (source is null || !fresh)
            return (null, ModelFitMeasurementEvidence.Unknown, ModelFitMeasurementEvidence.Unknown, ModelFitMeasurementEvidence.Unknown);

        var total = NormalizeBytes(source.TotalBytes, source.TotalEvidence, fresh, allowZero: false);
        var utilization = NormalizePercent(source.UtilizationPercent, source.UtilizationEvidence, fresh);
        var available = UnknownBytes();
        if (source.AvailabilityScope == "system-free")
        {
            available = NormalizeBytes(source.AvailableBytes, source.AvailableEvidence, fresh, allowZero: true);
        }
        else if (source.AvailabilityScope == "application-budget"
            && source.BudgetBytes is > 0 and <= MaximumReportedBytes
            && source.ProcessUsageBytes is >= 0 and <= MaximumReportedBytes
            && source.AvailableEvidence is ModelFitMeasurementEvidence.Measured or ModelFitMeasurementEvidence.Estimated)
        {
            var headroom = source.BudgetBytes.Value <= source.ProcessUsageBytes.Value
                ? 0
                : source.BudgetBytes.Value - source.ProcessUsageBytes.Value;
            available = (headroom, source.AvailableEvidence);
        }
        if (total.Value is { } totalBytes && available.Value is { } availableBytes && availableBytes > totalBytes)
            available = UnknownBytes();

        if (total.Value is null && available.Value is null && utilization.Value is null)
            return (null, ModelFitMeasurementEvidence.Unknown, ModelFitMeasurementEvidence.Unknown, ModelFitMeasurementEvidence.Unknown);
        var name = IsSafeText(source.Name, 128) ? source.Name!.Trim() : "Unknown GPU";
        return (
            new ModelFitGpuSnapshot(name, total.Value, available.Value, utilization.Value,
                source.MeasurementSource, source.AvailabilityScope, source.BudgetBytes, source.ProcessUsageBytes),
            total.Evidence, available.Evidence, utilization.Evidence);
    }

    private static (ModelFitRuntimeCapacitySnapshot Snapshot, string IdentityEvidence, string GpuUsageEvidence, string? Note)
        NormalizeRuntime(ModelFitProviderSnapshot sample, bool fresh)
    {
        var unknown = new ModelFitRuntimeCapacitySnapshot(false, [], null, null,
            sample.RuntimeNote ?? "The configured local runtime did not return loaded-model data.");
        if (!fresh || sample.LoadedModelsKnown != true || sample.LoadedModels is null || sample.LoadedModels.Count > 32)
            return (unknown, "unknown", "unknown", !fresh ? "Loaded-model data is missing or stale." : unknown.LoadedModelNote);

        var loaded = new List<ModelFitLoadedModelSnapshot>(sample.LoadedModels.Count);
        foreach (var item in sample.LoadedModels)
        {
            if (!IsSafeText(item.Runtime, 128) || !IsSafeText(item.Model, 512)
                || !IsValidOptionalBytes(item.ReportedModelBytes) || !IsValidOptionalBytes(item.ReportedVramBytes))
                return (unknown, "unknown", "unknown", "The local runtime returned malformed loaded-model data; residency is unknown.");

            var gpuBytes = item.ReportedVramBytes is > 0 ? item.ReportedVramBytes : null;
            loaded.Add(new ModelFitLoadedModelSnapshot(
                item.Runtime.Trim(), item.Model.Trim(), null, "unknown", gpuBytes,
                gpuBytes is null ? "unknown" : "estimated", "unknown", "measured"));
        }

        long? totalGpu = null;
        var gpuEvidence = "unknown";
        if (loaded.Count == 0)
        {
            totalGpu = 0;
            gpuEvidence = "measured";
        }
        else if (loaded.All(item => item.GpuBytes is not null))
        {
            try
            {
                totalGpu = loaded.Aggregate(0L, (sum, item) => checked(sum + item.GpuBytes!.Value));
                gpuEvidence = "estimated";
            }
            catch (OverflowException) { totalGpu = null; }
        }

        var note = sample.RuntimeNote;
        return (
            new ModelFitRuntimeCapacitySnapshot(true, loaded, null, totalGpu,
                note ?? "Ollama /api/ps confirms loaded identities. Reported size_vram is estimated; host RAM and CPU/GPU placement remain unknown."),
            "measured", gpuEvidence, note);
    }

    private static bool IsFresh(DateTimeOffset? capturedAtUtc, DateTimeOffset nowUtc)
    {
        if (capturedAtUtc is null) return false;
        var age = nowUtc - capturedAtUtc.Value;
        return age <= MaximumAge && age >= -MaximumFutureSkew;
    }

    private static bool IsSafeText(string? value, int maxLength) =>
        !string.IsNullOrWhiteSpace(value) && value.Length <= maxLength && value.All(character => !char.IsControl(character));

    private static bool IsValidOptionalBytes(long? value) =>
        value is null || value is >= 0 and <= MaximumReportedBytes;

    private static (long? Value, ModelFitMeasurementEvidence Evidence) UnknownBytes() =>
        (null, ModelFitMeasurementEvidence.Unknown);
    private static (double? Value, ModelFitMeasurementEvidence Evidence) UnknownPercent() =>
        (null, ModelFitMeasurementEvidence.Unknown);

    private static string EvidenceName(ModelFitMeasurementEvidence evidence) => evidence switch
    {
        ModelFitMeasurementEvidence.Measured => "measured",
        ModelFitMeasurementEvidence.Estimated => "estimated",
        _ => "unknown",
    };
}