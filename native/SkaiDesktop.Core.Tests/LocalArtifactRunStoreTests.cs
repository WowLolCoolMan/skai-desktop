using System.Security.Cryptography;
using System.Text;
using SkaiDesktop.Core.Infrastructure;
using SkaiDesktop.Core.Models;
using SkaiDesktop.Core.Services;
using static TestSupport;

internal static class LocalArtifactRunStoreTests
{
    public static void Run()
    {
        var root = Path.Combine(Path.GetTempPath(), "skai-artifact-run-" + Guid.NewGuid().ToString("N"));
        var journalPath = Path.Combine(root, "app-data", "operations.json");
        var outputPath = Path.Combine(root, "app-data", "artifacts");
        try
        {
            var store = new LocalArtifactRunStore(new OperationJournal(journalPath), outputPath);
            var started = store.Start("chat-A", "request-1", "chess-pawn", "obj");
            Check(started.Status == OperationRunStatuses.Running && started.Events.Any(item => item.Type == "artifact.progress"), "a local artifact starts with a durable running state and progress events");
            Check(store.Start("chat-A", "request-1", "chess-pawn", "obj").RunId == started.RunId, "repeating an operation key is idempotent");
            Check(!Directory.Exists(outputPath), "starting a local run does not create output or write to a project");
            try { store.Start("chat-A", "request-1", "chess-pawn", "glb"); throw new Exception("Expected an operation key collision to fail."); }
            catch (InvalidOperationException) { Check(true, "an idempotency key cannot be reused for a different artifact request"); }
            try { store.Start("chat-A", "request-bad", "arbitrary-command", "obj"); throw new Exception("Expected unsupported artifact type to fail."); }
            catch (ArgumentException) { Check(true, "only the explicitly supported local pawn type is accepted"); }
            try { store.Start("chat-A", "request-format", "chess-pawn", "fbx"); throw new Exception("Expected unsupported artifact format to fail."); }
            catch (ArgumentException) { Check(true, "unsupported formats are rejected instead of relabeled or converted"); }
            try { store.Start("chat-A", "bad key", "chess-pawn", "obj"); throw new Exception("Expected an invalid operation key to fail."); }
            catch (ArgumentException) { Check(true, "operation identities are strictly bounded and validated"); }

            var artifact = ObjArtifact(Encoding.ASCII.GetBytes("# deterministic local pawn fixture\n"));
            var completed = store.Complete(started.RunId, "chat-A", artifact);
            Check(completed.Status == OperationRunStatuses.Completed && completed.Artifact?.Sha256 == artifact.Sha256, "a validated OBJ is atomically persisted before completion is recorded");
            Check(store.Complete(started.RunId, "chat-A", artifact).Status == OperationRunStatuses.Completed, "completing the same artifact twice is idempotent");
            Check(Directory.GetFiles(outputPath).Length == 1, "idempotent completion does not duplicate output files");
            Check(new LocalArtifactRunStore(new OperationJournal(journalPath), outputPath).Get(started.RunId, "chat-A").Artifact?.ContentBase64 == artifact.ContentBase64,
                "completed artifact bytes reopen from app data after store reconstruction");
            try { store.Get(started.RunId, "chat-B"); throw new Exception("Expected conversation isolation to reject cross-chat reads."); }
            catch (InvalidOperationException) { Check(true, "artifact status and output are isolated to their originating conversation"); }

            var interrupted = store.Start("chat-A", "request-interrupted", "chess-pawn", "obj");
            var reopened = new LocalArtifactRunStore(new OperationJournal(journalPath), outputPath);
            var reconciled = reopened.ReconcileAfterRestart();
            Check(reconciled.Contains(interrupted.RunId) && reopened.Get(interrupted.RunId, "chat-A").Status == "interrupted",
                "reopening marks in-flight local work interrupted without replaying generation");
            Check(Directory.GetFiles(outputPath).Length == 1, "an interrupted run creates no output until explicit retry completes");
            var retry = reopened.Retry(interrupted.RunId, "chat-A", "request-interrupted-retry-1");
            Check(retry.Status == OperationRunStatuses.Running && retry.ParentRunId == interrupted.RunId && retry.RootRunId == interrupted.RunId,
                "explicit retry creates a linked new run with stable output lineage");
            Check(reopened.Retry(interrupted.RunId, "chat-A", "request-interrupted-retry-1").RunId == retry.RunId,
                "repeating an explicit retry request returns the same child run");
            reopened.Complete(retry.RunId, "chat-A", artifact);
            Check(Directory.GetFiles(outputPath).Length == 2 && File.Exists(Path.Combine(outputPath, $"{interrupted.RunId}.obj")), "retry creates one artifact at the root run path without duplicating output");

            var failed = reopened.Start("chat-A", "request-invalid", "chess-pawn", "obj");
            try { reopened.Complete(failed.RunId, "chat-A", artifact with { Sha256 = new string('0', 64) }); throw new Exception("Expected invalid bytes to be rejected."); }
            catch (InvalidDataException) { Check(reopened.Get(failed.RunId, "chat-A").Status == OperationRunStatuses.Failed, "invalid artifact output is rejected and durably failed"); }
            var failedRetry = reopened.Retry(failed.RunId, "chat-A", "request-invalid-retry");
            Check(failedRetry.ParentRunId == failed.RunId, "failed work can only resume through a new explicit lineage-linked run");

            var oversized = reopened.Start("chat-A", "request-oversized", "chess-pawn", "obj");
            var oversizedBytes = new byte[LocalArtifactRunStore.MaxArtifactBytes + 1];
            var oversizedArtifact = ObjArtifact(oversizedBytes);
            try { reopened.Complete(oversized.RunId, "chat-A", oversizedArtifact); throw new Exception("Expected oversized bytes to be rejected."); }
            catch (InvalidDataException) { Check(reopened.Get(oversized.RunId, "chat-A").Status == OperationRunStatuses.Failed, "per-file size bounds reject oversized output and record failure"); }

            var cancelled = reopened.Start("chat-A", "request-cancel", "chess-pawn", "obj");
            Check(reopened.Cancel(cancelled.RunId, "chat-A").Status == OperationRunStatuses.Cancelled, "an active local run can be explicitly cancelled");
            try { reopened.Complete(cancelled.RunId, "chat-A", artifact); throw new Exception("Expected cancelled work to reject a late result."); }
            catch (InvalidOperationException) { Check(true, "a late result cannot overwrite a cancelled run"); }
            Check(reopened.Retry(cancelled.RunId, "chat-A", "request-cancel-retry").ParentRunId == cancelled.RunId, "cancelled work resumes only through explicit linked retry");

            var journal = new OperationJournal(journalPath).Load();
            Check(journal.Runs.Where(item => item.RunId.StartsWith("artifact-", StringComparison.Ordinal)).All(item => item.ModelProvider == "local" && item.EndpointPrivacy == "local"),
                "artifact provenance remains explicitly local with no cloud fallback");
            Check(Directory.GetFiles(root, "*", SearchOption.AllDirectories).All(path => !path.Contains("project", StringComparison.OrdinalIgnoreCase)),
                "artifact execution writes only its journal and managed app data file, never a project workspace");

            var boundedPath = Path.Combine(root, "bounded-artifacts");
            Directory.CreateDirectory(boundedPath);
            using (var full = new FileStream(Path.Combine(boundedPath, $"artifact-{new string('a', 64)}.obj"), FileMode.CreateNew)) full.SetLength(LocalArtifactRunStore.MaxStoredArtifactBytes);
            var boundedStore = new LocalArtifactRunStore(new OperationJournal(Path.Combine(root, "bounded-operations.json")), boundedPath);
            var overLimit = boundedStore.Start("chat-limit", "request-limit", "chess-pawn", "obj");
            try { boundedStore.Complete(overLimit.RunId, "chat-limit", artifact); throw new Exception("Expected aggregate artifact storage to be bounded."); }
            catch (IOException) { Check(boundedStore.Get(overLimit.RunId, "chat-limit").Status == OperationRunStatuses.Failed, "aggregate managed artifact storage is bounded and reports failure without overwriting existing data"); }
        }
        finally
        {
            try { if (Directory.Exists(root)) TestSupport.DeleteDirectoryTree(root); }
            catch (IOException) { }
        }
    }

    private static ChatArtifact ObjArtifact(byte[] bytes) => new("download", "chess-pawn.obj", "model/obj", Convert.ToBase64String(bytes), bytes.Length, Convert.ToHexStringLower(SHA256.HashData(bytes)));
}
