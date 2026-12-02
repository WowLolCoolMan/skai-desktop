#!/usr/bin/env node

/* Disposable protocol acceptance for the Chatterbox Nano removal contract.
 * This intentionally creates only marker-shaped fixture files; it never
 * touches the user's installed voice runtime or downloads model weights. */

const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawn, execFileSync } = require("node:child_process");
const readline = require("node:readline");
const { ensureSmokeAgentHostBuild } = require("./smoke-agent-host-build.cjs");

const root = path.resolve(__dirname, "..");
const tempRoot = os.tmpdir();
const profileRoot = fs.mkdtempSync(path.join(tempRoot, "chatterbox-remove-smoke-"));
const voiceRoot = path.join(profileRoot, "voice");
const runtimeRoot = path.join(voiceRoot, "ChatterboxNano");
const modelFiles = [
  "added_tokens.json", "conds.pt", "merges.txt", "s3gen_meanflow.safetensors",
  "special_tokens_map.json", "t3_nano_v1.safetensors", "tokenizer_config.json",
  "ve.safetensors", "vocab.json",
];
fs.mkdirSync(path.join(runtimeRoot, "venv", process.platform === "win32" ? "Scripts" : "bin"), { recursive: true });
fs.writeFileSync(path.join(runtimeRoot, "installed.json"), "{}");
fs.writeFileSync(path.join(runtimeRoot, "venv", process.platform === "win32" ? "Scripts/python.exe" : "bin/python"), "");
for (const file of modelFiles) {
  const target = path.join(runtimeRoot, file);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, "");
}

const env = {
  ...process.env,
  SKAI_VOICE_ROOT: voiceRoot,
  SKAI_SKIP_LEGACY_DATA_MIGRATION: "true",
  SRAI_SETTINGS_PATH: path.join(profileRoot, "settings.json"),
  SRAI_MCP_CONNECTIONS_PATH: path.join(profileRoot, "mcp-connections.json"),
  SRAI_CONVERSATIONS_PATH: path.join(profileRoot, "conversations.json"),
  SRAI_TASKS_PATH: path.join(profileRoot, "agent-tasks.json"),
  SRAI_SCHEDULED_TASKS_PATH: path.join(profileRoot, "scheduled-tasks.json"),
  SRAI_PROJECTS_PATH: path.join(profileRoot, "projects.json"),
  SRAI_CORPUS_PATH: path.join(profileRoot, "document-corpus.json"),
};
const hostAssembly = ensureSmokeAgentHostBuild(root);
const child = spawn(hostAssembly.replace(/\.dll$/i, ".exe"), ["--stdio"], {
  cwd: root, env, stdio: ["pipe", "pipe", "pipe"], windowsHide: true,
});
const reader = readline.createInterface({ input: child.stdout });
const pending = new Map();
let nextId = 1;
let stderr = "";
child.stderr.on("data", chunk => { stderr = (stderr + chunk.toString()).slice(-8_000); });
reader.on("line", line => {
  try {
    const response = JSON.parse(line);
    const resolve = pending.get(response.id);
    if (resolve) { pending.delete(response.id); resolve(response); }
  } catch { /* protocol noise is surfaced by request timeout */ }
});

function request(method, params = {}, timeoutMs = 30_000) {
  const id = "chatterbox-remove-" + nextId++;
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      pending.delete(id);
      reject(new Error("Timed out waiting for " + method + "."));
    }, timeoutMs);
    pending.set(id, response => { clearTimeout(timer); resolve(response); });
    child.stdin.write(JSON.stringify({ v: 1, id, method, params }) + "\n");
  });
}

async function run() {
  const health = await request("runtime.health");
  if (!health.ok || !health.result?.capabilities?.includes("voice.chatterbox.remove")) {
    throw new Error("Agent Host did not advertise voice.chatterbox.remove.");
  }
  const before = await request("voice.chatterbox.install.status");
  if (!before.ok || before.result?.installed !== true) {
    throw new Error("Fixture runtime was not recognized as installed: " + JSON.stringify(before));
  }
  const removed = await request("voice.chatterbox.remove");
  if (!removed.ok || removed.result?.removed !== true) {
    throw new Error("Chatterbox removal failed: " + JSON.stringify(removed));
  }
  const after = await request("voice.chatterbox.install.status");
  if (!after.ok || after.result?.installed !== false || fs.existsSync(runtimeRoot)) {
    throw new Error("Chatterbox remained installed after removal: " + JSON.stringify(after));
  }
  console.log("Chatterbox removal acceptance passed: guarded disposable runtime was removed and status reset.");
}

run().catch(error => {
  console.error(error instanceof Error ? error.message : error);
  if (stderr.trim()) console.error(stderr.trim());
  process.exitCode = 1;
}).finally(async () => {
  if (child.exitCode === null && child.signalCode === null) {
    try { child.stdin.end(); } catch { }
    try { child.kill(); } catch { }
    try { execFileSync("taskkill", ["/PID", String(child.pid), "/T", "/F"], { stdio: "ignore", windowsHide: true }); }
    catch { child.kill(); }
    await Promise.race([
      new Promise(resolve => child.once("exit", resolve)),
      new Promise(resolve => setTimeout(resolve, 5_000)),
    ]);
  }
  const expectedTempRoot = path.resolve(tempRoot) + path.sep;
  const isolatedProfile = path.resolve(profileRoot);
  if (!isolatedProfile.startsWith(expectedTempRoot)) throw new Error("Refusing to clean an unexpected smoke path.");
  fs.rmSync(isolatedProfile, { recursive: true, force: true });
});
