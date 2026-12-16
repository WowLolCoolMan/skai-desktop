using System.Text.Json;
using SkaiDesktop.Core.Models;

namespace SkaiDesktop.Core.Infrastructure;

/// <summary>Stores performance samples independently of application preferences.</summary>
public sealed class BenchmarkHistoryStore
{
    private const int Limit = 128;
    private const int MaxBytes = 1_048_576;
    private static readonly JsonSerializerOptions Options = new(JsonSerializerDefaults.Web);
    private readonly string path;

    internal BenchmarkHistoryStore(string settingsPath)
    {
        path = Path.GetFullPath(settingsPath) + ".benchmark-history-v1";
    }

    public IReadOnlyDictionary<string, LocalModelPerformance> Load(IReadOnlyDictionary<string, LocalModelPerformance> legacy)
    {
        try
        {
            if (File.Exists(path))
            {
                using var lease = AcquireLease();
                return LimitHistory(ReadStoredHistory(), legacy);
            }
        }
        catch (IOException) { } // Keep Settings usable without accepting corrupt evidence.
        catch (UnauthorizedAccessException) { }
        catch (JsonException) { }
        return LimitHistory(new Dictionary<string, LocalModelPerformance>(StringComparer.Ordinal), legacy);
    }

    public LocalModelPerformance Record(string key, int characters, long elapsedMs, long firstOutputMs, DateTimeOffset observedAt,
        IReadOnlyDictionary<string, LocalModelPerformance> legacy)
    {
        using var lease = AcquireLease();
        // If existing data cannot be read, fail without replacing it with an empty history.
        var stored = ReadStoredHistory();
        if (!stored.TryGetValue(key, out var previous) || !IsValid(previous))
            previous = legacy.FirstOrDefault(entry => StringComparer.Ordinal.Equals(entry.Key, key)).Value;
        var previousUsable = previous is not null && IsValid(previous) && previous.Samples < int.MaxValue;
        var sample = LocalModelPerformance.AddSample(previousUsable ? previous : null, characters, elapsedMs, firstOutputMs, observedAt);
        // Preserve the newest observation time when two requests reach the lock out of order.
        if (previousUsable && previous!.LastMeasuredAt > observedAt) sample = sample with { LastMeasuredAt = previous.LastMeasuredAt };
        stored[key] = sample;
        var next = LimitHistory(stored, new Dictionary<string, LocalModelPerformance>(StringComparer.Ordinal));
        AtomicFileWriter.WriteText(path, BoundedFileReader.EnsureTextSize(JsonSerializer.Serialize(next, Options), "benchmark history", MaxBytes));
        return sample;
    }

    private FileStream AcquireLease()
    {
        Directory.CreateDirectory(Path.GetDirectoryName(path)!);
        // All readers and writers use the same file's OS sharing lock, including
        // separate Agent Host processes. Keep the lock file; never replace it.
        for (var attempt = 0; ; attempt++)
        {
            try { return new FileStream(path + ".lock", FileMode.OpenOrCreate, FileAccess.ReadWrite, FileShare.None); }
            catch (IOException) when (attempt < 24) { Thread.Sleep(25); }
        }
    }

    private Dictionary<string, LocalModelPerformance> ReadStoredHistory()
    {
        if (!File.Exists(path)) return new(StringComparer.Ordinal);
        return JsonSerializer.Deserialize<Dictionary<string, LocalModelPerformance>>(BoundedFileReader.ReadText(path, MaxBytes), Options)
            ?? throw new JsonException("Benchmark history is not a JSON object.");
    }

    private static Dictionary<string, LocalModelPerformance> LimitHistory(
        IReadOnlyDictionary<string, LocalModelPerformance> stored, IReadOnlyDictionary<string, LocalModelPerformance> legacy) =>
        stored.Concat(legacy.Where(entry => !stored.ContainsKey(entry.Key)))
            .Where(entry => IsValid(entry.Value))
            .OrderByDescending(entry => entry.Value.LastMeasuredAt)
            .ThenBy(entry => entry.Key, StringComparer.Ordinal)
            .Take(Limit)
            .ToDictionary(entry => entry.Key, entry => entry.Value, StringComparer.Ordinal);

    private static bool IsValid(LocalModelPerformance? result) =>
        result is { Samples: > 0, TimeToFirstTokenMilliseconds: >= 0 } &&
        (result.AverageGenerationMilliseconds is null or >= 0) &&
        result.LastMeasuredAt != default &&
        double.IsFinite(result.EstimatedTokensPerSecond) && result.EstimatedTokensPerSecond > 0;
}
