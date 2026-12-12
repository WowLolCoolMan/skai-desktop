using System.Text.Json;

namespace SkaiDesktop.AgentHost.Protocol;

internal sealed class SupportReplySources
{
    private const string Marker = "<support-sources>";
    private static readonly IReadOnlyDictionary<string, ReviewedSource> DirectSources = LoadDirectSources();
    private string pending = string.Empty;
    private bool reachedSources;

    internal static string Instructions { get; } =
        "The following short reviewed summaries are local reference data. Cite one only when it actually informs the answer. "
        + "Never quote material absent from the summaries or generate URLs or source names as evidence. "
        + "To cite, end the reply with a separate line containing " + Marker
        + " followed by one exact source ID per line. Omit that entire section if unused.\n"
        + string.Join("\n", DirectSources.Values.Select(source => $"{source.Id}: {source.Summary} {source.Use}"));

    internal string Push(string chunk)
    {
        if (reachedSources) return string.Empty;
        pending += chunk;
        var markerIndex = pending.IndexOf(Marker, StringComparison.OrdinalIgnoreCase);
        if (markerIndex >= 0)
        {
            reachedSources = true;
            var visible = pending[..markerIndex];
            pending = string.Empty;
            return visible;
        }
        var suffixLength = Math.Min(pending.Length, Marker.Length - 1);
        while (suffixLength > 0 && !pending.EndsWith(Marker[..suffixLength], StringComparison.OrdinalIgnoreCase))
            suffixLength--;
        var text = pending[..(pending.Length - suffixLength)];
        pending = pending[(pending.Length - suffixLength)..];
        return text;
    }

    internal string Complete() => reachedSources || pending.Length >= "<support-".Length ? string.Empty : pending;

    internal static (string Content, string[] SourceIds) Parse(string text)
    {
        var markerIndex = text.IndexOf(Marker, StringComparison.OrdinalIgnoreCase);
        if (markerIndex < 0) return (text, []);
        var sourceIds = text[(markerIndex + Marker.Length)..].Split('\n', StringSplitOptions.TrimEntries | StringSplitOptions.RemoveEmptyEntries)
            .Where(DirectSources.ContainsKey)
            .Distinct(StringComparer.Ordinal)
            .ToArray();
        return (text[..markerIndex].TrimEnd(), sourceIds);
    }

    private static IReadOnlyDictionary<string, ReviewedSource> LoadDirectSources()
    {
        using var stream = typeof(SupportReplySources).Assembly.GetManifestResourceStream("SupportOfflineSources.json")
            ?? throw new InvalidOperationException("The reviewed Support source index is unavailable.");
        var sources = JsonSerializer.Deserialize<ReviewedSource[]>(stream, new JsonSerializerOptions(JsonSerializerDefaults.Web))
            ?? throw new InvalidOperationException("The reviewed Support source index is empty.");
        return sources.Where(source => Uri.TryCreate(source.Url, UriKind.Absolute, out var url) && url.Scheme == Uri.UriSchemeHttps)
            .ToDictionary(source => source.Id, StringComparer.Ordinal);
    }

    private sealed record ReviewedSource(string Id, string? Url, string Summary, string Use);
}
