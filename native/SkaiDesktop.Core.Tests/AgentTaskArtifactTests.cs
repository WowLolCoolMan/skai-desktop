using SkaiDesktop.Core.Models;
using SkaiDesktop.Core.Services;
using static TestSupport;

internal static class AgentTaskArtifactTests
{
    public static async Task RunAsync()
    {
        // Keep the Git fixture path short enough for Git for Windows' internal
        // GIT_DIR budget even when the test runner's sandbox temp root is long.
        var root = Path.Combine(Path.GetTempPath(), "s-" + Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(root);
        try
        {
            var store = new AgentTaskArtifactStore(Path.Combine(root, "agent-tasks.json"));
            var multilineInstruction = "Line one of the task.\nLine two has\ttab spacing.";
            var multilineTask = store.Create("Multiline task brief", multilineInstruction);
            Check(multilineTask.Instruction == multilineInstruction && new AgentTaskArtifactStore(Path.Combine(root, "agent-tasks.json")).Get(multilineTask.Id).Instruction == multilineInstruction,
                "agent task briefs preserve ordinary line breaks and tabs across persistence");
            var first = store.Create("Inspect provider routing", "Review capability preflight evidence.", "researcher", "run-1", responseMode: ChatResponseModes.Security, model: "org/model-8b", modelProvider: "AirLLM", modelSizeBytes: 8L << 30, modelContextLength: 131072, airLlmCompatible: true, gitHubIssueUrl: "https://github.com/skai/example/issues/42/", acceptanceCriteria: "The issue context survives reload.");
            var second = store.Create("Verify the routing change", "Check the result against the first task.", "verifier", dependsOn: [first.Id]);
            var isolated = store.Create("Isolated task", "Keep the main checkout unchanged.", environment: "worktree");
            Check(first.Status == AgentTaskStatuses.Proposed && first.ResponseMode == ChatResponseModes.Security && store.Get(first.Id).ResponseMode == ChatResponseModes.Security && store.Get(first.Id).Model == "org/model-8b" && store.Get(first.Id).AirLlmCompatible && first.GitHubIssueUrl == "https://github.com/skai/example/issues/42" && first.AcceptanceCriteria == "The issue context survives reload." && second.DependsOn.SequenceEqual([first.Id]), "agent task artifacts persist response mode, model capacity, GitHub issue context, and acceptance criteria");
            try
            {
                store.Create("Invalid issue context", "Reject non-GitHub issue links.", gitHubIssueUrl: "https://example.com/skai/example/issues/42");
                throw new Exception("Expected a non-GitHub issue URL to be rejected.");
            }
            catch (ArgumentException)
            {
                Check(true, "agent task artifacts reject issue links outside canonical GitHub issue URLs");
            }
            Check(isolated.Environment == "worktree" && store.Get(isolated.Id).Environment == "worktree", "agent task environment persists across store reloads");
            var blockedPlan = store.Create("Contradictory plan", "Edit the protected file.");
            var blocked = store.BlockPlanned(blockedPlan.Id, "Contradiction flagged before editing.");
            Check(blocked.Status == AgentTaskStatuses.Blocked && blocked.ResultSummary == "Contradiction flagged before editing.", "agent task plans can be blocked with a reviewable contradiction reason before execution");
            Check(store.GetNextReady() is null, "agent task readiness preview ignores proposed tasks");
            var policyStore = new AgentTaskArtifactStore(Path.Combine(root, "queue-policy.json"));
            var fifoFirst = policyStore.Create("FIFO first", "Run the first queue policy fixture.");
            var fifoSecond = policyStore.Create("FIFO second", "Run the second queue policy fixture.", projectId: "project-a");
            policyStore.Queue(fifoFirst.Id);
            policyStore.Queue(fifoSecond.Id);
            Check(policyStore.TryClaimReady()?.Id == fifoFirst.Id, "default task queue policy remains FIFO");
            var projectPolicyStore = new AgentTaskArtifactStore(Path.Combine(root, "project-first-policy.json"));
            var projectFirst = projectPolicyStore.Create("Project priority", "Run the project-first queue policy fixture.", projectId: "project-b");
            var workspaceSecond = projectPolicyStore.Create("Workspace fallback", "Run the workspace queue policy fixture.");
            projectPolicyStore.Queue(projectFirst.Id);
            projectPolicyStore.Queue(workspaceSecond.Id);
            Check(projectPolicyStore.TryClaimReady(queuePolicy: "oldest-project-first")?.Id == projectFirst.Id, "explicit project-first queue policy selects a project task before workspace-only work");
            var fallbackStore = new AgentTaskArtifactStore(Path.Combine(root, "fallback-policy.json"));
            var fallbackFirst = fallbackStore.Create("Fallback first", "Verify unknown policy compatibility.");
            var fallbackSecond = fallbackStore.Create("Fallback second", "Verify unknown policy ordering.", projectId: "project-c");
            fallbackStore.Queue(fallbackFirst.Id);
            fallbackStore.Queue(fallbackSecond.Id);
            Check(fallbackStore.TryClaimReady(queuePolicy: "unknown")?.Id == fallbackFirst.Id, "unknown task queue policy falls back to FIFO ordering");
            var retriedBlocked = store.RetryBlocked(blockedPlan.Id);
            Check(retriedBlocked.Status == AgentTaskStatuses.Queued, "blocked contradiction plans require an explicit retry decision before execution");
            store.CancelPlanned(blockedPlan.Id, "Test cleanup.");
            Check(store.TryClaimReady() is null, "queued dependent agent task is not claimable before its prerequisite is queued and completed");
            store.Queue(first.Id);
            var preview = store.GetNextReady();
            Check(preview?.Id == first.Id && store.Load().Single(task => task.Id == first.Id).Status == AgentTaskStatuses.Queued, "agent task readiness preview is dependency-aware and non-mutating");
            var claimedFirst = store.TryClaimReady();
            Check(claimedFirst?.Id == first.Id && claimedFirst.Status == AgentTaskStatuses.Running, "queued root agent task can be claimed without dispatching external work");
            Check(claimedFirst?.ExecutionStartedAtUtc is not null && claimedFirst.ExecutionStartedAtUtc >= claimedFirst.CreatedAtUtc,
                "claiming a queued task persists an execution start timestamp at or after task creation");
            var executionStartedAtUtc = claimedFirst!.ExecutionStartedAtUtc;
            var reloadedAfterClaim = new AgentTaskArtifactStore(Path.Combine(root, "agent-tasks.json")).Get(first.Id);
            Check(reloadedAfterClaim.ExecutionStartedAtUtc == executionStartedAtUtc && reloadedAfterClaim.Status == AgentTaskStatuses.Running,
                "execution start timestamp survives task-store reload without changing the running state");
            Check(store.Get(first.Id).ExecutionStartedAtUtc == executionStartedAtUtc,
                "reading an already-running task does not reset its original execution start timestamp");
            var assignedModel = store.RecordEffectiveModel(first.Id, "org/model-8b", "AirLLM", 8L << 30, 131072, airLlmCompatible: true);
            Check(assignedModel.Model == "org/model-8b" && assignedModel.ModelProvider == "AirLLM" && assignedModel.ModelContextLength == 131072 && assignedModel.ModelSizeBytes == 8L << 30, "running task records its resolved model assignment and capacity metadata");
            store.RecordChangedFile(first.Id, "src/layout.ts");
            var runningWithChanges = store.RecordChangedFile(first.Id, "src/layout.ts");
            Check(runningWithChanges.Status == AgentTaskStatuses.Running && runningWithChanges.ChangedFiles.SequenceEqual(["src/layout.ts"]), "successful edits are persisted immediately on a running task and duplicate paths are ignored");
            var followUp = "Keep the retry behavior compatible with 3.11.\nAdd a regression test too.";
            var steeredFirst = store.AddFollowUpInstruction(first.Id, followUp);
            Check(steeredFirst.FollowUpInstructions.SequenceEqual([followUp]) && store.Get(first.Id).FollowUpInstructions.Count == 1, "running task steering persists a bounded multiline follow-up message");
            Check(!store.TryBeginVerificationAfterFollowUps(first.Id, 0, "Finished without applying the follow-up.", ["local-review"]) && store.Get(first.Id).Status == AgentTaskStatuses.Running, "task cannot enter verification while an accepted follow-up remains unapplied");
            Check(store.TryBeginVerificationAfterFollowUps(first.Id, 1, "Reviewed the retry behavior with the follow-up applied.", ["local-review"]) && store.Get(first.Id).Status == AgentTaskStatuses.Verifying, "task enters verification atomically after applying every accepted follow-up");
            try
            {
                store.RecordChangedFile(second.Id, "src/plant.ts");
                throw new Exception("Expected changed files on a proposed task to be rejected.");
            }
            catch (InvalidOperationException)
            {
                Check(true, "changed-file progress is accepted only after a task has started");
            }
            store.Complete(first.Id, "Routing evidence reviewed.", ["local-review"]);
            var completedFirst = store.Get(first.Id);
            Check(completedFirst.ChangedFiles.SequenceEqual(["src/layout.ts"]), "the terminal task result retains files recorded during its running state");
            Check(completedFirst.ExecutionCompletedAtUtc is not null && completedFirst.ExecutionCompletedAtUtc >= executionStartedAtUtc,
                "successful task completion persists a completion timestamp after execution start");
            var reloadedAfterCompletion = new AgentTaskArtifactStore(Path.Combine(root, "agent-tasks.json")).Get(first.Id);
            Check(reloadedAfterCompletion.ExecutionCompletedAtUtc == completedFirst.ExecutionCompletedAtUtc,
                "execution completion timestamp survives task-store reload");
            store.Queue(second.Id);
            var claimedSecond = store.TryClaimReady();
            Check(claimedSecond?.Id == second.Id, "dependent agent task becomes claimable only after its prerequisite completes");
            store.Fail(second.Id, "Verifier found an unresolved compatibility gap.");
            var cancelled = store.Create("Cancel before execution", "Review whether a queued plan can be withdrawn.");
            store.Queue(cancelled.Id);
            var cancelledPlan = store.CancelPlanned(cancelled.Id, "User withdrew the plan before execution.");
            Check(cancelledPlan.Status == AgentTaskStatuses.Cancelled && store.GetNextReady() is null, "proposed agent task plans can be cancelled before execution");
            var interruptedPlan = store.Create("Retry interrupted review", "Review an interrupted task before retrying.");
            store.Queue(interruptedPlan.Id);
            Check(store.TryClaimReady()?.Status == AgentTaskStatuses.Running, "retry fixture claims an agent task before simulated restart");
            var interruptedVerificationPlan = store.Create("Recover interrupted verification", "Review the saved task result after restart.");
            store.Queue(interruptedVerificationPlan.Id);
            Check(store.TryClaim(interruptedVerificationPlan.Id)?.Status == AgentTaskStatuses.Running, "verification recovery fixture starts a distinct run");
            Check(store.TryBeginVerificationAfterFollowUps(interruptedVerificationPlan.Id, 0, "Saved task result before restart.", ["partial-review"]), "verification recovery fixture persists a task result before restart");
            var reconciledRuns = store.ReconcileAfterRestart();
            Check(reconciledRuns.Any(task => task.Id == interruptedPlan.Id && task.Status == AgentTaskStatuses.Blocked)
                && reconciledRuns.Any(task => task.Id == interruptedVerificationPlan.Id && task.Status == AgentTaskStatuses.Blocked),
                "restart reconciliation blocks both running and verifying tasks without executing them");
            var interruptedVerification = store.Get(interruptedVerificationPlan.Id);
            var interruptedVerificationSummary = interruptedVerification.ResultSummary;
            Check(interruptedVerification.Status == AgentTaskStatuses.Blocked
                && interruptedVerificationSummary is not null
                && interruptedVerificationSummary.StartsWith("Saved task result before restart.", StringComparison.Ordinal)
                && interruptedVerificationSummary.Contains("Verification was interrupted", StringComparison.Ordinal),
                "verification recovery preserves the existing result and explains the interrupted state");
            var retriedPlan = store.RetryBlocked(interruptedPlan.Id);
            Check(retriedPlan.Status == AgentTaskStatuses.Queued && retriedPlan.ResultSummary?.Contains("Retry approved", StringComparison.Ordinal) == true,
                "blocked agent tasks can be explicitly re-queued without starting execution");
            Check(store.Get(interruptedVerificationPlan.Id).Status == AgentTaskStatuses.Blocked,
                "the interrupted verifier remains blocked until a user explicitly retries it");
            var reloaded = new AgentTaskArtifactStore(Path.Combine(root, "agent-tasks.json")).Load();
            Check(reloaded.Any(task => task.Id == first.Id && task.Status == AgentTaskStatuses.Completed && task.ArtifactLabels.Contains("local-review")), "completed agent task artifacts persist bounded result labels");
            Check(reloaded.Any(task => task.Id == second.Id && task.Status == AgentTaskStatuses.Failed), "failed agent task artifacts persist their terminal status");
            Check(store.Search("verifier").Count == 1, "agent task search matches role metadata");
            var executor = new AgentTaskExecutor(store);
            var completedPlan = store.Create("Execute bounded review", "Run an injected review handler.");
            store.Queue(completedPlan.Id);
            var completed = await executor.ExecuteNextAsync((task, _) => Task.FromResult(new AgentTaskExecutionResult($"Completed {task.Title}.", ["handler-result"])));
            Check(completed?.Status == AgentTaskStatuses.Completed && completed.ArtifactLabels.Contains("handler-result"), "agent task executor durably completes an injected handler");
            var failedPlan = store.Create("Fail bounded review", "Run a failing injected handler.");
            store.Queue(failedPlan.Id);
            var failed = await executor.ExecuteNextAsync((_, _) => throw new InvalidOperationException("handler failure"));
            Check(failed?.Status == AgentTaskStatuses.Failed && failed.ResultSummary == "handler failure", "agent task executor durably records handler failure");
            var noisyFailurePlan = store.Create("Fail with noisy detail", "Persist a safe one-line handler failure.");
            store.Queue(noisyFailurePlan.Id);
            var noisyFailure = await executor.ExecuteNextAsync((_, _) => throw new InvalidOperationException("handler line 1\nhandler line 2"));
            Check(noisyFailure?.Status == AgentTaskStatuses.Failed && noisyFailure.ResultSummary == "handler line 1 handler line 2", "agent task executor normalizes multiline handler failures before persistence");
            var cancelledExecutionPlan = store.Create("Cancel bounded review", "Run a cancelled injected handler.");
            store.Queue(cancelledExecutionPlan.Id);
            using var cancellation = new CancellationTokenSource();
            cancellation.Cancel();
            var cancelledExecution = await executor.ExecuteNextAsync(async (_, token) =>
            {
                await Task.Delay(1, token);
                return new AgentTaskExecutionResult("unreachable");
            }, cancellation.Token);
            Check(cancelledExecution?.Status == AgentTaskStatuses.Cancelled, "agent task executor durably records cancellation");

            var isolatedRepository = Path.Combine(root, "agent-repo");
            Directory.CreateDirectory(isolatedRepository);
            RunGit(isolatedRepository, "init", "-b", "main");
            RunGit(isolatedRepository, "config", "user.email", "tests@example.invalid");
            RunGit(isolatedRepository, "config", "user.name", "Native Tests");
            File.WriteAllText(Path.Combine(isolatedRepository, "README.md"), "isolated fixture\n");
            RunGit(isolatedRepository, "add", "README.md");
            RunGit(isolatedRepository, "commit", "-m", "initial agent fixture");
            var isolatedPlan = store.Create("Execute in isolated worktree", "Inspect the isolated project target.", "specialist");
            store.Queue(isolatedPlan.Id);
            var worktreeExecutor = new AgentTaskExecutor(store);
            var coordinator = new GitWorktreeCoordinator();
            var worktreeParent = Path.Combine(root, "w");
            var activeWorktreeReleaseBlocked = false;
            var isolatedResult = await worktreeExecutor.ExecuteNextInWorktreeAsync(coordinator, isolatedRepository, worktreeParent, async (task, lease, _) =>
            {
                Check(task.WorktreePath == lease.WorktreePath && File.Exists(Path.Combine(lease.WorktreePath, "README.md")), "agent executor injects a real isolated worktree into the handler");
                Check(RunGitOutput(lease.WorktreePath, "branch", "--show-current").Trim() == lease.Branch, "agent executor persists the isolated task branch");
                try
                {
                    await worktreeExecutor.ReleaseTaskWorktreeAsync(task.Id, coordinator);
                }
                catch (InvalidOperationException error) when (error.Message.Contains("active or unapproved", StringComparison.Ordinal))
                {
                    activeWorktreeReleaseBlocked = true;
                }
                await Task.CompletedTask;
                return new AgentTaskExecutionResult("Isolated review completed.", ["isolated-review"]);
            });
            Check(activeWorktreeReleaseBlocked, "an active isolated task worktree cannot be released from disk");
            Check(isolatedResult?.Status == AgentTaskStatuses.Completed && isolatedResult.WorktreePath is not null && string.Equals(isolatedResult.WorktreeRepositoryRoot, isolatedRepository, OperatingSystem.IsWindows() ? StringComparison.OrdinalIgnoreCase : StringComparison.Ordinal), "agent executor durably retains the worktree lease after handler completion");
            var releasedResult = await worktreeExecutor.ReleaseTaskWorktreeAsync(isolatedResult!.Id, coordinator);
            Check(releasedResult.WorktreePath is null && !Directory.Exists(Path.Combine(worktreeParent, $"agent-task-{isolatedResult.Id}")), "agent executor releases a retained clean worktree explicitly");
            try
            {
                store.Create("bad", "missing dependency", dependsOn: ["missing"]);
                throw new Exception("Expected an unknown dependency to be rejected.");
            }
            catch (ArgumentException)
            {
                Check(true, "agent task artifacts reject dependencies outside the local task set");
            }
            var retainedBeforeCleanup = store.Load().Count;
            var pruned = store.RemoveTerminalTasksBefore(DateTimeOffset.MaxValue);
            Check(pruned > 0 && store.Load().Count == retainedBeforeCleanup - pruned && store.Load().All(task => task.Status is AgentTaskStatuses.Proposed or AgentTaskStatuses.Queued or AgentTaskStatuses.AwaitingApproval or AgentTaskStatuses.Running or AgentTaskStatuses.Verifying), "task retention removes only terminal records while retaining queued and active plans");

            var retainedWorktree = store.Create("Retain reviewed worktree", "Keep the branch for review.");
            store.Queue(retainedWorktree.Id);
            store.TryClaim(retainedWorktree.Id);
            store.AttachWorktree(retainedWorktree.Id, root, Path.Combine(root, "worktree"), "codex/retained-review");
            store.Complete(retainedWorktree.Id, "Ready for review.");
            var retainedDependency = store.Create("Retain dependency", "Keep this prerequisite for its dependent.");
            store.Queue(retainedDependency.Id);
            store.TryClaim(retainedDependency.Id);
            store.Complete(retainedDependency.Id, "Prerequisite completed.");
            var liveDependent = store.Create("Live dependent", "Still waiting for explicit review.", dependsOn: [retainedDependency.Id]);
            store.RemoveTerminalTasksBefore(DateTimeOffset.MaxValue);
            var retainedIds = store.Load().Select(task => task.Id).ToHashSet(StringComparer.Ordinal);
            Check(retainedIds.Contains(retainedWorktree.Id) && retainedIds.Contains(retainedDependency.Id) && retainedIds.Contains(liveDependent.Id), "task retention preserves reviewed worktrees and terminal prerequisites of retained tasks");

            var capacityWait = store.Create("Capacity wait fixture", "Wait until local resources are available.");
            store.Queue(capacityWait.Id);
            store.SetCapacityWaitReason(capacityWait.Id, "Waiting for RAM headroom.");
            var waitingTask = store.Get(capacityWait.Id);
            store.TryClaim(capacityWait.Id);
            Check(waitingTask.CapacityWaitReason == "Waiting for RAM headroom." && store.Get(capacityWait.Id).CapacityWaitReason is null, "capacity wait explanations persist while queued and clear when execution starts");
        }
        finally { DeleteDirectoryTree(root); }
    }
}
