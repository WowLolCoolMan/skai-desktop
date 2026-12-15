using SkaiDesktop.Core.Services;

internal static class ModelFitQueueTests
{
    public static void Run()
    {
        var tempRoot = Path.GetFullPath(Path.Combine(Path.GetTempPath(), "skai-model-fit-tests-" + Guid.NewGuid().ToString("N")));
        Directory.CreateDirectory(tempRoot);
        try
        {
            var path = Path.Combine(tempRoot, "queue.json");
            var firstStore = new ModelFitQueueStore(path);
            var item = firstStore.Enqueue(CreateRequest());
            TestSupport.Check(item.State == "waiting" && item.FitState == "unknown", "unknown Model Fit work is queued for review");

            var restartedStore = new ModelFitQueueStore(path);
            var afterRestart = restartedStore.List();
            TestSupport.Check(afterRestart.Count == 1 && afterRestart[0].Id == item.Id && afterRestart[0].State == "waiting", "queued work survives restart without becoming active");
            TestSupport.Check(restartedStore.Release(item.Id, "unknown", "http://localhost:11434/v1") is null, "unknown capacity cannot release queued work");
            TestSupport.Check(restartedStore.List().Count == 1, "blocked release leaves the work queued");

            var wrongEndpoint = restartedStore.Release(item.Id, "fits", "http://localhost:11435/v1");
            TestSupport.Check(wrongEndpoint is null, "release cannot silently change the selected local endpoint");
            TestSupport.Check(restartedStore.Cancel(item.Id), "cancelling queued work removes it");
            TestSupport.Check(restartedStore.List().Count == 0, "cancellation leaves no active reservation");

            var readyItem = restartedStore.Enqueue(CreateRequest());
            var released = restartedStore.Release(readyItem.Id, "fits", "http://localhost:11434/v1");
            TestSupport.Check(released?.Payload == "Summarize this local project", "explicit fit release returns the original work for manual start");
            TestSupport.Check(restartedStore.List().Count == 0, "release clears the queue record without auto-running work");

            var remote = CreateRequest();
            remote.Endpoint = "https://api.example.test/v1";
            var remoteRejected = false;
            try { restartedStore.Enqueue(remote); }
            catch (InvalidOperationException) { remoteRejected = true; }
            TestSupport.Check(remoteRejected && restartedStore.List().Count == 0, "remote endpoints are rejected by the local Model Fit queue");

            var invalidEvidence = CreateRequest();
            invalidEvidence.Roles[0].Weights.RamBytes = 1024;
            var evidenceRejected = false;
            try { restartedStore.Enqueue(invalidEvidence); }
            catch (InvalidOperationException) { evidenceRejected = true; }
            TestSupport.Check(evidenceRejected, "unknown memory evidence cannot carry a byte estimate");
        }
        finally
        {
            var tempRootFull = Path.GetFullPath(tempRoot);
            var tempBaseFull = Path.GetFullPath(Path.GetTempPath()).TrimEnd(Path.DirectorySeparatorChar) + Path.DirectorySeparatorChar;
            if (!tempRootFull.StartsWith(tempBaseFull, StringComparison.OrdinalIgnoreCase))
                throw new InvalidOperationException("Refusing to remove a Model Fit test directory outside the temporary root.");
            if (Directory.Exists(tempRootFull)) Directory.Delete(tempRootFull, recursive: true);
        }
    }

    private static ModelFitQueueRequest CreateRequest()
    {
        var unknown = new ModelFitMemoryEvidence();
        return new ModelFitQueueRequest
        {
            WorkType = "coding",
            Title = "Local project summary",
            Payload = "Summarize this local project",
            Route = "coding",
            Endpoint = "http://localhost:11434/v1",
            Roles =
            [
                new ModelFitRoleFootprint
                {
                    Role = "coding", Runtime = "Ollama", ModelId = "local-model", Placement = "gpu",
                    SessionsToAdmit = 1, Weights = new(), ContextPerSession = new(), PeakBuffersPerSession = new(),
                },
                new ModelFitRoleFootprint
                {
                    Role = "companionTts", Runtime = "local-voice", ModelId = "os-native", Placement = "cpu",
                    SessionsToAdmit = 1, Weights = new(), ContextPerSession = new(), PeakBuffersPerSession = new(),
                },
            ],
            Plan = new ModelFitPlanSummary
            {
                State = "unknown", Confidence = "unknown", Suggestion = "hold-for-measurement",
                AdvisoryOnly = true, ReservesMemory = false, ChangesRuntime = false,
                Resources = new ModelFitResourceAssessments
                {
                    Ram = new ModelFitResourceAssessment { Status = "unknown", Basis = "unknown RAM evidence" },
                    Vram = new ModelFitResourceAssessment { Status = "unknown", Basis = "unknown VRAM evidence" },
                },
                Incremental = new ModelFitIncrementalSummary
                {
                    SharedWeights = new ModelFitBytePair(),
                    ContextsAndPeakBuffers = new ModelFitBytePair(),
                    Total = new ModelFitBytePair(),
                },
            },
        };
    }
}

internal static class ModelFitCapacityProbeTests
{
    public static async Task RunAsync()
    {
        var before = DateTimeOffset.UtcNow;
        var snapshot = await new ModelFitCapacityProbe().ReadSnapshotAsync();
        TestSupport.Check(snapshot.CapturedAtUtc >= before && snapshot.CapturedAtUtc <= DateTimeOffset.UtcNow, "local capacity probe returns a fresh timestamp");
        TestSupport.Check(snapshot.RamAvailableBytes is null or >= 0, "local capacity probe returns non-negative RAM or unknown");
        TestSupport.Check(snapshot.Gpu is null || snapshot.Gpu.AvailableBytes is null or >= 0, "local capacity probe returns non-negative VRAM or unknown");
        TestSupport.Check(!snapshot.Runtime.LoadedModelsKnown, "unsupported residency telemetry remains unknown");
    }
}
