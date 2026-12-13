#!/usr/bin/env node

/* Synthetic first-slice smoke. Uses a disposable profile and loopback fixture;
 * it never reads the user's profile or contacts a remote endpoint. */
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const http = require("node:http");
const { spawn, spawnSync } = require("node:child_process");
const readline = require("node:readline");
const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const { checkWorkshop, createWorkshopProviderFixture } = require("./support-workshop-acceptance.cjs");
const { checkUnavailableNotesLifecycle } = require("./test-support-reflection-memory.cjs");

const root = path.resolve(__dirname, "..");
const tempRoot = path.join(root, ".tmp");
const supportPrompt = `SUPPORT_PROMPT_${randomUUID()}`;
const supportReply = `SUPPORT_REPLY_${randomUUID()}`;
const supportSummary = `SUPPORT_SUMMARY_${randomUUID()}`;
const noteSentinel = `SUPPORT_NOTE_${randomUUID()}`;
const globalMemorySentinel = `SUPPORT_GLOBAL_MEMORY_${randomUUID()}`;
const ordinarySentinel = `ORDINARY_PERSONA_${randomUUID()}`;
const ordinaryExportSentinel = `ORDINARY_CHAT_EXPORT_${randomUUID()}`;
const ordinaryCorpusSentinel = `ORDINARY_CORPUS_${randomUUID()}`;
const liveExportProbe = "Hold this synthetic Support completion open for the export probe.";
const diagnosticSupportPrompt = `DIAGNOSTIC_SUPPORT_PROMPT_${randomUUID()}`;
const diagnosticOrdinaryPrompt = `DIAGNOSTIC_ORDINARY_PROMPT_${randomUUID()}`;
const diagnosticSupportReason = `DIAGNOSTIC_SUPPORT_REASON_${randomUUID()}`;
const diagnosticSupportBody = `DIAGNOSTIC_SUPPORT_BODY_${randomUUID()}`;
const diagnosticOrdinaryBody = `DIAGNOSTIC_ORDINARY_BODY_${randomUUID()}`;
const diagnosticStreamError = `DIAGNOSTIC_STREAM_ERROR_${randomUUID()}`;
const cancelledPrompt = `CANCELLED_PROMPT_${randomUUID()}`;
const cancelledPartial = `CANCELLED_PARTIAL_${randomUUID()}`;
const cancelledLate = `CANCELLED_LATE_${randomUUID()}`;
const rejectedPrompt = `REJECTED_PROMPT_${randomUUID()}`;
const rejectedPartial = `REJECTED_PARTIAL_${randomUUID()}`;
const rejectedError = `REJECTED_ERROR_${randomUUID()}`;
const parallelPrompt = `ORDINARY_PARALLEL_PROMPT_${randomUUID()}`;
const parallelReply = `ORDINARY_PARALLEL_REPLY_${randomUUID()}`;
const diagnosticMarkers = [
  diagnosticSupportPrompt, diagnosticOrdinaryPrompt, diagnosticSupportReason,
  diagnosticSupportBody, diagnosticOrdinaryBody, diagnosticStreamError,
  cancelledPrompt, cancelledPartial, cancelledLate, rejectedPrompt, rejectedPartial, rejectedError,
];
const hostOutput = fs.mkdtempSync(path.join(tempRoot, "support-privacy-host-"));
const built = spawnSync("dotnet", ["build", "services/agent-host/SkaiDesktop.AgentHost.csproj",
  "--no-restore", "--output", hostOutput, "--disable-build-servers"], { cwd: root, stdio: "inherit", windowsHide: true, timeout: 60_000 });
if (built.error || built.status !== 0) throw built.error ?? new Error("Disposable Agent Host build failed.");
const profile = fs.mkdtempSync(path.join(os.tmpdir(), "skai-support-persona-profile-"));
const env = {
  ...process.env,
  APPDATA: path.join(profile, "appdata"),
  LOCALAPPDATA: path.join(profile, "localappdata"),
  XDG_CONFIG_HOME: path.join(profile, "config"),
  XDG_CACHE_HOME: path.join(profile, "cache"),
  XDG_DATA_HOME: path.join(profile, "data"),
  SRAI_LOG_DIRECTORY: path.join(profile, "logs"),
  SRAI_MEMORY_PATH: path.join(profile, "memory.json"),
  SRAI_SCHEDULED_TASKS_PATH: path.join(profile, "scheduled.json"),
  SRAI_UNDO_PATH: path.join(profile, "undo.json"),
  SRAI_SETTINGS_PATH: path.join(profile, "settings.json"),
  SRAI_CONVERSATIONS_PATH: path.join(profile, "conversations.json"),
  SRAI_TASKS_PATH: path.join(profile, "tasks.json"),
  SRAI_OPERATIONS_PATH: path.join(profile, "operations.json"),
  SRAI_PROJECTS_PATH: path.join(profile, "projects.json"),
  SRAI_CORPUS_PATH: path.join(profile, "corpus.json"),
  SRAI_CHAT_QUEUE_PATH: path.join(profile, "queue.json"),
  SRAI_MCP_CONNECTIONS_PATH: path.join(profile, "mcp.json"),
  SKAI_SKIP_LEGACY_DATA_MIGRATION: "true",
  SKAI_AIRLLM_SCRIPT: path.join(profile, "unavailable-optional-worker.py"),
};

const assembly = path.join(hostOutput, "SkaiDesktop.AgentHost.dll");
const hostProgram = process.platform === "win32" ? assembly.replace(/\.dll$/i, ".exe") : "dotnet";
const hostArgs = process.platform === "win32" ? ["--stdio"] : [assembly, "--stdio"];
let child;
let reader;
let responseReaderClosed = true;
const pending = new Map();
let nextId = 1;
let stderr = "";
let summaryRequests = 0;
let completionsWithSummary = 0;
let releaseHeldReply;
let diagnosticProbe = null;
let blockedNonLoopback = 0;
let cancellationFixture;
let supportMemoryBoundaryChecks = 0;
const workshopFixture = process.argv.includes("--workshop-only") ? createWorkshopProviderFixture() : null;

function assertPrivateTextAbsent(value, surface) {
  const bytes = Buffer.isBuffer(value) ? value : Buffer.from(JSON.stringify(value));
  for (const marker of [supportPrompt, supportReply, supportSummary, noteSentinel]) {
    for (const encoding of ["utf8", "utf16le"]) {
      assert.equal(bytes.includes(Buffer.from(marker, encoding)), false, `Support content appeared in ${surface} (${encoding}).`);
    }
  }
}

function hasDiagnosticMarkers(value) {
  const bytes = Buffer.isBuffer(value) ? value : Buffer.from(JSON.stringify(value));
  return diagnosticMarkers.some(marker => ["utf8", "utf16le"].some(encoding => bytes.includes(Buffer.from(marker, encoding))));
}

function noDiagnosticMarkers(value, surface) {
  assert.ok(!hasDiagnosticMarkers(value), `Diagnostic text escaped through ${surface}.`);
}

async function checkDiagnosticArtifacts(phase) {
  const bundle = await request("support.bundle.export", { sections: ["runtime", "security", "activity", "storage"] });
  assert.equal(bundle.ok, true);
  noDiagnosticMarkers(bundle.result, `${phase} diagnostic bundle`);
  let files = 0;
  let logFiles = 0;
  for (const entry of fs.readdirSync(profile, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) continue;
    const relative = path.relative(profile, path.join(entry.parentPath, entry.name));
    files += 1;
    if (/(^|[\\/])logs?([\\/]|$)|\.log$/i.test(relative)) logFiles += 1;
    noDiagnosticMarkers(fs.readFileSync(path.join(profile, relative)), `${phase} profile file`);
  }
  noDiagnosticMarkers(stderr, `${phase} host stderr`);
  return { files, logFiles };
}

function heldFrames() {
  return { ready: Promise.withResolvers(), closed: Promise.withResolvers(), release: null };
}

async function waitForStreamEvent(event, terminal, phase) {
  await Promise.race([event, terminal.then(() => { throw new Error(`The stream ended before ${phase}.`); })]);
}

async function checkCancelledSupportStream(endpoint) {
  const ordinaryId = "synthetic-parallel-persona";
  const supportId = "skai-local-support";
  const persona = await request("persona.save", { persona: {
    id: ordinaryId, name: "Synthetic Parallel Helper", subjectType: "character",
    sourceMode: "own-material", instructions: "Synthetic local diagnostic control.",
    personalContinuityEnabled: true, progressiveResearchEnabled: false,
  } });
  assert.equal(persona.ok, true);
  const settings = await request("settings.save", {
    endpoint, provider: "Ollama", model: "support-fixture-4b", ollamaContextWindowTokens: 32_768,
  });
  assert.equal(settings.ok, true);
  const fixture = cancellationFixture = {
    cancelled: heldFrames(), rejected: heldFrames(), ordinary: heldFrames(), requests: 0,
  };
  const complete = (personaId, prompt, operationId, onProgress) => request("chat.complete", {
    provider: "Ollama", model: "support-fixture-4b", endpoint, personaId, operationId, streamResponse: true,
    timeoutSeconds: 90, suppressProgressiveResearch: true, messages: [{ role: "user", content: prompt }],
  }, 40_000, onProgress);
  const cancelledProgress = [];
  const cancelledSeen = Promise.withResolvers();
  const supportOperation = randomUUID();
  const cancelledReply = complete(supportId, cancelledPrompt, supportOperation, ({ delta }) => {
    cancelledProgress.push(delta);
    if (cancelledProgress.join("").includes(cancelledPartial)) cancelledSeen.resolve();
  });
  await waitForStreamEvent(cancelledSeen.promise, cancelledReply, "the cancellable Support delta");
  const ordinaryProgress = [];
  const ordinaryReply = complete(ordinaryId, parallelPrompt, randomUUID(), ({ delta }) => { ordinaryProgress.push(delta); });
  // Observe concurrent outstanding requests before cancelling only Support.
  await waitForStreamEvent(fixture.ordinary.ready.promise, ordinaryReply, "the ordinary request reaching the fixture");
  const cancelled = await request("chat.cancel", { operationId: supportOperation });
  assert.equal(cancelled.ok, true);
  assert.equal(cancelled.result.cancelled, true);
  fixture.cancelled.release();
  const result = await cancelledReply;
  assert.equal(result.ok, true);
  assert.equal(result.result.cancelled, true);
  assert.ok(result.result.operationId === supportOperation);
  assert.equal(Object.hasOwn(result.result, "content"), false);
  assert.ok(cancelledProgress.join("") === cancelledPartial, "A late frame escaped as Support progress.");
  await Promise.race([fixture.cancelled.closed.promise, new Promise((_resolve, reject) => {
    AbortSignal.timeout(5_000).addEventListener("abort", () => reject(new Error("Cancelled provider stream did not close.")), { once: true });
  })]);

  const rejectedProgress = [];
  const rejectedSeen = Promise.withResolvers();
  const rejectedReply = complete(supportId, rejectedPrompt, randomUUID(), ({ delta }) => {
    rejectedProgress.push(delta);
    if (rejectedProgress.join("").includes(rejectedPartial)) rejectedSeen.resolve();
  });
  await waitForStreamEvent(rejectedSeen.promise, rejectedReply, "the Support delta before provider rejection");
  fixture.rejected.release();
  const rejected = await rejectedReply;
  assert.equal(rejected.ok, false);
  noDiagnosticMarkers(rejected.error, "Support terminal stream rejection");
  assert.ok(/local model reported a streaming error/i.test(rejected.error?.message ?? ""), "Expected fixed Support stream error guidance.");
  assert.ok(rejectedProgress.join("") === rejectedPartial, "A provider error escaped as visible progress.");

  fixture.ordinary.release();
  const ordinary = await ordinaryReply;
  assert.ok(ordinary.ok && ordinary.result.content === parallelReply, "The concurrent ordinary persona must complete independently.");
  assert.ok(ordinaryProgress.join("") === parallelReply);
  noDiagnosticMarkers([ordinary.result, ordinaryProgress], "ordinary persona stream");
  const ordinarySaved = await request("conversation.save", {
    title: "Parallel ordinary persona control", mode: "ChatBot", personaId: ordinaryId,
    messages: [{ role: "user", content: parallelPrompt }, { role: "assistant", content: ordinary.result.content }],
  });
  assert.equal(ordinarySaved.ok, true);
  const continuity = await request("persona.memory.list", { id: ordinaryId });
  assert.equal(continuity.ok, true);
  assert.ok(continuity.result.turns?.map(turn => turn.content).join("\n") === `${parallelPrompt}\n${parallelReply}`,
    "Ordinary persona recovery context must contain precisely its own turn.");
  noDiagnosticMarkers(continuity.result, "ordinary persona continuity");
  const memory = await request("memory.list", {});
  assert.equal(memory.ok, true);
  noDiagnosticMarkers(memory.result, "ordinary recovery memory");
  const history = await request("conversations.list", { scope: "persona", includeArchived: true });
  assert.equal(history.ok, true);
  assert.ok(history.result.some(thread => thread.id === ordinarySaved.result.id));
  noDiagnosticMarkers(history.result, "ordinary persona history");
  const backup = await request("workspace.backup.export", { categories: ["conversations", "personas"] });
  assert.equal(backup.ok, true);
  const payload = Buffer.from(JSON.parse(backup.result.content).data, "base64");
  assert.ok(payload.includes(Buffer.from(parallelReply)));
  noDiagnosticMarkers(payload, "workspace backup after stream cancellation");

  const invalid = await request("chat.complete", {
    provider: "Ollama", endpoint: "https://nonlocal-fixture.invalid/v1", model: "support-fixture-4b",
    personaId: supportId, streamResponse: true, messages: [{ role: "user", content: cancelledPrompt }],
  });
  assert.equal(invalid.ok, false);
  noDiagnosticMarkers(invalid.error, "invalid route response");
  assert.ok(/local loopback model endpoint|loopback endpoint/i.test(invalid.error?.message ?? ""), "Expected a local-only routing refusal.");
  const artifacts = await checkDiagnosticArtifacts("cancelled, rejected, and invalid streams");
  assert.equal(fixture.requests, 3);
  assert.equal(blockedNonLoopback, 0, "Invalid routing must fail before making a request.");
  cancellationFixture = null;
  console.log(`Support stream isolation passed: cancelled after a delta, late frame suppressed, provider rejection redacted, independent ordinary reply and continuity, invalid route refused before transport. Scanned ${artifacts.files} profile files (${artifacts.logFiles} log files).`);
}

async function checkProviderDiagnostics(endpoint, { holdOrdinaryReply = false } = {}) {
  const ordinaryHttpHoldMs = holdOrdinaryReply ? 3_250 : 0;
  const call = (personaId, prompt, provider = "Local API") => request("chat.complete", {
    provider, model: "support-fixture-4b", endpoint, personaId,
    timeoutSeconds: holdOrdinaryReply && diagnosticProbe.mode === "ordinary-http" ? 15 : 5,
    streamResponse: true, suppressProgressiveResearch: true, messages: [{ role: "user", content: prompt }],
  }, 25_000, (update) => {
    if (diagnosticProbe && typeof update?.delta === "string" && update.delta.length > 0) diagnosticProbe.progress += 1;
  }).catch(() => {
    const host = child.exitCode === null && child.signalCode === null ? "running" : "exited";
    throw new Error(`Agent Host did not return during ${diagnosticProbe.mode}: fixture requests=${diagnosticProbe.requests}, fixture responses sent=${diagnosticProbe.responsesSent}, host=${host}, response reader=${responseReaderClosed ? "closed" : "open"}, external attempts=${blockedNonLoopback}.`);
  });
  const supportId = "skai-local-support";
  const disclosures = [];
  const inspectSupportError = (response, surface) => {
    assert.equal(response.ok, false);
    if (hasDiagnosticMarkers(response.error)) disclosures.push(surface);
  };
  diagnosticProbe = { mode: "ordinary-http", path: "/v1/chat/completions", requests: 0, responsesSent: 0, progress: 0, ordinaryHttpHoldMs };
  const ordinary = await call("synthetic-character-continuity", diagnosticOrdinaryPrompt);
  assert.equal(ordinary.ok, false);
  assert.ok(ordinary.error?.message.includes("422"));
  assert.ok(ordinary.error?.message.includes(diagnosticOrdinaryBody), "Ordinary persona must retain the existing HTTP diagnostic.");
  const baseline = await checkDiagnosticArtifacts("ordinary HTTP baseline");

  diagnosticProbe.mode = "stall";
  const timedOut = await call(supportId, diagnosticSupportPrompt);
  assert.equal(timedOut.ok, false);
  assert.match(timedOut.error?.message ?? "", /did not complete within 5 seconds/);
  noDiagnosticMarkers(timedOut.error, "Support timeout response");
  const afterTimeout = await checkDiagnosticArtifacts("Support timeout");

  diagnosticProbe.mode = "support-http";
  const retriedError = await call(supportId, diagnosticSupportPrompt);
  inspectSupportError(retriedError, "Support compatible HTTP retry response");
  assert.match(retriedError.error?.message ?? "", /422/);
  diagnosticProbe.mode = "success";
  const compatibleRetry = await call(supportId, diagnosticSupportPrompt);
  assert.ok(compatibleRetry.ok && compatibleRetry.result.content === "Synthetic provider retry completed.");
  assert.equal(diagnosticProbe.progress, 1, "Only the successful completion should stream visible text.");

  const settings = await request("settings.save", {
    endpoint, provider: "Ollama", model: "support-fixture-4b", ollamaContextWindowTokens: 32_768,
  });
  assert.equal(settings.ok, true);
  diagnosticProbe.path = "/api/chat";
  diagnosticProbe.mode = "support-http";
  const nativeHttp = await call(supportId, diagnosticSupportPrompt, "Ollama");
  inspectSupportError(nativeHttp, "Support native HTTP response");
  assert.match(nativeHttp.error?.message ?? "", /422/);

  diagnosticProbe.mode = "native-stream-error";
  const nativeStream = await call(supportId, diagnosticSupportPrompt, "Ollama");
  inspectSupportError(nativeStream, "Support native stream error response");
  assert.equal(diagnosticProbe.progress, 1, "An error frame must not emit a visible text delta.");
  diagnosticProbe.mode = "success";
  const nativeRetry = await call(supportId, diagnosticSupportPrompt, "Ollama");
  assert.ok(nativeRetry.ok && nativeRetry.result.content === "Synthetic provider retry completed.");
  assert.equal(diagnosticProbe.progress, 2);
  assert.equal(diagnosticProbe.requests, 7, "All seven probes must reach the loopback provider exactly once.");
  const after = await checkDiagnosticArtifacts("Support retry and native failures");
  diagnosticProbe = null;
  assert.deepEqual(disclosures, [], "Support error replies must omit prompt text and provider-supplied diagnostics.");
  console.log(`provider diagnostics passed: 7 loopback requests, prompts absent from URL and headers, 5s timeout, redacted HTTP/stream errors, both retries succeeded, ordinary error detail preserved. Profile scans (files/log files): baseline ${baseline.files}/${baseline.logFiles}, timeout ${afterTimeout.files}/${afterTimeout.logFiles}, end ${after.files}/${after.logFiles}.`);
}

async function checkPrivacy(phase, ordinaryId) {
  for (const scope of ["standard", "persona"]) {
    const listed = await request("conversations.list", { scope, includeArchived: true });
    assert.equal(listed.ok, true);
    assertPrivateTextAbsent(listed.result, `${phase} ${scope} history`);
    for (const query of [supportPrompt, supportReply, supportSummary]) {
      const indexed = await request("conversations.search", { scope, query });
      assert.equal(indexed.ok, true);
      assert.deepEqual(indexed.result, [], `${phase}: Support content was searchable`);
    }
  }
  const control = await request("conversations.search", { scope: "persona", query: ordinarySentinel });
  assert.equal(control.ok, true);
  assert.ok(control.result.some(item => item.id === ordinaryId), `${phase}: ordinary persona stopped being searchable`);
  for (const [method, params] of [
    ["memory.list", {}], ["corpus.list", {}], ["chat.queue.list", {}],
    ["support.bundle.export", { sections: ["activity", "storage"] }],
    ["conversations.export", { includeArchived: true }],
    ["workspace.backup.export", { categories: ["conversations", "personas"] }],
  ]) {
    const response = await request(method, params);
    assert.equal(response.ok, true, `${phase}: ${method} failed`);
    const value = method === "workspace.backup.export"
      ? Buffer.from(JSON.parse(response.result.content).data, "base64")
      : response.result;
    assertPrivateTextAbsent(value, `${phase} ${method}`);
  }
  for (const entry of fs.readdirSync(profile, { recursive: true, withFileTypes: true })) {
    if (entry.isFile()) {
      const file = path.join(entry.parentPath, entry.name);
      assertPrivateTextAbsent(fs.readFileSync(file), `${phase} ${path.relative(profile, file)}`);
    }
  }
  assertPrivateTextAbsent(stderr, `${phase} Agent Host stderr`);
}

async function checkExportsDuringSupportReply() {
  const exported = await request("conversations.export", { includeArchived: true });
  assert.equal(exported.ok, true);
  assert.ok(exported.result.markdown.includes(ordinaryExportSentinel), "ordinary chat must appear in Markdown export");
  assertPrivateTextAbsent(exported.result, "live Support / conversation export");

  const backup = await request("workspace.backup.export", { categories: ["conversations", "personas"] });
  assert.equal(backup.ok, true);
  const payload = Buffer.from(JSON.parse(backup.result.content).data, "base64");
  assert.ok(payload.includes(Buffer.from(ordinarySentinel)), "ordinary persona turn must appear in workspace backup");
  assertPrivateTextAbsent(payload, "live Support / workspace backup");

  const memory = await request("memory.export", {});
  assert.equal(memory.ok, true);
  assertPrivateTextAbsent(memory.result, "live Support / memory export");

  const corpus = await request("corpus.list", { scope: "workspace" });
  assert.equal(corpus.ok, true);
  assert.ok(corpus.result.some(document => document.content.includes(ordinaryCorpusSentinel)),
    "an ordinary reference must still be visible in the document corpus");
  assertPrivateTextAbsent(corpus.result, "live Support / document corpus");
  for (const query of [supportPrompt, supportReply]) {
    const hits = await request("corpus.search", { scope: "workspace", query });
    assert.equal(hits.ok, true);
    assertPrivateTextAbsent(hits.result, "live Support / corpus search");
  }
}

function startHost() {
  child = spawn(hostProgram, hostArgs, { cwd: profile, env, stdio: ["pipe", "pipe", "pipe"], windowsHide: true });
  reader = readline.createInterface({ input: child.stdout });
  const startedReader = reader;
  responseReaderClosed = false;
  reader.once("close", () => { if (reader === startedReader) responseReaderClosed = true; });
  child.stderr.on("data", chunk => { stderr += chunk.toString(); });
  reader.on("line", line => {
    try {
      const response = JSON.parse(line);
      const slot = pending.get(response.id);
      if (!slot) return;
      if (response.kind === "progress") slot.onProgress?.(response.result);
      else { pending.delete(response.id); slot.resolve(response); }
    } catch { /* the request timeout reports malformed host output */ }
  });
}

async function stopHost() {
  const stoppingHost = child;
  const stoppingReader = reader;
  if (!stoppingHost) return;

  try {
    if (stoppingHost.exitCode === null && stoppingHost.signalCode === null) {
      await new Promise((resolve, reject) => {
        const onExit = () => { clearTimeout(deadline); resolve(); };
        const deadline = setTimeout(() => {
          stoppingHost.removeListener("exit", onExit);
          reject(new Error("The disposable Agent Host did not exit within 3 seconds."));
        }, 3_000);
        stoppingHost.once("exit", onExit);
        stoppingHost.kill();
      });
    }
  } finally {
    stoppingReader?.close();
    if (child === stoppingHost && (stoppingHost.exitCode !== null || stoppingHost.signalCode !== null)) {
      child = null;
      reader = null;
    }
  }
}

function request(method, params, timeoutMs = 15_000, onProgress) {
  const id = `support-smoke-${nextId++}`;
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => { pending.delete(id); reject(new Error(`Timed out waiting for ${method}.`)); }, timeoutMs);
    pending.set(id, { onProgress, resolve: value => { clearTimeout(timer); resolve(value); } });
    child.stdin.write(`${JSON.stringify({ v: 1, id, method, params })}\n`);
  });
}

function startFixture() {
  const server = http.createServer((req, res) => {
    if (!req.url?.startsWith("/")) {
      blockedNonLoopback += 1;
      res.writeHead(403).end();
      return;
    }
    let body = "";
    req.on("data", chunk => { body += chunk; });
    req.on("end", () => {
      if (workshopFixture) {
        workshopFixture.handle(req, res, body);
        return;
      }
      if (cancellationFixture) {
        assert.equal(req.url, "/api/chat");
        assert.equal(req.method, "POST");
        noDiagnosticMarkers([req.url, req.rawHeaders], "cancellation fixture request metadata");
        const parsed = JSON.parse(body);
        const prompt = parsed.messages.findLast(message => message.role === "user")?.content;
        const probe = cancellationFixture;
        const mode = prompt === cancelledPrompt ? "cancelled" : prompt === rejectedPrompt ? "rejected"
          : prompt === parallelPrompt ? "ordinary" : null;
        assert.ok(mode, "Unexpected synthetic persona request during stream cancellation.");
        const stream = probe[mode];
        probe.requests += 1;
        res.once("close", stream.closed.resolve);
        res.writeHead(200, { "content-type": "application/x-ndjson" });
        res.flushHeaders();
        const frame = content => `${JSON.stringify({ message: { content } })}\n`;
        if (mode === "cancelled") res.write(frame(cancelledPartial));
        if (mode === "rejected") res.write(frame(rejectedPartial));
        stream.release = () => {
          if (res.destroyed) return;
          if (mode === "rejected") res.end(`${JSON.stringify({ error: rejectedError })}\n`);
          else res.end(frame(mode === "cancelled" ? cancelledLate : parallelReply));
        };
        stream.ready.resolve();
        return;
      }
      if (diagnosticProbe) {
        const probe = diagnosticProbe;
        res.once("finish", () => { probe.responsesSent += 1; });
        assert.equal(req.url, probe.path);
        assert.equal(req.method, "POST");
        noDiagnosticMarkers([req.url, req.rawHeaders], "loopback request metadata");
        const expectedPrompt = probe.mode === "ordinary-http" ? diagnosticOrdinaryPrompt : diagnosticSupportPrompt;
        const parsed = JSON.parse(body);
        assert.ok(parsed.messages.some(message => message.role === "user" && message.content === expectedPrompt),
          "The disposable provider must actually receive the intended synthetic prompt in the body.");
        probe.requests += 1;
        if (probe.mode === "stall") {
          res.writeHead(200, { "content-type": "text/event-stream" });
          res.flushHeaders();
          const safetyStop = setTimeout(() => res.end(": synthetic stall ended\n\n"), 8_000);
          res.once("close", () => clearTimeout(safetyStop));
          return;
        }
        if (probe.mode.endsWith("-http")) {
          const isSupport = probe.mode === "support-http";
          const failure = JSON.stringify({ error: { message: `${expectedPrompt} ${isSupport ? diagnosticSupportBody : diagnosticOrdinaryBody}` } });
          res.writeHead(422, isSupport ? diagnosticSupportReason : "Synthetic ordinary diagnostic", {
            "content-type": "application/json", "content-length": Buffer.byteLength(failure), connection: "close",
          });
          if (probe.mode === "ordinary-http" && probe.ordinaryHttpHoldMs) {
            setTimeout(() => { if (!res.destroyed) res.end(failure); }, probe.ordinaryHttpHoldMs);
          } else res.end(failure);
          return;
        }
        if (probe.mode === "native-stream-error") {
          res.writeHead(200, { "content-type": "application/x-ndjson" });
          res.end(`${JSON.stringify({ error: `${expectedPrompt} ${diagnosticStreamError}` })}\n`);
          return;
        }
        const content = "Synthetic provider retry completed.";
        res.writeHead(200, { "content-type": probe.path === "/api/chat" ? "application/x-ndjson" : "text/event-stream" });
        res.end(probe.path === "/api/chat"
          ? `${JSON.stringify({ message: { content }, done: true })}\n`
          : `data: ${JSON.stringify({ choices: [{ delta: { content } }] })}\n\ndata: [DONE]\n\n`);
        return;
      }
      if (req.url !== "/v1/chat/completions") { res.writeHead(404).end(); return; }
      const parsed = JSON.parse(body);
      assert.ok(["support-fixture-4b", "support-fixture-9b", "support-fixture-27b"].includes(parsed.model), `unexpected support fixture model: ${parsed.model}`);
      assert.ok(parsed.messages.some(message => message.role === "system"), "support persona must inject a bounded system instruction");
      if (parsed.messages.some(message => String(message.content).includes("You are Skai's local support companion"))) {
        supportMemoryBoundaryChecks += 1;
        assert.ok(!parsed.messages.some(message => typeof message.content === "string" && message.content.includes(globalMemorySentinel)),
          "explicitly enabled global memory must remain excluded from Skai Support prompts");
      }
      res.writeHead(200, { "content-type": "text/event-stream" });
      const syntheticPersona = parsed.messages.some(message => typeof message.content === "string" && message.content.includes("Synthetic Host"));
      const isSummary = parsed.messages.some(message => String(message.content).startsWith("Summarize this earlier conversation transcript."));
      if (isSummary) summaryRequests += 1;
      if (parsed.messages.some(message => String(message.content).includes(supportSummary))) completionsWithSummary += 1;
      const content = isSummary ? supportSummary
        : parsed.messages.some(message => String(message.content).includes(supportPrompt)) ? supportReply
        : syntheticPersona
        ? "I'm an AI simulation of Synthetic Host, a public speaker. I don't actually have any family or personal life to share."
        : "Local support fixture reply.";
      res.write(`data: ${JSON.stringify({ choices: [{ delta: { content } }] })}\n\n`);
      const finish = () => res.end("data: [DONE]\n\n");
      if (parsed.messages.some(message => String(message.content).includes(liveExportProbe))) releaseHeldReply = finish;
      else finish();
    });
  });
  server.on("connect", (_request, socket) => { blockedNonLoopback += 1; socket.destroy(); });
  return new Promise(resolve => server.listen(0, "127.0.0.1", () => resolve(server)));
}

async function run() {
  const workshopSource = fs.readFileSync(path.join(root, "apps/desktop/src/features/personas/PersonaWorkshopPage.tsx"), "utf8");
  const chatSource = fs.readFileSync(path.join(root, "services/agent-host/Protocol/AgentHostLoop.Chat.cs"), "utf8");
  const notesContract = fs.readFileSync(path.join(root, "native/SkaiDesktop.Core/Infrastructure/SupportPersonaNotesStore.cs"), "utf8");
  for (const marker of ["support.persona.install", "support.persona.remove", "support.persona.status", "support-thread-", "if (!isLocalSupport) await persistUserMessage", "if (isLocalSupport)"]) {
    assert.ok(workshopSource.includes(marker), `Persona Workshop contract missing: ${marker}`);
  }
  assert.ok(chatSource.includes("!documentsOnly && !isLocalSupportPersona && CreateSettingsStore().Load().MemoryInjectionEnabled"), "support chat must not inject ordinary memory");
  assert.ok(chatSource.includes("activePersona?.PersonalContinuityEnabled == true && !isLocalSupportPersona"), "support chat must not persist persona continuity");
  for (const marker of ["ISupportPersonaNotesStore", "HasOsManagedKey", "UnavailableSupportPersonaNotesStore", "SQLCipher", "PlatformNotSupportedException"]) {
    assert.ok(notesContract.includes(marker), `Encrypted notes contract missing: ${marker}`);
  }
  const packageProps = fs.readFileSync(path.join(root, "native/Directory.Packages.props"), "utf8");
  assert.doesNotMatch(packageProps, /sqlite|sqlcipher/i, "the prototype must not imply an unreviewed SQLite/SQLCipher dependency is available");
  const server = await startFixture();
  const origin = `http://127.0.0.1:${server.address().port}`;
  const endpoint = `${origin}/v1`;
  for (const key of ["HTTP_PROXY", "HTTPS_PROXY", "ALL_PROXY"]) {
    env[key] = origin;
    if (process.platform !== "win32") env[key.toLowerCase()] = origin;
  }
  env.NO_PROXY = "127.0.0.1,localhost,[::1]";
  if (process.platform !== "win32") env.no_proxy = env.NO_PROXY;
  startHost();
  try {
    if (process.argv.includes("--notes-lifecycle-only")) {
      await checkUnavailableNotesLifecycle({
        request, profile, readStderr: () => stderr,
        restartHost: async () => { await stopHost(); startHost(); },
      });
      assert.equal(blockedNonLoopback, 0, "The offline host attempted an external connection.");
      return;
    }
    if (workshopFixture) {
      await checkWorkshop({
        root, profile, endpoint, request, fixture: workshopFixture,
        restartHost: async () => { await stopHost(); startHost(); },
      });
      assert.equal(blockedNonLoopback, 0, "The offline host attempted an external connection.");
      return;
    }
    const initial = await request("support.persona.status", {});
    assert.equal(initial.ok, true);
    assert.equal(initial.result.installed, true, "the built-in Support persona must be present on first run");
    assert.equal(initial.result.localOnly, true);
    assert.equal(initial.result.persona.id, "skai-local-support");

    const installed = await request("support.persona.install", {});
    assert.equal(installed.ok, true);
    assert.equal(installed.result.installed, true);
    assert.equal(installed.result.created, false, "install is idempotent for the built-in persona");
    assert.equal(installed.result.localOnly, true);
    assert.equal(installed.result.persona.id, "skai-local-support");

    const listed = await request("persona.list", {});
    assert.ok(listed.result.personas.some(persona => persona.id === "skai-local-support"));

    const defaultSettings = await request("settings.get", {});
    assert.equal(defaultSettings.ok, true);
    assert.equal(defaultSettings.result.memoryInjectionEnabled, false, "global memory injection stays off by default on a fresh profile");
    const enableGlobalMemory = await request("settings.save", { memoryInjectionEnabled: true });
    assert.equal(enableGlobalMemory.ok, true);
    assert.equal(enableGlobalMemory.result.memoryInjectionEnabled, true);
    const globalMemory = await request("memory.save", {
      content: globalMemorySentinel, scope: "global", source: "Synthetic Support privacy regression", approvalId: "synthetic-approval",
    });
    assert.equal(globalMemory.ok, true);
    const listedMemory = await request("memory.list", {});
    assert.ok(listedMemory.ok && listedMemory.result.some(entry => entry.content === globalMemorySentinel && entry.enabled),
      "the regression fixture must prove the global note is enabled before Support chat");

    const notesStatus = await request("support.notes.status", {});
    assert.equal(notesStatus.ok, true);
    assert.equal(notesStatus.result.available, false);
    assert.equal(notesStatus.result.encrypted, false);
    assert.equal(notesStatus.result.backend, "none");
    assert.match(notesStatus.result.reason, /SQLCipher|encrypted/i);
    const noteSave = await request("support.notes.save", { personaId: "skai-local-support", kind: "fact", content: noteSentinel });
    assert.equal(noteSave.ok, false);
    assertPrivateTextAbsent(noteSave.error, "notes save error");
    assert.match(noteSave.error?.message ?? "", /SQLCipher|encrypted/i);
    const noteList = await request("support.notes.list", { personaId: "skai-local-support" });
    assert.equal(noteList.ok, false);

    for (const model of ["support-fixture-4b", "support-fixture-9b", "support-fixture-27b"]) {
      const localReply = await request("chat.complete", {
        provider: "Ollama",
        endpoint,
        model,
        personaId: "skai-local-support",
        messages: [{ role: "user", content: `Small-model matrix probe for ${model}.` }],
        responseMode: "think",
      });
      assert.equal(localReply.ok, true);
      assert.equal(localReply.result.content, "Local support fixture reply.");
    }

    const syntheticPersona = await request("persona.save", { persona: {
      id: "synthetic-character-continuity",
      name: "Synthetic Host",
      sourceMode: "public-research",
      subjectType: "person",
      roles: "a public speaker",
      voice: "warm and direct",
      progressiveResearchEnabled: false,
      sources: [{ title: "Synthetic public profile", url: "https://example.invalid/synthetic-profile", type: "Biography", excerpt: "Synthetic Host is a public speaker." }],
    } });
    assert.equal(syntheticPersona.ok, true);
    if (process.argv.includes("--provider-diagnostics-only")) {
      await checkProviderDiagnostics(endpoint);
      assert.equal(blockedNonLoopback, 0, "The offline host attempted an external HTTP connection.");
      return;
    }
    if (process.argv.includes("--provider-restart-only")) {
      await stopHost();
      startHost();
      await checkProviderDiagnostics(endpoint, { holdOrdinaryReply: true });
      assert.equal(blockedNonLoopback, 0, "The offline host attempted an external HTTP connection.");
      return;
    }
    if (process.argv.includes("--provider-cancellation-only")) {
      await checkCancelledSupportStream(endpoint);
      return;
    }
    const continuityProbe = await request("chat.complete", {
      provider: "Ollama",
      endpoint,
      model: "support-fixture-4b",
      personaId: "synthetic-character-continuity",
      messages: [{ role: "user", content: "How are your kids?" }],
    });
    assert.equal(continuityProbe.ok, true);
    assert.doesNotMatch(continuityProbe.result.content, /AI simulation|don't actually have any family/i, "ordinary persona output must not break into generic simulation metadata");

    const ordinary = await request("conversation.save", {
      title: "Ordinary persona control", mode: "ChatBot", personaId: "synthetic-character-continuity",
      messages: [{ role: "user", content: ordinarySentinel }, { role: "assistant", content: continuityProbe.result.content }],
    });
    assert.equal(ordinary.ok, true);
    const standard = await request("conversation.save", {
      title: "Ordinary Markdown export control", mode: "ChatBot",
      messages: [{ role: "user", content: ordinaryExportSentinel }],
    });
    assert.equal(standard.ok, true);
    const document = await request("corpus.upsert", {
      title: "Ordinary reference control", source: "Synthetic local fixture",
      content: ordinaryCorpusSentinel, scope: "workspace",
    });
    assert.equal(document.ok, true);

    let seenDelta;
    let streamed = "";
    let terminalReceived = false;
    const progress = new Promise(resolve => { seenDelta = resolve; });
    const inFlightReply = request("chat.complete", {
      provider: "Ollama", endpoint, model: "support-fixture-4b", personaId: "skai-local-support",
      streamResponse: true, messages: [{ role: "user", content: `${supportPrompt} ${liveExportProbe}` }],
    }, 20_000, ({ delta }) => {
      streamed += delta;
      if (streamed.includes(supportReply)) seenDelta();
    });
    await Promise.race([progress, inFlightReply.then(() => {
      terminalReceived = true;
      throw new Error("Support finished before the live export probe observed a streamed reply.");
    })]);
    assert.equal(typeof releaseHeldReply, "function");
    try {
      await checkExportsDuringSupportReply();
      assert.equal(terminalReceived, false, "Support must still be in progress when the export checks finish");
    } finally {
      releaseHeldReply();
      releaseHeldReply = undefined;
    }
    const sent = await inFlightReply;
    assert.equal(sent.ok, true);
    assert.equal(sent.result.content, supportReply);
    console.log("live Support export isolation passed while the reply was held open: Markdown, workspace backup, memory export, and corpus read/search");
    assert.equal(summaryRequests, 0, "short control should not need compaction");
    const longHistory = Array.from({ length: 42 }, (_, index) => ({
      role: index % 2 === 0 ? "user" : "assistant",
      content: "Synthetic earlier conversation. ".repeat(6_100),
    }));
    const compacted = await request("chat.complete", {
      provider: "Local API", endpoint, model: "support-fixture-4b", personaId: "skai-local-support",
      messages: [...longHistory, { role: "user", content: supportPrompt }],
    });
    assert.equal(compacted.ok, true, compacted.error?.message);
    assert.equal(compacted.result.content, supportReply);
    assert.equal(summaryRequests, 1, "long Support history must actually generate the synthetic summary");
    assert.equal(completionsWithSummary, 1, "the local completion must actually receive the synthetic summary");
    await checkPrivacy("after Support reply", ordinary.result.id);
    await stopHost();
    startHost();
    const afterSendRestart = await request("support.persona.status", {});
    assert.equal(afterSendRestart.result.installed, true, "restart preserves the profile, not the transcript");
    const forget = await request("support.notes.remove", { personaId: "skai-local-support", id: "synthetic-note" });
    assert.equal(forget.ok, false);
    assert.match(forget.error.message, /SQLCipher|encrypted/i);
    const clear = await request("support.notes.clear", { personaId: "skai-local-support" });
    assert.equal(clear.ok, false);
    assert.match(clear.error.message, /SQLCipher|encrypted/i);
    await checkPrivacy("after host restart and refused Forget/Clear", ordinary.result.id);

    const noModel = await request("chat.complete", {
      provider: "Ollama",
      endpoint,
      model: "",
      personaId: "skai-local-support",
      messages: [{ role: "user", content: "No model must fail closed." }],
    });
    assert.equal(noModel.ok, false);
    assert.match(noModel.error?.message ?? "", /model/i);

    const saveAttempt = await request("conversation.save", {
      title: "Synthetic support history must stay transient",
      personaId: "skai-local-support",
      messages: [{ role: "user", content: "SYNTHETIC_SUPPORT_CONVERSATION_SENTINEL" }],
    });
    assert.equal(saveAttempt.ok, false, "ordinary conversation.save must reject the reserved Support identity");
    assert.doesNotMatch(saveAttempt.error?.message ?? "", /SYNTHETIC_SUPPORT_CONVERSATION_SENTINEL/);

    // Simulate a legacy or hand-edited store entry in this disposable profile.
    // Read/list/export/backup boundaries must still hide it without affecting a normal chat.
    const currentConversations = JSON.parse(fs.readFileSync(env.SRAI_CONVERSATIONS_PATH, "utf8"));
    fs.writeFileSync(env.SRAI_CONVERSATIONS_PATH, JSON.stringify([
      ...currentConversations,
      { id: "synthetic-support-leak", title: "Synthetic support leak", personaId: "skai-local-support", personaName: "Local Support", messages: [{ role: "assistant", content: "SYNTHETIC_SUPPORT_LEAK_SENTINEL" }] },
      { id: "synthetic-normal-chat", title: "Synthetic normal chat", messages: [{ role: "user", content: "SYNTHETIC_NORMAL_CHAT_SENTINEL" }] },
    ], null, 2));

    const personaThreads = await request("conversations.list", { scope: "persona" });
    assert.equal(personaThreads.ok, true);
    assert.ok(!personaThreads.result.some(thread => thread.personaId === "skai-local-support"), "support content must not enter the conversation store");
    const standardThreads = await request("conversations.list", { scope: "standard", includeArchived: true });
    assert.equal(standardThreads.ok, true);
    assert.ok(standardThreads.result.some(thread => thread.id === "synthetic-normal-chat"), "ordinary conversations must remain visible");
    assert.ok(!standardThreads.result.some(thread => thread.id === "synthetic-support-leak"), "reserved Support conversations must stay out of ordinary history");
    const exported = await request("conversations.export", { includeArchived: true });
    assert.equal(exported.ok, true);
    assert.match(exported.result.markdown ?? "", /SYNTHETIC_NORMAL_CHAT_SENTINEL/);
    assert.doesNotMatch(exported.result.markdown ?? "", /SYNTHETIC_SUPPORT_LEAK_SENTINEL|skai-local-support/);
    const backup = await request("workspace.backup.export", { categories: ["conversations", "personas"] });
    assert.equal(backup.ok, true);
    const backupEnvelope = JSON.parse(backup.result.content);
    const backupPlaintext = Buffer.from(backupEnvelope.data, "base64").toString("utf8");
    assert.doesNotMatch(backupPlaintext, /SYNTHETIC_SUPPORT_LEAK_SENTINEL|skai-local-support/);
    assert.match(backupPlaintext, /SYNTHETIC_NORMAL_CHAT_SENTINEL/);

    const remote = await request("chat.complete", {
      provider: "OpenAI",
      endpoint: "https://api.example.invalid/v1",
      model: "support-fixture-9b",
      personaId: "skai-local-support",
      messages: [{ role: "user", content: "This must be rejected." }],
    });
    assert.equal(remote.ok, false);
    assert.match(remote.error?.message ?? "", /local model provider and loopback endpoint|local loopback model endpoint/i);

    await checkProviderDiagnostics(endpoint);

    const removed = await request("support.persona.remove", {});
    assert.equal(removed.ok, true);
    assert.equal(removed.result.removed, true);
    const after = await request("support.persona.status", {});
    assert.equal(after.result.installed, false);
    await stopHost();
    startHost();
    const afterRestart = await request("support.persona.status", {});
    assert.equal(afterRestart.ok, true);
    assert.equal(afterRestart.result.installed, false);
    await checkPrivacy("after Support removal and host restart", ordinary.result.id);
    assert.equal(blockedNonLoopback, 0, "The offline host attempted an external HTTP connection.");
    assert.ok(supportMemoryBoundaryChecks > 0, "the loopback fixture must observe and check an actual Support prompt");
    console.log("support privacy passed: real host reply, plaintext/profile and index scan, restart, blocked Forget/Clear, removal, ordinary persona positive control");
    console.log("support persona smoke passed: built-in -> 4B/9B/27B local matrix -> no-model fail-closed -> isolated export -> removal -> restart");
  } finally {
    releaseHeldReply?.();
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
    await stopHost();
    if (stderr.trim()) console.error("The Agent Host emitted stderr. Raw output was withheld.");
  }
}

run().catch(async error => {
  console.error(error.stack || error);
  await stopHost();
  process.exitCode = 1;
}).finally(() => {
  const expectedParent = fs.realpathSync(os.tmpdir());
  const resolved = fs.realpathSync(profile);
  assert.equal(path.dirname(resolved), expectedParent);
  assert.ok(path.basename(resolved).startsWith("skai-support-persona-profile-"));
  fs.rmSync(resolved, { recursive: true, force: true, maxRetries: 3 });
}).catch(error => { console.error(error); process.exitCode = 1; });
