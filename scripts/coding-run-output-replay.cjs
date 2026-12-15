const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");

const MAX_OUTPUT_BYTES = 20 * 1024 * 1024;
const TERMINAL = new Set(["completed", "failed", "blocked", "cancelled", "interrupted"]);
const CRITERIA = [
  "boot",
  "movement",
  "terrain",
  "mining-placement",
  "inventory-crafting",
  "enemies-progression",
  "save-reload",
];
const INTERACTION_CRITERIA = new Set(CRITERIA.filter((criterion) => criterion !== "boot"));
const STATUS_TRANSITIONS = {
  queued: new Set(["running", "completed", "failed", "cancelled", "blocked", "interrupted"]),
  running: new Set(["running", "verifying", ...TERMINAL]),
  verifying: new Set(["verifying", ...TERMINAL]),
};

function fail(code, message) {
  const error = new Error(message);
  error.code = code;
  throw error;
}

function normalizeRelativePath(value) {
  if (typeof value !== "string" || value.length === 0 || value.includes("\0"))
    fail("INVALID_PATH", "An output path is missing or malformed.");
  const normalized = value.replace(/\\/g, "/");
  if (normalized.startsWith("/") || /^[A-Za-z]:/.test(normalized) || normalized.startsWith("//"))
    fail("INVALID_PATH", "Output paths must be relative to the granted project.");
  const parts = normalized.split("/");
  if (parts.some((part) => part === "" || part === "." || part === ".."))
    fail("INVALID_PATH", "Output paths cannot contain empty, current, or parent segments.");
  return parts.join("/");
}

function sha256(bytes) {
  return crypto.createHash("sha256").update(bytes).digest("hex").toUpperCase();
}

function matchesReceiptIdentity(receipt, trace) {
  return receipt?.schemaVersion === 1
    && receipt.projectId === trace.projectId
    && receipt.taskId === trace.task.id
    && receipt.runId === trace.runId;
}

function isBoundedId(value) {
  return typeof value === "string" && value.trim().length > 0 && value.length <= 256 && !/[\u0000-\u001f\u007f]/.test(value);
}

function readInteractionEvidence(check, artifact, trace) {
  const evidence = check?.interactionEvidence;
  if (evidence?.schemaVersion !== 1
    || !matchesReceiptIdentity(check, trace)
    || !matchesReceiptIdentity(evidence, trace)
    || evidence.artifactPath !== artifact.relativePath
    || evidence.artifactSha256 !== artifact.sha256) return null;
  const action = evidence.action;
  if (!action || action.dispatched !== true
    || !["keyboard", "pointer", "reload"].includes(action.kind)
    || typeof action.input !== "string" || action.input.trim().length === 0 || action.input.length > 128) return null;
  const before = evidence.before?.visibleState;
  const after = evidence.after?.visibleState;
  if (typeof before !== "string" || typeof after !== "string"
    || before.trim().length === 0 || after.trim().length === 0
    || before.length > 4096 || after.length > 4096) return null;
  return { changed: before !== after };
}

function ensureInside(root, target) {
  const relative = path.relative(root, target);
  if (!relative || relative.startsWith(".." + path.sep) || relative === ".." || path.isAbsolute(relative))
    return relative === "";
  return true;
}

function readValidatedHtml(root, relativePath, listedEntry) {
  const normalized = normalizeRelativePath(relativePath);
  if (normalized !== "index.html") return { ok: false, reason: "unexpected-output-path" };
  let candidate;
  try {
    candidate = path.resolve(root, ...normalized.split("/"));
    if (!ensureInside(root, candidate)) return { ok: false, reason: "path-outside-project" };
    const entryStat = fs.lstatSync(candidate);
    if (entryStat.isSymbolicLink() || !entryStat.isFile()) return { ok: false, reason: "not-a-regular-file" };
    const resolved = fs.realpathSync(candidate);
    if (!ensureInside(root, resolved)) return { ok: false, reason: "path-outside-project" };
    const bytes = fs.readFileSync(resolved);
    if (bytes.length === 0 || bytes.length > MAX_OUTPUT_BYTES) return { ok: false, reason: "invalid-output-size" };
    if (Number.isFinite(listedEntry.bytes) && listedEntry.bytes !== bytes.length)
      return { ok: false, reason: "project-file-size-mismatch" };
    return { ok: true, relativePath: normalized, bytes: bytes.length, sha256: sha256(bytes), kind: listedEntry.kind ?? "text" };
  } catch (error) {
    if (error && error.code === "ENOENT") return { ok: false, reason: "output-file-missing" };
    throw error;
  }
}

function validateTrace(trace) {
  if (!trace || trace.schemaVersion !== 1) fail("INVALID_TRACE", "Unsupported Coding replay trace.");
  if (!isBoundedId(trace.runId) || !isBoundedId(trace.projectId))
    fail("INVALID_TRACE", "The replay needs one run ID and one granted project ID.");
  if (!trace.task || !isBoundedId(trace.task.id) || trace.task.projectId !== trace.projectId)
    fail("INVALID_TRACE", "The task must belong to the exact granted project.");
  if (!Array.isArray(trace.events) || trace.events.length > 4096) fail("INVALID_TRACE", "Task events are missing or exceed the replay limit.");
  let previousSequence = 0;
  for (const event of trace.events) {
    if (!event || !Number.isSafeInteger(event.sequence) || event.sequence <= previousSequence)
      fail("INVALID_EVENT_ORDER", "Events must have strictly increasing integer sequence numbers.");
    previousSequence = event.sequence;
    if (event.runId !== trace.runId || event.taskId !== trace.task.id || event.projectId !== trace.projectId)
      fail("CROSS_RUN_EVENT", "An event belongs to a different task or run.");
    if (!["task.status", "task.progress", "submission"].includes(event.type))
      fail("INVALID_EVENT", "The replay contains an unsupported event type.");
  }
}

function replayCodingRun(trace, projectRoot) {
  validateTrace(trace);
  const submissions = trace.events.filter((event) => event.type === "submission");
  if (submissions.length > 1) fail("DUPLICATE_SUBMISSION", "The replay contains more than one Coding run submission.");
  if (submissions.length !== 1) fail("MISSING_SUBMISSION", "The replay must contain exactly one Coding run submission.");
  const submission = submissions[0];
  if (submission.action !== "Start task" || submission.hostMethod !== "tasks.execute" || submission.hostResponseOk !== true)
    fail("INVALID_SUBMISSION", "The single Start task action must have one successful matching Agent Host tasks.execute response.");

  let status = null;
  let sawQueuedBeforeSubmit = false;
  let sawSubmitted = false;
  let terminalStatus = null;
  const statusHistory = [];
  let progressCount = 0;
  for (const event of trace.events) {
    if (terminalStatus) fail("EVENT_AFTER_TERMINAL", "No run activity may be recorded after its terminal task state.");
    if (event.type === "task.status") {
      const next = event.status;
      if (!["queued", "running", "verifying", ...TERMINAL].includes(next))
        fail("INVALID_TASK_STATUS", "The run contains an unsupported task status.");
      if (status === null) {
        if (next !== "queued") fail("INVALID_STATUS_SEQUENCE", "The approved task must be queued before the run starts.");
      } else if (next !== status && !STATUS_TRANSITIONS[status]?.has(next)) {
        fail("INVALID_STATUS_SEQUENCE", "The task status transition is not permitted by the run contract.");
      }
      status = next;
      statusHistory.push(next);
      if (next === "queued" && !sawSubmitted) sawQueuedBeforeSubmit = true;
      if (TERMINAL.has(next)) terminalStatus = next;
    } else if (event.type === "submission") {
      if (sawSubmitted || !sawQueuedBeforeSubmit || status !== "queued")
        fail("INVALID_SUBMISSION_ORDER", "Start task must be submitted once after approval and queueing.");
      sawSubmitted = true;
    } else {
      progressCount++;
      if (!sawSubmitted || (status !== "running" && status !== "verifying"))
        fail("INVALID_PROGRESS_ORDER", "Progress is only valid after the run starts and before its terminal state.");
    }
  }

  if (!sawSubmitted) fail("MISSING_SUBMISSION", "The run submission was not observed.");
  if (trace.task.status !== status) fail("FINAL_STATUS_MISMATCH", "The final task snapshot disagrees with the event replay.");
  if (terminalStatus === null) {
    return {
      runId: trace.runId,
      taskId: trace.task.id,
      projectId: trace.projectId,
      submitted: true,
      submissionCount: 1,
      status: status ?? "unknown",
      terminalStatus: null,
      statusHistory,
      progressCount,
      successClaimIgnored: Boolean(trace.task.resultSummary || trace.events.some((event) => event.type === "task.progress")),
      validatedArtifacts: [],
      score: { state: "not-terminal", points: 0, criteria: CRITERIA.length, percent: null, evaluated: 0 },
    };
  }

  if (terminalStatus !== "completed") {
    return {
      runId: trace.runId,
      taskId: trace.task.id,
      projectId: trace.projectId,
      submitted: true,
      submissionCount: 1,
      status,
      terminalStatus,
      statusHistory,
      progressCount,
      validatedArtifacts: [],
      score: { state: "terminal-not-completed", points: 0, criteria: CRITERIA.length, percent: null, evaluated: 0 },
    };
  }

  const projectFiles = trace.projectFiles;
  if (!projectFiles || projectFiles.projectId !== trace.projectId || !Array.isArray(projectFiles.files))
    fail("INVALID_PROJECT_FILES", "The final project.files snapshot must belong to the granted project.");
  const changed = new Set((Array.isArray(trace.task.changedFiles) ? trace.task.changedFiles : []).map(normalizeRelativePath));
  const listed = new Map();
  for (const entry of projectFiles.files) {
    if (!entry || typeof entry.relativePath !== "string") continue;
    try { listed.set(normalizeRelativePath(entry.relativePath), entry); } catch { /* Ignore unsafe untrusted listing entries. */ }
  }
  if (changed.size !== 1 || !changed.has("index.html"))
    return {
      runId: trace.runId, taskId: trace.task.id, projectId: trace.projectId, submitted: true,
      submissionCount: 1, status, terminalStatus, statusHistory, progressCount, validatedArtifacts: [],
      score: { state: "no-validated-output", reason: "expected-index-html-change-not-recorded", points: 0, criteria: CRITERIA.length, percent: null, evaluated: 0 },
    };
  const listedEntry = listed.get("index.html");
  if (!listedEntry)
    return {
      runId: trace.runId, taskId: trace.task.id, projectId: trace.projectId, submitted: true,
      submissionCount: 1, status, terminalStatus, statusHistory, progressCount, validatedArtifacts: [],
      score: { state: "no-validated-output", reason: "index-html-not-in-project-files", points: 0, criteria: CRITERIA.length, percent: null, evaluated: 0 },
    };
  const root = fs.realpathSync(projectRoot);
  const artifact = readValidatedHtml(root, "index.html", listedEntry);
  if (!artifact.ok)
    return {
      runId: trace.runId, taskId: trace.task.id, projectId: trace.projectId, submitted: true,
      submissionCount: 1, status, terminalStatus, statusHistory, progressCount, validatedArtifacts: [],
      score: { state: "no-validated-output", reason: artifact.reason, points: 0, criteria: CRITERIA.length, percent: null, evaluated: 0 },
    };

  const checks = Array.isArray(trace.previewChecks) ? trace.previewChecks : [];
  const seen = new Set();
  const accepted = [];
  let observedInteraction = false;
  let observedStateChange = false;
  for (const check of checks) {
    if (!check || !CRITERIA.includes(check.criterion) || seen.has(check.criterion)) continue;
    if (check.validator !== "skai-sandbox-observer-v1"
      || !matchesReceiptIdentity(check, trace)
      || check.artifactPath !== artifact.relativePath
      || check.artifactSha256 !== artifact.sha256
      || !["pass", "fail"].includes(check.verdict)) continue;
    if (INTERACTION_CRITERIA.has(check.criterion)) {
      const interaction = readInteractionEvidence(check, artifact, trace);
      if (!interaction) continue;
      observedInteraction = true;
      if (interaction.changed) observedStateChange = true;
      if (check.verdict === "pass" && !interaction.changed) continue;
    }
    seen.add(check.criterion);
    accepted.push({ criterion: check.criterion, verdict: check.verdict });
  }
  const interactivity = observedStateChange ? "interactive" : observedInteraction ? "no-state-change" : "unverified";
  const scoredChecks = interactivity === "interactive" ? accepted : [];
  const passed = scoredChecks.filter((check) => check.verdict === "pass").length;
  const evaluated = scoredChecks.length;
  return {
    runId: trace.runId,
    taskId: trace.task.id,
    projectId: trace.projectId,
    submitted: true,
    submissionCount: 1,
    status,
    terminalStatus,
    statusHistory,
    progressCount,
    successClaimIgnored: true,
    validatedArtifacts: [artifact],
    interactivity,
    score: {
      state: interactivity === "no-state-change" ? "not-interactive" : interactivity === "unverified" ? "awaiting-interaction-evidence" : evaluated > 0 ? "scored" : "awaiting-preview-observations",
      points: passed,
      criteria: CRITERIA.length,
      evaluated,
      percent: evaluated > 0 ? Math.round((passed / CRITERIA.length) * 100) : null,
      acceptedChecks: accepted,
    },
  };
}

module.exports = { CRITERIA, replayCodingRun };

if (require.main === module) {
  const tracePath = process.argv[2];
  const projectRoot = process.argv[3];
  if (!tracePath || !projectRoot) {
    console.error("Usage: node coding-run-output-replay.cjs <captured-run.json> <granted-project-root>");
    process.exitCode = 2;
  } else {
    try {
      const trace = JSON.parse(fs.readFileSync(tracePath, "utf8"));
      console.log(JSON.stringify(replayCodingRun(trace, projectRoot), null, 2));
    } catch (error) {
      console.error(JSON.stringify({ code: error.code ?? "REPLAY_FAILED", error: error.message }));
      process.exitCode = 1;
    }
  }
}
