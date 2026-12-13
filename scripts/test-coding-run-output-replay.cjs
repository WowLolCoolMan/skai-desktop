const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const crypto = require("node:crypto");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { CRITERIA, replayCodingRun } = require("./coding-run-output-replay.cjs");
const smokeSource = fs.readFileSync(path.join(__dirname, "smoke-benchmark-electron.cjs"), "utf8");
assert.equal((smokeSource.match(/clickTaskAction\("Start task"/g) ?? []).length, 1, "the one-prompt runner contains one visible Start task submission");
assert.match(smokeSource, /qwen-task-replay\.json/, "the runner persists a replay trace beside the existing task result");
assert.match(smokeSource, /qwen-task-replay-score\.json/, "the runner persists the deterministic replay score");
assert.match(smokeSource, /recordReplayEvent\("submission"/, "the replay records the single UI submission action");
assert.match(smokeSource, /hostMethod: "tasks\.execute"/, "the replay requires a successful observed Host execution request");
assert.match(smokeSource, /hostExecuteCalls\.length, 1/, "the runner refuses duplicate Host task submissions");
assert.match(smokeSource, /replayCodingRun\(replayTrace, project\)/, "the actual run trace is replayed against the granted project files");

const configuredFixtureRoot = process.env.SKAI_REPLAY_TEST_ROOT;
const fixtureRoot = configuredFixtureRoot ? path.resolve(configuredFixtureRoot) : fs.mkdtempSync(path.join(os.tmpdir(), "skai-coding-replay-"));
assert.ok(path.isAbsolute(fixtureRoot), "Replay fixtures use an absolute isolated test directory.");
if (!configuredFixtureRoot) process.on("exit", () => fs.rmSync(fixtureRoot, { recursive: true, force: true }));
const projectRoot = path.join(fixtureRoot, "project");
fs.mkdirSync(projectRoot, { recursive: true });
const outputPath = path.join(projectRoot, "index.html");
const inertBytes = Buffer.from("<!doctype html><title>Replay fixture only</title><p>Not a game.</p>\n", "utf8");
fs.writeFileSync(outputPath, inertBytes);
const digest = crypto.createHash("sha256").update(inertBytes).digest("hex").toUpperCase();

function baseTrace() {
  const runId = "fixture-run-001";
  const taskId = "fixture-task-001";
  const projectId = "fixture-project-001";
  const event = (sequence, type, fields = {}) => ({ sequence, type, runId, taskId, projectId, ...fields });
  return {
    schemaVersion: 1,
    runId,
    projectId,
    task: { id: taskId, projectId, status: "completed", changedFiles: ["index.html"], resultSummary: "All gameplay features are complete." },
    events: [
      event(1, "task.status", { status: "queued" }),
      event(2, "submission", { submissionId: "fixture-submit-001", action: "Start task", hostMethod: "tasks.execute", hostResponseOk: true }),
      event(3, "task.status", { status: "running" }),
      event(4, "task.progress", { message: "Generating output." }),
      event(5, "task.status", { status: "verifying" }),
      event(6, "task.status", { status: "completed" }),
    ],
    projectFiles: {
      projectId,
      files: [{ relativePath: "index.html", bytes: inertBytes.length, kind: "text" }],
    },
    previewChecks: [
      {
        criterion: "boot",
        validator: "skai-sandbox-observer-v1",
        artifactPath: "index.html",
        artifactSha256: digest,
        verdict: "pass",
      },
    ],
  };
}

function expectCode(code, action) {
  assert.throws(action, (error) => error.code === code, "Expected replay failure " + code);
}

const completed = replayCodingRun(baseTrace(), projectRoot);
assert.equal(completed.submissionCount, 1);
assert.equal(completed.terminalStatus, "completed");
assert.deepEqual(completed.statusHistory, ["queued", "running", "verifying", "completed"]);
assert.equal(completed.validatedArtifacts.length, 1);
assert.equal(completed.validatedArtifacts[0].sha256, digest);
assert.equal(completed.interactivity, "unverified");
assert.equal(completed.score.state, "awaiting-interaction-evidence");
assert.equal(completed.score.points, 0);
assert.equal(completed.score.evaluated, 0);
assert.equal(completed.score.criteria, CRITERIA.length);
const completedTracePath = path.join(fixtureRoot, "completed-run.json");
fs.writeFileSync(completedTracePath, JSON.stringify(baseTrace(), null, 2), "utf8");
const cliResult = JSON.parse(execFileSync(process.execPath, [
  path.join(__dirname, "coding-run-output-replay.cjs"),
  completedTracePath,
  projectRoot,
], { encoding: "utf8" }));
assert.equal(cliResult.terminalStatus, "completed");
assert.equal(cliResult.interactivity, "unverified");
assert.equal(cliResult.score.points, 0);
fs.writeFileSync(path.join(fixtureRoot, "replay-result.json"), JSON.stringify(cliResult, null, 2), "utf8");

const missing = baseTrace();
missing.projectFiles.files = [];
const missingResult = replayCodingRun(missing, projectRoot);
assert.equal(missingResult.score.state, "no-validated-output");
assert.equal(missingResult.score.points, 0);
assert.equal(missingResult.validatedArtifacts.length, 0);
const missingRoot = path.join(fixtureRoot, "missing-project");
fs.mkdirSync(missingRoot, { recursive: true });
const missingOnDisk = replayCodingRun(baseTrace(), missingRoot);
assert.equal(missingOnDisk.score.state, "no-validated-output");
assert.equal(missingOnDisk.score.reason, "output-file-missing");

const progressOnly = baseTrace();
progressOnly.events = progressOnly.events.slice(0, 4);
progressOnly.events[3].message = "Completed successfully; all features implemented.";
progressOnly.task.status = "running";
const progressResult = replayCodingRun(progressOnly, projectRoot);
assert.equal(progressResult.terminalStatus, null);
assert.equal(progressResult.score.state, "not-terminal");
assert.equal(progressResult.score.points, 0);
assert.equal(progressResult.validatedArtifacts.length, 0);
assert.equal(progressResult.successClaimIgnored, true);

const duplicate = baseTrace();
duplicate.events.splice(3, 0, {
  ...duplicate.events[2],
  sequence: 4,
  type: "submission",
  submissionId: "fixture-submit-002",
  action: "Start task",
  hostMethod: "tasks.execute",
  hostResponseOk: true,
});
duplicate.events.forEach((event, index) => { event.sequence = index + 1; });
expectCode("DUPLICATE_SUBMISSION", () => replayCodingRun(duplicate, projectRoot));

const staleReceipt = baseTrace();
staleReceipt.previewChecks[0].artifactSha256 = "0".repeat(64);
const staleResult = replayCodingRun(staleReceipt, projectRoot);
assert.equal(staleResult.validatedArtifacts.length, 1);
assert.equal(staleResult.score.state, "awaiting-interaction-evidence");
assert.equal(staleResult.score.points, 0);

const wrongProjectEvent = baseTrace();
wrongProjectEvent.events[1].projectId = "another-project";
expectCode("CROSS_RUN_EVENT", () => replayCodingRun(wrongProjectEvent, projectRoot));
const mismatchedTaskProject = baseTrace();
mismatchedTaskProject.task.projectId = "another-project";
expectCode("INVALID_TRACE", () => replayCodingRun(mismatchedTaskProject, projectRoot));
const unverifiedSubmission = baseTrace();
unverifiedSubmission.events[1].hostResponseOk = false;
expectCode("INVALID_SUBMISSION", () => replayCodingRun(unverifiedSubmission, projectRoot));

const failed = baseTrace();
failed.events[failed.events.length - 1].status = "failed";
failed.task.status = "failed";
const failedResult = replayCodingRun(failed, projectRoot);
assert.equal(failedResult.terminalStatus, "failed");
assert.equal(failedResult.score.state, "terminal-not-completed");
assert.equal(failedResult.score.points, 0);

const escaped = baseTrace();
escaped.task.changedFiles = ["../outside.html"];
expectCode("INVALID_PATH", () => replayCodingRun(escaped, projectRoot));

function replayObserverReceiptFixture(name, suppliedFixture = null) {
  const fixture = suppliedFixture ?? JSON.parse(fs.readFileSync(path.join(__dirname, "fixtures", `observer-${name}-receipt.json`), "utf8"));
  const fixtureProjectId = fixture.binding?.projectId;
  const fixtureTaskId = fixture.binding?.taskId;
  const fixtureRunId = fixture.binding?.runId;
  assert.ok(fixtureProjectId && fixtureTaskId && fixtureRunId, "observer receipt fixtures declare their exact project, task, and run identity");
  const fixtureProjectRoot = path.join(fixtureRoot, fixtureProjectId);
  fs.mkdirSync(fixtureProjectRoot, { recursive: true });
  const fixtureBytes = Buffer.from(fixture.artifactHtml, "utf8");
  fs.writeFileSync(path.join(fixtureProjectRoot, "index.html"), fixtureBytes);
  const fixtureDigest = crypto.createHash("sha256").update(fixtureBytes).digest("hex").toUpperCase();
  const trace = baseTrace();
  trace.runId = fixtureRunId;
  trace.projectId = fixtureProjectId;
  trace.task = { ...trace.task, id: fixtureTaskId, projectId: fixtureProjectId, changedFiles: ["index.html"] };
  trace.events = trace.events.map((event) => ({ ...event, runId: fixtureRunId, taskId: fixtureTaskId, projectId: fixtureProjectId }));
  trace.projectFiles = { projectId: fixtureProjectId, files: [{ relativePath: "index.html", bytes: fixtureBytes.length, kind: "text" }] };
  trace.previewChecks = fixture.previewChecks.map((check) => ({
    ...check,
    artifactPath: "index.html",
    artifactSha256: fixtureDigest,
    ...(check.interactionEvidence ? {
      interactionEvidence: { ...check.interactionEvidence, artifactPath: "index.html", artifactSha256: fixtureDigest },
    } : {}),
  }));
  return replayCodingRun(trace, fixtureProjectRoot);
}

const staticObserverResult = replayObserverReceiptFixture("static-page");
assert.equal(staticObserverResult.interactivity, "no-state-change");
assert.equal(staticObserverResult.score.state, "not-interactive");
assert.equal(staticObserverResult.score.points, 0);
assert.deepEqual(staticObserverResult.score.acceptedChecks, [
  { criterion: "boot", verdict: "pass" },
  { criterion: "movement", verdict: "fail" },
]);

const interactiveObserverResult = replayObserverReceiptFixture("interactive-page");
assert.equal(interactiveObserverResult.interactivity, "interactive");
assert.equal(interactiveObserverResult.score.state, "scored");
assert.equal(interactiveObserverResult.score.points, 2);
assert.deepEqual(interactiveObserverResult.score.acceptedChecks, [
  { criterion: "boot", verdict: "pass" },
  { criterion: "movement", verdict: "pass" },
]);

function readInteractiveReceiptFixture() {
  return JSON.parse(fs.readFileSync(path.join(__dirname, "fixtures", "observer-interactive-page-receipt.json"), "utf8"));
}
function assertReceiptUnverified(result, label) {
  assert.equal(result.interactivity, "unverified", label + ": untrusted evidence does not claim interactivity");
  assert.equal(result.score.state, "awaiting-interaction-evidence", label + ": result stays visibly unverified");
  assert.equal(result.score.points, 0, label + ": mismatched evidence contributes no points");
}
for (const mismatch of [
  ["missing run identity", (fixture) => { delete fixture.previewChecks[1].runId; }],
  ["missing project identity", (fixture) => { delete fixture.previewChecks[1].projectId; }],
  ["missing task identity", (fixture) => { delete fixture.previewChecks[1].taskId; }],
  ["stale run identity", (fixture) => { fixture.previewChecks[1].runId = "previous-run"; }],
  ["wrong task identity", (fixture) => { fixture.previewChecks[1].taskId = "another-task"; }],
  ["wrong project identity", (fixture) => { fixture.previewChecks[1].projectId = "another-project"; }],
  ["stale nested interaction run", (fixture) => { fixture.previewChecks[1].interactionEvidence.runId = "previous-run"; }],
]) {
  const fixture = readInteractiveReceiptFixture();
  mismatch[1](fixture);
  assertReceiptUnverified(replayObserverReceiptFixture("interactive-page", fixture), mismatch[0]);
}
const staleBeforeValid = readInteractiveReceiptFixture();
const validMovement = staleBeforeValid.previewChecks.find((check) => check.criterion === "movement");
staleBeforeValid.previewChecks.splice(1, 0, { ...validMovement, runId: "previous-run" });
const recoveredValidReceipt = replayObserverReceiptFixture("interactive-page", staleBeforeValid);
assert.equal(recoveredValidReceipt.interactivity, "interactive", "a stale receipt does not mask a later valid receipt for the same criterion");
assert.equal(recoveredValidReceipt.score.state, "scored");
assert.equal(recoveredValidReceipt.score.points, 2, "the valid matching run still scores normally");
const staticReceiptWithoutEvidence = JSON.parse(fs.readFileSync(path.join(__dirname, "fixtures", "observer-static-page-receipt.json"), "utf8"));
staticReceiptWithoutEvidence.previewChecks[1].verdict = "pass";
delete staticReceiptWithoutEvidence.previewChecks[1].interactionEvidence;
const staticPassResult = replayObserverReceiptFixture("static-page", staticReceiptWithoutEvidence);
assert.equal(staticPassResult.interactivity, "unverified");
assert.equal(staticPassResult.score.state, "awaiting-interaction-evidence");
assert.equal(staticPassResult.score.points, 0);

console.log(JSON.stringify({
  passed: true,
  cases: ["one successful Host tasks.execute submission", "only hash-bound output observations score", "missing project listing and missing disk artifact score zero", "progress-only success claim stays nonterminal", "duplicate submission rejected", "wrong project event and mismatched task scope rejected", "unverified Host submission rejected", "stale artifact receipt ignored", "failed terminal state scores zero", "project traversal rejected", "static receipt with no state change scores zero", "interactive state-change receipt scores", "movement pass without interaction evidence is ignored", "missing, stale, and wrong project/task/run receipts remain unverified", "stale nested interaction evidence remains unverified", "a stale duplicate does not suppress a later valid matching receipt"],
  artifactSha256: digest,
  fixtureIsPlayableGame: false,
}));
