// Local ComfyUI image generation: queue/poll, cancellation, loopback-only endpoints
// (ComfyImageProvider).
// Uses TestSupport (Check, StubHandler, …). Run by Program.cs.

using System.Net;
using System.Text;
using System.Text.Json;
using SkaiDesktop.Core.Infrastructure;
using SkaiDesktop.Core.Models;
using SkaiDesktop.Core.Services;
using static TestSupport;

internal static class ImageGenerationTests
{
    public static async Task RunAsync()
    {
        var missingModelMessage = DiffusersImageProvider.SummarizeWorkerError(
            "LocalEntryNotFoundError: stabilityai/sd-turbo does not appear to have a file named model_index.json\nTraceback: private cache path\nOfflineModeIsEnabled");
        Check(missingModelMessage.Contains("not in the local model cache", StringComparison.Ordinal) &&
              missingModelMessage.Contains("Connect to the internet once", StringComparison.Ordinal) &&
              !missingModelMessage.Contains("Traceback", StringComparison.Ordinal) &&
              !missingModelMessage.Contains("private cache path", StringComparison.Ordinal),
            "offline image model misses produce concise download guidance without traceback or local paths");
        Check(DiffusersImageProvider.SummarizeWorkerError("RuntimeError: device out of memory\nTraceback: details") == "RuntimeError: device out of memory",
            "other image worker failures keep their concise first-line diagnostic");

        var discoveryPaths = new List<string>();
        var modelDiscovery = new ComfyImageProvider(new HttpClient(new StubHandler((request, _) =>
        {
            discoveryPaths.Add(request.RequestUri!.AbsolutePath);
            return Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK)
            {
                Content = new StringContent("[\"trellis.safetensors\",\"VAE.safetensors\",\"vae.safetensors\",\"\",42,\"bad\\nname\"]", Encoding.UTF8, "application/json"),
            });
        })));
        var discoveredModels = await modelDiscovery.DiscoverModelFilesAsync("http://127.0.0.1:8188", "diffusion_models");
        Check(discoveryPaths.SequenceEqual(["/models/diffusion_models"])
            && discoveredModels.SequenceEqual(["trellis.safetensors", "VAE.safetensors"]),
            "ComfyUI model discovery uses an allowlisted local route and filters malformed or duplicate entries");
        var invalidModelFolderRejected = false;
        try { await modelDiscovery.DiscoverModelFilesAsync("http://127.0.0.1:8188", "../secrets"); }
        catch (ArgumentException) { invalidModelFolderRejected = true; }
        Check(invalidModelFolderRejected && discoveryPaths.Count == 1,
            "ComfyUI model discovery rejects unsupported folders before issuing another request");

        var comfyRequests = 0;
        var validPng = Convert.FromBase64String("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGMQaPj/HwAEwgKP3LagKAAAAABJRU5ErkJggg==");
        var comfy = new ComfyImageProvider(new HttpClient(new StubHandler((request, _) =>
        {
            comfyRequests++;
            if (request.RequestUri!.AbsolutePath == "/prompt")
                return Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK) { Content = new StringContent("{\"prompt_id\":\"local-job\"}", Encoding.UTF8, "application/json") });
            if (request.RequestUri.AbsolutePath == "/history/local-job")
                return Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK) { Content = new StringContent("{\"local-job\":{\"outputs\":{\"9\":{\"images\":[{\"filename\":\"result.png\",\"subfolder\":\"\",\"type\":\"temp\"}]}}}}", Encoding.UTF8, "application/json") });
            return Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK) { Content = new ByteArrayContent(validPng) });
        })));
        var comfyImages = await comfy.GenerateAsync("http://127.0.0.1:8188", "{\"1\":{\"inputs\":{\"text\":\"{{prompt}}\"}}}", "a \"safe\" image");
        var recoveredPng = Convert.FromBase64String(comfyImages.Single().PreviewUrl[(comfyImages.Single().PreviewUrl.IndexOf(',') + 1)..]);
        Check(comfyRequests == 3 && comfyImages.Count == 1 && comfyImages[0].Url.AbsolutePath == "/view"
            && comfyImages[0].ContentType == "image/png" && recoveredPng.SequenceEqual(validPng)
            && comfyImages[0].PreviewUrl.StartsWith("data:image/png;base64,", StringComparison.Ordinal),
            "a temporary ComfyUI PNG is snapshotted to a durable local preview that survives runtime loss");
        var persistedPreview = JsonSerializer.Serialize(new { url = comfyImages[0].PreviewUrl, fileName = comfyImages[0].FileName, mediaType = comfyImages[0].MediaType });
        using (var reopenedRecord = JsonDocument.Parse(persistedPreview))
        {
            var reopenedUrl = reopenedRecord.RootElement.GetProperty("url").GetString()!;
            Check(reopenedUrl.StartsWith("data:image/png;base64,", StringComparison.Ordinal)
                && Convert.FromBase64String(reopenedUrl[(reopenedUrl.IndexOf(',') + 1)..]).SequenceEqual(validPng)
                && comfyRequests == 3,
                "a serialized-and-reopened PNG history record recovers its embedded bytes without another ComfyUI request");
        }

        var mixedViewRequests = new List<string>();
        var mixedOutputs = new ComfyImageProvider(new HttpClient(new StubHandler((request, _) =>
        {
            var path = request.RequestUri!.AbsolutePath;
            if (path == "/prompt") return Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK) { Content = new StringContent("{\"prompt_id\":\"mixed-preview-job\"}", Encoding.UTF8, "application/json") });
            if (path == "/history/mixed-preview-job") return Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK) { Content = new StringContent("{\"mixed-preview-job\":{\"outputs\":{\"1\":{\"images\":[{\"filename\":\"valid.png\",\"type\":\"temp\"},{\"filename\":\"invalid.png\",\"type\":\"temp\"},{\"filename\":\"offline.png\",\"type\":\"temp\"}]}}}}", Encoding.UTF8, "application/json") });
            mixedViewRequests.Add(request.RequestUri.Query);
            if (request.RequestUri.Query.Contains("invalid.png", StringComparison.Ordinal)) return Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK) { Content = new ByteArrayContent([0, 1, 2, 3]) });
            if (request.RequestUri.Query.Contains("offline.png", StringComparison.Ordinal)) throw new HttpRequestException("synthetic loopback disconnect");
            return Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK) { Content = new ByteArrayContent(validPng) });
        })));
        var mixedResults = await mixedOutputs.GenerateAsync("http://127.0.0.1:8188", "{\"1\":{\"inputs\":{\"text\":\"{{prompt}}\"}}}", "mixed outputs");
        Check(mixedResults.Count == 1 && mixedResults[0].FileName == "valid.png" && mixedResults[0].Content is not null && mixedViewRequests.Count == 3,
            "invalid or unavailable temporary previews do not discard another valid ComfyUI result");

        var permanentViewRequests = 0;
        var permanentOutput = new ComfyImageProvider(new HttpClient(new StubHandler((request, _) =>
        {
            var path = request.RequestUri!.AbsolutePath;
            if (path == "/prompt") return Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK) { Content = new StringContent("{\"prompt_id\":\"permanent-output-job\"}", Encoding.UTF8, "application/json") });
            if (path == "/history/permanent-output-job") return Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK) { Content = new StringContent("{\"permanent-output-job\":{\"outputs\":{\"1\":{\"images\":[{\"filename\":\"saved.png\",\"type\":\"output\"},{\"filename\":\"gone.png\",\"type\":\"temp\"}]}}}}", Encoding.UTF8, "application/json") });
            if (request.RequestUri.Query.Contains("type=output", StringComparison.Ordinal)) permanentViewRequests++;
            throw new HttpRequestException("synthetic missing temporary output");
        })));
        var permanentResults = await permanentOutput.GenerateAsync("http://127.0.0.1:8188", "{\"1\":{\"inputs\":{\"text\":\"{{prompt}}\"}}}", "permanent output");
        Check(permanentResults.Count == 1 && permanentResults[0].FileName == "saved.png" && permanentResults[0].Content is null && permanentResults[0].PreviewUrl.Contains("type=output", StringComparison.Ordinal) && permanentViewRequests == 0,
            "a missing temporary output does not discard a valid permanent output URI");

        var embeddedPermanentRequests = new List<string>();
        var embeddedPermanent = new ComfyImageProvider(new HttpClient(new StubHandler((request, _) =>
        {
            var path = request.RequestUri!.AbsolutePath;
            if (path == "/prompt") return Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK) { Content = new StringContent("{\"prompt_id\":\"embedded-permanent-job\"}", Encoding.UTF8, "application/json") });
            if (path == "/history/embedded-permanent-job") return Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK) { Content = new StringContent("{\"embedded-permanent-job\":{\"outputs\":{\"1\":{\"images\":[{\"filename\":\"chat-output.png\",\"type\":\"output\"}]}}}}", Encoding.UTF8, "application/json") });
            embeddedPermanentRequests.Add(request.RequestUri.Query);
            return Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK) { Content = new ByteArrayContent(validPng) });
        })));
        var embeddedPermanentResults = await embeddedPermanent.GenerateAsync("http://127.0.0.1:8188", "{\"1\":{\"inputs\":{\"text\":\"{{prompt}}\"}}}", "persistent chat image", embedPngOutputs: true);
        Check(embeddedPermanentResults.Count == 1 && embeddedPermanentResults[0].Content is not null
            && embeddedPermanentResults[0].ContentType == "image/png" && embeddedPermanentResults[0].PreviewUrl.StartsWith("data:image/png;base64,", StringComparison.Ordinal)
            && embeddedPermanentRequests.Count == 1 && embeddedPermanentRequests[0].Contains("type=output", StringComparison.Ordinal),
            "an explicit Chat image request embeds one bounded permanent Comfy PNG for durable conversation attachment");

        var previewPng = new byte[5 * 1024 * 1024];
        Buffer.BlockCopy(validPng, 0, previewPng, 0, validPng.Length);
        var boundedPreviewRequests = 0;
        var boundedOutputsByNode = Enumerable.Range(1, 5).ToDictionary(index => index.ToString(), index => (object)new { images = new[] { new { filename = $"large-{index}.png", type = "temp" } } });
        var boundedHistoryJson = JsonSerializer.Serialize(new Dictionary<string, object> { ["bounded-preview-job"] = new { outputs = boundedOutputsByNode } });
        var boundedOutputs = new ComfyImageProvider(new HttpClient(new StubHandler((request, _) =>
        {
            var path = request.RequestUri!.AbsolutePath;
            if (path == "/prompt") return Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK) { Content = new StringContent("{\"prompt_id\":\"bounded-preview-job\"}", Encoding.UTF8, "application/json") });
            if (path == "/history/bounded-preview-job") return Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK) { Content = new StringContent(boundedHistoryJson, Encoding.UTF8, "application/json") });
            boundedPreviewRequests++;
            return Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK) { Content = new ByteArrayContent(previewPng) });
        })));
        var boundedResults = await boundedOutputs.GenerateAsync("http://127.0.0.1:8188", "{\"1\":{\"inputs\":{\"text\":\"{{prompt}}\"}}}", "bounded outputs");
        Check(boundedResults.Sum(result => result.Content?.Length ?? 0) == 20 * 1024 * 1024 && boundedPreviewRequests == 4,
            "eager temporary previews obey a cumulative 20 MiB per-job snapshot limit");

        using var previewCancellation = new CancellationTokenSource();
        var previewCancellationRequests = new List<string>();
        var cancellingPreview = new ComfyImageProvider(new HttpClient(new StubHandler((request, _) =>
        {
            var path = request.RequestUri!.AbsolutePath;
            previewCancellationRequests.Add(path);
            if (path == "/prompt") return Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK) { Content = new StringContent("{\"prompt_id\":\"preview-cancel-job\"}", Encoding.UTF8, "application/json") });
            if (path == "/history/preview-cancel-job") return Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK) { Content = new StringContent("{\"preview-cancel-job\":{\"outputs\":{\"1\":{\"images\":[{\"filename\":\"cancel.png\",\"type\":\"temp\"}]}}}}", Encoding.UTF8, "application/json") });
            if (path == "/view")
            {
                previewCancellation.Cancel();
                throw new OperationCanceledException(previewCancellation.Token);
            }
            return Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK));
        })));
        try
        {
            await cancellingPreview.GenerateAsync("http://127.0.0.1:8188", "{\"1\":{\"inputs\":{\"text\":\"{{prompt}}\"}}}", "cancel preview", cancellationToken: previewCancellation.Token);
            throw new Exception("Expected preview cancellation to propagate.");
        }
        catch (OperationCanceledException) when (previewCancellation.IsCancellationRequested)
        {
            Check(previewCancellationRequests.Contains("/queue") && previewCancellationRequests.Contains("/interrupt"),
                "cancelling a temporary preview propagates and cancels only its queued ComfyUI prompt");
        }

        var fakeWebm = new byte[] { 0x1A, 0x45, 0xDF, 0xA3, 0x93, 0x42, 0x82, 0x84, (byte)'w', (byte)'e', (byte)'b', (byte)'m' };
        var webmProvider = new ComfyImageProvider(new HttpClient(new StubHandler((request, _) =>
        {
            if (request.RequestUri!.AbsolutePath == "/prompt") return Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK) { Content = new StringContent("{\"prompt_id\":\"webm-job\"}", Encoding.UTF8, "application/json") });
            if (request.RequestUri.AbsolutePath == "/history/webm-job") return Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK) { Content = new StringContent("{\"webm-job\":{\"outputs\":{\"4\":{\"gifs\":[{\"filename\":\"clip.webm\",\"subfolder\":\"\",\"type\":\"temp\"}]}}}}", Encoding.UTF8, "application/json") });
            return Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK) { Content = new ByteArrayContent(fakeWebm) });
        })));
        var webm = (await webmProvider.GenerateAsync("http://127.0.0.1:8188", "{\"1\":{\"inputs\":{\"text\":\"{{prompt}}\"}}}", "video")).Single();
        Check(webm.MediaType == "video" && webm.ContentType == "video/webm" && webm.PreviewUrl.StartsWith("data:video/webm;base64,", StringComparison.Ordinal)
            && Convert.FromBase64String(webm.PreviewUrl[(webm.PreviewUrl.IndexOf(',') + 1)..]).SequenceEqual(fakeWebm),
            "a WebM-signature fixture is snapshotted as self-contained video data (container playback is not covered by this unit fixture)");

        var missingTemporaryPreview = new ComfyImageProvider(new HttpClient(new StubHandler((request, _) =>
        {
            if (request.RequestUri!.AbsolutePath == "/prompt") return Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK) { Content = new StringContent("{\"prompt_id\":\"missing-preview-job\"}", Encoding.UTF8, "application/json") });
            if (request.RequestUri.AbsolutePath == "/history/missing-preview-job") return Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK) { Content = new StringContent("{\"missing-preview-job\":{\"outputs\":{\"9\":{\"images\":[{\"filename\":\"gone.png\",\"subfolder\":\"\",\"type\":\"temp\"}]}}}}", Encoding.UTF8, "application/json") });
            return Task.FromResult(new HttpResponseMessage(HttpStatusCode.NotFound));
        })));
        try
        {
            await missingTemporaryPreview.GenerateAsync("http://127.0.0.1:8188", "{\"1\":{\"inputs\":{\"text\":\"{{prompt}}\"}}}", "missing preview");
            throw new Exception("Expected unavailable temporary ComfyUI preview to fail clearly.");
        }
        catch (InvalidDataException error)
        {
            Check(error.Message.Contains("temporary output", StringComparison.Ordinal) && error.Message.Contains("durable preview", StringComparison.Ordinal),
                "ComfyUI does not report a missing temporary result as a successful but broken saved preview");
        }

        var tooLargeForTemp = new ComfyImageProvider(new HttpClient(new StubHandler((request, _) =>
        {
            if (request.RequestUri!.AbsolutePath == "/prompt") return Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK) { Content = new StringContent("{\"prompt_id\":\"large-temp-job\"}", Encoding.UTF8, "application/json") });
            if (request.RequestUri.AbsolutePath == "/history/large-temp-job") return Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK) { Content = new StringContent("{\"large-temp-job\":{\"outputs\":{\"9\":{\"images\":[{\"filename\":\"large.png\",\"subfolder\":\"\",\"type\":\"temp\"}]}}}}", Encoding.UTF8, "application/json") });
            return Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK) { Content = new ByteArrayContent(new byte[5 * 1024 * 1024 + 1]) });
        })));
        try
        {
            await tooLargeForTemp.GenerateAsync("http://127.0.0.1:8188", "{\"1\":{\"inputs\":{\"text\":\"{{prompt}}\"}}}", "large temporary output");
            throw new Exception("Expected oversized temporary ComfyUI preview to fail clearly.");
        }
        catch (InvalidDataException error)
        {
            Check(error.Message.Contains("larger than 5 MB", StringComparison.Ordinal),
                "temporary outputs above the documented 5 MiB snapshot cap are not stored as broken history URLs");
        }

        var largePermanentComfy = new ComfyImageProvider(new HttpClient(new StubHandler((request, _) =>
        {
            if (request.RequestUri!.AbsolutePath == "/prompt") return Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK) { Content = new StringContent("{\"prompt_id\":\"large-output-job\"}", Encoding.UTF8, "application/json") });
            if (request.RequestUri.AbsolutePath == "/history/large-output-job") return Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK) { Content = new StringContent("{\"large-output-job\":{\"outputs\":{\"9\":{\"images\":[{\"filename\":\"large.png\",\"subfolder\":\"\",\"type\":\"output\"}]}}}}", Encoding.UTF8, "application/json") });
            return Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK) { Content = new ByteArrayContent(new byte[5 * 1024 * 1024 + 1]) });
        })));
        var largePermanent = (await largePermanentComfy.GenerateAsync("http://127.0.0.1:8188", "{\"1\":{\"inputs\":{\"text\":\"{{prompt}}\"}}}", "large permanent output")).Single();
        Check(largePermanent.Content is null && largePermanent.PreviewUrl.StartsWith("http://127.0.0.1:8188/view?", StringComparison.Ordinal),
            "large permanent ComfyUI outputs retain the existing runtime-backed URL behavior");
        var cancellationRequests = new List<(string Path, string Body)>();
        using var imageCancellation = new CancellationTokenSource();
        var cancellableComfy = new ComfyImageProvider(new HttpClient(new StubHandler(async (request, cancellationToken) =>
        {
            var path = request.RequestUri!.AbsolutePath;
            var body = request.Content is null ? "" : await request.Content.ReadAsStringAsync(cancellationToken);
            cancellationRequests.Add((path, body));
            if (path == "/prompt")
            {
                imageCancellation.Cancel();
                return new HttpResponseMessage(HttpStatusCode.OK) { Content = new StringContent("{\"prompt_id\":\"local-cancel-job\"}", Encoding.UTF8, "application/json") };
            }
            return new HttpResponseMessage(HttpStatusCode.OK);
        })));
        try
        {
            await cancellableComfy.GenerateAsync("http://127.0.0.1:8188", "{\"1\":{\"inputs\":{\"text\":\"{{prompt}}\"}}}", "cancel this image", cancellationToken: imageCancellation.Token);
            throw new Exception("Expected cancelled ComfyUI generation to stop.");
        }
        catch (OperationCanceledException)
        {
            Check(cancellationRequests.Select(request => request.Path).SequenceEqual(["/prompt", "/queue", "/interrupt"]) &&
                  cancellationRequests[1].Body.Contains("local-cancel-job", StringComparison.Ordinal) &&
                  cancellationRequests[2].Body.Contains("local-cancel-job", StringComparison.Ordinal),
                "cancelling an image request removes and interrupts only its matching local ComfyUI prompt");
        }
        try { await comfy.GenerateAsync("http://example.com:8188", "{\"x\":\"{{prompt}}\"}", "no"); throw new Exception("Expected remote ComfyUI endpoint to be rejected."); }
        catch (InvalidOperationException) { Check(true, "native image provider rejects non-local ComfyUI endpoints"); }
        try
        {
            var remoteProvider = new OpenAiCompatibleProvider(new HttpClient());
            await remoteProvider.DiscoverModelsAsync("http://example.com/v1");
            throw new Exception("Expected remote HTTP model endpoint to be rejected.");
        }
        catch (InvalidOperationException)
        {
            Check(true, "native providers reject remote plain HTTP endpoints");
        }
    }
}
