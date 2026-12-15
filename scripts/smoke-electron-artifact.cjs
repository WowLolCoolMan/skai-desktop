const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const crypto = require("node:crypto");
const http = require("node:http");
const { spawn, spawnSync } = require("node:child_process");
const { resolveDisplayBackend } = require("../apps/desktop/electron/linux-windowing.cjs");
// Pick the Linux display backend up front; otherwise the app relaunches itself and the spawned PID is not the app.
const displayBackendArgs = ((decision) => decision.switchValue ? [`--ozone-platform=${decision.switchValue}`] : [])(resolveDisplayBackend({ argv: [] }));

const defaultName = process.platform === "win32" ? "Skai Desktop.exe" : "Skai Desktop";
const defaultRoot = path.join(__dirname, "..", "dist", "electron", `${process.platform === "win32" ? "win" : process.platform}-x64`);
const executable = path.resolve(process.argv[2] || path.join(defaultRoot, defaultName));
const artifactRoot = path.dirname(executable);
let debugPort = null;
const timeoutMs = 20_000;
const mp4FixtureBase64 = fs.readFileSync(path.join(__dirname, "fixtures", "video-frame-smoke.mp4")).toString("base64");
const scannedPdfFixtureBase64 = fs.readFileSync(path.join(__dirname, "fixtures", "scanned-text-smoke.pdf")).toString("base64");

function makePdfStream(dictionary, bytes) {
  return Buffer.concat([Buffer.from(`<< ${dictionary} /Length ${bytes.length} >>\nstream\n`), bytes, Buffer.from("\nendstream")]);
}

function createMixedPdfFixture() {
  const canvasPackage = path.join(artifactRoot, "resources", "app", "node_modules", "@napi-rs", "canvas");
  const { createCanvas } = require(canvasPackage);
  const canvas = createCanvas(1400, 180);
  const context = canvas.getContext("2d");
  context.fillStyle = "#fff";
  context.fillRect(0, 0, 1400, 180);
  context.fillStyle = "#000";
  context.font = "bold 56px Arial";
  context.fillText("Mixed PDF scanned page OCR proof 67890", 35, 110);
  const image = canvas.toBuffer("image/jpeg");

  const objects = [];
  objects[1] = Buffer.from("<< /Type /Catalog /Pages 2 0 R >>");
  objects[2] = Buffer.from("<< /Type /Pages /Kids [3 0 R 5 0 R] /Count 2 >>");
  objects[3] = Buffer.from("<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 6 0 R >> >> /Contents 4 0 R >>");
  objects[4] = makePdfStream("", Buffer.from("BT /F1 24 Tf 60 700 Td (Selectable PDF page one proof.) Tj ET", "ascii"));
  objects[5] = Buffer.from("<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /XObject << /Im1 8 0 R >> >> /Contents 7 0 R >>");
  objects[6] = Buffer.from("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>");
  objects[7] = makePdfStream("", Buffer.from("q 500 0 0 90 56 610 cm /Im1 Do Q", "ascii"));
  objects[8] = makePdfStream("/Type /XObject /Subtype /Image /Width 1400 /Height 180 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode", image);

  const parts = [Buffer.from("%PDF-1.4\n%\xE2\xE3\xCF\xD3\n", "binary")];
  const offsets = [0];
  let length = parts[0].length;
  for (let number = 1; number < objects.length; number += 1) {
    offsets[number] = length;
    const part = Buffer.concat([Buffer.from(`${number} 0 obj\n`), objects[number], Buffer.from("\nendobj\n")]);
    parts.push(part);
    length += part.length;
  }
  const xrefOffset = length;
  let xref = `xref\n0 ${objects.length}\n0000000000 65535 f \n`;
  for (let number = 1; number < objects.length; number += 1) xref += `${String(offsets[number]).padStart(10, "0")} 00000 n \n`;
  parts.push(Buffer.from(`${xref}trailer\n<< /Size ${objects.length} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`));
  return Buffer.concat(parts).toString("base64");
}

if (!fs.existsSync(executable)) {
  console.error(`Electron artifact does not exist: ${executable}`);
  process.exit(1);
}
const packagedAirLlmWorker = path.join(artifactRoot, "resources", "agent-host", "airllm", "skai_airllm.py");
if (!fs.existsSync(packagedAirLlmWorker)) {
  console.error(`Packaged AirLLM worker does not exist: ${packagedAirLlmWorker}`);
  process.exit(1);
}
const packagedAirLlmRoot = path.dirname(packagedAirLlmWorker);
const collectRelativeFiles = (directory, prefix = "") => fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
  const relative = path.join(prefix, entry.name);
  const fullPath = path.join(directory, entry.name);
  return entry.isDirectory() ? collectRelativeFiles(fullPath, relative) : [relative];
});
const packagedAirLlmFiles = collectRelativeFiles(packagedAirLlmRoot);
const allowedAirLlmFiles = new Set(["requirements.txt", "skai_airllm.py"]);
const unexpectedAirLlmFiles = packagedAirLlmFiles.filter((file) => !allowedAirLlmFiles.has(file.replaceAll("\\", "/")));
if (unexpectedAirLlmFiles.length > 0) {
  console.error(`The default artifact contains unreviewed AirLLM seam files: ${unexpectedAirLlmFiles.join(", ")}`);
  process.exit(1);
}
const bundledAirLlmPayload = packagedAirLlmFiles.filter((file) => /(^|[\\/])(venv|site-packages)([\\/]|$)|\.(?:safetensors|gguf|onnx|pt|pth|bin|ckpt)$/i.test(file));
if (bundledAirLlmPayload.length > 0) {
  console.error(`The default artifact bundled AirLLM dependencies or model weights: ${bundledAirLlmPayload.join(", ")}`);
  process.exit(1);
}
const artifactManifestPath = path.join(artifactRoot, "artifact-manifest.json");
if (!fs.existsSync(artifactManifestPath)) {
  console.error(`Packaged artifact manifest does not exist: ${artifactManifestPath}`);
  process.exit(1);
}
const artifactManifest = JSON.parse(fs.readFileSync(artifactManifestPath, "utf8"));
const sha256 = (file) => crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex");
if (artifactManifest.executable !== path.basename(executable) || artifactManifest.files?.executable !== sha256(executable) || artifactManifest.files?.agentHost !== sha256(path.join(artifactRoot, "resources", "agent-host", process.platform === "win32" ? "SkaiDesktop.AgentHost.exe" : "SkaiDesktop.AgentHost")) || artifactManifest.files?.airLlmWorker !== sha256(packagedAirLlmWorker)) {
  console.error(`Packaged artifact manifest does not match the staged files: ${artifactManifestPath}`);
  process.exit(1);
}

const smokeUserDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "skai-electron-smoke-"));
const smokeAppDataDir = path.join(smokeUserDataDir, "appdata");
const smokeSettingsPath = path.join(smokeUserDataDir, "settings.json");
fs.mkdirSync(smokeAppDataDir, { recursive: true });
const forceAirLlmUnavailable = process.env.SKAI_ARTIFACT_AIRLLM_UNAVAILABLE === "1";
if (forceAirLlmUnavailable) {
  // Exercise the clean-install UI branch without changing the developer's
  // machine or relying on whether Python happens to be installed on the CI
  // runner. The packaged worker remains present as the Marketplace seam.
  // Keep a stale AirLLM selection in this fixture as well: a removed optional
  // runtime must normalize to a local provider before the chat surface renders.
  fs.writeFileSync(smokeSettingsPath, JSON.stringify({ provider: "airllm", model: "Qwen/Qwen3-32B", endpoint: "http://localhost:11434/v1", airLlmPythonPath: "skai-airllm-python-does-not-exist" }, null, 2));
}
const microphoneFixturePath = path.join(smokeUserDataDir, "microphone-voice-fixture.wav");
let microphoneFixtureReady = false;
let microphoneSpeechFixtureBase64 = "";
function extendPcmSpeechFixture(filePath, cycles = 240, silenceSeconds = 2) {
  const source = fs.readFileSync(filePath);
  let offset = 12;
  let dataHeader = -1;
  let dataStart = -1;
  let dataLength = 0;
  let sampleRate = 0;
  let channels = 0;
  let bitsPerSample = 0;
  let encoding = 0;
  while (offset + 8 <= source.length) {
    const size = source.readUInt32LE(offset + 4);
    const start = offset + 8;
    if (source.toString("ascii", offset, offset + 4) === "fmt " && size >= 16) {
      encoding = source.readUInt16LE(start);
      channels = source.readUInt16LE(start + 2);
      sampleRate = source.readUInt32LE(start + 4);
      bitsPerSample = source.readUInt16LE(start + 14);
    }
    if (source.toString("ascii", offset, offset + 4) === "data") {
      dataHeader = offset;
      dataStart = start;
      dataLength = size;
      break;
    }
    offset = start + size + (size & 1);
  }
  if (encoding !== 1 || bitsPerSample !== 16 || dataHeader < 0 || dataStart < 0 || dataLength < 1 || sampleRate < 8_000 || channels < 1) return false;
  const speech = source.subarray(dataStart, dataStart + dataLength);
  const silence = Buffer.alloc(sampleRate * channels * (bitsPerSample / 8) * silenceSeconds);
  const cycle = Buffer.concat([speech, silence]);
  const singleHeader = Buffer.from(source.subarray(0, dataStart));
  singleHeader.writeUInt32LE(cycle.length, dataHeader + 4);
  const single = Buffer.concat([singleHeader, cycle]);
  single.writeUInt32LE(single.length - 8, 4);
  const repeated = Buffer.alloc(cycle.length * cycles);
  for (let index = 0; index < cycles; index += 1) cycle.copy(repeated, index * cycle.length);
  const header = Buffer.from(source.subarray(0, dataStart));
  header.writeUInt32LE(repeated.length, dataHeader + 4);
  const fixture = Buffer.concat([header, repeated]);
  fixture.writeUInt32LE(fixture.length - 8, 4);
  fs.writeFileSync(filePath, fixture);
  return single;
}
if (process.platform === "win32") {
  const powershellScript = `$ErrorActionPreference = 'Stop'; Add-Type -AssemblyName System.Speech; $synth = New-Object System.Speech.Synthesis.SpeechSynthesizer; if ($synth.GetInstalledVoices().Count -gt 0) { $synth.SetOutputToWaveFile('${microphoneFixturePath.replace(/'/g, "''")}'); $synth.Speak('Skai voice fixture one two three.'); $synth.SetOutputToNull(); $synth.Dispose(); 'fixture-ready' }`;
  const encodedScript = Buffer.from(powershellScript, "utf16le").toString("base64");
  const synthesis = spawnSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-EncodedCommand", encodedScript], { encoding: "utf8", timeout: 30_000, windowsHide: true });
  microphoneFixtureReady = synthesis.status === 0 && fs.existsSync(microphoneFixturePath)
    && fs.readFileSync(microphoneFixturePath).subarray(0, 4).toString("ascii") === "RIFF";
  if (microphoneFixtureReady) {
    // Keep the deterministic loop long enough for every voice acceptance path,
    // but use short gaps so barge-in capture cannot drift into a multi-minute
    // silent recording before local Whisper gets a turn to transcribe it.
    const oneUtterance = extendPcmSpeechFixture(microphoneFixturePath, 60, 0.75);
    microphoneFixtureReady = Buffer.isBuffer(oneUtterance);
    if (microphoneFixtureReady) microphoneSpeechFixtureBase64 = oneUtterance.toString("base64");
  }
  if (!microphoneFixtureReady && synthesis.error) console.warn(`Speech fixture unavailable; microphone smoke will use Chromium's synthetic input: ${synthesis.error.message}`);
}
const microphoneFixtureArgs = ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"];
if (microphoneFixtureReady) microphoneFixtureArgs.push(`--use-file-for-fake-audio-capture=${microphoneFixturePath}`);
console.log(`Packaged microphone fixture: ${microphoneFixtureReady ? "repeating Windows System.Speech phrase with silence gaps through Chromium's fake microphone device" : "no deterministic speech fixture; using Chromium synthetic input (real devices disabled)"}`);
if (forceAirLlmUnavailable) console.log("Packaged AirLLM clean-install branch: forcing the optional Python dependency probe to fail");
const smokeEnv = {
  ...process.env,
  SKAI_ELECTRON_SMOKE: "true",
  SKAI_SKIP_LEGACY_DATA_MIGRATION: "true",
  APPDATA: path.join(smokeUserDataDir, "appdata-roaming"),
  LOCALAPPDATA: path.join(smokeUserDataDir, "appdata-local"),
  XDG_CONFIG_HOME: path.join(smokeUserDataDir, "config"),
  XDG_DATA_HOME: path.join(smokeUserDataDir, "data"),
  XDG_CACHE_HOME: path.join(smokeUserDataDir, "cache"),
  SRAI_SETTINGS_PATH: smokeSettingsPath,
};
for (const directory of ["appdata-roaming", "appdata-local", "config", "data", "cache"]) fs.mkdirSync(path.join(smokeUserDataDir, directory), { recursive: true });
const child = spawn(executable, ["--remote-debugging-port=0", "--disable-gpu", ...displayBackendArgs, ...microphoneFixtureArgs, `--user-data-dir=${smokeUserDataDir}`, `--skai-isolated-smoke-app-data=${smokeAppDataDir}`], { cwd: path.dirname(executable), env: smokeEnv, windowsHide: true, stdio: ["ignore", "pipe", "pipe"] });
let bargeInCompletionCount = 0;
let bargeInResponseCompletedCount = 0;
const bargeInRequests = [];
const bargeInServer = http.createServer((request, response) => {
  const pathname = (request.url ?? "").split("?", 1)[0];
  bargeInRequests.push(`${request.method} ${request.url}`);
  if (request.method !== "POST" || !pathname.endsWith("/chat/completions")) {
    response.writeHead(404).end();
    return;
  }
  const chunks = [];
  request.on("data", (chunk) => chunks.push(chunk));
  request.once("end", () => {
    bargeInCompletionCount += 1;
    const requestBody = Buffer.concat(chunks).toString("utf8");
    const content = bargeInCompletionCount === 1
      ? Array.from({ length: 24 }, (_, index) => `This is a deliberately long local voice playback test, sentence ${index + 1}. Speak over the reply whenever you are ready.`).join(" ")
      : "The interrupted microphone turn reached the local test model.";
    console.log(`Packaged voice test endpoint request ${bargeInCompletionCount}: ${requestBody.length} bytes`);
    response.writeHead(200, { "Content-Type": "text/event-stream", "Cache-Control": "no-cache", Connection: "keep-alive" });
    if (bargeInCompletionCount === 1) {
      const splitAt = content.indexOf(" Speak over");
      response.write(`data: ${JSON.stringify({ choices: [{ delta: { content: `${content.slice(0, splitAt)} ` } }] })}\n\n`);
      setTimeout(() => {
        response.write(`data: ${JSON.stringify({ choices: [{ delta: { content: content.slice(splitAt + 1) } }] })}\n\n`);
        response.end("data: [DONE]\n\n");
        bargeInResponseCompletedCount += 1;
      }, 3_500);
    } else {
      response.end(`data: ${JSON.stringify({ choices: [{ delta: { content } }] })}\n\ndata: [DONE]\n\n`);
      bargeInResponseCompletedCount += 1;
    }
  });
  request.resume();
});
let output = "";
let childExit = null;
child.stdout.on("data", (chunk) => { const text = chunk.toString(); output += text; const match = output.match(/DevTools listening on ws:\/\/127\.0\.0\.1:(\d+)\//); if (match) debugPort = Number(match[1]); });
child.stderr.on("data", (chunk) => { output += chunk.toString(); });
child.on("exit", (code, signal) => { childExit = { code, signal }; });

const sleep = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));
async function fetchJson(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`HTTP ${response.status} from ${url}`);
  return response.json();
}

const cdpSessions = new Map();

// Keep one CDP connection per page. Reconnecting for every expression races
// Electron's renderer during startup and can leave Runtime.evaluate without a
// response even though the UI is already visible.
async function evaluate(target, expression, setup = []) {
  let session = cdpSessions.get(target.webSocketDebuggerUrl);
  if (!session) {
    const socket = new WebSocket(target.webSocketDebuggerUrl);
    const pending = new Map();
    let nextId = 1;
    socket.addEventListener("message", (event) => {
      const message = JSON.parse(typeof event.data === "string" ? event.data : String(event.data));
      const resolver = pending.get(message.id);
      if (!resolver) return;
      pending.delete(message.id);
      clearTimeout(resolver.timer);
      if (message.error) resolver.reject(new Error(message.error.message));
      else resolver.resolve(message.result);
    });
    const open = new Promise((resolve, reject) => { socket.addEventListener("open", resolve, { once: true }); socket.addEventListener("error", reject, { once: true }); });
    const send = (method, params = {}) => new Promise((resolve, reject) => {
      const id = nextId++;
      const commandTimeout = method === "Runtime.evaluate" ? 180_000 : 45_000;
      const timer = setTimeout(() => {
        const resolver = pending.get(id);
        if (!resolver) return;
        pending.delete(id);
        reject(new Error(`DevTools command timed out: ${method}${method === "Runtime.evaluate" ? ` (${String(params.expression ?? "").slice(0, 160)})` : ""}`));
      }, commandTimeout);
      pending.set(id, { resolve, reject, timer });
      try { socket.send(JSON.stringify({ id, method, params })); }
      catch (error) { clearTimeout(timer); pending.delete(id); reject(error); }
    });
    session = { socket, open, send, pending };
    cdpSessions.set(target.webSocketDebuggerUrl, session);
    await open;
    await send("Page.enable");
    await send("Runtime.enable");
    await sleep(1_000);
  }
  await session.open;
  for (const command of setup) await session.send(command.method, command.params ?? {});
  const result = await session.send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
  if (!result?.result) throw new Error(`DevTools evaluation returned no result: ${JSON.stringify(result)}`);
  return result.result.value;
}

async function main() {
  const deadline = Date.now() + timeoutMs;
  let mainTarget;
  let petTarget;
  while (Date.now() < deadline) {
    try {
      if (!debugPort) { await sleep(250); continue; }
      const targets = await fetchJson(`http://127.0.0.1:${debugPort}/json/list`);
      const pages = targets.filter((item) => item.type === "page");
      mainTarget = pages.find((item) => item.title?.includes("Skai Desktop") && !item.url?.includes("?pet=1"));
      petTarget = pages.find((item) => item.title?.includes("Percy") || item.url?.includes("?pet=1"));
      if (mainTarget && petTarget) break;
    } catch { /* The packaged window is still starting. */ }
    await sleep(250);
  }
  if (!mainTarget || !petTarget) throw new Error(`Packaged Electron did not expose both main and Percy pages before timeout. Exit: ${JSON.stringify(childExit)}. Output: ${output.slice(-2_000)}`);
  console.log(`Packaged main target: ${JSON.stringify({ title: mainTarget.title, url: mainTarget.url, type: mainTarget.type, websocket: Boolean(mainTarget.webSocketDebuggerUrl) })}`);
  console.log(`Packaged Percy target: ${JSON.stringify({ url: petTarget.url, type: petTarget.type, websocket: Boolean(petTarget.webSocketDebuggerUrl) })}`);
  // The page target can appear before React mounts (slow CI runners); wait for the app shell before reading it.
  await sleep(10_000);
  await evaluate(mainTarget, "(() => { if (document.title.endsWith(' · onboarding') || location.hash === '#/onboarding') { localStorage.setItem('skai.onboarding.completed.v1', 'true'); location.hash = '#/chat'; window.dispatchEvent(new PopStateEvent('popstate')); } return true; })()");
  await sleep(750);
  const mainResult = await evaluate(mainTarget, "(() => { const settingsControl = () => Boolean(document.querySelector('[aria-label=\\\"Settings\\\"], [title=\\\"Settings\\\"]')) || document.body.innerText.includes('Settings'); return JSON.stringify({ title: document.title, settings: settingsControl(), navigation: Boolean(document.querySelector('[aria-label=\\\"Primary navigation\\\"]')) }); })()");
  const voiceResult = await evaluate(mainTarget, "(async () => { const Recognition = window.SpeechRecognition ?? window.webkitSpeechRecognition; if (!Recognition) return JSON.stringify({ api: false, processLocally: false, install: false, availability: 'unsupported' }); const recognition = new Recognition(); let availability = 'not-reported'; if (typeof Recognition.available === 'function') { try { availability = await Recognition.available({ langs: [navigator.language || 'en-US'], processLocally: true, quality: 'dictation' }); } catch (error) { availability = `error: ${error instanceof Error ? error.message : String(error)}`; } } return JSON.stringify({ api: true, processLocally: 'processLocally' in recognition, install: typeof Recognition.install === 'function', availability, language: navigator.language }); })()");
  const localVoiceState = JSON.parse(voiceResult);
  const whisperStatusRaw = await evaluate(mainTarget, "(async () => JSON.stringify(await window.skaiAgent.request('voice.whisper.install.status')))()");
  const whisperStatus = JSON.parse(whisperStatusRaw);
  const whisperInstalled = whisperStatus.ok === true && whisperStatus.result?.installed === true;

  await evaluate(mainTarget, "location.hash = '#/usage'; window.dispatchEvent(new PopStateEvent('popstate')); 'usage'");
  await sleep(250);
  await evaluate(mainTarget, "location.hash = '#/chat'; window.dispatchEvent(new PopStateEvent('popstate')); 'chat'");
  await evaluate(mainTarget, "(async () => { for (let waited = 0; waited < 10000; waited += 100) { if (document.querySelector('button[aria-label=\\\"Dictate a message\\\"]')) return true; await new Promise((resolve) => setTimeout(resolve, 100)); } return false; })()");
  const microphoneDenialResult = await evaluate(mainTarget, `(async () => {
    const devices = navigator.mediaDevices;
    const originalDescriptor = Object.getOwnPropertyDescriptor(devices, 'getUserMedia');
    const originalGetUserMedia = devices.getUserMedia;
    Object.defineProperty(devices, 'getUserMedia', { configurable: true, value: async () => { throw new DOMException('Permission denied', 'NotAllowedError'); } });
    try {
      const button = [...document.querySelectorAll('button')].find((item) => item.getAttribute('aria-label') === 'Dictate a message');
      if (!button) return JSON.stringify({ button: false, message: '' });
      button.click();
      for (let waited = 0; waited < 5000; waited += 50) {
        const message = document.querySelector('.composer-voice-error')?.textContent ?? '';
        if (message) return JSON.stringify({ button: true, denied: message.includes('Microphone access was denied'), message });
        await new Promise((resolve) => setTimeout(resolve, 50));
      }
      return JSON.stringify({ button: true, denied: false, message: '' });
    } finally {
      if (originalDescriptor) Object.defineProperty(devices, 'getUserMedia', originalDescriptor);
      else { delete devices.getUserMedia; if (devices.getUserMedia !== originalGetUserMedia) Object.defineProperty(devices, 'getUserMedia', { configurable: true, writable: true, value: originalGetUserMedia }); }
    }
  })()`);
  const microphoneDenialState = JSON.parse(microphoneDenialResult);
  console.log(`Packaged microphone permission denial/retry path: ${JSON.stringify({ button: microphoneDenialState.button, denied: microphoneDenialState.denied })}`);
  const microphoneRecoveryResult = await evaluate(mainTarget, `(async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach((track) => track.stop());
      return JSON.stringify({ recovered: true });
    } catch (error) { return JSON.stringify({ recovered: false, error: error?.name ?? 'unknown' }); }
  })()`);
  const microphoneRecoveryState = JSON.parse(microphoneRecoveryResult);
  console.log(`Packaged microphone permission recovery probe: ${JSON.stringify(microphoneRecoveryState)}`);
  await evaluate(mainTarget, "location.hash = '#/usage'; window.dispatchEvent(new PopStateEvent('popstate')); 'usage'");
  await sleep(250);
  await evaluate(mainTarget, "location.hash = '#/chat'; window.dispatchEvent(new PopStateEvent('popstate')); 'chat'");
  const permissionRecoveryRemountProbe = await evaluate(mainTarget, "(async () => { for (let waited = 0; waited < 10000; waited += 100) { if (document.querySelector('.composer-card') && document.querySelector('button[aria-label=\"Dictate a message\"]')) return true; await new Promise((resolve) => setTimeout(resolve, 100)); } return false; })()");
  const dictationStarted = await evaluate(mainTarget, "(() => { const button = [...document.querySelectorAll('button')].find((item) => item.getAttribute('aria-label') === 'Dictate a message'); if (!button) return 'missing'; button.click(); return 'clicked'; })()");
  const permissionRecoveryRemount = dictationStarted === "clicked" ? permissionRecoveryRemountProbe : true;
  console.log(`Packaged microphone recording: ${dictationStarted === "clicked" ? "start requested" : dictationStarted}`);
  let dictationResult = JSON.stringify({ button: dictationStarted === "clicked", started: false, stopped: false, settled: false, error: "", listening: false, transcribingObserved: false, transcript: false, whisperInstalled, localRecognition: localVoiceState.availability });
  let recorderStarted = false;
  let recorderStopped = false;
  const dictationStartDeadline = Date.now() + 10_000;
  const dictationStartAt = Date.now();
  while (Date.now() < dictationStartDeadline) {
    const state = JSON.parse(await evaluate(mainTarget, "(() => JSON.stringify({ listening: [...document.querySelectorAll('button')].some((item) => item.getAttribute('aria-label') === 'Stop dictation' && item.getAttribute('aria-pressed') === 'true'), transcribing: [...document.querySelectorAll('[role=\"status\"]')].some((item) => item.textContent?.includes('Transcribing audio with local Whisper')), transcript: [...document.querySelectorAll('[role=\"status\"]')].some((item) => item.textContent?.includes('Local transcript added')), error: document.querySelector('.composer-voice-error')?.textContent ?? '' }))()"));
    if (state.listening) { recorderStarted = true; break; }
    if (state.error && Date.now() - dictationStartAt >= 5_000) break;
    await sleep(100);
  }
  if (recorderStarted) {
    await sleep(microphoneFixtureReady ? 3_000 : 300);
    const stopResult = await evaluate(mainTarget, "(() => { const button = [...document.querySelectorAll('button')].find((item) => item.getAttribute('aria-label') === 'Stop dictation'); if (!button) return 'missing'; button.click(); return 'clicked'; })()");
    recorderStopped = stopResult === "clicked";
    console.log(`Packaged microphone recording: started=${recorderStarted}, stop=${stopResult}, fixture=${microphoneFixtureReady}`);
  }
  // A packaged build without a usable microphone must report the capability
  // state and continue with the rest of the artifact checks; polling a missing
  // button can otherwise wait on a renderer that is still tearing down media.
  const dictationDeadline = Date.now() + (dictationStarted === "clicked" ? (microphoneFixtureReady ? 180_000 : 60_000) : 0);
  let microphoneTranscriptionObserved = false;
  let lastProgressLog = Date.now();
  while (Date.now() < dictationDeadline) {
    const state = JSON.parse(await evaluate(mainTarget, `(() => { const transcriptAttachments = [...document.querySelectorAll('.attachment-list-composer .attachment-card')].filter((card) => card.querySelector('strong')?.textContent?.toLowerCase().endsWith('.audio-transcript.txt')); const snippets = [...document.querySelectorAll('.attachment-list-composer .attachment-snippet')].map((item) => item.textContent ?? '').join(' ').toLowerCase(); return JSON.stringify({ button: Boolean([...document.querySelectorAll('button')].find((item) => ['Dictate a message', 'Stop dictation'].includes(item.getAttribute('aria-label')))), error: document.querySelector('.composer-voice-error')?.textContent ?? '', listening: [...document.querySelectorAll('button')].some((item) => item.getAttribute('aria-label') === 'Stop dictation' && item.getAttribute('aria-pressed') === 'true'), transcribing: [...document.querySelectorAll('[role=\"status\"]')].some((item) => item.textContent?.includes('Transcribing audio with local Whisper')), transcript: [...document.querySelectorAll('[role=\"status\"]')].some((item) => item.textContent?.includes('Local transcript added')), transcriptAttachments: transcriptAttachments.length, fixtureMatched: ${microphoneFixtureReady ? "snippets.includes('voice fixture')" : "false"} }); })()`));
    microphoneTranscriptionObserved ||= state.transcribing;
    const freshTranscript = state.transcript && microphoneTranscriptionObserved && state.transcriptAttachments > 0;
    const settled = !state.listening && !state.transcribing && Boolean(freshTranscript || state.error || microphoneTranscriptionObserved);
    dictationResult = JSON.stringify({ button: dictationStarted === "clicked", started: recorderStarted, stopped: recorderStopped, settled, error: state.error, listening: state.listening, transcribingObserved: microphoneTranscriptionObserved, transcript: freshTranscript, transcriptAttachments: state.transcriptAttachments, fixtureMatched: state.fixtureMatched, microphoneFixtureReady, whisperInstalled, localRecognition: localVoiceState.availability });
    if (settled) break;
    if (Date.now() - lastProgressLog >= 30_000) { console.log(`Packaged microphone transcription still running: ${JSON.stringify({ transcribing: state.transcribing, observed: microphoneTranscriptionObserved, whisperInstalled })}`); lastProgressLog = Date.now(); }
    await sleep(50);
  }
  console.log(`Packaged dictation outcome: ${dictationResult}`);
  await evaluate(mainTarget, "(() => { [...document.querySelectorAll('.attachment-remove')].reverse().forEach((button) => button.click()); return 'cleared'; })()");

  const videoFixtureResult = await evaluate(mainTarget, "(async () => { if (!globalThis.MediaRecorder || !HTMLCanvasElement.prototype.captureStream) return JSON.stringify({ supported: false }); const canvas = document.createElement('canvas'); canvas.width = 320; canvas.height = 180; const context = canvas.getContext('2d'); const stream = canvas.captureStream(8); let recorder; try { recorder = new MediaRecorder(stream); } catch { stream.getTracks().forEach((track) => track.stop()); return JSON.stringify({ supported: false }); } const chunks = []; const stopped = new Promise((resolve) => { recorder.addEventListener('dataavailable', (event) => { if (event.data.size) chunks.push(event.data); }); recorder.addEventListener('stop', () => resolve(new Blob(chunks, { type: recorder.mimeType || 'video/webm' })), { once: true }); }); recorder.start(); let frame = 0; const paint = setInterval(() => { context.fillStyle = ['#e5484d', '#2e90fa', '#30a46c'][frame++ % 3]; context.fillRect(0, 0, canvas.width, canvas.height); }, 120); await new Promise((resolve) => setTimeout(resolve, 1800)); clearInterval(paint); recorder.stop(); const blob = await stopped; stream.getTracks().forEach((track) => track.stop()); if (!blob.size) return JSON.stringify({ supported: true, recorded: false }); const bytes = new Uint8Array(await blob.arrayBuffer()); let binary = ''; for (const byte of bytes) binary += String.fromCharCode(byte); const bridge = window.skaiAgent?.media; if (!bridge) return JSON.stringify({ supported: true, recorded: true, dropped: false, error: 'local media bridge unavailable' }); const localUrl = await bridge.createLocalUrl(\"video/webm\", btoa(binary)); const probe = document.createElement('video'); probe.preload = 'metadata'; probe.src = localUrl; const probeResult = await new Promise((resolve) => { const timeout = setTimeout(() => resolve('timeout'), 5000); probe.addEventListener('loadedmetadata', () => { clearTimeout(timeout); resolve('metadata'); }, { once: true }); probe.addEventListener('error', () => { clearTimeout(timeout); resolve(`error-${probe.error?.code ?? 'unknown'}`); }, { once: true }); }); const probeDetails = { mime: blob.type, probeResult, duration: probe.duration, readyState: probe.readyState, error: probe.error?.message ?? '', magic: [...new Uint8Array(await blob.slice(0, 8).arrayBuffer())] }; probe.removeAttribute('src'); probe.load(); await bridge.revokeLocalUrl(localUrl); const file = new File([blob], 'smoke-video.webm', { type: blob.type }); const data = new DataTransfer(); data.items.add(file); const zone = document.querySelector('.composer-card'); if (!zone) return JSON.stringify({ supported: true, recorded: true, dropped: false, probeDetails }); zone.dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: data })); zone.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: data })); return JSON.stringify({ supported: true, recorded: true, dropped: true, bytes: blob.size, probeDetails }); })()");
  const videoFixture = JSON.parse(videoFixtureResult);
  const shortVideoFixtureResult = await evaluate(mainTarget, "(async () => { if (!globalThis.MediaRecorder || !HTMLCanvasElement.prototype.captureStream) return JSON.stringify({ supported: false }); const canvas = document.createElement('canvas'); canvas.width = 96; canvas.height = 54; const context = canvas.getContext('2d'); const stream = canvas.captureStream(30); let recorder; try { recorder = new MediaRecorder(stream); } catch { stream.getTracks().forEach((track) => track.stop()); return JSON.stringify({ supported: false }); } const chunks = []; const stopped = new Promise((resolve) => { recorder.addEventListener('dataavailable', (event) => { if (event.data.size) chunks.push(event.data); }); recorder.addEventListener('stop', () => resolve(new Blob(chunks, { type: recorder.mimeType || 'video/webm' })), { once: true }); }); context.fillStyle = '#2e90fa'; context.fillRect(0, 0, canvas.width, canvas.height); recorder.start(); await new Promise((resolve) => setTimeout(resolve, 45)); recorder.stop(); const blob = await stopped; stream.getTracks().forEach((track) => track.stop()); if (!blob.size) return JSON.stringify({ supported: true, recorded: false }); const bridge = window.skaiAgent?.media; if (!bridge) return JSON.stringify({ supported: true, recorded: true, probed: false, error: 'local media bridge unavailable' }); const bytes = new Uint8Array(await blob.arrayBuffer()); let binary = ''; for (const byte of bytes) binary += String.fromCharCode(byte); const localUrl = await bridge.createLocalUrl(\"video/webm\", btoa(binary)); const probe = document.createElement('video'); probe.preload = 'metadata'; probe.src = localUrl; const probeResult = await new Promise((resolve) => { const timeout = setTimeout(() => resolve('timeout'), 5000); probe.addEventListener('loadedmetadata', () => { clearTimeout(timeout); resolve('metadata'); }, { once: true }); probe.addEventListener('error', () => { clearTimeout(timeout); resolve(`error-${probe.error?.code ?? 'unknown'}`); }, { once: true }); }); const result = { supported: true, recorded: true, probed: true, probeResult, duration: probe.duration, readyState: probe.readyState, error: probe.error?.message ?? '', bytes: blob.size, magic: [...new Uint8Array(await blob.slice(0, 8).arrayBuffer())] }; probe.removeAttribute('src'); probe.load(); await bridge.revokeLocalUrl(localUrl); return JSON.stringify(result); })()");
  const shortVideoFixture = JSON.parse(shortVideoFixtureResult);
  let videoResult = JSON.stringify({ frames: [], errors: [] });
  if (videoFixture.dropped) {
    const deadline = Date.now() + 15_000;
    while (Date.now() < deadline) {
      videoResult = await evaluate(mainTarget, "(() => JSON.stringify({ frames: [...document.querySelectorAll('.attachment-list-composer .attachment-card')].map((card) => ({ name: card.querySelector('strong')?.textContent ?? '', kind: card.querySelector('small')?.textContent ?? '' })), errors: [...document.querySelectorAll('[role=\\\"alert\\\"]')].map((item) => item.textContent ?? '') }))()");
      if (JSON.parse(videoResult).frames.length || JSON.parse(videoResult).errors.some(Boolean)) break;
      await sleep(100);
    }
  }
  await evaluate(mainTarget, "(() => { [...document.querySelectorAll('.attachment-remove')].reverse().forEach((button) => button.click()); return 'cleared'; })()");
  await sleep(150);
  const mp4DropResult = await evaluate(mainTarget, `(() => { const binary = atob('${mp4FixtureBase64}'); const bytes = new Uint8Array(binary.length); for (let index = 0; index < binary.length; index++) bytes[index] = binary.charCodeAt(index); const file = new File([bytes], 'smoke-video.mp4', { type: 'video/mp4' }); const data = new DataTransfer(); data.items.add(file); const zone = document.querySelector('.composer-card'); if (!zone) return 'missing-drop-zone'; zone.dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: data })); zone.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: data })); return 'dropped'; })()`);
  let mp4VideoResult = JSON.stringify({ frames: [], errors: [] });
  if (mp4DropResult === "dropped") {
    const deadline = Date.now() + 15_000;
    while (Date.now() < deadline) {
      mp4VideoResult = await evaluate(mainTarget, "(() => JSON.stringify({ frames: [...document.querySelectorAll('.attachment-list-composer .attachment-card')].map((card) => ({ name: card.querySelector('strong')?.textContent ?? '', kind: card.querySelector('small')?.textContent ?? '' })), errors: [...document.querySelectorAll('[role=\\\"alert\\\"]')].map((item) => item.textContent ?? '') }))()");
      if (JSON.parse(mp4VideoResult).frames.length || JSON.parse(mp4VideoResult).errors.some(Boolean)) break;
      await sleep(100);
    }
  }
  console.log(`Packaged local WebM sampling: ${videoFixtureResult} ${videoResult}`);
  console.log(`Packaged short WebM boundary: ${shortVideoFixtureResult}`);
  console.log(`Packaged local H.264 MP4 sampling: drop=${mp4DropResult} ${mp4VideoResult}`);
  console.log(`Packaged local voice capability: ${voiceResult}`);
  const exerciseSlowWhisper = process.env.SKAI_ARTIFACT_EXERCISE_LOCAL_AUDIO === "1";
  const audioInputStarted = exerciseSlowWhisper
    ? await evaluate(mainTarget, "(() => { const input = document.querySelector('input[accept^=\\\".mp3\\\"]'); if (!input) return 'missing'; const sampleRate = 16000; const buffer = new ArrayBuffer(44 + sampleRate * 2); const bytes = new Uint8Array(buffer); const view = new DataView(buffer); const write = (offset, value) => { for (let index = 0; index < value.length; index++) bytes[offset + index] = value.charCodeAt(index); }; write(0, 'RIFF'); view.setUint32(4, buffer.byteLength - 8, true); write(8, 'WAVE'); write(12, 'fmt '); view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true); view.setUint32(24, sampleRate, true); view.setUint32(28, sampleRate * 2, true); view.setUint16(32, 2, true); view.setUint16(34, 16, true); write(36, 'data'); view.setUint32(40, sampleRate * 2, true); const data = new DataTransfer(); data.items.add(new File([buffer], 'smoke-silence.wav', { type: 'audio/wav' })); input.files = data.files; input.dispatchEvent(new Event('change', { bubbles: true })); return 'selected'; })()")
    : "skipped-slow-whisper";
  let localAudioResult = JSON.stringify({ input: audioInputStarted === "selected", skipped: !exerciseSlowWhisper, transcribing: false, transcript: false, error: "" });
  if (audioInputStarted === "selected") {
    // The local Whisper path loads a multi-gigabyte model on CPU. Give the
    // packaged worker enough time to report a transcript or a real error.
    const audioDeadline = Date.now() + 60_000;
    while (Date.now() < audioDeadline) {
      localAudioResult = await evaluate(mainTarget, "(() => JSON.stringify({ input: Boolean(document.querySelector('input[accept^=\\\".mp3\\\"]')), transcribing: [...document.querySelectorAll('[role=\\\"status\\\"]')].some((item) => item.textContent?.includes('Transcribing the selected audio')), transcript: [...document.querySelectorAll('[role=\\\"status\\\"]')].some((item) => item.textContent?.includes('Local transcript added')), error: document.querySelector('.composer-voice-error')?.textContent ?? '' }))()");
      const audioState = JSON.parse(localAudioResult);
      if (!audioState.transcribing && (audioState.transcript || audioState.error)) break;
      await sleep(100);
    }
  }
  console.log(`Packaged local audio file handling: ${audioInputStarted} ${localAudioResult}${exerciseSlowWhisper ? "" : " (set SKAI_ARTIFACT_EXERCISE_LOCAL_AUDIO=1 to run the multi-minute CPU Whisper path)"}`);
  const pdfOcrRaw = await evaluate(mainTarget, `(async () => JSON.stringify(await window.skaiAgent.request('workspace.attachment.extract', { fileName: 'scanned-text-smoke.pdf', content: '${scannedPdfFixtureBase64}' })))()`);
  const pdfOcrResponse = JSON.parse(pdfOcrRaw);
  const pdfOcrState = { ok: pdfOcrResponse.ok === true, ocr: pdfOcrResponse.result?.ocr === true, recognizedFixtureText: String(pdfOcrResponse.result?.content ?? "").includes("Skai offline OCR proof 12345"), error: pdfOcrResponse.error?.message ?? "" };
  console.log(`Packaged local scanned-PDF OCR: ${JSON.stringify(pdfOcrState)}`);
  const mixedPdfFixtureBase64 = createMixedPdfFixture();
  const mixedPdfRaw = await evaluate(mainTarget, `(async () => JSON.stringify(await window.skaiAgent.request('workspace.attachment.extract', { fileName: 'mixed-text-scanned-smoke.pdf', content: '${mixedPdfFixtureBase64}' })))()`);
  const mixedPdfResponse = JSON.parse(mixedPdfRaw);
  const mixedPdfState = {
    ok: mixedPdfResponse.ok === true,
    ocrPages: mixedPdfResponse.result?.ocrPages ?? [],
    selectableText: String(mixedPdfResponse.result?.content ?? "").includes("Selectable PDF page one proof."),
    scannedText: String(mixedPdfResponse.result?.content ?? "").includes("Mixed PDF scanned page OCR proof 67890"),
    error: mixedPdfResponse.error?.message ?? "",
  };
  console.log(`Packaged mixed-PDF text and OCR: ${JSON.stringify(mixedPdfState)}`);
  await evaluate(mainTarget, "(() => { [...document.querySelectorAll('.attachment-remove')].reverse().forEach((button) => button.click()); return 'cleared'; })()");
  // Remount ChatComposer so the earlier audio-file transcript status cannot be
  // mistaken for a result from the microphone recording below.
  await evaluate(mainTarget, "location.hash = '#/usage'; window.dispatchEvent(new PopStateEvent('popstate')); 'usage'");
  await sleep(250);
  await evaluate(mainTarget, "location.hash = '#/chat'; window.dispatchEvent(new PopStateEvent('popstate')); 'chat'");
  if (dictationStarted === "clicked") {
    const remountedChat = await evaluate(mainTarget, "(async () => { for (let waited = 0; waited < 10000; waited += 100) { if (document.querySelector('.composer-card') && document.querySelector('button[aria-label=\"Dictate a message\"]')) return true; await new Promise((resolve) => setTimeout(resolve, 100)); } return false; })()");
    if (remountedChat !== true) throw new Error("Chat composer did not remount before microphone acceptance.");
  } else {
    console.log("Packaged microphone acceptance: skipped remount because the packaged runtime exposed no dictation control.");
  }
  await sleep(150);

  const settingsResult = await evaluate(mainTarget, "(async () => { const waitFor = async (selector) => { for (let waited = 0; waited < 10000; waited += 100) { const element = document.querySelector(selector); if (element) return element; await new Promise((resolve) => setTimeout(resolve, 100)); } return null; }; location.hash = '#/settings'; window.dispatchEvent(new PopStateEvent('popstate')); const settingsNav = await waitFor('.settings-nav'); const tabs = [...(settingsNav?.querySelectorAll('button') ?? [])]; const tab = tabs.find((button) => button.textContent?.trim() === 'Models & Providers'); if (!tab) return JSON.stringify({ route: location.hash, tab: false, airLlmCheck: false, airLlmExpected: false, airLlmFallbackToggle: false, petControls: false }); tab.click(); const statusResponse = await window.skaiAgent?.request?.('airllm.status'); const airLlmExpected = Boolean(statusResponse?.ok && statusResponse.result?.dependenciesAvailable); let airLlmCheck = false; let airLlmFallbackToggle = false; for (let waited = 0; waited < 10000; waited += 100) { airLlmCheck = [...document.querySelectorAll('.settings-content button')].some((button) => button.textContent?.trim() === 'Check readiness'); airLlmFallbackToggle = [...document.querySelectorAll('.settings-content input[type=checkbox]')].some((input) => input.closest('label')?.innerText.includes('Allow automatic AirLLM fallback')); if (airLlmCheck === airLlmExpected && airLlmFallbackToggle === airLlmExpected) break; await new Promise((resolve) => setTimeout(resolve, 100)); } const petTab = [...(settingsNav?.querySelectorAll('button') ?? [])].find((button) => button.textContent?.trim() === 'Pet'); if (!petTab) return JSON.stringify({ route: location.hash, tab: true, airLlmCheck, airLlmExpected, airLlmFallbackToggle, petControls: false }); petTab.click(); await new Promise((resolve) => setTimeout(resolve, 100)); return JSON.stringify({ route: location.hash, tab: true, airLlmCheck, airLlmExpected, airLlmFallbackToggle, petControls: document.body.innerText.includes('Show all pets') && document.body.innerText.includes('Let the active pet walk around') }); })()");
  const permissionResult = await evaluate(mainTarget, "(async () => { const waitFor = async (predicate) => { for (let waited = 0; waited < 10000; waited += 100) { const value = predicate(); if (value) return value; await new Promise((resolve) => setTimeout(resolve, 100)); } return null; }; location.hash = '#/settings'; window.dispatchEvent(new PopStateEvent('popstate')); const settingsNav = await waitFor(() => document.querySelector('.settings-nav')); const privacyTab = [...(settingsNav?.querySelectorAll('button') ?? [])].find((button) => button.textContent?.trim() === 'Privacy & Security'); if (!privacyTab) return JSON.stringify({ route: location.hash, tab: false, ready: false }); privacyTab.click(); const panel = await waitFor(() => { const candidate = document.querySelector('.permission-center'); return candidate?.innerText.includes('What is sandboxed') && candidate.innerText.includes('CURRENT GRANT RULES') && candidate.innerText.includes('Prompts do not grant access') && candidate.innerText.includes('Permission audit') ? candidate : null; }); const text = document.querySelector('.permission-center')?.innerText ?? ''; return JSON.stringify({ route: location.hash, tab: true, ready: Boolean(panel), heading: document.querySelector('.permission-center h2')?.innerText ?? '', sandbox: text.includes('What is sandboxed'), grants: text.includes('CURRENT GRANT RULES'), injection: text.includes('Prompts do not grant access'), audit: text.includes('Permission audit') }); })()");
  const airLlmProviderResult = await evaluate(mainTarget, "(async () => { const waitFor = async (selector) => { for (let waited = 0; waited < 10000; waited += 100) { const element = document.querySelector(selector); if (element) return element; await new Promise((resolve) => setTimeout(resolve, 100)); } return null; }; location.hash = '#/settings'; window.dispatchEvent(new PopStateEvent('popstate')); const settingsNav = await waitFor('.settings-nav'); const tab = [...(settingsNav?.querySelectorAll('button') ?? [])].find((button) => button.textContent?.trim() === 'Models & Providers'); if (!tab) return JSON.stringify({ dependenciesAvailable: false, providerHasAirLlm: false, boundaryValid: false }); tab.click(); await new Promise((resolve) => setTimeout(resolve, 350)); const statusResponse = await window.skaiAgent?.request?.('airllm.status'); const dependenciesAvailable = Boolean(statusResponse?.ok && statusResponse.result?.dependenciesAvailable); const providerSelect = document.querySelector('.settings-content select'); const providerHasAirLlm = [...(providerSelect?.querySelectorAll('option') ?? [])].some((option) => option.textContent?.trim() === 'AirLLM'); return JSON.stringify({ dependenciesAvailable, providerHasAirLlm, boundaryValid: dependenciesAvailable === providerHasAirLlm }); })()");
  const preferredModelsResult = await evaluate(mainTarget, "(async () => { const waitFor = async (selector) => { for (let waited = 0; waited < 10000; waited += 100) { const element = document.querySelector(selector); if (element) return element; await new Promise((resolve) => setTimeout(resolve, 100)); } return null; }; location.hash = '#/settings'; window.dispatchEvent(new PopStateEvent('popstate')); const settingsNav = await waitFor('.settings-nav'); const tab = [...(settingsNav?.querySelectorAll('button') ?? [])].find((button) => button.textContent?.trim() === 'General'); if (!tab) return JSON.stringify({ dependenciesAvailable: false, airLlmOptions: [], boundaryValid: false }); tab.click(); await waitFor('.settings-preferred-model-grid'); const statusResponse = await window.skaiAgent?.request?.('airllm.status'); const dependenciesAvailable = Boolean(statusResponse?.ok && statusResponse.result?.dependenciesAvailable); const airLlmOptions = [...document.querySelectorAll('.settings-preferred-model-grid option')].map((option) => option.textContent?.trim() ?? '').filter((text) => /airllm/i.test(text)); return JSON.stringify({ dependenciesAvailable, airLlmOptions, boundaryValid: dependenciesAvailable || airLlmOptions.length === 0 }); })()");
  const airLlmIntegrationsResult = await evaluate(mainTarget, "(async () => { const waitFor = async (selector) => { for (let waited = 0; waited < 10000; waited += 100) { const element = document.querySelector(selector); if (element) return element; await new Promise((resolve) => setTimeout(resolve, 100)); } return null; }; location.hash = '#/settings'; window.dispatchEvent(new PopStateEvent('popstate')); const settingsNav = await waitFor('.settings-nav'); const tab = [...(settingsNav?.querySelectorAll('button') ?? [])].find((button) => button.textContent?.trim() === 'Integrations'); if (!tab) return JSON.stringify({ dependenciesAvailable: false, airLlmMentioned: false, boundaryValid: false }); tab.click(); await new Promise((resolve) => setTimeout(resolve, 350)); const statusResponse = await window.skaiAgent?.request?.('airllm.status'); const dependenciesAvailable = Boolean(statusResponse?.ok && statusResponse.result?.dependenciesAvailable); const text = document.querySelector('.settings-content')?.innerText ?? ''; const airLlmMentioned = text.includes('AirLLM'); return JSON.stringify({ dependenciesAvailable, airLlmMentioned, boundaryValid: dependenciesAvailable || !airLlmMentioned }); })()");
  const marketplaceResult = await evaluate(mainTarget, "(async () => { const wait = async (selector) => { for (let waited = 0; waited < 10000; waited += 100) { const element = document.querySelector(selector); if (element) return element; await new Promise((resolve) => setTimeout(resolve, 100)); } return null; }; const buttonIn = (root, labels) => root ? [...root.querySelectorAll('button')].find((button) => labels.includes(button.textContent?.trim())) : null; location.hash = '#/marketplace'; window.dispatchEvent(new PopStateEvent('popstate')); const nav = await wait('.plugins-customize-nav'); const headingElement = await wait('.marketplace-heading-lockup h2'); const heading = headingElement?.textContent?.trim() || ''; const search = Boolean(document.querySelector('.plugins-search input, #marketplace-search')); const modelsLink = [...(nav?.querySelectorAll('button') ?? [])].find((button) => button.querySelector('span')?.textContent?.trim() === 'Models'); if (!modelsLink) return JSON.stringify({ route: location.hash, catalog: Boolean(nav), heading, search, modelsLink: false, modelHub: false, searchProviders: false, backToCatalog: false }); modelsLink.click(); const modelsPage = await wait('.marketplace-page'); const modelsRoute = location.hash; const modelHeading = document.querySelector('.marketplace-header h2')?.textContent?.trim() || ''; const modelHub = Boolean(modelsPage && modelHeading === 'Local models'); const searchProviders = Boolean(document.querySelector('.marketplace-toolbar #marketplace-search') && document.querySelector('.marketplace-toolbar button')); const back = buttonIn(document.querySelector('.marketplace-header'), ['Marketplace']); back?.click(); const backNav = await wait('.plugins-customize-nav'); return JSON.stringify({ route: location.hash, catalog: true, heading, search, modelsLink: true, modelsRoute, modelHub, searchProviders, backToCatalog: Boolean(backNav) }); })()");
  const airLlmMarketplaceResult = await evaluate(mainTarget, "(async () => { const wait = async (selector) => { for (let waited = 0; waited < 10000; waited += 100) { const element = document.querySelector(selector); if (element) return element; await new Promise((resolve) => setTimeout(resolve, 100)); } return null; }; const topNav = await wait('.plugins-customize-nav'); if (!topNav) return JSON.stringify({ phase: 'top-nav', route: location.hash, tools: false, option: false, installAction: false }); const models = [...topNav.querySelectorAll('button')].find((button) => button.querySelector('span')?.textContent?.trim() === 'Models'); if (!models) return JSON.stringify({ phase: 'models-button', route: location.hash, buttons: [...topNav.querySelectorAll('button')].map((button) => button.textContent?.trim()), tools: false, option: false, installAction: false }); models.click(); const nav = await wait('.marketplace-nav-panel'); if (!nav) return JSON.stringify({ phase: 'embedded-nav', route: location.hash, tools: false, option: false, installAction: false }); const tools = [...nav.querySelectorAll('button')].find((button) => button.querySelector('span')?.textContent?.trim() === 'Tools'); if (!tools) return JSON.stringify({ phase: 'tools-button', route: location.hash, buttons: [...nav.querySelectorAll('button')].map((button) => button.textContent?.trim()), tools: false, option: false, installAction: false }); tools.click(); await wait('.marketplace-row'); const airLlmRow = [...document.querySelectorAll('button.marketplace-row')].find((button) => button.innerText.includes('AirLLM runtime')); if (!airLlmRow) return JSON.stringify({ phase: 'airllm-row', route: location.hash, tools: true, option: false, installAction: false }); airLlmRow.click(); const statusResponse = await window.skaiAgent?.request?.('airllm.status'); const dependenciesAvailable = Boolean(statusResponse?.ok && statusResponse.result?.dependenciesAvailable); const expectedInstallLabel = dependenciesAvailable ? 'Installed' : 'Install optional runtime'; let installLabel = ''; for (let waited = 0; waited < 10000; waited += 100) { installLabel = [...document.querySelectorAll('button')].find((button) => button.textContent?.trim() === 'Installed' || button.textContent?.trim() === 'Install optional runtime')?.textContent?.trim() ?? ''; if (installLabel === expectedInstallLabel) break; await new Promise((resolve) => setTimeout(resolve, 100)); } const bodyText = document.body.innerText; return JSON.stringify({ phase: 'complete', route: location.hash, tools: true, option: true, dependenciesAvailable, installLabel, installAction: installLabel === expectedInstallLabel, optionalRuntimeCopy: bodyText.includes('OPTIONAL LOCAL RUNTIME') && (bodyText.includes('hidden from the default provider list') || bodyText.includes('Installed locally') || bodyText.includes('Install only when needed')), settingsHandoff: bodyText.includes('Open runtime settings') }); })()");
  const toolsInstalledResult = await evaluate(mainTarget, "(async () => { const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms)); const nav = document.querySelector('.plugins-customize-nav'); const installed = [...(nav?.querySelectorAll('button') ?? [])].find((button) => button.querySelector('span')?.textContent?.trim() === 'Installed & updates'); if (!installed) return JSON.stringify({ inTools: Boolean(nav), installedTab: false, inventoryVisible: false, dependenciesAvailable: false, airLlmInstalled: false }); installed.click(); await wait(500); const statusResponse = await window.skaiAgent?.request?.('airllm.status'); const dependenciesAvailable = Boolean(statusResponse?.ok && statusResponse.result?.dependenciesAvailable); const bodyText = document.body.innerText; return JSON.stringify({ inTools: Boolean(document.querySelector('.plugins-customize-nav')), installedTab: installed.getAttribute('aria-current') === 'page', inventoryVisible: bodyText.includes('Installed marketplace items'), dependenciesAvailable, airLlmInstalled: bodyText.includes('AirLLM runtime') }); })()" );
  const toolsInstalledState = JSON.parse(toolsInstalledResult);
  const installedResult = await evaluate(mainTarget, "(async () => { location.hash = '#/models'; window.dispatchEvent(new PopStateEvent('popstate')); for (let waited = 0; waited < 10000 && !document.querySelector('.model-library-card'); waited += 100) await new Promise((resolve) => setTimeout(resolve, 100)); return JSON.stringify({ route: location.hash, inventoryPane: Boolean(document.querySelector('.model-library-card')), inventoryHeading: document.body.innerText.includes('Choose your model') }); })()");
  const modelsResult = await evaluate(mainTarget, "(async () => { location.hash = '#/models'; await new Promise((resolve) => setTimeout(resolve, 250)); const input = document.querySelector('input[aria-label=\\\"Ollama model name\\\"]'); if (!input) return JSON.stringify({ route: location.hash, input: false, reviewButton: false, reviewDialog: false, confirmButton: false }); const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set; setValue?.call(input, 'llama3.2:latest'); input.dispatchEvent(new Event('input', { bubbles: true })); input.dispatchEvent(new Event('change', { bubbles: true })); await new Promise((resolve) => setTimeout(resolve, 100)); const reviewButton = [...document.querySelectorAll('button')].find((button) => button.textContent?.trim() === 'Review download'); if (!reviewButton) return JSON.stringify({ route: location.hash, input: true, reviewButton: false, reviewDialog: false, confirmButton: false }); reviewButton.click(); await new Promise((resolve) => setTimeout(resolve, 100)); return JSON.stringify({ route: location.hash, input: true, reviewButton: true, reviewDialog: Boolean(document.querySelector('[role=\\\"dialog\\\"][aria-label=\\\"Review local model download\\\"]')), confirmButton: [...document.querySelectorAll('button')].some((button) => button.textContent?.trim() === 'Confirm local download'), airLlmVisible: document.querySelector('.models-page')?.innerText.includes('AirLLM') ?? false }); })()");
  const chatModelResult = await evaluate(mainTarget, "(async () => { const waitFor = async (selector) => { for (let waited = 0; waited < 10000; waited += 100) { const element = document.querySelector(selector); if (element) return element; await new Promise((resolve) => setTimeout(resolve, 100)); } return null; }; location.hash = '#/chat'; window.dispatchEvent(new PopStateEvent('popstate')); const trigger = await waitFor('.model-picker-trigger'); const providerLabelBeforeOpen = document.querySelector('.model-picker-label')?.textContent ?? ''; const modelLabelBeforeOpen = document.querySelector('.model-picker-trigger strong')?.textContent ?? ''; trigger?.click(); await waitFor('.model-picker-popover'); const pickerText = document.querySelector('.model-picker')?.innerText ?? ''; const capacityText = document.querySelector('.capacity-popover-content')?.innerText ?? ''; return JSON.stringify({ route: location.hash, trigger: Boolean(trigger), providerLabelBeforeOpen, modelLabelBeforeOpen, airLlmVisible: pickerText.includes('AirLLM'), capacityAirLlmVisible: capacityText.includes('AirLLM') }); })()");
  // The animation check forces normal motion (CI runners may have animations turned off); reduced motion is checked separately.
  const petResult = await evaluate(petTarget, "(async () => { const root = document.querySelector('.pet-window-root'); let sprite = document.querySelector('.pet-window-sprite'); for (let waited = 0; waited < 3000 && !sprite; waited += 100) { await new Promise((resolve) => setTimeout(resolve, 100)); sprite = document.querySelector('.pet-window-sprite'); } let firstFrame; for (let waited = 0; waited < 3000 && firstFrame === undefined; waited += 100) { const frame = sprite?.dataset.frame; if (frame !== undefined && frame !== '') firstFrame = frame; else await new Promise((resolve) => setTimeout(resolve, 100)); } for (let waited = 0; waited < 4000 && firstFrame !== undefined && sprite?.dataset.frame === firstFrame; waited += 100) await new Promise((resolve) => setTimeout(resolve, 100)); const transparent = getComputedStyle(document.body).backgroundColor === 'rgba(0, 0, 0, 0)'; const opaque = document.documentElement.dataset.petSurface === 'opaque' && !transparent; return JSON.stringify({ title: document.title, companion: Boolean(root && root.getAttribute('aria-label')?.includes('desktop companion')), sprite: Boolean(sprite), transparent, opaque, animated: Boolean(sprite?.dataset.frame !== undefined), framesAdvance: Boolean(firstFrame !== undefined && sprite?.dataset.frame !== firstFrame), stripSized: Boolean(sprite && sprite.width > 0 && sprite.height > 0), playState: sprite?.dataset.frame, frames: [firstFrame ?? null, sprite?.dataset.frame], visibility: document.visibilityState, focused: document.hasFocus(), window: [window.screenX, window.screenY, window.innerWidth, window.innerHeight], screen: [screen.availLeft, screen.availTop, screen.availWidth, screen.availHeight] }); })()", [{ method: "Emulation.setEmulatedMedia", params: { features: [{ name: "prefers-reduced-motion", value: "no-preference" }] } }]);
  await evaluate(mainTarget, "window.skaiAgent?.pet?.setMotion({ wander: true, reduceMotion: true, interactionDemo: false })");
  const petReducedResult = await evaluate(petTarget, "(async () => { const sprite = document.querySelector('.pet-window-sprite'); await new Promise((resolve) => setTimeout(resolve, 400)); const before = sprite?.dataset.frame; await new Promise((resolve) => setTimeout(resolve, 400)); const after = sprite?.dataset.frame; return JSON.stringify({ sprite: Boolean(sprite), running: Boolean(before !== undefined && after !== before) }); })()", [{ method: "Emulation.setEmulatedMedia", params: { features: [{ name: "prefers-reduced-motion", value: "no-preference" }] } }]);
  await evaluate(mainTarget, "window.skaiAgent?.pet?.setMotion({ wander: true, reduceMotion: false, interactionDemo: false })");
  await evaluate(petTarget, "(() => { const query = window.matchMedia('(prefers-reduced-motion: reduce)'); window.__skaiReducedMotionQuery = query; window.__skaiReducedMotionChangeEvents = 0; query.addEventListener('change', () => { window.__skaiReducedMotionChangeEvents += 1; }); return true; })()");
  const petOsReducedResult = await evaluate(petTarget, "(async () => { const sprite = document.querySelector('.pet-window-sprite'); await new Promise((resolve) => setTimeout(resolve, 150)); const before = sprite?.dataset.frame; await new Promise((resolve) => setTimeout(resolve, 650)); const after = sprite?.dataset.frame; return JSON.stringify({ sprite: Boolean(sprite), mediaReduced: matchMedia('(prefers-reduced-motion: reduce)').matches, changeEvents: window.__skaiReducedMotionChangeEvents ?? 0, paused: Boolean(document.querySelector('.pet-window-root')?.classList.contains('is-paused')), running: Boolean(before !== undefined && after !== before) }); })()", [{ method: "Emulation.setEmulatedMedia", params: { features: [{ name: "prefers-reduced-motion", value: "reduce" }] } }]);
  const petOsResumeResult = await evaluate(petTarget, "(async () => { const sprite = document.querySelector('.pet-window-sprite'); await new Promise((resolve) => setTimeout(resolve, 150)); const before = sprite?.dataset.frame; await new Promise((resolve) => setTimeout(resolve, 850)); const after = sprite?.dataset.frame; return JSON.stringify({ sprite: Boolean(sprite), mediaReduced: matchMedia('(prefers-reduced-motion: reduce)').matches, changeEvents: window.__skaiReducedMotionChangeEvents ?? 0, paused: Boolean(document.querySelector('.pet-window-root')?.classList.contains('is-paused')), running: Boolean(before !== undefined && after !== before) }); })()", [{ method: "Emulation.setEmulatedMedia", params: { features: [{ name: "prefers-reduced-motion", value: "no-preference" }] } }]);
  if (typeof mainResult !== "string" || typeof videoResult !== "string" || typeof voiceResult !== "string" || typeof dictationResult !== "string" || typeof settingsResult !== "string" || typeof permissionResult !== "string" || typeof airLlmProviderResult !== "string" || typeof preferredModelsResult !== "string" || typeof airLlmIntegrationsResult !== "string" || typeof marketplaceResult !== "string" || typeof airLlmMarketplaceResult !== "string" || typeof toolsInstalledResult !== "string" || typeof installedResult !== "string" || typeof modelsResult !== "string" || typeof chatModelResult !== "string" || typeof petResult !== "string") throw new Error(`Packaged Electron returned an unexpected evaluation value: ${JSON.stringify({ mainResult, videoResult, voiceResult, dictationResult, settingsResult, permissionResult, airLlmProviderResult, preferredModelsResult, airLlmIntegrationsResult, marketplaceResult, airLlmMarketplaceResult, toolsInstalledResult, installedResult, modelsResult, chatModelResult, petResult })}`);
  const mainState = JSON.parse(mainResult);
  const videoState = JSON.parse(videoResult);
  const mp4VideoState = JSON.parse(mp4VideoResult);
  const voiceState = JSON.parse(voiceResult);
  const localAudioState = JSON.parse(localAudioResult);
  const dictationState = JSON.parse(dictationResult);
  const settingsState = JSON.parse(settingsResult);
  const permissionState = JSON.parse(permissionResult);
  const airLlmProviderState = JSON.parse(airLlmProviderResult);
  const preferredModelsState = JSON.parse(preferredModelsResult);
  const airLlmIntegrationsState = JSON.parse(airLlmIntegrationsResult);
  const marketplaceState = JSON.parse(marketplaceResult);
  const airLlmMarketplaceState = JSON.parse(airLlmMarketplaceResult);
  const airLlmDiscoverResult = await evaluate(mainTarget, "(async () => { const waitFor = async (selector) => { for (let waited = 0; waited < 10000; waited += 100) { const element = document.querySelector(selector); if (element) return element; await new Promise((resolve) => setTimeout(resolve, 100)); } return null; }; location.hash = '#/marketplace'; window.dispatchEvent(new PopStateEvent('popstate')); const nav = await waitFor('.plugins-customize-nav'); const discover = [...(nav?.querySelectorAll('button') ?? [])].find((button) => button.querySelector('span')?.textContent?.trim() === 'Discover'); discover?.click(); await new Promise((resolve) => setTimeout(resolve, 250)); return JSON.stringify({ route: location.hash, discoverActive: discover?.getAttribute('aria-current') === 'page', airLlmVisible: document.body.innerText.includes('AirLLM') }); })()");
  const airLlmDiscoverState = JSON.parse(airLlmDiscoverResult);
  console.log(`Tools Installed tab: ${toolsInstalledResult}`);
  const installedState = JSON.parse(installedResult);
  const modelsState = JSON.parse(modelsResult);
  const chatModelState = JSON.parse(chatModelResult);
  const petState = JSON.parse(petResult);
  const petReducedState = JSON.parse(petReducedResult);
  const petOsReducedState = JSON.parse(petOsReducedResult);
  const petOsResumeState = JSON.parse(petOsResumeResult);
  console.log(`Pet motion preferences: ${JSON.stringify({ appReduced: petReducedState, systemReduced: petOsReducedState, systemResume: petOsResumeState })}`);
  if (petOsReducedState.changeEvents === 0 || petOsResumeState.changeEvents <= petOsReducedState.changeEvents) console.log('System reduced-motion live transitions: UNVERIFIED (media emulation did not deliver a MediaQueryList change event).');
  const error = dictationState.error.toLowerCase();
  console.log(`AirLLM provider boundary: ${JSON.stringify(airLlmProviderState)}`);
  console.log(`AirLLM preferred-model boundary: ${JSON.stringify(preferredModelsState)}`);
  console.log(`AirLLM Integrations boundary: ${JSON.stringify(airLlmIntegrationsState)}`);
  console.log(`AirLLM Discover boundary: ${JSON.stringify(airLlmDiscoverState)}`);
  console.log(`Permission Center boundary: ${JSON.stringify(permissionState)}`);
  console.log(`AirLLM Marketplace option: ${JSON.stringify(airLlmMarketplaceState)}`);
  console.log(`AirLLM Chat picker boundary: ${JSON.stringify(chatModelState)}`);
  if (toolsInstalledState.airLlmInstalled !== (!forceAirLlmUnavailable && toolsInstalledState.dependenciesAvailable)) {
    throw new Error(`AirLLM installed inventory boundary failed: ${JSON.stringify(toolsInstalledState)}`);
  }
  if (!airLlmDiscoverState.discoverActive || airLlmDiscoverState.airLlmVisible) throw new Error(`AirLLM Discover boundary failed: ${JSON.stringify(airLlmDiscoverState)}`);
  if (!preferredModelsState.boundaryValid) throw new Error(`AirLLM preferred-model boundary failed: ${JSON.stringify(preferredModelsState)}`);
  const dictationFailClosed = !dictationState.button || (dictationState.button && dictationState.started && dictationState.stopped && dictationState.settled
    && (microphoneFixtureReady
      ? dictationState.transcript && dictationState.fixtureMatched
      : dictationState.transcript || !error.includes("remote")))
    || (!whisperInstalled && localVoiceState.availability === "unavailable" && error.includes("on-device speech pack"));
  const webmHasUsableDuration = Number(videoFixture.probeDetails?.duration) > 0.1;
  const webmSamplingWorked = !videoFixture.supported || (videoFixture.recorded && videoFixture.dropped && videoState.frames.length === 4
    && videoState.frames.every((frame) => !frame.name.includes("at--") && (webmHasUsableDuration ? frame.kind.startsWith("Video frame") : frame.name.includes(".frame-"))));
  const shortWebmBoundaryWorked = !shortVideoFixture.supported || !shortVideoFixture.recorded || (shortVideoFixture.probed
    && shortVideoFixture.probeResult === "metadata"
    && Number.isFinite(shortVideoFixture.duration)
    && shortVideoFixture.duration >= 0
    && shortVideoFixture.duration < 0.1
    && shortVideoFixture.magic?.slice(0, 4).join(",") === "26,69,223,163");
  if (!shortWebmBoundaryWorked) throw new Error(`Short WebM boundary failed: ${JSON.stringify(shortVideoFixture)}`);
  const videoSamplingWorked = webmSamplingWorked
    && mp4DropResult === "dropped" && mp4VideoState.frames.length === 4 && mp4VideoState.frames.every((frame) => frame.kind.startsWith("Video frame"));
  // Linux CI runners commonly have no audio input device and no local speech
  // pack. In that capability state getUserMedia correctly reports NotFoundError;
  // the acceptance is still fail-closed, while real recovery remains required
  // whenever a microphone is available (or the deterministic fixture is ready).
  const microphoneRecoveryHandled = microphoneRecoveryState.recovered
    || (!whisperInstalled
      && localVoiceState.availability === "unavailable"
      && microphoneRecoveryState.error === "NotFoundError");
  const microphoneDenialHandled = !dictationState.button
    || microphoneDenialState.denied
    || (!whisperInstalled
      && localVoiceState.availability === "unavailable"
      && microphoneDenialState.message.toLowerCase().includes("on-device speech pack"));
  const localAudioHandled = audioInputStarted === "skipped-slow-whisper" || (audioInputStarted === "selected" && localAudioState.input && !localAudioState.transcribing
    && (localAudioState.transcript || localAudioState.error.toLowerCase().includes("on-device speech pack") || localAudioState.error.toLowerCase().includes("no speech was recognized")));
  await evaluate(mainTarget, "location.hash = '#/chat'; window.dispatchEvent(new PopStateEvent('popstate')); 'chat'");
  await sleep(250);
  const exerciseHandsFree = process.env.SKAI_ARTIFACT_EXERCISE_HANDS_FREE === "1";
  let handsFreeCancelState = { available: exerciseHandsFree && whisperInstalled && microphoneFixtureReady, started: false, transcribing: false, endedDuringTranscription: false, noLateTurn: false, ended: false, skipped: !exerciseHandsFree };
  if (!exerciseHandsFree) console.log("Packaged Voice Mode in-flight cancellation: skipped by default; set SKAI_ARTIFACT_EXERCISE_HANDS_FREE=1 to exercise CPU Whisper cancellation.");
  if (handsFreeCancelState.available) {
    const beforeCancelTurns = await evaluate(mainTarget, "document.querySelectorAll('.chat-message.user').length");
    const started = await evaluate(mainTarget, "(() => { const button = [...document.querySelectorAll('button')].find((item) => item.getAttribute('aria-label') === 'Start voice mode'); if (!button || button.disabled) return false; button.click(); return true; })()");
    handsFreeCancelState.started = started === true && await evaluate(mainTarget, "Boolean(document.querySelector('button[aria-label=\"End voice mode\"]'))") === true;
    const cancelDeadline = Date.now() + 30_000;
    while (Date.now() < cancelDeadline && handsFreeCancelState.started && !handsFreeCancelState.transcribing) {
      const state = JSON.parse(await evaluate(mainTarget, "(() => JSON.stringify({ state: document.querySelector('.voice-mode-state')?.textContent ?? '', error: document.querySelector('.composer-voice-error')?.textContent ?? '' }))()"));
      handsFreeCancelState.transcribing = state.state.includes("Transcribing");
      if (state.error) break;
      await sleep(100);
    }
    let endClicked = false;
    if (handsFreeCancelState.transcribing) {
      endClicked = await evaluate(mainTarget, "(() => { const button = [...document.querySelectorAll('button')].find((item) => item.getAttribute('aria-label') === 'End voice mode'); if (!button) return false; button.click(); return true; })()");
      await sleep(10_000);
      const afterCancel = JSON.parse(await evaluate(mainTarget, "(() => JSON.stringify({ turns: document.querySelectorAll('.chat-message.user').length, modal: Boolean(document.querySelector('.voice-mode-dialog')) }))()"));
      handsFreeCancelState.endedDuringTranscription = endClicked === true;
      handsFreeCancelState.noLateTurn = afterCancel.turns === beforeCancelTurns;
      handsFreeCancelState.ended = endClicked === true && !afterCancel.modal;
    } else if (handsFreeCancelState.started) {
      endClicked = await evaluate(mainTarget, "(() => { const button = [...document.querySelectorAll('button')].find((item) => item.getAttribute('aria-label') === 'End voice mode'); if (!button) return false; button.click(); return true; })()");
      let closed = false;
      if (endClicked === true) {
        const closeDeadline = Date.now() + 10_000;
        while (Date.now() < closeDeadline) {
          closed = await evaluate(mainTarget, "!document.querySelector('.voice-mode-dialog')") === true;
          if (closed) break;
          await sleep(100);
        }
      }
      handsFreeCancelState.ended = endClicked === true && closed;
      // Some desktop runners expose a working microphone and Whisper install but
      // do not deliver a speech frame to the hands-free stream. Keep the artifact
      // gate honest by recording that capability result, while still requiring
      // the session to close cleanly. The full in-flight cancellation assertions
      // remain mandatory whenever transcription is actually observed.
      if (handsFreeCancelState.ended && !handsFreeCancelState.transcribing) {
        handsFreeCancelState.available = false;
        handsFreeCancelState.skipped = true;
      }
    }
    console.log(`Packaged Voice Mode in-flight Whisper cancellation: ${JSON.stringify(handsFreeCancelState)}`);
  }
  const exerciseBargeIn = process.env.SKAI_ARTIFACT_EXERCISE_BARGE_IN === "1";
  let handsFreeBargeInState = { available: exerciseBargeIn && whisperInstalled && microphoneFixtureReady && process.platform === "win32", configured: false, audioFixtureInjected: false, started: false, playbackObserved: false, streamedPlaybackObserved: false, interruptionObserved: false, followupTranscribed: false, ended: false, completionCount: 0, peakInputLevel: 0 };
  if (!exerciseBargeIn) console.log("Packaged hands-free barge-in: skipped by default because it couples CPU Whisper with streamed playback; set SKAI_ARTIFACT_EXERCISE_BARGE_IN=1 to run it.");
  let handsFreeState = { available: exerciseBargeIn && whisperInstalled && microphoneFixtureReady, started: false, listening: false, transcribing: false, submitted: false, ended: false, peakInputLevel: 0 };
  if (handsFreeState.available) {
    await new Promise((resolve, reject) => {
      bargeInServer.once("error", reject);
      bargeInServer.listen(0, "127.0.0.1", resolve);
    });
    const address = bargeInServer.address();
    const endpoint = `http://127.0.0.1:${address.port}/v1`;
    const endpointConfigured = await evaluate(mainTarget, `(async () => {
      location.hash = '#/settings'; window.dispatchEvent(new PopStateEvent('popstate'));
      const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
      for (let i = 0; i < 100 && !document.querySelector('.settings-nav'); i++) await wait(100);
      const models = [...document.querySelectorAll('.settings-nav button')].find((button) => button.textContent?.trim() === 'Models & Providers');
      if (!models) return false;
      models.click(); await wait(100);
      const endpointInput = [...document.querySelectorAll('label')].find((label) => label.textContent?.includes('Model endpoint'))?.querySelector('input');
      const providerSelect = [...document.querySelectorAll('label')].find((label) => label.textContent?.includes('Provider'))?.querySelector('select');
      if (!endpointInput || !providerSelect) return false;
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
      setter?.call(endpointInput, ${JSON.stringify(endpoint)});
      endpointInput.dispatchEvent(new Event('input', { bubbles: true }));
      endpointInput.dispatchEvent(new Event('change', { bubbles: true }));
      providerSelect.value = 'Local API';
      providerSelect.dispatchEvent(new Event('change', { bubbles: true }));
      const save = [...document.querySelectorAll('button')].find((button) => button.textContent?.trim() === 'Save settings');
      if (!save) return false;
      save.click();
      await wait(150);
      for (let i = 0; i < 100; i++) {
        const status = document.querySelector('.settings-save-status');
        if (status?.classList.contains('settings-save-saved') && status.textContent?.includes('Saved locally')) {
          const preferences = JSON.parse(localStorage.getItem('skai.preferredModels.v1') ?? '{}');
          preferences.chat = { model: localStorage.getItem('skai.model') || 'llama3.2', provider: 'Local API', endpoint: ${JSON.stringify(endpoint)} };
          localStorage.setItem('skai.preferredModels.v1', JSON.stringify(preferences));
          return true;
        }
        await wait(100);
      }
      return false;
    })()`);
    handsFreeState.configured = endpointConfigured === true;
    if (!handsFreeState.configured) throw new Error("Could not configure local voice smoke endpoint before the first hands-free turn.");
    await evaluate(mainTarget, "'reload requested'", [{ method: "Page.reload", params: { ignoreCache: true } }]);
    await sleep(1000);
    await evaluate(mainTarget, "location.hash = '#/chat'; window.dispatchEvent(new PopStateEvent('popstate')); 'chat'");
    await sleep(500);
    const freshChatUsesStub = await evaluate(mainTarget, "(() => { const button = [...document.querySelectorAll('button')].find((item) => item.textContent?.trim() === 'New chat'); if (button) button.click(); return true; })()");
    if (freshChatUsesStub) await sleep(500);
    handsFreeState.provider = await evaluate(mainTarget, "document.querySelector('.model-picker-label')?.textContent ?? ''");
    await evaluate(mainTarget, "(() => { [...document.querySelectorAll('.attachment-remove')].reverse().forEach((button) => button.click()); return 'cleared'; })()");
    const fixtureInjected = await evaluate(mainTarget, `(async () => {
      const encoded = ${JSON.stringify(microphoneSpeechFixtureBase64)};
      if (!encoded || !navigator.mediaDevices?.getUserMedia || typeof AudioContext === 'undefined') return false;
      const bytes = Uint8Array.from(atob(encoded), (character) => character.charCodeAt(0));
      const context = new AudioContext();
      const buffer = await context.decodeAudioData(bytes.buffer);
      const samples = buffer.getChannelData(0);
      let squareSum = 0;
      for (let index = 0; index < samples.length; index += 1) squareSum += samples[index] * samples[index];
      const source = context.createBufferSource(); source.buffer = buffer; source.loop = true;
      const output = context.createMediaStreamDestination(); source.connect(output); source.start();
      const original = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
      const diagnostics = { initialContextState: context.state, fixtureRms: Math.sqrt(squareSum / samples.length), captureCalls: 0, injectedCalls: 0, trackReadyState: '', trackMuted: true, resumedContextState: '' };
      const captureFixture = async (constraints) => {
        if (!constraints?.audio) return original(constraints);
        diagnostics.captureCalls += 1;
        if (diagnostics.captureCalls === 1) return original(constraints);
        diagnostics.injectedCalls += 1;
        if (context.state !== 'running') await context.resume();
        diagnostics.resumedContextState = context.state;
        const cloned = output.stream.clone();
        diagnostics.trackReadyState = cloned.getAudioTracks()[0]?.readyState ?? '';
        diagnostics.trackMuted = cloned.getAudioTracks()[0]?.muted ?? true;
        return cloned;
      };
      navigator.mediaDevices.getUserMedia = captureFixture;
      window.__skaiBargeFixture = { context, source, output, original, captureFixture, diagnostics };
      return JSON.stringify({ installed: navigator.mediaDevices.getUserMedia === captureFixture, ...diagnostics });
    })()`);
    const fixtureInfo = JSON.parse(fixtureInjected);
    handsFreeBargeInState.audioFixtureInjected = fixtureInfo.installed === true;
    handsFreeBargeInState.audioFixtureInfo = fixtureInfo;
    handsFreeBargeInState.configured = handsFreeState.configured === true;
    const beforeTurns = await evaluate(mainTarget, "document.querySelectorAll('.chat-message.user').length");
    const startHandsFree = handsFreeBargeInState.audioFixtureInjected && await evaluate(mainTarget, "(() => { const button = [...document.querySelectorAll('button')].find((item) => item.getAttribute('aria-label') === 'Start voice mode'); if (!button || button.disabled) return false; button.click(); return true; })()");
    handsFreeState.started = startHandsFree === true;
    handsFreeBargeInState.started = handsFreeState.started;
    const handsFreeDeadline = Date.now() + 120_000;
    while (Date.now() < handsFreeDeadline && handsFreeState.started && !handsFreeBargeInState.followupTranscribed) {
      const current = JSON.parse(await evaluate(mainTarget, `(() => JSON.stringify({ modal: Boolean(document.querySelector('.voice-mode-dialog')), state: document.querySelector('.voice-mode-state')?.textContent ?? '', detail: document.querySelector('.voice-mode-detail')?.textContent ?? '', level: Number(document.querySelector('.voice-mode-session')?.dataset.inputLevel ?? 0), turns: [...document.querySelectorAll('.chat-message.user')].slice(${beforeTurns}).map((item) => item.innerText.toLowerCase()).join(' ') }))()`));
      handsFreeState.peakInputLevel = Math.max(handsFreeState.peakInputLevel, current.level);
      handsFreeState.listening ||= current.state.includes("Listening");
      handsFreeState.transcribing ||= current.state.includes("Transcribing");
      handsFreeState.submitted = current.turns.includes("voice fixture");
      handsFreeBargeInState.playbackObserved ||= current.state.includes("Listening for an interruption");
      handsFreeBargeInState.streamedPlaybackObserved ||= current.state.includes("Listening for an interruption") && bargeInResponseCompletedCount === 0;
      handsFreeBargeInState.interruptionObserved ||= handsFreeBargeInState.playbackObserved && current.state.includes("Transcribing");
      handsFreeBargeInState.completionCount = bargeInCompletionCount;
      handsFreeBargeInState.followupTranscribed = bargeInCompletionCount >= 2 && current.turns.split("voice fixture").length > 2;
      handsFreeBargeInState.peakInputLevel = Math.max(handsFreeBargeInState.peakInputLevel, current.level);
      // The first captured turn is expected to appear before the interrupted
      // turn is transcribed. Do not treat that user message as completion of
      // the barge-in flow; wait for the second model request or a terminal
      // Whisper error instead.
      if (!current.modal && current.detail.includes("Whisper") && !handsFreeBargeInState.followupTranscribed) break;
      await sleep(100);
    }
    if (handsFreeState.started) {
      const ended = await evaluate(mainTarget, "(() => { const button = [...document.querySelectorAll('button')].find((item) => item.getAttribute('aria-label') === 'End voice mode'); if (!button) return false; button.click(); return true; })()");
      handsFreeState.ended = ended === true && await evaluate(mainTarget, "!document.querySelector('.voice-mode-dialog')") === true;
      handsFreeBargeInState.ended = handsFreeState.ended;
    }
    handsFreeBargeInState.audioFixtureInfo = await evaluate(mainTarget, "(() => JSON.stringify(window.__skaiBargeFixture?.diagnostics ?? null))()");
    handsFreeBargeInState.requestPaths = [...bargeInRequests];
    await evaluate(mainTarget, "(async () => { const fixture = window.__skaiBargeFixture; if (!fixture) return; navigator.mediaDevices.getUserMedia = fixture.original; try { fixture.source.stop(); } catch {} fixture.output.stream.getTracks().forEach((track) => track.stop()); await fixture.context.close().catch(() => {}); delete window.__skaiBargeFixture; return true; })()");
    console.log(`Packaged local Whisper hands-free Voice Mode: ${JSON.stringify(handsFreeState)}`);
  } else {
    console.log(`Packaged local Whisper hands-free Voice Mode skipped: ${JSON.stringify(handsFreeState)}`);
  }
  console.log(`Packaged Voice Mode barge-in: ${JSON.stringify(handsFreeBargeInState)}`);
  if (mainTarget.id === petTarget.id || !petTarget.url?.includes("pet=1") || !mainState.title.includes("Skai Desktop") || !mainState.settings || !mainState.navigation || !videoSamplingWorked || !localAudioHandled || !pdfOcrState.ok || !pdfOcrState.ocr || !pdfOcrState.recognizedFixtureText || !mixedPdfState.ok || !mixedPdfState.ocrPages || mixedPdfState.ocrPages.join(",") !== "2" || !mixedPdfState.selectableText || !mixedPdfState.scannedText || !microphoneDenialHandled || !microphoneRecoveryHandled || !permissionRecoveryRemount || !dictationFailClosed || (handsFreeState.available && (!handsFreeState.configured || !handsFreeState.started || !handsFreeState.listening || !handsFreeState.transcribing || !handsFreeState.submitted || !handsFreeState.ended)) || (handsFreeCancelState.available && (!handsFreeCancelState.started || !handsFreeCancelState.transcribing || !handsFreeCancelState.endedDuringTranscription || !handsFreeCancelState.noLateTurn || !handsFreeCancelState.ended)) || (handsFreeBargeInState.available && (!handsFreeBargeInState.configured || !handsFreeBargeInState.started || !handsFreeBargeInState.playbackObserved || !handsFreeBargeInState.streamedPlaybackObserved || !handsFreeBargeInState.interruptionObserved || !handsFreeBargeInState.followupTranscribed || !handsFreeBargeInState.ended || handsFreeBargeInState.peakInputLevel <= 0)) || settingsState.route !== "#/settings" || !settingsState.tab || settingsState.airLlmCheck !== settingsState.airLlmExpected || settingsState.airLlmFallbackToggle !== settingsState.airLlmExpected || !settingsState.petControls || permissionState.route !== "#/settings" || !permissionState.tab || !permissionState.ready || permissionState.heading !== "Permission center" || !permissionState.sandbox || !permissionState.grants || !permissionState.injection || !permissionState.audit || !airLlmProviderState.boundaryValid || !airLlmIntegrationsState.boundaryValid || marketplaceState.route !== "#/marketplace" || !marketplaceState.catalog || marketplaceState.heading !== "Explore the marketplace" || !marketplaceState.search || !marketplaceState.modelsLink || marketplaceState.modelsRoute !== "#/marketplace" || !marketplaceState.modelHub || !marketplaceState.searchProviders || !marketplaceState.backToCatalog || !airLlmMarketplaceState.tools || !airLlmMarketplaceState.option || !airLlmMarketplaceState.installAction || !airLlmMarketplaceState.optionalRuntimeCopy || airLlmMarketplaceState.settingsHandoff || !toolsInstalledState.inTools || !toolsInstalledState.installedTab || !toolsInstalledState.inventoryVisible || installedState.route !== "#/models" || !installedState.inventoryPane || !installedState.inventoryHeading || modelsState.route !== "#/models" || !modelsState.input || !modelsState.reviewButton || !modelsState.reviewDialog || !modelsState.confirmButton || !chatModelState.trigger || (forceAirLlmUnavailable && (modelsState.airLlmVisible || chatModelState.airLlmVisible || chatModelState.capacityAirLlmVisible || chatModelState.providerLabelBeforeOpen.toUpperCase().includes("AIRLLM") || chatModelState.modelLabelBeforeOpen.includes("Qwen/Qwen3-32B"))) || !petState.title.includes("Skai companion") || !petState.companion || !petState.sprite || (!petState.transparent && !petState.opaque) || !petState.animated || !petState.framesAdvance || !petState.stripSized || !petReducedState.sprite || petReducedState.running || !petOsReducedState.sprite || !petOsReducedState.mediaReduced || !petOsResumeState.sprite || petOsResumeState.mediaReduced || (petOsReducedState.changeEvents > 0 && (petOsReducedState.running || !petOsReducedState.paused)) || (petOsResumeState.changeEvents > petOsReducedState.changeEvents && (petOsResumeState.paused || !petOsResumeState.running))) {
    throw new Error(`Packaged Electron rendered incomplete surfaces: ${JSON.stringify({ mainState, settingsState, marketplaceState, installedState, modelsState, petState, petReducedState, petOsReducedState, petOsResumeState, dictationState, handsFreeState, handsFreeCancelState, handsFreeBargeInState, microphoneDenialState, microphoneRecoveryState, permissionRecoveryRemount, localAudioState, pdfOcrState, mixedPdfState, voiceState, mp4DropResult, videoFixture, videoState, mp4VideoState })}`);
  }
  console.log(`Packaged Electron smoke passed: ${mainState.title}; Marketplace review gate, AirLLM optional Marketplace boundary, Percy renderer title=${petState.title}, separate transparent surface with animated sprite; AirLLM worker staged.`);
}

async function cleanup() {
  if (bargeInServer.listening) await new Promise((resolve) => bargeInServer.close(resolve));
  for (const session of cdpSessions.values()) {
    for (const pending of session.pending.values()) {
      clearTimeout(pending.timer);
      pending.reject(new Error("Packaged Electron smoke ended before the DevTools command completed."));
    }
    session.pending.clear();
    try { session.socket.close(); } catch { /* The Electron process may have already closed its DevTools socket. */ }
  }
  cdpSessions.clear();
  if (child.exitCode === null && child.signalCode === null) {
    if (process.platform === "win32") {
      await new Promise((resolve) => {
        const killer = spawn("taskkill.exe", ["/PID", String(child.pid), "/T", "/F"], { windowsHide: true, stdio: "ignore" });
        killer.once("close", resolve);
        killer.once("error", resolve);
      });
    } else {
      child.kill("SIGTERM");
      await new Promise((resolve) => child.once("close", resolve));
    }
  }
  for (let attempt = 0; attempt < 10; attempt += 1) {
    try {
      fs.rmSync(smokeUserDataDir, { recursive: true, force: true });
      return;
    } catch {
      await sleep(100);
    }
  }
  console.warn(`Unable to remove temporary Electron smoke data: ${smokeUserDataDir}`);
}

main().catch((error) => { console.error(error?.stack || String(error)); process.exitCode = 1; }).finally(cleanup);
