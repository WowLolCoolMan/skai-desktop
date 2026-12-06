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
