using System.Diagnostics;
using System.Globalization;
using System.Runtime.InteropServices;

namespace SkaiDesktop.Core.Services;

public sealed record ModelFitGpuSnapshot(
    string Name,
    long? TotalBytes,
    long? AvailableBytes,
    double? UtilizationPercent,
    string? MeasurementSource,
    string? AvailabilityScope,
    long? BudgetBytes = null,
    long? ProcessUsageBytes = null);

public sealed record ModelFitSchedulerSnapshot(
    int? ActiveTaskCount,
    int? QueuedTaskCount,
    int? ExecutionSlotLimit,
    long? EffectiveAvailableRamBytes,
    long? EffectiveAvailableGpuBytes,
    string EstimateBasis);

public sealed record ModelFitRuntimeCapacitySnapshot(
    bool LoadedModelsKnown,
    IReadOnlyList<ModelFitLoadedModelSnapshot> LoadedModels,
    long? LoadedRamBytes,
    long? LoadedGpuBytes,
    string? LoadedModelNote);

/// <summary>Read-only local OS capacity probe. It never loads a model or sends telemetry off-device.</summary>
public sealed class ModelFitCapacityProbe
{
    private static readonly TimeSpan GpuTimeout = TimeSpan.FromMilliseconds(1200);

    public async Task<LocalModelFitCapacitySnapshot> ReadSnapshotAsync(CancellationToken cancellationToken = default)
    {
        var memory = ReadMemory();
        var gpu = await ReadNvidiaCapacityAsync(cancellationToken).ConfigureAwait(false);
        var capturedAt = DateTimeOffset.UtcNow;
        var gpuReading = gpu is null ? null : new ModelFitProviderGpuReading(
            gpu.Name, gpu.TotalBytes, EvidenceFor(gpu.TotalBytes), gpu.AvailableBytes, EvidenceFor(gpu.AvailableBytes),
            gpu.UtilizationPercent, EvidenceFor(gpu.UtilizationPercent), gpu.MeasurementSource, gpu.AvailabilityScope,
            gpu.BudgetBytes, gpu.ProcessUsageBytes);
        var sample = new ModelFitProviderSnapshot(
            capturedAt,
            memory.Total, EvidenceFor(memory.Total),
            memory.Available, EvidenceFor(memory.Available),
            null, ModelFitMeasurementEvidence.Unknown,
            gpuReading,
            null, null, null,
            gpu is null ? "Free VRAM is unknown because no supported local GPU telemetry was available." : null,
            "Loaded-model residency is unknown until a local runtime adapter reports it.");
        return ModelFitCapacityAdapter.Normalize(sample, DateTimeOffset.UtcNow);
    }

    private static ModelFitMeasurementEvidence EvidenceFor(long? value) =>
        value is >= 0 ? ModelFitMeasurementEvidence.Measured : ModelFitMeasurementEvidence.Unknown;

    private static ModelFitMeasurementEvidence EvidenceFor(double? value) =>
        value is >= 0 and <= 100 ? ModelFitMeasurementEvidence.Measured : ModelFitMeasurementEvidence.Unknown;
    private static (long? Total, long? Available) ReadMemory()
    {
        if (OperatingSystem.IsWindows())
        {
            try
            {
                var status = new MemoryStatusEx { Length = (uint)Marshal.SizeOf<MemoryStatusEx>() };
                return GlobalMemoryStatusEx(ref status) ? ((long)status.TotalPhysical, (long)status.AvailablePhysical) : (null, null);
            }
            catch (Exception error) when (error is DllNotFoundException or EntryPointNotFoundException) { return (null, null); }
        }

        if (OperatingSystem.IsLinux())
        {
            try
            {
                var values = File.ReadLines("/proc/meminfo")
                    .Select(line => line.Split(':', 2))
                    .Where(parts => parts.Length == 2)
                    .ToDictionary(parts => parts[0], parts => ParseKilobytes(parts[1]), StringComparer.Ordinal);
                if (!values.TryGetValue("MemTotal", out var total)) return (null, null);
                var available = values.TryGetValue("MemAvailable", out var free) ? free : values.GetValueOrDefault("MemFree");
                return (checked(total * 1024), checked(available * 1024));
            }
            catch (Exception error) when (error is IOException or UnauthorizedAccessException or FormatException or OverflowException) { return (null, null); }
        }

        return (null, null);
    }

    private static long ParseKilobytes(string value)
    {
        var token = value.Trim().Split(' ', StringSplitOptions.RemoveEmptyEntries).FirstOrDefault() ?? "0";
        return long.Parse(token, NumberStyles.None, CultureInfo.InvariantCulture);
    }

    private static async Task<ModelFitGpuSnapshot?> ReadNvidiaCapacityAsync(CancellationToken cancellationToken)
    {
        if (!OperatingSystem.IsWindows() && !OperatingSystem.IsLinux()) return null;
        using var process = new Process
        {
            StartInfo = new ProcessStartInfo
            {
                FileName = "nvidia-smi",
                UseShellExecute = false,
                RedirectStandardOutput = true,
                RedirectStandardError = true,
                CreateNoWindow = true,
                ArgumentList = { "--query-gpu=name,memory.total,memory.free,utilization.gpu", "--format=csv,noheader,nounits" },
            },
        };
        try
        {
            if (!process.Start()) return null;
            var outputTask = process.StandardOutput.ReadToEndAsync(cancellationToken);
            using var timeout = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);
            timeout.CancelAfter(GpuTimeout);
            await process.WaitForExitAsync(timeout.Token).ConfigureAwait(false);
            if (process.ExitCode != 0) return null;
            var line = (await outputTask.ConfigureAwait(false)).Split('\n', StringSplitOptions.RemoveEmptyEntries).FirstOrDefault();
            if (line is null) return null;
            var fields = line.Split(',').Select(value => value.Trim()).ToArray();
            if (fields.Length < 4) return null;
            var total = ParseMegabytes(fields[1]);
            var available = ParseMegabytes(fields[2]);
            var utilization = double.TryParse(fields[3], NumberStyles.Float, CultureInfo.InvariantCulture, out var parsed) ? parsed : (double?)null;
            if (total is null || available is null) return null;
            return new ModelFitGpuSnapshot(fields[0], total, available, utilization, "nvidia-smi", "system-free");
        }
        catch (Exception error) when (error is InvalidOperationException or System.ComponentModel.Win32Exception or IOException or OperationCanceledException)
        {
            try { if (!process.HasExited) process.Kill(entireProcessTree: true); }
            catch (InvalidOperationException) { }
            catch (System.ComponentModel.Win32Exception) { }
            return null;
        }
    }

    private static long? ParseMegabytes(string value)
        => double.TryParse(value, NumberStyles.Float, CultureInfo.InvariantCulture, out var amount) && amount >= 0 && amount <= long.MaxValue / (1024d * 1024d)
            ? (long)(amount * 1024d * 1024d)
            : null;

    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Auto)]
    private struct MemoryStatusEx
    {
        public uint Length;
        public uint MemoryLoad;
        public ulong TotalPhysical;
        public ulong AvailablePhysical;
        public ulong TotalPageFile;
        public ulong AvailablePageFile;
        public ulong TotalVirtual;
        public ulong AvailableVirtual;
        public ulong AvailableExtendedVirtual;
    }

    [DllImport("kernel32.dll", CharSet = CharSet.Auto, SetLastError = true)]
    private static extern bool GlobalMemoryStatusEx(ref MemoryStatusEx status);
}

public sealed record LocalModelFitCapacitySnapshot(
    DateTimeOffset CapturedAtUtc,
    long? RamTotalBytes,
    long? RamAvailableBytes,
    double? CpuUtilizationPercent,
    ModelFitGpuSnapshot? Gpu,
    string? MeasurementNote,
    ModelFitSchedulerSnapshot Scheduler,
    ModelFitRuntimeCapacitySnapshot Runtime,
    ModelFitCapacityEvidenceSnapshot Evidence);
