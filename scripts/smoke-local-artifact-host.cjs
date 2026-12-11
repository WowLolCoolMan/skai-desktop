const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const crypto = require("node:crypto");
const readline = require("node:readline");
const { spawn } = require("node:child_process");

const root = path.resolve(__dirname, "..");
const profile = fs.mkdtempSync(path.join(os.tmpdir(), "skai-artifact-host-"));
const hostAssembly = path.join(root, "services", "agent-host", "bin", "Debug", "net10.0", "SkaiDesktop.AgentHost.dll");
if (!fs.existsSync(hostAssembly)) throw new Error(`Build Agent Host first with --no-restore: ${hostAssembly}`);
const env = {
  ...process.env,
  SRAI_SETTINGS_PATH: path.join(profile, "settings.json"),
  SRAI_CONVERSATIONS_PATH: path.join(profile, "conversations.json"),
  SRAI_TASKS_PATH: path.join(profile, "tasks.json"),
  SRAI_OPERATIONS_PATH: path.join(profile, "operations.json"),
  SRAI_SCHEDULED_TASKS_PATH: path.join(profile, "scheduled.json"),
  SRAI_PROJECTS_PATH: path.join(profile, "projects.json"),
  SRAI_CORPUS_PATH: path.join(profile, "corpus.json"),
  SRAI_CHAT_QUEUE_PATH: path.join(profile, "queue.json"),
  SRAI_MCP_CONNECTIONS_PATH: path.join(profile, "mcp.json"),
  SRAI_GITHUB_CREDENTIAL_PATH: path.join(profile, "github.bin"),
  SRAI_LOCAL_ARTIFACTS_PATH: path.join(profile, "artifacts"),
  SKAI_SKIP_LEGACY_DATA_MIGRATION: "true",
};

let sequence = 0;
function startHost() {
  const child = spawn("dotnet", [hostAssembly, "--stdio"], { cwd: root, env, stdio: ["pipe", "pipe", "pipe"], windowsHide: true });
  const input = readline.createInterface({ input: child.stdout });
  const pending = new Map();
  let stderr = "";
  child.stderr.on("data", (chunk) => { stderr += chunk.toString(); });
  input.on("line", (line) => {
    try {
      const response = JSON.parse(line);
      const resolve = pending.get(response.id);
      if (resolve && response.kind !== "progress") { pending.delete(response.id); resolve(response); }
    } catch { /* timeout reports invalid protocol output */ }
  });
  return {
    child,
    request(method, params) {
      const id = `artifact-smoke-${++sequence}`;
      child.stdin.write(`${JSON.stringify({ v: 1, id, method, params })}\n`);
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => { pending.delete(id); reject(new Error(`Timed out waiting for ${method}: ${stderr}`)); }, 10_000);
        pending.set(id, (response) => { clearTimeout(timer); resolve(response); });
      });
    },
    stop() {
      input.close();
      child.stdin.end();
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error(`Agent Host did not exit after stdin closed: ${stderr}`)), 10_000);
        child.once("exit", (code) => { clearTimeout(timer); code === 0 ? resolve() : reject(new Error(`Agent Host exited ${code}: ${stderr}`)); });
      });
    },
  };
}

async function main() {
  let host;
  try {
    host = startHost();
    const health = await host.request("runtime.health", {});
    const methods = health.result?.capabilities ?? health.result?.methods ?? [];
    if (!health.ok || !JSON.stringify(health.result).includes("artifact.local.start")) throw new Error("Agent Host did not advertise the typed local artifact run methods.");
    const conversationId = "disposable-chat";
    const startArgs = { conversationId, operationKey: "pawn-request-1", artifactType: "chess-pawn", format: "obj" };
    const started = await host.request("artifact.local.start", startArgs);
    if (!started.ok || started.result.status !== "running" || !started.result.events.some((event) => event.type === "artifact.progress")) throw new Error("Artifact run did not start with durable progress.");
    const duplicate = await host.request("artifact.local.start", startArgs);
    if (!duplicate.ok || duplicate.result.runId !== started.result.runId) throw new Error("Duplicate start was not idempotent.");
    const wrongOwner = await host.request("artifact.local.status", { runId: started.result.runId, conversationId: "other-chat" });
    if (wrongOwner.ok) throw new Error("Artifact status leaked across conversations.");
    await host.stop();
    host = null;

    host = startHost();
    const interrupted = await host.request("artifact.local.status", { runId: started.result.runId, conversationId });
    if (!interrupted.ok || interrupted.result.status !== "interrupted") throw new Error("Host reopen did not mark in-flight work interrupted.");
    const artifact = Buffer.from("o chess-pawn\nv 0 0 0\nv 1 0 0\nv 0 1 0\nf 1 2 3\n", "utf8");
    const payload = { kind: "download", fileName: "chess-pawn.obj", mediaType: "model/obj", contentBase64: artifact.toString("base64"), sizeBytes: artifact.length, sha256: crypto.createHash("sha256").update(artifact).digest("hex") };
    const noImplicitReplay = await host.request("artifact.local.status", { runId: started.result.runId, conversationId });
    if (noImplicitReplay.result.status !== "interrupted" || noImplicitReplay.result.artifact) throw new Error("Interrupted work was replayed or produced an unrequested file.");
    const retried = await host.request("artifact.local.retry", { runId: started.result.runId, conversationId, operationKey: "pawn-request-retry-1" });
    if (!retried.ok || retried.result.parentRunId !== started.result.runId || retried.result.rootRunId !== started.result.runId) throw new Error("Explicit retry did not preserve lineage.");
    const completed = await host.request("artifact.local.complete", { runId: retried.result.runId, conversationId, artifact: payload });
    if (!completed.ok || completed.result.status !== "completed" || completed.result.artifact?.sha256 !== payload.sha256) throw new Error("Typed protocol did not complete a validated local artifact.");
    const again = await host.request("artifact.local.complete", { runId: retried.result.runId, conversationId, artifact: payload });
    if (!again.ok || again.result.artifact?.sha256 !== payload.sha256) throw new Error("Repeated completion was not idempotent.");
    const cancelStart = await host.request("artifact.local.start", { conversationId, operationKey: "pawn-request-cancel", artifactType: "chess-pawn", format: "obj" });
    const cancelled = await host.request("artifact.local.cancel", { runId: cancelStart.result.runId, conversationId });
    if (!cancelled.ok || cancelled.result.status !== "cancelled") throw new Error("Protocol cancellation did not persist.");
    const lateResult = await host.request("artifact.local.complete", { runId: cancelStart.result.runId, conversationId, artifact: payload });
    if (lateResult.ok) throw new Error("Protocol accepted output after cancellation.");
    await host.stop();
    host = null;

    const outputFiles = fs.readdirSync(env.SRAI_LOCAL_ARTIFACTS_PATH);
    if (outputFiles.length !== 1 || !outputFiles[0].endsWith(".obj")) throw new Error(`Expected exactly one managed output, got ${outputFiles.join(", ")}`);
    const journal = JSON.parse(fs.readFileSync(env.SRAI_OPERATIONS_PATH, "utf8"));
    if (journal.runs.some((run) => run.modelProvider !== "local" || run.endpointPrivacy !== "local")) throw new Error("Local artifact provenance was not kept local.");
    if (fs.existsSync(env.SRAI_PROJECTS_PATH)) throw new Error("Local artifact run unexpectedly created or changed the project store.");
    console.log(JSON.stringify({ ok: true, isolatedAgentHostProtocol: true, start: started.result.status, reopened: interrupted.result.status, retried: retried.result.runId, completed: completed.result.status, cancelled: cancelled.result.status, outputFiles, projectStoreCreated: false, providerCalls: 0, profile: "disposable temp directory" }, null, 2));
  } finally {
    if (host) await host.stop().catch(() => {});
    fs.rmSync(profile, { recursive: true, force: true, maxRetries: 4, retryDelay: 150 });
  }
}

main().catch((error) => { console.error(error.stack || error); process.exitCode = 1; });
