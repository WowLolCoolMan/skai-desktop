using System.Net;
using System.Net.Http.Headers;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using SkaiDesktop.Core.Services;
using static TestSupport;

internal static class McpMarketplaceDownloadTests
{
    public static async Task RunAsync()
    {
        var root = Path.Combine(Path.GetTempPath(), $"skai-mcp-download-{Guid.NewGuid():N}");
        Directory.CreateDirectory(root);
        try
        {
            var package = Encoding.UTF8.GetBytes("synthetic MCP package");
            var integrity = "sha512-" + Convert.ToBase64String(SHA512.HashData(package));
            var handler = new FixtureHandler(request =>
            {
                if (request.RequestUri!.AbsoluteUri.EndsWith("/rea-agents/6.7.0", StringComparison.Ordinal))
                {
                    var metadata = JsonSerializer.Serialize(new { dist = new { tarball = "https://registry.npmjs.org/rea-agents/-/rea-agents-6.7.0.tgz", integrity } });
                    return Response(metadata, "application/json");
                }
                return new HttpResponseMessage(HttpStatusCode.OK) { Content = new ByteArrayContent(package) };
            });
            using var http = new HttpClient(handler);
            var result = await new McpMarketplaceDownloadService(http, root).DownloadReaAsync();
            Check(result.Id == "rea" && result.Version == "6.7.0" && result.SizeBytes == package.Length && File.Exists(result.FilePath), "MCP marketplace download verifies metadata and stages a pinned package in the requested disposable root");
            Check(result.Sha256 == Convert.ToHexString(SHA256.HashData(package)).ToLowerInvariant() && result.Integrity == integrity, "MCP marketplace download reports verified SHA-256 and SRI digests");
            Check(Directory.GetFiles(root, "*.tmp", SearchOption.TopDirectoryOnly).Length == 0, "MCP marketplace download removes its temporary staging file after success");
            var second = await new McpMarketplaceDownloadService(http, root).DownloadReaAsync();
            Check(second.FileName == "rea-agents-6.7.0-2.tgz" && File.Exists(result.FilePath) && File.Exists(second.FilePath), "MCP marketplace download preserves an existing package and stages a duplicate with a deterministic suffix");
            Check(Directory.GetFiles(root, "*.tmp", SearchOption.TopDirectoryOnly).Length == 0, "MCP marketplace duplicate recovery leaves no temporary files");

            var badMetadata = new FixtureHandler(_ => Response(JsonSerializer.Serialize(new { dist = new { tarball = "https://example.invalid/rea-agents.tgz", integrity } }), "application/json"));
            using var badHttp = new HttpClient(badMetadata);
            await ExpectFailure(() => new McpMarketplaceDownloadService(badHttp, Path.Combine(root, "bad-metadata")).DownloadReaAsync(), "MCP marketplace download rejects a tarball outside the pinned npm artifact");

            var badDigest = new FixtureHandler(request =>
            {
                if (request.RequestUri!.AbsoluteUri.EndsWith("/rea-agents/6.7.0", StringComparison.Ordinal))
                    return Response(JsonSerializer.Serialize(new { dist = new { tarball = "https://registry.npmjs.org/rea-agents/-/rea-agents-6.7.0.tgz", integrity = "sha512-" + Convert.ToBase64String(SHA512.HashData(Encoding.UTF8.GetBytes("different"))) } }), "application/json");
                return new HttpResponseMessage(HttpStatusCode.OK) { Content = new ByteArrayContent(package) };
            });
            using var digestHttp = new HttpClient(badDigest);
            await ExpectFailure(() => new McpMarketplaceDownloadService(digestHttp, Path.Combine(root, "bad-digest")).DownloadReaAsync(), "MCP marketplace download rejects a package whose bytes do not match published SRI");
        }
        finally
        {
            if (Directory.Exists(root)) Directory.Delete(root, recursive: true);
        }
    }

    private static HttpResponseMessage Response(string content, string mediaType) => new(HttpStatusCode.OK) { Content = new StringContent(content, Encoding.UTF8, mediaType) };

    private static async Task ExpectFailure(Func<Task> action, string message)
    {
        try { await action(); throw new Exception("Expected the fixture to be rejected."); }
        catch (InvalidDataException) { Check(true, message); }
    }

    private sealed class FixtureHandler(Func<HttpRequestMessage, HttpResponseMessage> responder) : HttpMessageHandler
    {
        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken) => Task.FromResult(responder(request));
    }
}
