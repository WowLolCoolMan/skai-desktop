// Packaged UI matrix smoke: every route at window sizes from 1920x1080 down to 960x640 (tiling
// splits), light/dark themes, sidebar expanded/collapsed, with deliberately long seeded content.
// Fails on runtime errors, blank pages, page-level horizontal overflow, content off-screen or
// bleeding out of its card, clipped text, controls that cannot be reached, and overlapping
// controls. All data lives in a throwaway profile (XDG/APPDATA redirected, isolated user-data-dir).
//
//   node scripts/smoke-electron-ui-matrix.cjs [packaged executable]
//   (Linux CI: run under xvfb-run; set UI_MATRIX_QUICK=1 for a single theme/sidebar variant)
const { execFileSync, spawn, spawnSync } = require("node:child_process");
const fs = require("node:fs");
const http = require("node:http");
const os = require("node:os");
const path = require("node:path");
const { resolveDisplayBackend } = require("../apps/desktop/electron/linux-windowing.cjs");

const defaultName = process.platform === "win32" ? "Skai Desktop.exe" : "Skai Desktop";
const defaultRoot = path.join(__dirname, "..", "dist", "electron", `${process.platform === "win32" ? "win" : "linux"}-x64`);
const executable = path.resolve(process.argv[2] || path.join(defaultRoot, defaultName));
if (!fs.existsSync(executable)) {
  console.error(`Packaged Electron executable not found: ${executable}. Run npm run package:electron first.`);
  process.exit(1);
}
let port = 0;
let child = null;
let appLog = "";
const temp = fs.mkdtempSync(path.join(os.tmpdir(), "skai-ui-matrix-"));
const exerciseTaskProgress = process.env.UI_MATRIX_EXERCISE_TASK_PROGRESS === "1";
const exerciseGitReview = process.env.UI_MATRIX_EXERCISE_GIT_REVIEW === "1";
const exerciseLiveLocalChat = process.env.UI_MATRIX_EXERCISE_LIVE_LOCAL_CHAT === "1";
const exerciseFailedSendRecovery = process.env.UI_MATRIX_EXERCISE_FAILED_SEND_RECOVERY === "1";
const liveLocalModel = process.env.UI_MATRIX_LIVE_LOCAL_MODEL || "qwen3:14b";
const liveLocalEndpoint = "http://127.0.0.1:11434/v1";
const liveLocalReplyToken = `SKAI-LOCAL-ONLY-${Date.now().toString(36)}`;
let chatRetryRequests = 0;
let chatRetryServerProblem = "";
const chatRetryServer = exerciseFailedSendRecovery ? http.createServer((request, response) => {
  let body = "";
  request.setEncoding("utf8");
  request.on("data", (chunk) => { body += chunk; });
  request.on("end", () => {
    if (request.method === "GET" && request.url === "/v1/models") {
      response.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({ object: "list", data: [{ id: "revision4-failed-send-fixture", object: "model", owned_by: "fixture" }, { id: "qwen3:14b", object: "model", owned_by: "fixture" }] }));
      return;
    }
    if (request.method !== "POST" || request.url !== "/v1/chat/completions") {
      chatRetryServerProblem = `Unexpected failed-send fixture route ${request.method} ${request.url}`;
      response.writeHead(404).end();
      return;
    }
    chatRetryRequests += 1;
    if (chatRetryRequests === 1) {
      response.writeHead(503, { "content-type": "application/json" }).end(JSON.stringify({ error: { message: "Intentional first-attempt refusal fixture" } }));
      return;
    }
    if (chatRetryRequests !== 2) {
      chatRetryServerProblem = `Unexpected failed-send retry request count ${chatRetryRequests}`;
      response.writeHead(409).end(chatRetryServerProblem);
      return;
    }
    try {
      const payload = JSON.parse(body);
      const lastUser = [...(payload.messages ?? [])].reverse().find((message) => message.role === "user");
      if (!String(lastUser?.content ?? "").includes("SKAI-FAILED-LOCAL-SEND-")) {
        chatRetryServerProblem = "Retry did not send the original failed prompt.";
        response.writeHead(422).end(chatRetryServerProblem);
        return;
      }
    } catch (error) {
      chatRetryServerProblem = `Retry request JSON was invalid: ${error.message}`;
      response.writeHead(400).end(chatRetryServerProblem);
      return;
    }
    setTimeout(() => {
      if (response.destroyed) return;
      response.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-cache" });
      response.end(`data: ${JSON.stringify({ choices: [{ delta: { content: "SKAI-FAILED-SEND-RETRY-SUCCEEDED" } }] })}\n\ndata: [DONE]\n\n`);
    }, 1400);
  });
}) : null;
let chatRetryEndpoint = "";
const chatRetryServerReady = chatRetryServer ? new Promise((resolve, reject) => {
  chatRetryServer.once("error", reject);
  chatRetryServer.listen(0, "127.0.0.1", () => {
    chatRetryEndpoint = `http://127.0.0.1:${chatRetryServer.address().port}/v1`;
    resolve();
  });
}) : Promise.resolve();
const exerciseChatSchedule = process.env.UI_MATRIX_EXERCISE_CHAT_SCHEDULE === "1";
const exerciseScheduledPage = process.env.UI_MATRIX_EXERCISE_SCHEDULED_PAGE === "1";
const exerciseProjectCreate = process.env.UI_MATRIX_EXERCISE_PROJECT_CREATE === "1";
const exerciseFocusLayout = process.env.UI_MATRIX_EXERCISE_FOCUS_LAYOUT === "1";
const exerciseCodingPanels = process.env.UI_MATRIX_EXERCISE_CODING_PANELS === "1" || exerciseFocusLayout;
const exerciseSideChat = process.env.UI_MATRIX_EXERCISE_SIDE_CHAT === "1";
const exerciseAirLlmBoundary = process.env.UI_MATRIX_EXERCISE_AIRLLM_BOUNDARY === "1";
const exerciseProjectTerminal = process.env.UI_MATRIX_EXERCISE_PROJECT_TERMINAL === "1";
const exerciseMcpReview = process.env.UI_MATRIX_EXERCISE_MCP_REVIEW === "1";
const exerciseAirLlm = process.env.UI_MATRIX_EXERCISE_AIRLLM === "1";
const exerciseVoiceMarketplace = process.env.UI_MATRIX_EXERCISE_VOICE_MARKETPLACE === "1";
const exerciseOnboarding = process.env.UI_MATRIX_EXERCISE_ONBOARDING === "1";
const exerciseWorkspaceSearch = process.env.UI_MATRIX_EXERCISE_WORKSPACE_SEARCH === "1";
const exerciseCodingCollapsedLayout = process.env.UI_MATRIX_EXERCISE_CODING_LAYOUT === "1";
const exerciseRetention = process.env.UI_MATRIX_EXERCISE_RETENTION === "1";
const exerciseBackup = process.env.UI_MATRIX_EXERCISE_BACKUP === "1";
const exerciseAccessibility = process.env.UI_MATRIX_EXERCISE_ACCESSIBILITY === "1";
const exerciseCapacity = process.env.UI_MATRIX_EXERCISE_CAPACITY === "1";
const exercisePersona = process.env.UI_MATRIX_EXERCISE_PERSONA === "1";
const exerciseContextBudget = process.env.UI_MATRIX_EXERCISE_CONTEXT_BUDGET === "1";
const forceAirLlmUnavailable = process.env.SKAI_ARTIFACT_AIRLLM_UNAVAILABLE === "1";
let taskProgressRequests = 0;
let taskProgressServerProblem = "";
let sideChatRequests = 0;
let sideChatServerProblem = "";
let personaWorkflowExercised = false;
let resolveTaskProgressPaused;
let resolveTaskProgressCancelled;
const taskProgressCancelled = new Promise((resolve) => { resolveTaskProgressCancelled = resolve; });
const taskProgressPaused = new Promise((resolve) => { resolveTaskProgressPaused = resolve; });
const taskProgressServer = exerciseTaskProgress ? http.createServer((request, response) => {
  let body = "";
  request.setEncoding("utf8");
  request.on("data", (chunk) => { body += chunk; });
  request.on("end", () => {
    if (!request.url?.endsWith("/chat/completions")) { taskProgressServerProblem = `Unexpected local model route ${request.url}`; response.writeHead(404).end(); return; }
    taskProgressRequests += 1;
    if (taskProgressRequests > 8) {
      resolveTaskProgressPaused();
      response.once("close", () => resolveTaskProgressCancelled());
      return;
    }
    const files = ["src/layout.ts", "src/plant.ts", "src/styles.css", "src/utils.ts"];
    const fileIndex = Math.floor((taskProgressRequests - 1) / 2);
    let action;
    if (taskProgressRequests % 2 === 1) action = { action: "read_file", path: files[fileIndex] };
    else {
      const parsed = JSON.parse(body);
      const readResult = [...(parsed.messages ?? [])].reverse().find((message) => message.role === "user" && String(message.content).includes(`READ RESULT for ${files[fileIndex]} `));
      const hash = String(readResult?.content ?? "").match(/SHA-256 ([A-Fa-f0-9]{64})/)?.[1];
      if (!hash) { taskProgressServerProblem = `Could not find current SHA-256 for ${files[fileIndex]} in messages: ${JSON.stringify(parsed.messages?.slice(-4))}`; response.writeHead(422).end("Expected read_file result with current SHA-256"); return; }
      const content = files[fileIndex].endsWith(".css")
        ? `:root { --garden-gap: ${12 + fileIndex * 4}px; }\n/* Reviewed local layout update */\n`
        : `export const gardenLayout = { file: ${JSON.stringify(files[fileIndex])}, columns: ${2 + fileIndex}, spacing: ${12 + fileIndex * 4} };\n`;
      action = { action: "write_file", path: files[fileIndex], content, expectedHash: hash };
    }
    response.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-cache" });
    response.end(`data: ${JSON.stringify({ choices: [{ delta: { content: JSON.stringify(action) } }] })}\n\ndata: [DONE]\n\n`);
  });
}) : null;
let taskProgressEndpoint = "";
let taskProgressTaskId = "";
const taskProgressServerReady = taskProgressServer ? new Promise((resolve, reject) => {
  taskProgressServer.once("error", reject);
  taskProgressServer.listen(0, "127.0.0.1", () => {
    taskProgressEndpoint = `http://127.0.0.1:${taskProgressServer.address().port}/v1`;
    resolve();
  });
}) : Promise.resolve();
const sideChatServer = (exerciseSideChat || exerciseAirLlmBoundary) ? http.createServer((request, response) => {
  let body = "";
  request.setEncoding("utf8");
  request.on("data", (chunk) => { body += chunk; });
  request.on("end", () => {
    if (request.url?.endsWith("/models")) {
      response.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({ data: [
        { id: "revision4-sidechat-fixture", object: "model" },
        // A legacy Hugging Face ID without provider metadata must stay hidden
        // until the optional AirLLM runtime is explicitly installed.
        { id: "legacy/airllm-fixture", object: "model" },
      ] }));
      return;
    }
    if (!request.url?.endsWith("/chat/completions")) { sideChatServerProblem = `Unexpected local model route ${request.url}`; response.writeHead(404).end(); return; }
    sideChatRequests += 1;
    const messages = JSON.parse(body).messages ?? [];
    let action;
    if (sideChatRequests === 1) action = { action: "read_file", path: "README.md" };
    else if (messages.some((message) => message.role === "user" && String(message.content).includes("READ RESULT for README.md "))) {
      action = { action: "done", summary: "Side chat inspected README.md successfully using the isolated local model fixture." };
    } else {
      sideChatServerProblem = "The Side chat model fixture did not receive the README read result before completion.";
      response.writeHead(422).end(sideChatServerProblem);
      return;
    }
    response.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-cache" });
    response.end(`data: ${JSON.stringify({ choices: [{ delta: { content: JSON.stringify(action) } }] })}\n\ndata: [DONE]\n\n`);
  });
}) : null;
let sideChatEndpoint = "";
const sideChatServerReady = sideChatServer ? new Promise((resolve, reject) => {
  sideChatServer.once("error", reject);
  sideChatServer.listen(0, "127.0.0.1", () => {
    sideChatEndpoint = `http://127.0.0.1:${sideChatServer.address().port}/v1`;
    resolve();
  });
}) : Promise.resolve();
let mcpReviewSession = "";
const mcpReviewServer = exerciseMcpReview ? http.createServer(async (incoming, response) => {
  const chunks = [];
  for await (const chunk of incoming) chunks.push(chunk);
  let body;
  try { body = JSON.parse(Buffer.concat(chunks).toString("utf8")); }
  catch { response.writeHead(400).end(); return; }
  if (body.method === "initialize") {
    mcpReviewSession = "skai-ui-review-session";
    response.setHeader("Mcp-Session-Id", mcpReviewSession);
    response.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify({ jsonrpc: "2.0", id: body.id, result: { protocolVersion: "2025-06-18", capabilities: { tools: {} }, serverInfo: { name: "Skai revision 4 review fixture", version: "1" } } }));
    return;
  }
  if (incoming.headers["mcp-session-id"] !== mcpReviewSession) { response.writeHead(400).end("Missing MCP session"); return; }
  const result = body.method === "tools/list"
    ? { tools: [{ name: "read_garden_plan", description: "Read the fixture garden plan.", inputSchema: { type: "object", properties: { area: { type: "string" } }, required: ["area"] }, annotations: { readOnlyHint: true } }] }
    : body.method === "tools/call" && body.params?.name === "read_garden_plan"
      ? { content: [{ type: "text", text: `Fixture garden plan for ${body.params.arguments?.area ?? "unspecified area"}: inspect soil moisture before watering.` }] }
      : null;
  if (!result) { response.writeHead(404).end(); return; }
  response.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify({ jsonrpc: "2.0", id: body.id, result }));
}) : null;
let mcpReviewEndpoint = "";
const mcpReviewServerReady = mcpReviewServer ? new Promise((resolve, reject) => {
  mcpReviewServer.once("error", reject);
  mcpReviewServer.listen(0, "127.0.0.1", () => {
    mcpReviewEndpoint = `http://127.0.0.1:${mcpReviewServer.address().port}/mcp`;
    resolve();
  });
}) : Promise.resolve();
const env = { ...process.env, SKAI_ELECTRON_SMOKE: "true", SKAI_SKIP_LEGACY_DATA_MIGRATION: "true", XDG_CONFIG_HOME: path.join(temp, "config"), XDG_DATA_HOME: path.join(temp, "data"), XDG_CACHE_HOME: path.join(temp, "cache"), APPDATA: path.join(temp, "appdata"), LOCALAPPDATA: path.join(temp, "localappdata") };
for (const dir of ["config", "data", "cache", "appdata", "localappdata"]) fs.mkdirSync(path.join(temp, dir), { recursive: true });
const agentProfile = path.join(temp, "agent-profile");
fs.mkdirSync(agentProfile, { recursive: true });
Object.assign(env, {
  SRAI_SETTINGS_PATH: path.join(agentProfile, "settings.json"),
  SRAI_MCP_CONNECTIONS_PATH: path.join(agentProfile, "mcp-connections.json"),
  SRAI_CONVERSATIONS_PATH: path.join(agentProfile, "conversations.json"),
  SRAI_MEMORY_PATH: path.join(agentProfile, "memory.json"),
  SRAI_CORPUS_PATH: path.join(agentProfile, "document-corpus.json"),
  SRAI_CHAT_QUEUE_PATH: path.join(agentProfile, "chat-queue.json"),
  SRAI_TASKS_PATH: path.join(agentProfile, "agent-tasks.json"),
  SRAI_SCHEDULED_TASKS_PATH: path.join(agentProfile, "scheduled-tasks.json"),
  SRAI_PROJECTS_PATH: path.join(agentProfile, "projects.json"),
  SRAI_UNDO_PATH: path.join(agentProfile, "workspace-undo.json"),
  SRAI_OPERATIONS_PATH: path.join(agentProfile, "operations.json"),
});
fs.writeFileSync(env.SRAI_SETTINGS_PATH, JSON.stringify({
  themeMode: "dark",
  ...(forceAirLlmUnavailable ? { provider: "airllm", airLlmPythonPath: "skai-airllm-python-does-not-exist" } : {}),
}));
const displayBackendArgs = ((decision) => decision.switchValue ? [`--ozone-platform=${decision.switchValue}`] : [])(resolveDisplayBackend({ argv: [] }));
const voiceFixtureArgs = process.env.UI_MATRIX_EXERCISE_VOICE === "1" ? ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"] : [];
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function findAvailablePort() {
  const probe = http.createServer();
  await new Promise((resolve, reject) => { probe.once("error", reject); probe.listen(0, "127.0.0.1", resolve); });
  const availablePort = probe.address().port;
  await new Promise((resolve, reject) => probe.close((error) => error ? reject(error) : resolve()));
  return availablePort;
}

function connect(url) {
  const socket = new WebSocket(url);
  const pending = new Map();
  const listeners = [];
  let nextId = 1;
  socket.addEventListener("message", (event) => {
    const message = JSON.parse(String(event.data));
    if (message.id && pending.has(message.id)) { const entry = pending.get(message.id); pending.delete(message.id); if (message.error) entry.reject(new Error(message.error.message)); else entry.resolve(message.result); return; }
    for (const listener of listeners) listener(message);
  });
  const send = (method, params = {}) => new Promise((resolve, reject) => { const id = nextId++; pending.set(id, { resolve, reject }); socket.send(JSON.stringify({ id, method, params })); const timeoutMs = 30000; setTimeout(() => { if (pending.delete(id)) reject(new Error(`Timed out: ${method}${method.startsWith("Runtime.") ? ` for ${String(params.expression ?? params.functionDeclaration ?? "").slice(0, 180)}` : ""}`)); }, timeoutMs); });
  return {
    open: new Promise((resolve, reject) => { socket.addEventListener("open", resolve, { once: true }); socket.addEventListener("error", reject, { once: true }); }),
    send,
    on: (listener) => listeners.push(listener),
    evaluate: async (expression) => { const result = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true }); if (result.exceptionDetails) throw new Error(`evaluate: ${result.exceptionDetails.exception?.description ?? result.exceptionDetails.text} in ${expression.slice(0, 260)}`); return result.result?.value; },
    evaluateWith: async (functionDeclaration, ...values) => {
      // Send runtime values as CDP arguments, never as generated JavaScript source.
      if (typeof functionDeclaration !== "function") throw new TypeError("evaluateWith requires a static function declaration.");
      const global = await send("Runtime.evaluate", { expression: "globalThis", returnByValue: false });
      const objectId = global.result?.objectId;
      if (!objectId) throw new Error("Could not access the renderer execution context.");
      try {
        const result = await send("Runtime.callFunctionOn", {
          objectId,
          functionDeclaration: functionDeclaration.toString(),
          arguments: values.map((value) => ({ value })),
          returnByValue: true,
          awaitPromise: true,
        });
        if (result.exceptionDetails) throw new Error(`evaluateWith ${functionDeclaration.name || "anonymous"}(${functionDeclaration.toString().slice(0, 180)}): ${result.exceptionDetails.exception?.description ?? result.exceptionDetails.text}`);
        return result.result?.value;
      } finally {
        try { await send("Runtime.releaseObject", { objectId }); } catch { /* Releasing a test-only remote handle is best effort. */ }
      }
    },
    close: () => socket.close(),
  };
}

async function clickInRenderer(cdp, selector) {
  const point = await cdp.evaluateWith(function (selector) { const element = document.querySelector(selector); if (!element) return null; element.scrollIntoView({ block: 'center', inline: 'nearest' }); const rect = element.getBoundingClientRect(); return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 }; }, selector);
  if (!point) throw new Error(`UI interaction target was not found: ${selector}`);
  await cdp.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: point.x, y: point.y });
  await cdp.send("Input.dispatchMouseEvent", { type: "mousePressed", x: point.x, y: point.y, button: "left", clickCount: 1 });
  await cdp.send("Input.dispatchMouseEvent", { type: "mouseReleased", x: point.x, y: point.y, button: "left", clickCount: 1 });
}

async function clickInActiveChat(cdp, selector) {
  const point = await cdp.evaluateWith(function (selector) {
    const isVisible = (element) => {
      const style = getComputedStyle(element);
      const rect = element.getBoundingClientRect();
      return element.getClientRects().length > 0 && style.display !== 'none' && style.visibility === 'visible' && Number(style.opacity) > 0.02 && rect.width > 0 && rect.height > 0 && rect.bottom > 0 && rect.right > 0 && rect.top < innerHeight && rect.left < innerWidth;
    };
    const page = [...document.querySelectorAll('.chat-page:not(.is-coding-agent)')].find((item) => isVisible(item) && isVisible(item.querySelector('.composer-card textarea')));
    const element = page?.querySelector(selector);
    if (!element || element.disabled || !isVisible(element)) return null;
    element.scrollIntoView({ block: 'center', inline: 'nearest' });
    const rect = element.getBoundingClientRect();
    const x = rect.left + rect.width / 2;
    const y = rect.top + rect.height / 2;
    const hit = document.elementFromPoint(x, y);
    if (!hit || (hit !== element && !element.contains(hit))) return null;
    return { x, y };
  }, selector);
  if (!point) throw new Error(`Active Chat interaction target was not found or is disabled: ${selector}`);
  await cdp.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: point.x, y: point.y });
  await cdp.send("Input.dispatchMouseEvent", { type: "mousePressed", x: point.x, y: point.y, button: "left", clickCount: 1 });
  await cdp.send("Input.dispatchMouseEvent", { type: "mouseReleased", x: point.x, y: point.y, button: "left", clickCount: 1 });
}

async function clickButtonText(cdp, text, scope = "body") {
  const point = await cdp.evaluateWith(function (text, scope) { const root = document.querySelector(scope); const element = [...(root?.querySelectorAll('button') ?? [])].find((button) => button.innerText.trim() === text); if (!element || element.disabled) return null; element.scrollIntoView({ block: 'center', inline: 'nearest' }); const rect = element.getBoundingClientRect(); return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 }; }, text, scope);
  if (!point) throw new Error(`UI button was not found or is disabled: ${text}`);
  await cdp.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: point.x, y: point.y });
  await cdp.send("Input.dispatchMouseEvent", { type: "mousePressed", x: point.x, y: point.y, button: "left", clickCount: 1 });
  await cdp.send("Input.dispatchMouseEvent", { type: "mouseReleased", x: point.x, y: point.y, button: "left", clickCount: 1 });
}

async function pressEnterOnButtonText(cdp, text, scope = "body", containingText = "") {
  const focused = await cdp.evaluateWith(function (text, scope, containingText) { const root = document.querySelector(scope); const container = containingText ? [...(root?.querySelectorAll('.coding-task-item') ?? [])].find((item) => item.innerText.includes(containingText)) : root; const button = [...(container?.querySelectorAll('button') ?? [])].find((item) => item.innerText.trim() === text && !item.disabled); if (!button) return false; button.scrollIntoView({ block: 'center', inline: 'nearest' }); button.focus(); return document.activeElement === button; }, text, scope, containingText);
  if (!focused) throw new Error(`UI button could not receive keyboard focus: ${text}`);
  await cdp.send("Input.dispatchKeyEvent", { type: "keyDown", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13 });
  await cdp.send("Input.dispatchKeyEvent", { type: "keyUp", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13 });
}

async function verifyCompactChatMenu(cdp, width, height) {
  const trigger = '.chat-page:not(.is-coding-agent) .overflow-menu-trigger[aria-label="Chat options"]';
  const panel = '.overflow-menu-panel[role="menu"][aria-label="Chat options"]';
  const key = async (key, number) => {
    for (const type of ["keyDown", "keyUp"]) await cdp.send("Input.dispatchKeyEvent", { type, key, code: key, windowsVirtualKeyCode: number });
  };
  const wait = async (name, fn, ...args) => {
    const success = await cdp.evaluate(`(async () => {
      const predicate = (${fn.toString()});
      const args = ${JSON.stringify(args)};
      for (let i = 0; i < 60; i++) {
        if (predicate(...args)) return true;
        await new Promise((resolve) => setTimeout(resolve, 25));
      }
      return false;
    })()`);
    if (!success) throw new Error(`Compact Chat ${width}x${height}: ${name}`);
  };
  const open = async (selector, menu) => {
    const focused = await cdp.evaluateWith(function (selector) {
      const button = [...document.querySelectorAll(selector)].find((element) => element.getClientRects().length && !element.closest("[inert]"));
      button?.focus();
      return Boolean(button && document.activeElement === button);
    }, selector);
    if (!focused) throw new Error(`Unable to focus compact menu trigger: ${selector}`);
    await key("Enter", 13);
    await wait("keyboard must open menu and focus an action", (menu) =>
      Boolean(document.querySelector(menu)?.contains(document.activeElement)), menu);
  };
  const select = async (menu, pattern, max = 12) => {
    for (let i = 0; i < max; i++) {
      const active = await cdp.evaluateWith(function (menu) {
        const item = document.activeElement;
        return item?.closest(menu) ? item.textContent.trim() : "";
      }, menu);
      if (pattern.test(active)) { await key("Enter", 13); return; }
      await key("ArrowDown", 40);
    }
    throw new Error(`Keyboard menu action not reached: ${pattern}`);
  };
  const dimensions = async (selector) => {
    const result = await cdp.evaluateWith(function (selector) {
      const r = selector ? document.querySelector(selector)?.getBoundingClientRect() : null;
      return { width: innerWidth, height: innerHeight, pageWidth: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth),
        menuFits: !selector || Boolean(r && r.width && r.height && r.left >= -1 && r.top >= -1 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1) };
    }, selector);
    if (result.width !== width || result.height !== height || result.pageWidth > width + 1 || !result.menuFits)
      throw new Error(`Compact viewport overflow: ${JSON.stringify({ selector, ...result })}`);
  };
  const more = async () => {
    await open(trigger, panel);
    await dimensions(panel);
    await select(panel, /^More chat actions…$/u);
    await wait("More submenu must focus Back", (panel) =>
      document.querySelector(panel)?.contains(document.activeElement) && document.activeElement.textContent.trim() === "Back", panel);
    await dimensions(panel);
  };
  const expectClosed = () => wait("Escape/action must close menu and restore focus", (trigger, panel) =>
    !document.querySelector(panel) && document.activeElement?.matches(trigger) && document.activeElement?.getAttribute("aria-expanded") === "false", trigger, panel);
  const initialTools = await cdp.evaluate('Boolean(document.querySelector(".chat-page:not(.is-coding-agent) .has-chat-tools"))');
  await more();
  await key("Escape", 27);
  await expectClosed();
  for (const shown of [!initialTools, initialTools]) {
    await more();
    await select(panel, /^(Show|Hide) task tools$/u);
    await expectClosed();
    await wait("task tools rendered state must toggle", (shown) =>
      Boolean(document.querySelector(".chat-page:not(.is-coding-agent) .has-chat-tools")) === shown, shown);
    await dimensions(null);
  }
  const modeTrigger = (name) => `.home-mode-control button[aria-label="${name} workspace mode"]`;
  const modePanel = '[role="menu"].home-mode-menu';
  const switchMode = async (before, after) => {
    await open(modeTrigger(before), modePanel);
    await select(modePanel, new RegExp("^" + after + "$"));
  };
  await wait("ordinary Chat must not display Coding tabs", () =>
    document.querySelector('.app-shell[data-route="chat"] .chat-page:not(.is-coding-agent)') && !document.querySelector(".workspace-tabs-hotkeys"));
  await switchMode("Skai Chat", "Skai Coder");
  await wait("Coding owns its active workspace tab", () =>
    Boolean(document.querySelector('.app-shell[data-route="coding"] .workspace-tabs-hotkeys .workspace-tab-select[aria-current="page"]')));
  await dimensions(null);
  await switchMode("Skai Coder", "Skai Chat");
  await wait("returning to Chat must not retain Coding tabs", () =>
    document.querySelector('.app-shell[data-route="chat"] .chat-page:not(.is-coding-agent)') && !document.querySelector(".workspace-tabs-hotkeys"));
  await dimensions(null);
  console.log(`[compact-chat-keyboard] ${width}x${height}: More, task tools, Escape focus, Coding tab isolation, and viewport verified`);
}

async function clickButtonContainingText(cdp, text, scope = "body") {
  const point = await cdp.evaluateWith(function (text, scope) { const root = document.querySelector(scope); const element = [...(root?.querySelectorAll('button') ?? [])].find((button) => button.innerText.includes(text)); if (!element || element.disabled) return null; element.scrollIntoView({ block: 'center', inline: 'nearest' }); const rect = element.getBoundingClientRect(); return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 }; }, text, scope);
  if (!point) throw new Error(`UI button containing text was not found or is disabled: ${text}`);
  await cdp.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: point.x, y: point.y });
  await cdp.send("Input.dispatchMouseEvent", { type: "mousePressed", x: point.x, y: point.y, button: "left", clickCount: 1 });
  await cdp.send("Input.dispatchMouseEvent", { type: "mouseReleased", x: point.x, y: point.y, button: "left", clickCount: 1 });
}

// Collected in the page: layout problems for the current route and viewport.
const PROBE = String.raw`(() => {
  const vw = window.innerWidth, vh = window.innerHeight;
  const modal = document.querySelector('[aria-modal="true"]');
  const visible = (el) => { if (modal && !el.closest('[aria-modal="true"]')) return false; if (el.closest('details:not([open])') && !el.closest('summary')) return false; if (el.closest('.skip-link, .sr-only') && document.activeElement !== el) return false; if (el.matches('textarea') && el.closest('.monaco-editor')) return false; for (let ancestor = el; ancestor && ancestor !== document.documentElement; ancestor = ancestor.parentElement) { const s = getComputedStyle(ancestor); if (s.display === 'none' || s.visibility === 'hidden' || +s.opacity === 0) return false; } const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
  const describe = (el) => { const r = el.getBoundingClientRect(); const card = el.closest('.ui-card'); const cr = card?.getBoundingClientRect(); const clips = []; for (let a = el.parentElement; a; a = a.parentElement) { const cs = getComputedStyle(a); if (/(hidden|clip|auto|scroll)/.test(cs.overflowY + cs.overflow)) { const ar = a.getBoundingClientRect(); clips.push([a.className || a.tagName, Math.round(ar.top), Math.round(ar.bottom), cs.overflowY]); } } return { el: el.tagName.toLowerCase() + (typeof el.className === 'string' && el.className ? '.' + el.className.trim().split(/\s+/).slice(0, 3).join('.') : ''), text: (el.innerText || el.value || el.getAttribute('aria-label') || '').trim().replace(/\s+/g, ' ').slice(0, 50), box: [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)], card: card ? [Math.round(cr.left), Math.round(cr.top), Math.round(cr.width), Math.round(cr.height)] : null, clips }; };
  const scrollerX = (el) => { for (let a = el.parentElement; a; a = a.parentElement) { const s = getComputedStyle(a); if (/(auto|scroll)/.test(s.overflowX)) return a; } return null; };
  const positioned = (el, stop) => { for (let a = el; a && a !== stop; a = a.parentElement) { const p = getComputedStyle(a).position; if (p === 'absolute' || p === 'fixed' || p === 'sticky') return true; } return false; };
  const isBox = (el) => { const s = getComputedStyle(el); const bg = s.backgroundColor; const hasBg = bg && bg !== 'transparent' && !/rgba\(.*,\s*0\)$/.test(bg); const hasBorder = ['Top','Right','Bottom','Left'].some((k) => parseFloat(s['border' + k + 'Width']) > 0); return hasBg || hasBorder; };
  const outOfView = (el) => { const r = el.getBoundingClientRect(); for (let a = el.parentElement; a && a !== document.body; a = a.parentElement) { const s = getComputedStyle(a); if (/(auto|scroll|hidden|clip)/.test(s.overflow + s.overflowX + s.overflowY)) { const ar = a.getBoundingClientRect(); if (r.bottom <= ar.top + 1 || r.top >= ar.bottom - 1 || r.right <= ar.left + 1 || r.left >= ar.right - 1) return true; } } return false; };
  const issues = { pageOverflowX: 0, offscreen: [], clipped: [], bleed: [], unreachable: [], overlap: [], blank: false };
  issues.pageOverflowX = Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - vw;
  const all = [...document.querySelectorAll('#root *')].filter(visible);
  const leafs = all.filter((el) => el.matches('button,input,select,textarea,a,img,svg,h1,h2,h3,h4,p,strong,small,label,code,pre,li,td,th,em,span') && !el.closest('svg *'));
  for (const el of leafs) {
    if (el.closest('.sr-only')) continue;
    const r = el.getBoundingClientRect(); const s = getComputedStyle(el);
    const sx = scrollerX(el);
    if (!sx && !positioned(el) && (r.left < -1 || r.right > vw + 1)) issues.offscreen.push(describe(el));
    const intentional = s.textOverflow === 'ellipsis' || el.matches('input,textarea,select,img,svg') ;
    if (!intentional && !sx && el.matches('button,a,h1,h2,h3,h4,p,strong,small,label,span,li,td,th') && el.scrollWidth > el.clientWidth + 1 && /(hidden|clip)/.test(s.overflowX + s.overflow)) issues.clipped.push(describe(el));
    // Bleed: content wider than the nearest boxed ancestor that does not clip or scroll it.
          if (!sx && !el.matches('img,svg')) {
      for (let a = el.parentElement; a && a.id !== 'root'; a = a.parentElement) {
        const as = getComputedStyle(a);
        if (/(hidden|clip|auto|scroll)/.test(as.overflowX)) break;
            if (isBox(a) && !a.matches('.global-rail-more')) { const ar = a.getBoundingClientRect(); if (!positioned(el, a) && (r.right > ar.right + 2 || r.left < ar.left - 2)) issues.bleed.push({ ...describe(el), container: describe(a).el, by: Math.round(Math.max(r.right - ar.right, ar.left - r.left)) }); break; }
      }
    }
    // Unreachable: a control hidden by an ancestor that clips (not scrolls), or below the fold with nothing able to scroll.
    if (el.matches('button,input,select,textarea,a[href]') && !el.disabled) {
      let hidden = false, canScroll = false;
      for (let a = el.parentElement; a; a = a.parentElement) {
        const as = getComputedStyle(a); const ar = a.getBoundingClientRect();
        if (/(auto|scroll)/.test(as.overflowY) && a.scrollHeight > a.clientHeight + 1) canScroll = true;
        if (!canScroll && /(hidden|clip)/.test(as.overflowY + as.overflow) && (r.top >= ar.bottom - 1 || r.bottom <= ar.top + 1)) { hidden = true; break; }
      }
      const docScroll = document.scrollingElement.scrollHeight > vh + 1 && getComputedStyle(document.body).overflowY !== 'hidden';
      if (hidden || (!canScroll && !docScroll && r.top >= vh - 1)) issues.unreachable.push(describe(el));
    }
  }
  // Only the part of a control its scroll/clip ancestors actually show can overlap anything.
  const visibleRect = (el) => { const r = el.getBoundingClientRect(); let box = { left: r.left, top: r.top, right: r.right, bottom: r.bottom }; for (let a = el.parentElement; a && a !== document.body; a = a.parentElement) { const s = getComputedStyle(a); if (/(auto|scroll|hidden|clip)/.test(s.overflow + s.overflowX + s.overflowY)) { const ar = a.getBoundingClientRect(); box = { left: Math.max(box.left, ar.left), top: Math.max(box.top, ar.top), right: Math.min(box.right, ar.right), bottom: Math.min(box.bottom, ar.bottom) }; } } return { left: box.left, top: box.top, right: Math.max(box.left, box.right), bottom: Math.max(box.top, box.bottom), width: Math.max(0, box.right - box.left), height: Math.max(0, box.bottom - box.top) }; };
  const controls = all.filter((el) => el.matches('button,input,select,textarea') && !el.closest('.sr-only') && !outOfView(el));
  const overlayRoot = (el) => el.closest('[role="dialog"], [role="menu"], [role="listbox"], .global-rail-extras-panel');
  const visibleControls = controls.map((el) => ({ el, rect: visibleRect(el) }))
    .filter(({ rect }) => rect.width > 0 && rect.height > 0)
    .sort((a, b) => a.rect.left - b.rect.left);
  for (let i = 0; i < visibleControls.length; i++) for (let j = i + 1; j < visibleControls.length; j++) {
    const { el: a, rect: ra } = visibleControls[i], { el: b, rect: rb } = visibleControls[j];
    if (rb.left >= ra.right) break;
    if (rb.top >= ra.bottom || rb.bottom <= ra.top || a.contains(b) || b.contains(a)) continue;
    const overlayA = overlayRoot(a), overlayB = overlayRoot(b);
    if (overlayA !== overlayB && (overlayA || overlayB)) continue;
    // Workspace tabs intentionally place the close target over the tab button's
    // reserved right padding. Keep target-size checks, but don't report this
    // layered hit area as two unrelated overlapping controls.
    const tabCloseOverlay = [a, b].some((candidate) => candidate.matches('.workspace-tab-select'))
      && [a, b].some((candidate) => candidate.matches('.workspace-tab-close'))
      && a.parentElement === b.parentElement
      && a.parentElement?.matches('.workspace-tab')
      && getComputedStyle([a, b].find((candidate) => candidate.matches('.workspace-tab-close'))).position === 'absolute';
    if (tabCloseOverlay) continue;
    const ix = Math.max(0, Math.min(ra.right, rb.right) - Math.max(ra.left, rb.left)), iy = Math.max(0, Math.min(ra.bottom, rb.bottom) - Math.max(ra.top, rb.top));
    const small = Math.min(ra.width * ra.height, rb.width * rb.height);
    if (small > 0 && ix * iy > small * 0.3) issues.overlap.push([describe(a), describe(b)]);
  }
  const main = document.querySelector('.app-content') || document.querySelector('#root');
  issues.blank = !main || main.innerText.trim().length < 15;
  for (const k of ['offscreen','clipped','bleed','unreachable','overlap']) issues[k] = issues[k].slice(0, 6);
  return issues;
})()`;

// Every route the app declares, so new pages are covered without editing this list.
const routeType = fs.readFileSync(path.join(__dirname, "..", "apps", "desktop", "src", "app", "types.ts"), "utf8").match(/export type Route = ([^;]+);/);
const routes = routeType ? [...routeType[1].matchAll(/"([a-z-]+)"/g)].map((match) => match[1]) : [];
if (routes.length < 5) throw new Error("Could not read the Route union from apps/desktop/src/app/types.ts.");
const settingsSource = fs.readFileSync(path.join(__dirname, "..", "apps", "desktop", "src", "features", "settings", "SettingsPage.tsx"), "utf8");
const settingsCategorySource = settingsSource.match(/const categories = \[([^\]]+)\] as const;/)?.[1] ?? "";
const settingsCategories = [...settingsCategorySource.matchAll(/"([^\"]+)"/g)].map((match) => match[1]);
if (settingsCategories.length < 5) throw new Error("Could not read the settings categories from SettingsPage.tsx.");
const captureDirectory = path.resolve(process.env.UI_MATRIX_CAPTURE_DIR || path.join(__dirname, "..", ".tmp", "ui-matrix-review"));
let uiEvidenceContext = null;
const originalWriteFileSync = fs.writeFileSync.bind(fs);
fs.writeFileSync = (target, data, options) => {
  originalWriteFileSync(target, data, options);
  if (!uiEvidenceContext || typeof target !== "string" || !target.toLowerCase().endsWith(".png")) return;
  const repoRoot = path.join(__dirname, "..");
  const revision = spawnSync("git", ["rev-parse", "--short", "HEAD"], { cwd: repoRoot, encoding: "utf8", windowsHide: true }).stdout?.trim();
  const worktreeDirty = spawnSync("git", ["status", "--porcelain"], { cwd: repoRoot, encoding: "utf8", windowsHide: true }).stdout?.trim().length > 0;
  const evidence = {
    schema: "skai-ui-evidence/v1",
    file: path.basename(target),
    platform: process.platform,
    osRelease: os.release(),
    architecture: process.arch,
    viewport: uiEvidenceContext.viewport,
    theme: uiEvidenceContext.theme,
    sidebar: uiEvidenceContext.sidebar,
    runtime: "packaged-electron",
    route: uiEvidenceContext.route,
    appRevision: `${revision || process.env.GITHUB_SHA || "unknown"}${worktreeDirty ? "-dirty" : ""}`,
    capturedAt: new Date().toISOString(),
  };
  originalWriteFileSync(`${target}.evidence.json`, `${JSON.stringify(evidence, null, 2)}\n`, "utf8");
};
// The five native desktop sizes plus the requested 390 px renderer emulation.
const viewports = [[1920, 1080], [1440, 900], [1280, 720], [1100, 800], [960, 640]];
const testedRoutes = process.env.UI_MATRIX_ROUTE ? routes.filter((route) => process.env.UI_MATRIX_ROUTE.split(",").includes(route)) : routes;
const requestedViewport = /^(\d+)x(\d+)$/.exec(process.env.UI_MATRIX_VIEWPORT || "");
const testedViewports = requestedViewport ? [[Number(requestedViewport[1]), Number(requestedViewport[2])]] : viewports;
const variantParts = process.env.UI_MATRIX_VARIANT?.split(",");
const requestedVariant = variantParts?.length === 2 && ["dark", "light"].includes(variantParts[0]) && ["true", "false"].includes(variantParts[1]) ? variantParts : null;
const variants = requestedVariant ? [[requestedVariant[0], requestedVariant[1]]] : process.env.UI_MATRIX_QUICK === "1" ? [["dark", "false"]] : [["dark", "false"], ["light", "false"], ["dark", "true"], ["light", "true"]];

function workspaceAgentHostPids(rootPid) {
  if (process.platform !== "win32" || !Number.isInteger(rootPid)) return [];
  const script = `
    $all = @(Get-CimInstance Win32_Process);
    $descendants = New-Object 'System.Collections.Generic.HashSet[int]';
    $null = $descendants.Add(${rootPid});
    $changed = $true;
    while ($changed) {
      $changed = $false;
      foreach ($item in $all) {
        if ($descendants.Contains([int]$item.ParentProcessId) -and $descendants.Add([int]$item.ProcessId)) { $changed = $true }
      }
    }
    $all | Where-Object {
      $descendants.Contains([int]$_.ProcessId) -and
      (($_.CommandLine -like '*services\\agent-host*') -or ($_.CommandLine -like '*services/agent-host*'))
    } | Select-Object -ExpandProperty ProcessId
  `;
  try {
    return execFileSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", script], { encoding: "utf8", windowsHide: true })
      .split(/\r?\n/).map((line) => Number.parseInt(line.trim(), 10)).filter(Number.isInteger);
  } catch { return []; }
}

async function main() {
  if (exerciseLiveLocalChat) {
    const tagsResponse = await fetch("http://127.0.0.1:11434/api/tags");
    if (!tagsResponse.ok) throw new Error(`Live local Chat requires the already-running Ollama service; /api/tags returned HTTP ${tagsResponse.status}. No model was downloaded.`);
    const tags = await tagsResponse.json();
    const installedModel = tags.models?.find((item) => item.name === liveLocalModel || item.model === liveLocalModel);
    if (!installedModel) throw new Error(`Live local Chat requires installed model ${liveLocalModel}; it is not present in Ollama /api/tags. No model was downloaded.`);
    console.log(`[live-local-model-installed] ${JSON.stringify({ model: liveLocalModel, endpoint: liveLocalEndpoint, installedId: installedModel.digest })}`);
  }
  port = await findAvailablePort();
  child = spawn(executable, [`--remote-debugging-port=${port}`, `--user-data-dir=${path.join(temp, "electron")}`, `--skai-isolated-smoke-app-data=${path.join(temp, "appdata")}`, "--disable-gpu", ...voiceFixtureArgs, ...displayBackendArgs], { cwd: path.dirname(executable), env, windowsHide: true, stdio: ["ignore", "pipe", "pipe"] });
  child.stdout.on("data", (chunk) => { appLog = (appLog + chunk).slice(-20000); });
  child.stderr.on("data", (chunk) => { appLog = (appLog + chunk).slice(-20000); });
  let target;
  for (let attempt = 0; attempt < 200 && !target; attempt += 1) {
    try { target = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((item) => item.type === "page" && !item.url.includes("pet=1") && item.title.includes("Skai")); } catch { /* still starting */ }
    if (!target) await sleep(150);
  }
  if (!target) throw new Error(`Packaged Electron did not expose the main page. Output: ${appLog.slice(-1500)}`);
  const cdp = connect(target.webSocketDebuggerUrl);
  await cdp.open;
  const runtimeErrors = [];
  let phase = "startup";
  cdp.on((message) => {
    if (message.method === "Runtime.exceptionThrown") {
      const details = message.params.exceptionDetails;
      const summary = (details.exception?.description ?? details.text ?? "").split("\n")[0];
      const frame = details.stackTrace?.callFrames?.[0];
      runtimeErrors.push(`${phase}: ${summary}${frame ? ` @ ${frame.url}:${frame.lineNumber + 1}:${frame.columnNumber + 1}` : ""}`);
    }
    if (message.method === "Runtime.consoleAPICalled" && (message.params.type === "error" || message.params.type === "assert")) runtimeErrors.push(`${phase}: console.error ${message.params.args.map((arg) => arg.value ?? arg.description ?? "").join(" ").slice(0, 200)}`);
  });
  await cdp.send("Runtime.enable");
  await cdp.evaluate("(async () => { for (let i = 0; i < 150 && !document.querySelector('[aria-label=\"Primary navigation\"]'); i++) await new Promise((r) => setTimeout(r, 100)); return 1; })()");
  if (exerciseOnboarding) {
    const firstRunRoute = await cdp.evaluate(`document.title.endsWith(' · onboarding')`);
    if (!firstRunRoute) throw new Error(`A clean profile did not open the first-run checklist; initial page was ${await cdp.evaluate("document.title")}.`);
  }

  // Long, awkward content: long titles, unbroken tokens, wide code, tables, many chats, long project names.
  phase = "seed";
  const captureMode = process.env.UI_MATRIX_CAPTURE === "1" || exerciseLiveLocalChat || process.env.UI_MATRIX_EXERCISE_CHAT_COLLABORATION === "1" || exercisePersona || exerciseContextBudget;
  const exerciseChatActions = process.env.UI_MATRIX_EXERCISE_CHAT_ACTIONS === "1";
  const exerciseChatBase = process.env.UI_MATRIX_EXERCISE_CHAT_BASE === "1";
  const exerciseComposerLayout = process.env.UI_MATRIX_EXERCISE_COMPOSER_LAYOUT === "1";
  const exerciseDocuments = process.env.UI_MATRIX_EXERCISE_DOCUMENTS === "1";
  const exerciseChatSearch = process.env.UI_MATRIX_EXERCISE_CHAT_SEARCH === "1";
  const exerciseTaskPlan = process.env.UI_MATRIX_EXERCISE_TASK_PLAN === "1";
  const includeCodingFixture = process.env.UI_MATRIX_EXERCISE_CHAT !== "1";
  const longWord = captureMode ? "" : "Supercalifragilisticexpialidocious_".repeat(5);
  const longTitle = captureMode ? "Plan a simple herb garden" : "Investigate why the tiled window squeezes the composer when the conversation title is extremely long and keeps going";
  const seedProject = fs.mkdtempSync(path.join(temp, captureMode ? "starter-project-" : "project-with-an-exceptionally-long-folder-name-for-layout-testing-"));
  fs.writeFileSync(path.join(seedProject, "README.md"), "# Starter project\n\nUse the Coding Agent thread to review the project, then inspect README.md in the docked editor.\n");
  fs.mkdirSync(path.join(seedProject, "src"), { recursive: true });
  fs.writeFileSync(path.join(seedProject, "src", "index.ts"), "export function greet(name: string) {\n  return `Hello, ${name}`;\n}\n");
  if (exerciseProjectTerminal) fs.writeFileSync(path.join(seedProject, "package.json"), JSON.stringify({ name: "terminal-preflight-smoke", private: true, scripts: { build: "node -e \"require('node:fs').writeFileSync('preflight-marker.tmp', 'unexpected')\"" } }, null, 2));
  if (exerciseTaskProgress) {
    fs.writeFileSync(path.join(seedProject, "src", "layout.ts"), "export const gardenLayout = { columns: 2, spacing: 12 };\n");
    fs.writeFileSync(path.join(seedProject, "src", "plant.ts"), "export const plants = ['basil', 'thyme'];\n");
    fs.writeFileSync(path.join(seedProject, "src", "styles.css"), ":root { --garden-gap: 12px; }\n");
    fs.writeFileSync(path.join(seedProject, "src", "utils.ts"), "export const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));\n");
  }
  if (exerciseTaskProgress || exerciseGitReview) {
    if (exerciseGitReview) fs.writeFileSync(path.join(seedProject, "README.md"), ["# Starter project", "", ...Array.from({ length: 36 }, (_, index) => `Setup note ${index + 1}.`)].join("\n") + "\n");
    if (exerciseGitReview) fs.writeFileSync(path.join(seedProject, "package.json"), JSON.stringify({ name: "revision4-git-review-fixture", private: true, scripts: { test: "node --test" } }, null, 2));
    const runGit = (args) => {
      const result = spawnSync("git", args, { cwd: seedProject, encoding: "utf8", windowsHide: true });
      if (result.status !== 0) throw new Error(`Could not prepare the isolated Coding Git fixture (${args.join(" ")}): ${result.stderr || result.error?.message || result.status}`);
    };
    runGit(["init"]);
    runGit(["config", "user.name", "Revision 4 UI Smoke"]);
    runGit(["config", "user.email", "revision4-ui-smoke@localhost"]);
    runGit(["add", "."]);
    runGit(["commit", "-m", "Initial Revision 4 project fixture"]);
    if (exerciseGitReview) {
      const reviewReadme = fs.readFileSync(path.join(seedProject, "README.md"), "utf8").split(/\r?\n/);
      reviewReadme[0] = "# Reviewed starter project";
      reviewReadme[30] = "Local review note: clarify setup steps.";
      fs.writeFileSync(path.join(seedProject, "README.md"), reviewReadme.join("\n"));
      fs.appendFileSync(path.join(seedProject, "src", "index.ts"), "\nexport const gardenSpacing = 12;\n");
      fs.writeFileSync(path.join(seedProject, "src", "plan.ts"), "export const gardenPlan = { columns: 2, spacing: 12 };\n");
    }
  }
  const seeded = await cdp.evaluateWith(async function(captureMode, longTitle, longWord, seedProject, includeCodingFixture, exerciseChatSchedule, exerciseDocuments, exerciseChatSearch, exerciseChatActions, exerciseChatBase, exerciseWorkspaceSearch, exerciseLiveLocalChat, liveLocalModel, liveLocalEndpoint) {
    const r = (m, p) => window.skaiAgent.request(m, p);
    const results = [];
    results.push(await r("conversation.save", { title: longTitle, messages: [{ role: "user", content: captureMode ? "Help me plan a low-maintenance herb garden for a sunny patio." : `Unbroken token: ${longWord}` }, { role: "assistant", content: captureMode ? "Start with basil, thyme, and parsley in containers with good drainage. Check the soil before watering and group pots by sunlight needs." : "Code:\n\n```bash\necho " + "x".repeat(260) + "\n```\n\n| one | two | three | four | five |\n|---|---|---|---|---|\n| " + "data ".repeat(12) + "| b | c | d | e |\n\nURL https://example.invalid/" + "path/".repeat(40) }] }));
    if (!captureMode) {
      results.push(await r("conversation.save", { title: longWord, messages: [{ role: "user", content: "short" }] }));
      for (let i = 0; i < 25; i++) await r("conversation.save", { title: "Filler conversation number " + i, messages: [{ role: "user", content: "filler " + i }] });
    }
    results.push(await r("tasks.plan", { title: captureMode ? "Review garden layout options" : longTitle, instruction: captureMode ? "Compare container sizes and sunlight needs before suggesting a layout." : `Instruction ${longWord}`, environment: "local" }));
    results.push(await r("scheduled.create", { prompt: captureMode ? "Review the herb garden plan" : `${longTitle} ${longWord}`, dueAt: new Date(Date.now() + 3600000).toISOString(), repeatEveryMinutes: 60, dryRunCompleted: true, triggerType: "schedule", overlapPolicy: "skip" }));
    const project = await r("project.save", { name: captureMode ? "Skai Starter Project" : "Revision 4 coding fixture", folderPaths: [seedProject] });
    results.push(project);
    if (exerciseLiveLocalChat) results.push(await r("conversation.save", { title: "Draft preservation fixture B", mode: "ChatBot", responseMode: "think", messages: [{ role: "user", content: "Keep this second chat independent while I visit a project." }, { role: "assistant", content: "Second chat scroll checkpoint.\n\n".repeat(70) }] }));
    if (!includeCodingFixture) results.push(await r("conversation.save", { title: "Ordinary Chat mode return fixture", mode: "ChatBot", responseMode: "think", messages: [{ role: "user", content: "This ordinary Chat is separate from the Coding mode check." }, { role: "assistant", content: "Selecting this conversation returns the app to the Chat workflow." }] }));
    if (exerciseLiveLocalChat) {
      const inventory = await r("models.list", { provider: "Ollama", endpoint: liveLocalEndpoint });
      if (!inventory.ok) results.push(inventory);
      else {
        const models = Array.isArray(inventory.result) ? inventory.result : [];
        // Model availability is established by its ID. Provider is nullable in
        // local inventory responses and must not be used as the missing-model signal.
        const installed = models.find((item) => item?.model === liveLocalModel);
        if (!installed) results.push({ ok: false, error: { message: `Ollama reports ${liveLocalModel} installed, but models.list did not return that model ID.` } });
        else {
          results.push(await r("settings.save", { provider: "Ollama", endpoint: liveLocalEndpoint, model: liveLocalModel }));
          results.push({ ok: true, result: { liveLocalModel: installed.model, inventoryProvider: installed.provider ?? null, inventoryProviderWasNull: installed.provider == null } });
        }
      }
    }
    if (project.ok && includeCodingFixture) results.push(await r("conversation.save", { title: "Review the starter project", mode: "Coding Agent", responseMode: "coding", projectId: project.result?.id, messages: [{ role: "user", content: "Review this project structure and suggest the next small improvement." }, { role: "assistant", content: "I’ll inspect the existing files, then outline a focused change and how to verify it." }] }));
    if (captureMode && results[0]?.result?.id) results.push(await r("conversation.save", { id: results[0].result.id, title: longTitle, mode: "ChatBot", responseMode: "think", messages: [{ role: "user", content: "Help me plan a low-maintenance herb garden for a sunny patio." }, { role: "assistant", content: "Start with basil, thyme, and parsley in containers with good drainage. Check the soil before watering and group pots by sunlight needs." }] }));
    if (captureMode && exerciseChatSchedule && results[0]?.result?.id) results.push(await r("scheduled.create", { prompt: "Give me a weekly summary of key updates, progress, and next steps.", conversationId: results[0].result.id, dueAt: new Date(Date.now() + 86400000).toISOString(), repeatEveryMinutes: 10080, workspaceMode: "ChatBot", dryRunCompleted: true, triggerType: "schedule", overlapPolicy: "skip" }));
    if (captureMode && exerciseDocuments) results.push(await r("conversation.save", { title: "Plan and results summary", mode: "ChatBot", responseMode: "think", messages: [{ role: "user", content: "Based only on the attached plan and results, what were the objectives and did we meet them?", attachments: [{ fileName: "Plan.pdf", content: "Objectives: deliver the MVP by the end of Q2; reach at least 10,000 active users; achieve a conversion rate of at least 5%." }, { fileName: "Results.xlsx", content: "MVP delivered in Q2. Active users: 12,480. Conversion rate: 5.6%." }] }, { role: "assistant", content: "According to Plan.pdf, the objectives were to deliver the MVP by Q2, reach at least 10,000 active users, and reach a conversion rate of at least 5%. Results.xlsx reports delivery in Q2, 12,480 active users, and a 5.6% conversion rate, so all three objectives were met. Sources: Plan.pdf (objectives); Results.xlsx (outcomes)." }] }));
    if (captureMode && exerciseChatSearch) for (const item of [
      { title: "Garden planning", query: "What should I plant in my garden this spring?", answer: "Here is a simple garden plan with plant suggestions and timing." },
      { title: "Vegetable garden tips", query: "How can I improve my vegetable garden?", answer: "Focus on good soil, sunlight, and consistent watering." },
      { title: "Backyard garden ideas", query: "Share a few backyard garden ideas.", answer: "Try raised beds and low-maintenance plants for your backyard." },
    ]) results.push(await r("conversation.save", { title: item.title, messages: [{ role: "user", content: item.query }, { role: "assistant", content: item.answer }] }));
    if (captureMode && exerciseChatBase) for (const item of [
      { title: "Layout ideas", query: "How should I arrange the containers?", answer: "Group containers by sunlight needs and leave room to reach each plant." },
      { title: "Plant list", query: "Which herbs work well in pots?", answer: "Basil, thyme, parsley, and chives all grow well in containers." },
      { title: "Budget", query: "What supplies should I budget for?", answer: "Start with containers, potting mix, seeds or seedlings, and a watering can." },
    ]) results.push(await r("conversation.save", { title: item.title, messages: [{ role: "user", content: item.query }, { role: "assistant", content: item.answer }] }));
    if (exerciseWorkspaceSearch) results.push(await r("conversation.save", { title: "Workspace search fixture", messages: [{ role: "user", content: "Find the sunny patio herb garden plan and its local care notes." }, { role: "assistant", content: "Basil and thyme grow well in containers on a sunny patio." }] }));
    if (exerciseWorkspaceSearch) results.push(await r("corpus.upsert", { title: "Orchid care report", source: "Search smoke fixture", content: "The orchid report recommends bright indirect light and a light watering schedule.", scope: "workspace", tags: ["search-smoke"] }));
    if (captureMode && exerciseChatActions) for (const text of ["Add a week-by-week planting schedule.", "Include a simple materials checklist.", "Estimate the monthly watering routine."]) results.push(await r("chat.queue.enqueue", { text }));
    const personaResponses = [];
    if (captureMode) for (const card of [
      { name: "Default", roles: "General-purpose assistant", instructions: "Be clear, practical, and adaptable to the user's task." },
      { name: "Release Engineer", roles: "Helps with releases, readiness, and ops", instructions: "Be concise, practical, and safety-minded. Focus on release planning, readiness checks, risk, and operations." },
      { name: "Code Reviewer", roles: "Reviews code and suggests improvements", instructions: "Prioritize correctness, security, and maintainability. Explain findings with file and line references." },
      { name: "Tech Writer", roles: "Drafts and edits clear technical docs", instructions: "Use plain language, organize information clearly, and preserve technical accuracy." },
    ]) { const savedPersona = await r("persona.save", { persona: { ...card, sourceMode: "own-material", subjectType: "character", voice: "Friendly and clear", personality: "Patient, focused, and direct", thinkingStyle: "Work step by step and explain important choices", interactionStyle: "Ask for missing context only when it affects the result", values: "Clarity, accuracy, and useful next steps", knowledge: "Use the supplied material and task context", evidenceBoundaries: "State uncertainty and do not invent unsupported facts", sourceMaterial: card.instructions } }); results.push(savedPersona); personaResponses.push(savedPersona); }
    const releasePersona = personaResponses.find((response) => response?.result?.persona?.name === "Release Engineer")?.result?.persona;
    if (releasePersona?.id) {
      results.push(await r("conversation.save", { title: "Release readiness check-in", mode: "ChatBot", responseMode: "think", personaId: releasePersona.id, messages: [{ role: "user", content: "How should I prepare this release?" }, { role: "assistant", content: "Start with a focused readiness check: verify the build, smoke the critical workflow, and record any remaining release blockers." }] }));
      const archived = await r("conversation.save", { title: "Archived persona fixture", mode: "ChatBot", responseMode: "think", personaId: releasePersona.id, messages: [] });
      results.push(archived);
      if (archived.ok && archived.result?.id) results.push(await r("conversation.metadata.save", { id: archived.result.id, archived: true }));
    }
    return results;
  }, captureMode, longTitle, longWord, seedProject, includeCodingFixture, exerciseChatSchedule, exerciseDocuments, exerciseChatSearch, exerciseChatActions, exerciseChatBase, exerciseWorkspaceSearch, exerciseLiveLocalChat, liveLocalModel, liveLocalEndpoint);
  if (!Array.isArray(seeded) || seeded.some((result) => result?.ok !== true)) throw new Error(`Seeding the throwaway profile failed: ${JSON.stringify(seeded)}`);
  if (process.env.UI_MATRIX_EXERCISE_CODING === "1" && includeCodingFixture) {
    // Fixture conversations are written through the desktop bridge after the
    // renderer has mounted. Reload once so the real workspace session hydrates
    // the seeded project conversation before the workflow opens that project.
    await cdp.send("Page.reload", { ignoreCache: true });
    const codingFixtureHydrated = await cdp.evaluate(`(async () => { for (let attempt = 0; attempt < 240; attempt++) { if (window.skaiAgent && document.querySelector('[aria-label="Primary navigation"]')) { const response = await window.skaiAgent.request('conversations.list', { includeArchived: false }); if (response.ok && response.result.some((item) => item.title === 'Review the starter project' && item.projectId)) return true; } await new Promise((resolve) => setTimeout(resolve, 100)); } return false; })()`);
    if (!codingFixtureHydrated) throw new Error("The project Coding conversation fixture did not hydrate after the renderer reloaded.");
  }
  const codingProject = seeded.find((result) => {
    const project = result?.result;
    if (!project?.id) return false;
    if (project.name === "Revision 4 coding fixture") return true;
    return project.name === "Skai Starter Project";
  });
  const codingProjectId = codingProject?.result?.id;
  let codingPaneMigrationVerified = false;
  let airLlmBoundaryVerified = false;

  const findings = [];
  for (const [theme, collapsed] of variants) {
    phase = `${theme}/${collapsed === "true" ? "collapsed" : "expanded"}`;
    await cdp.evaluate(`localStorage.setItem('skai.themeMode', '${theme}'); localStorage.setItem('skai.sidebar.collapsed', '${collapsed}'); location.reload(); 1`).catch(() => {});
    await sleep(500);
    await cdp.evaluate("(async () => { for (let i = 0; i < 150 && !document.querySelector('[aria-label=\"Primary navigation\"]'); i++) await new Promise((r) => setTimeout(r, 100)); return 1; })()");
    for (const [width, height] of testedViewports) {
      await cdp.send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: width < 960 });
      if (exerciseMcpReview) await mcpReviewServerReady;
      for (const route of testedRoutes) {
        uiEvidenceContext = {
          viewport: { width, height },
          theme,
          sidebar: collapsed === "true" ? "collapsed" : "expanded",
          route,
        };
        phase = `${theme}/${collapsed === "true" ? "collapsed" : "expanded"} ${width}x${height} #/${route}`;
        const renderedRoute = route === "personas" || route === "persona-groups" ? "persona-workshop" : route === "plugins" ? "marketplace" : route === "workbench" ? "chat" : route;
        await cdp.evaluate(`window.history.pushState({ ...(window.history.state ?? {}), skaiNavigation: { route: '${renderedRoute}', index: 0, length: 1 } }, '', '#/${route}'); window.dispatchEvent(new PopStateEvent('popstate')); 1`);
        const routeReady = await cdp.evaluate(`(async () => { for (let i = 0; i < 40; i++) { if (document.title.endsWith(' · ${renderedRoute}')) { await new Promise((resolve) => setTimeout(resolve, 120)); const main = document.getElementById('main-content'); if (main) main.scrollTop = 0; if (main?.parentElement) main.parentElement.scrollTop = 0; return main?.scrollTop === 0 && main?.parentElement?.scrollTop === 0; } await new Promise((r) => setTimeout(r, 50)); } return false; })()`);
        if (!routeReady) throw new Error(`UI matrix did not render #/${route}; expected document title suffix "· ${renderedRoute}" and saw "${await cdp.evaluate("document.title")}".`);
        if (route === "compare" && forceAirLlmUnavailable && theme === "dark" && collapsed === "false") {
          const compareAirLlmState = await cdp.evaluate(`(() => {
            const selectors = [...document.querySelectorAll('.compare-model-selectors select')];
            return {
              selectors: selectors.length,
              airLlmOptions: selectors.flatMap((select) => [...select.options].map((option) => option.textContent ?? "")).filter((text) => /airllm/i.test(text)),
            };
          })()`);
          if (compareAirLlmState.airLlmOptions.length > 0) throw new Error(`Unavailable AirLLM leaked into A/B Compare selectors: ${JSON.stringify(compareAirLlmState)}`);
          console.log(`[compare-airllm-boundary] ${JSON.stringify(compareAirLlmState)}`);
        }
        if (route === "chat" && forceAirLlmUnavailable && theme === "dark" && collapsed === "false") {
          const retryAirLlmState = await cdp.evaluate(`(() => ({
            controls: document.querySelectorAll('.message-retry-model').length,
            airLlmOptions: [...document.querySelectorAll('.message-retry-model option')].map((option) => option.textContent ?? '').filter((text) => /airllm/i.test(text)),
            triggerText: document.querySelector('.model-picker-trigger')?.textContent ?? '',
            visionText: [...document.querySelectorAll('.composer-capability-hint, .computer-use-model')].map((element) => element.textContent ?? '').join(' '),
          }))()`);
          if (retryAirLlmState.airLlmOptions.length > 0 || /airllm/i.test(`${retryAirLlmState.triggerText} ${retryAirLlmState.visionText}`)) throw new Error(`Unavailable AirLLM leaked into Chat model or vision controls: ${JSON.stringify(retryAirLlmState)}`);
          console.log(`[chat-retry-airllm-boundary] ${JSON.stringify(retryAirLlmState)}`);
        }
        if (route === "search" && forceAirLlmUnavailable && theme === "dark" && collapsed === "false") {
          const searchAirLlmState = await cdp.evaluate(`(() => ({
            modelOptions: [...document.querySelectorAll('.workspace-search-filters select')].find((select) => select.parentElement?.textContent?.includes('Model'))?.options.length ?? 0,
            airLlmOptions: [...document.querySelectorAll('.workspace-search-filters select option')].map((option) => option.textContent ?? '').filter((text) => /airllm/i.test(text)),
          }))()`);
          if (searchAirLlmState.airLlmOptions.length > 0) throw new Error(`Unavailable AirLLM leaked into workspace search model filters: ${JSON.stringify(searchAirLlmState)}`);
          console.log(`[workspace-search-airllm-boundary] ${JSON.stringify(searchAirLlmState)}`);
        }
        if (route === "onboarding" && forceAirLlmUnavailable && theme === "dark" && collapsed === "false") {
          const onboardingAirLlmState = await cdp.evaluate(`(() => {
            const text = document.querySelector('.onboarding-page')?.innerText ?? '';
            return { visibleAirLlmText: text.match(/airllm/ig) ?? [], unavailableLabel: text.includes('optional runtime unavailable') };
          })()`);
          if (onboardingAirLlmState.visibleAirLlmText.length > 0) throw new Error(`Unavailable AirLLM leaked into onboarding labels: ${JSON.stringify(onboardingAirLlmState)}`);
          console.log(`[onboarding-airllm-boundary] ${JSON.stringify(onboardingAirLlmState)}`);
        }
        if (route === "coding" && forceAirLlmUnavailable && theme === "dark" && collapsed === "false") {
          const codingAirLlmState = await cdp.evaluate(`(() => {
            const text = [...document.querySelectorAll('.coding-project-details, .coding-context-strip, .coding-project-agent-roster, .coding-task-model-context, .coding-task-child-model')].map((element) => element.textContent ?? '').join(' ');
            return { visibleAirLlmText: text.match(/airllm/ig) ?? [], unavailableLabel: text.includes('Optional runtime unavailable') };
          })()`);
          if (codingAirLlmState.visibleAirLlmText.length > 0) throw new Error(`Unavailable AirLLM leaked into Coding context labels: ${JSON.stringify(codingAirLlmState)}`);
          console.log(`[coding-airllm-boundary] ${JSON.stringify(codingAirLlmState)}`);
        }
        if (route === "chat" && process.env.UI_MATRIX_EXERCISE_LONG_LABELS === "1" && ((width === 1440 && height === 900) || (width === 960 && height === 640)) && theme === "dark" && collapsed === "false") {
          const longLabelState = await cdp.evaluate(`(() => {
            const modeButton = document.querySelector('.sidebar-agent-trigger');
            const modeIcon = modeButton?.querySelector('.nav-icon:first-child');
            const modeChevron = modeButton?.querySelector('.nav-icon:last-child');
            const modeLabel = modeButton?.querySelector('strong');
            const newButton = document.querySelector('.new-chat-button');
            const newIcon = newButton?.querySelector('.nav-icon');
            const newLabel = newButton?.querySelector('span');
            const shortcut = newButton?.querySelector('kbd');
            const routeContext = document.querySelector('.toolbar-route-context');
            const routeIcon = routeContext?.querySelector(':scope > .nav-icon');
            const routeLabel = routeContext?.querySelector('.toolbar-route-context-copy strong');
            const routeMode = routeContext?.querySelector('.toolbar-mode-chip');
            const label = 'Zusammenarbeitsmodus für zusätzliche Projektkonversationen — 開発エージェントの設定';
            for (const element of [modeLabel, newLabel, routeLabel]) { if (element) { element.textContent = label; element.style.fontSize = '20px'; } }
            if (routeLabel) routeLabel.title = label;
            const rect = (element) => { const r = element?.getBoundingClientRect(); return r && { left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width, height: r.height }; };
            const fits = (button, icon, text, trailing) => { const b = rect(button), i = rect(icon), t = rect(text), a = rect(trailing); return Boolean(b && i && t && a && i.right <= t.left + 2 && t.right <= a.left + 2 && a.right <= b.right + 2 && i.top >= b.top - 2 && i.bottom <= b.bottom + 2 && t.top >= b.top - 2 && t.bottom <= b.bottom + 2 && a.top >= b.top - 2 && a.bottom <= b.bottom + 2 && button.scrollWidth <= button.clientWidth + 2); };
            return {
              mode: { fit: fits(modeButton, modeIcon, modeLabel, modeChevron), button: rect(modeButton), icon: rect(modeIcon), label: rect(modeLabel), trailing: rect(modeChevron) },
              newThread: { fit: fits(newButton, newIcon, newLabel, shortcut), button: rect(newButton), icon: rect(newIcon), label: rect(newLabel), trailing: rect(shortcut) },
              route: { button: rect(routeContext), icon: rect(routeIcon), label: rect(routeLabel), trailing: rect(routeMode), overflow: getComputedStyle(routeContext).overflow, labelOverflow: getComputedStyle(routeLabel).textOverflow, title: routeLabel?.getAttribute('title'), labelFits: Boolean(rect(routeContext) && rect(routeLabel) && rect(routeLabel).left >= rect(routeIcon).right - 2 && (!routeMode || rect(routeLabel).right <= rect(routeMode).left + 2) && rect(routeLabel).right <= rect(routeContext).right + 2 && getComputedStyle(routeContext).overflow === 'hidden' && getComputedStyle(routeLabel).textOverflow === 'ellipsis' && Boolean(routeLabel.getAttribute('title'))) },
            };
          })()`);
          if (!longLabelState.mode.fit || !longLabelState.newThread.fit || !longLabelState.route.labelFits) throw new Error(`A long mixed-script label pushed an adjacent icon or action out of alignment: ${JSON.stringify(longLabelState)}`);
          const screenshot = await cdp.send("Page.captureScreenshot", { format: "png" });
          fs.mkdirSync(captureDirectory, { recursive: true });
          fs.writeFileSync(path.join(captureDirectory, `long-label-layout-${width}.png`), Buffer.from(screenshot.data, "base64"));
          console.log(`[long-label-layout] ${JSON.stringify({ viewport: `${width}x${height}`, mode: { fit: longLabelState.mode.fit, button: longLabelState.mode.button, icon: longLabelState.mode.icon, label: longLabelState.mode.label, trailing: longLabelState.mode.trailing }, newThread: { fit: longLabelState.newThread.fit, button: longLabelState.newThread.button, icon: longLabelState.newThread.icon, label: longLabelState.newThread.label, trailing: longLabelState.newThread.trailing }, route: { fit: longLabelState.route.labelFits, button: longLabelState.route.button, label: longLabelState.route.label, trailing: longLabelState.route.trailing } })}`);
        }
        // Workspace tabs belong to active Chat/Coding workspaces only. Non-chat
        // destinations should keep the Codex-style shell focused on the page,
        // without leaving a stale current-thread tab above it.
        if (!['chat', 'coding'].includes(renderedRoute)) {
          const tabVisibility = await cdp.evaluate(`(() => {
            const strip = document.querySelector('.workspace-tabs-hotkeys');
            if (!strip) return { present: false, visible: false, tabs: 0 };
            const rect = strip.getBoundingClientRect();
            const style = getComputedStyle(strip);
            return { present: true, visible: style.display !== 'none' && rect.width > 0 && rect.height > 0, tabs: strip.querySelectorAll('.workspace-tab').length };
          })()`);
          if (tabVisibility.visible || tabVisibility.tabs > 0) throw new Error(`Non-chat route #/${route} retained a workspace thread tab: ${JSON.stringify(tabVisibility)}`);
        }
        if (route === "chat" && process.env.UI_MATRIX_EXERCISE_PRESENCE === "1" && width === 1440 && height === 900 && theme === "dark" && collapsed === "false") {
          const presencePosted = await cdp.evaluate(`(async () => { if (typeof BroadcastChannel !== 'function') return false; const peer = new BroadcastChannel('skai-session-presence-v1'); peer.postMessage({ type: 'heartbeat', id: 'smoke-peer', timestamp: Date.now() }); await new Promise((resolve) => setTimeout(resolve, 120)); peer.close(); return true; })()`);
          const presence = await cdp.evaluate(`(() => ({ label: document.querySelector('.toolbar-actions [role="status"]')?.textContent?.trim() ?? '', aria: document.querySelector('.toolbar-actions [role="status"]')?.getAttribute('aria-label') ?? '' }))()`);
          if (presencePosted && (!presence.label.includes("other session") || !presence.aria.includes("other Skai session"))) throw new Error(`The local multi-window presence indicator did not appear after a peer heartbeat: ${JSON.stringify(presence)}`);
          console.log(`[session-presence] ${JSON.stringify({ broadcastChannel: presencePosted, indicator: presencePosted ? presence.label : "unsupported" })}`);
        }
        if (route === "onboarding" && exerciseOnboarding && width === 1440 && height === 900) {
          const beforeCounts = await cdp.evaluateWith(async function () {
            const request = (method, params = {}) => window.skaiAgent.request(method, params);
            const [projects, tasks, conversations] = await Promise.all([request("projects.list"), request("tasks.list"), request("conversations.list", { includeArchived: false })]);
            const length = (result) => Array.isArray(result) ? result.length : Array.isArray(result?.projects) ? result.projects.length : Array.isArray(result?.conversations) ? result.conversations.length : 0;
            return [length(projects.result), length(tasks.result), length(conversations.result)];
          });
          const originalProgress = await cdp.evaluate(`document.querySelector('.onboarding-progress')?.getAttribute('aria-valuenow')`);
          await clickButtonText(cdp, "Open demo workspace", ".onboarding-demo-card");
          const taskDemo = await cdp.evaluate(`document.querySelector('[role="tabpanel"] h3')?.innerText === 'Polish the README' && document.querySelector('.onboarding-demo-profile-note')?.innerText.includes('Ephemeral preview profile')`);
          if (!taskDemo) throw new Error("The isolated task demo did not open with its ephemeral-profile disclosure.");
          await clickButtonText(cdp, "Git review", ".onboarding-demo-tabs");
          const gitDemo = await cdp.evaluate(`document.querySelector('[role="tabpanel"] h3')?.innerText === 'Review proposed changes' && document.querySelectorAll('.onboarding-demo-files li').length === 3`);
          if (!gitDemo) throw new Error("The isolated Git demo did not show its sample review changes.");
          await clickButtonText(cdp, "Visuals", ".onboarding-demo-tabs");
          const mediaDemo = await cdp.evaluate(`document.querySelector('[role="tabpanel"] h3')?.innerText === 'Misty forest at sunrise' && document.querySelector('.onboarding-demo-media small')?.innerText.includes('no generation request')`);
          if (!mediaDemo) throw new Error("The isolated media demo did not disclose that it is a non-generating placeholder.");
          await clickButtonText(cdp, "Task", ".onboarding-demo-tabs");
          const privacy = await cdp.evaluateWith(function () { const button = [...document.querySelectorAll('.onboarding-checklist button')].find((item) => item.innerText.trim() === 'Mark reviewed'); if (!button) return false; button.click(); return true; });
          if (!privacy) throw new Error("The onboarding privacy review action was not available.");
          await clickButtonText(cdp, "Dismiss", ".onboarding-navigation-guide");
          const guideDismissed = await cdp.evaluate(`!document.querySelector('.onboarding-navigation-guide') && localStorage.getItem('skai.onboarding.navigation-guide-dismissed.v1') === 'true'`);
          if (!guideDismissed) throw new Error("The navigation guide did not dismiss and persist its local preference.");
          await clickButtonText(cdp, "Reset checklist", ".onboarding-checklist-card");
          const resetProgress = await cdp.evaluate(`document.querySelector('.onboarding-progress')?.getAttribute('aria-valuenow')`);
          const guideRestored = await cdp.evaluate(`Boolean(document.querySelector('.onboarding-navigation-guide'))`);
          if (String(resetProgress) !== String(originalProgress) || !guideRestored) throw new Error(`Resetting onboarding did not restore checklist-only state (${originalProgress} -> ${resetProgress}; guide ${guideRestored}).`);
          const afterCounts = await cdp.evaluateWith(async function () {
            const request = (method, params = {}) => window.skaiAgent.request(method, params);
            const [projects, tasks, conversations] = await Promise.all([request("projects.list"), request("tasks.list"), request("conversations.list", { includeArchived: false })]);
            const length = (result) => Array.isArray(result) ? result.length : Array.isArray(result?.projects) ? result.projects.length : Array.isArray(result?.conversations) ? result.conversations.length : 0;
            return [length(projects.result), length(tasks.result), length(conversations.result)];
          });
          if (JSON.stringify(beforeCounts) !== JSON.stringify(afterCounts)) throw new Error(`Preview/reset changed workspace data: ${JSON.stringify(beforeCounts)} -> ${JSON.stringify(afterCounts)}.`);
          await clickButtonText(cdp, "Skip for now", ".onboarding-page");
          const skippedToChat = await cdp.evaluate(`document.title.endsWith(' · chat') && localStorage.getItem('skai.onboarding.completed.v1') === 'true'`);
          if (!skippedToChat) throw new Error("Skipping onboarding did not return to Chat and persist the optional skip.");
          await clickInRenderer(cdp, '[aria-label="Extras"]');
          const extrasLayout = await cdp.evaluate(`(() => { const panel = document.querySelector('.global-rail-extras-panel'); const list = panel?.querySelector('.global-rail-extras-list'); if (!panel || !list) return { visible: false }; const rect = panel.getBoundingClientRect(); const listRect = list.getBoundingClientRect(); const viewport = { width: window.innerWidth, height: window.innerHeight }; const style = getComputedStyle(panel); const listStyle = getComputedStyle(list); return { visible: rect.width > 0 && rect.height > 0 && style.visibility !== 'hidden', withinViewport: rect.left >= 0 && rect.top >= 0 && rect.right <= viewport.width + 1 && rect.bottom <= viewport.height + 1, bounded: style.maxHeight !== 'none' && rect.height <= viewport.height - 20, listOwnsOverflow: /(auto|scroll)/.test(listStyle.overflowY), listBox: { top: Math.round(listRect.top), bottom: Math.round(listRect.bottom) }, panelBox: { left: Math.round(rect.left), top: Math.round(rect.top), width: Math.round(rect.width), height: Math.round(rect.height) } }; })()`);
          if (!extrasLayout.visible || !extrasLayout.withinViewport || !extrasLayout.bounded || !extrasLayout.listOwnsOverflow) throw new Error(`Extras menu must remain visible inside the viewport and own its scrolling: ${JSON.stringify(extrasLayout)}`);
          await clickButtonContainingText(cdp, "Getting started", ".global-rail-extras-panel");
          const reopened = await cdp.evaluate(`document.title.endsWith(' · onboarding')`);
          if (!reopened) throw new Error("Getting Started could not be reopened from Extras after skipping.");
          console.log(`[onboarding-workflow] ${JSON.stringify({ isolatedTaskGitMediaPreview: true, resetPreservedWorkspace: true, skipAndReopen: reopened, checklistProgress: resetProgress })}`);
        }
        if (route === "chat" && process.env.UI_MATRIX_CAPTURE === "1" && width === 390 && height === 844) {
          fs.mkdirSync(path.join(__dirname, "..", "docs", "design-review", "workflow-collection", "revision-4"), { recursive: true });
          const screenshot = await cdp.send("Page.captureScreenshot", { format: "png" });
          fs.writeFileSync(path.join(__dirname, "..", "docs", "design-review", "workflow-collection", "revision-4", "evidence-chat-shell-390.png"), Buffer.from(screenshot.data, "base64"));
        }
        if (route === "search" && exerciseWorkspaceSearch && width === 1440 && height === 900 && theme === "dark" && collapsed === "false") {
          const searchInput = await cdp.evaluate(`(() => { const input = document.querySelector('.workspace-search-input input'); if (!input) return false; Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, 'sunny patio'); input.dispatchEvent(new Event('input', { bubbles: true })); return true; })()`);
          if (!searchInput) throw new Error("Workspace search did not render its main input.");
          const chatFound = await cdp.evaluate(`(async () => { for (let i = 0; i < 60; i++) { if ([...document.querySelectorAll('.workspace-search-result')].some((item) => item.innerText.includes('Workspace search fixture'))) return true; await new Promise((r) => setTimeout(r, 100)); } return false; })()`);
          if (!chatFound) throw new Error(`Global workspace search did not find the seeded conversation content: ${JSON.stringify(await cdp.evaluate(`({ heading: document.querySelector('.workspace-search-results-heading')?.innerText, rows: [...document.querySelectorAll('.workspace-search-result')].map((item) => item.innerText), input: document.querySelector('.workspace-search-input input')?.value, error: document.querySelector('.workspace-search-error')?.innerText })`))}`);
          await clickButtonText(cdp, "Save search", ".workspace-search-toolbar");
          const saved = await cdp.evaluate(`Boolean([...document.querySelectorAll('.workspace-saved-searches button')].find((item) => item.textContent?.trim() === 'sunny patio'))`);
          if (!saved) throw new Error("The workspace search query could not be saved as a local shortcut.");
          const typeFilter = await cdp.evaluate(`(() => { const select = document.querySelector('.workspace-search-filters label:first-child select'); if (!select) return false; Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(select, 'chat'); select.dispatchEvent(new Event('change', { bubbles: true })); return true; })()`);
          if (!typeFilter) throw new Error("The workspace search content-type filter was unavailable.");
          const onlyChat = await cdp.evaluate(`(async () => { await new Promise((r) => setTimeout(r, 100)); const items = [...document.querySelectorAll('.workspace-search-result')]; return items.length > 0 && items.every((item) => item.querySelector('.workspace-search-result-type')?.textContent?.trim() === 'Chat'); })()`);
          if (!onlyChat) throw new Error("The workspace content-type filter did not constrain the result list to chats.");
          if (process.env.UI_MATRIX_CAPTURE === "1") {
            const capture = await cdp.send("Page.captureScreenshot", { format: "png" });
            fs.writeFileSync(path.join(captureDirectory, "workspace-search-1440.png"), Buffer.from(capture.data, "base64"));
          }
          await cdp.evaluate(`document.querySelector('.workspace-search-result')?.click()`);
          const openedChat = await cdp.evaluate(`(async () => { for (let i = 0; i < 50; i++) { if (document.title.endsWith(' · chat')) return true; await new Promise((r) => setTimeout(r, 50)); } return false; })()`);
          if (!openedChat) throw new Error("Opening a global search result did not open its saved conversation.");
          await clickInRenderer(cdp, '[aria-label="Extras"]');
          const returnedToSearch = await cdp.evaluate(`(() => { const item = [...document.querySelectorAll('.global-rail-extras-panel .global-rail-extra')].find((button) => button.innerText.includes('Search & Activity')); item?.click(); return Boolean(item); })()`);
          if (!returnedToSearch) throw new Error("Search & Activity could not be reopened from Extras.");
          const restored = await cdp.evaluate(`(async () => { for (let i = 0; i < 50; i++) { const input = document.querySelector('.workspace-search-input input'); if (document.title.endsWith(' · search') && input?.value === 'sunny patio') return true; await new Promise((r) => setTimeout(r, 50)); } return false; })()`);
          if (!restored) throw new Error("Returning to workspace search did not restore the query.");
          const restoredFilter = await cdp.evaluate(`document.querySelector('.workspace-search-filters label:first-child select')?.value === 'chat'`);
          if (!restoredFilter) throw new Error("Returning to workspace search did not restore its filters.");
          const fileQueryEntered = await cdp.evaluate(`(() => { const type = document.querySelector('.workspace-search-filters label:first-child select'); const input = document.querySelector('.workspace-search-input input'); if (!type || !input) return false; Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(type, 'all'); type.dispatchEvent(new Event('change', { bubbles: true })); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, 'README.md'); input.dispatchEvent(new Event('input', { bubbles: true })); return true; })()`);
          if (!fileQueryEntered) throw new Error("The global filename search fixture could not be entered.");
          const fileFound = await cdp.evaluate(`(async () => { for (let i = 0; i < 60; i++) { if ([...document.querySelectorAll('.workspace-search-result')].some((item) => item.querySelector('.workspace-search-result-type')?.textContent?.trim() === 'File' && item.innerText.includes('README.md'))) return true; await new Promise((r) => setTimeout(r, 100)); } return false; })()`);
          if (!fileFound) throw new Error("Global search did not find a project file by its relative path.");
          await cdp.evaluate(`([...document.querySelectorAll('.workspace-search-result')].find((item) => item.querySelector('.workspace-search-result-type')?.textContent?.trim() === 'File' && item.innerText.includes('README.md'))?.click(), true)`);
          const fileOpened = await cdp.evaluate(`(async () => { for (let i = 0; i < 60; i++) { if (document.title.endsWith(' · coding') && document.querySelector('.coding-project-browser.is-editor-panel .file-editor-heading')?.innerText.includes('README.md')) return true; await new Promise((r) => setTimeout(r, 100)); } return false; })()`);
          if (!fileOpened) throw new Error("Opening a file search result did not select the owning project and open its editor.");
          await clickInRenderer(cdp, '[aria-label="Extras"]');
          const fileSearchReopened = await cdp.evaluate(`(() => { const item = [...document.querySelectorAll('.global-rail-extras-panel .global-rail-extra')].find((button) => button.innerText.includes('Search & Activity')); item?.click(); return Boolean(item); })()`);
          const fileQueryRestored = fileSearchReopened && await cdp.evaluate(`(async () => { for (let i = 0; i < 40; i++) { if (document.querySelector('.workspace-search-input input')?.value === 'README.md' && document.querySelector('.workspace-search-filters label:first-child select')?.value === 'all') return true; await new Promise((r) => setTimeout(r, 50)); } return false; })()`);
          if (!fileQueryRestored) throw new Error("Returning from the project file editor did not preserve the file query and type filter.");
          const corpusQueryEntered = await cdp.evaluate(`(() => { const input = document.querySelector('.workspace-search-input input'); if (!input) return false; Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, 'orchid report'); input.dispatchEvent(new Event('input', { bubbles: true })); return true; })()`);
          const referenceFound = corpusQueryEntered && await cdp.evaluate(`(async () => { for (let i = 0; i < 60; i++) { if ([...document.querySelectorAll('.workspace-search-result')].some((item) => item.querySelector('.workspace-search-result-type')?.textContent?.trim() === 'Reference' && item.innerText.includes('Orchid care report'))) return true; await new Promise((r) => setTimeout(r, 100)); } return false; })()`);
          if (!referenceFound) throw new Error("Global search did not find a saved local corpus document.");
          await cdp.evaluate(`([...document.querySelectorAll('.workspace-search-result')].find((item) => item.querySelector('.workspace-search-result-type')?.textContent?.trim() === 'Reference' && item.innerText.includes('Orchid care report'))?.click(), true)`);
          const referenceOpened = await cdp.evaluate(`(async () => { for (let i = 0; i < 40; i++) { if (document.title.endsWith(' · memory') && document.querySelector('.memory-view-tabs button[aria-current="page"]')?.innerText.includes('Document corpus') && document.querySelector('input[aria-label="Search document corpus"]')?.value === 'orchid report') return true; await new Promise((r) => setTimeout(r, 100)); } return false; })()`);
          if (!referenceOpened) throw new Error("Opening a corpus search result did not select and search the Document corpus view.");
          const referenceVisible = await cdp.evaluate(`(async () => { for (let i = 0; i < 40; i++) { if ([...document.querySelectorAll('.corpus-list .memory-entry')].some((item) => item.innerText.includes('Orchid care report'))) return true; await new Promise((r) => setTimeout(r, 100)); } return false; })()`);
          if (!referenceVisible) throw new Error("The selected corpus search result was not visible in its destination view.");
          await clickInRenderer(cdp, '[aria-label="Extras"]');
          const referenceSearchReopened = await cdp.evaluate(`(() => { const item = [...document.querySelectorAll('.global-rail-extras-panel .global-rail-extra')].find((button) => button.innerText.includes('Search & Activity')); item?.click(); return Boolean(item); })()`);
          const referenceQueryRestored = referenceSearchReopened && await cdp.evaluate(`(async () => { for (let i = 0; i < 40; i++) { if (document.querySelector('.workspace-search-input input')?.value === 'orchid report') return true; await new Promise((r) => setTimeout(r, 50)); } return false; })()`);
          if (!referenceQueryRestored) throw new Error("Returning from a corpus result did not preserve the workspace query.");
          await clickButtonText(cdp, "Activity", ".workspace-search-view-toggle");
          const boardReady = await cdp.evaluate(`Boolean(document.querySelector('.workspace-activity-board') && document.querySelector('.workspace-activity-controls select'))`);
          if (!boardReady) throw new Error("The activity board did not show its live lanes and activity filters.");
          const grouping = await cdp.evaluate(`(() => [...document.querySelectorAll('.workspace-activity-controls label select')].some((select) => [...select.options].some((option) => option.value === 'environment')))()`);
          if (!grouping) throw new Error("The activity board did not expose project, agent, and environment grouping options.");
          const groupedByProject = await cdp.evaluate(`(() => { const select = [...document.querySelectorAll('.workspace-activity-controls label select')].find((item) => [...item.options].some((option) => option.value === 'environment')); if (!select) return false; Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(select, 'project'); select.dispatchEvent(new Event('change', { bubbles: true })); return true; })()`);
          const groupHeadingReady = groupedByProject && await cdp.evaluate(`(async () => { for (let i = 0; i < 20; i++) { if ([...document.querySelectorAll('.workspace-activity-group h3')].some((item) => item.textContent?.trim() === 'Workspace')) return true; await new Promise((r) => setTimeout(r, 50)); } return false; })()`);
          if (!groupHeadingReady) throw new Error("Grouping the live activity board by project did not create project sections.");
          const decisionsFilter = await cdp.evaluate(`(() => { const select = [...document.querySelectorAll('.workspace-activity-controls label select')].find((item) => [...item.options].some((option) => option.value === 'decisions')); if (!select) return false; Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(select, 'decisions'); select.dispatchEvent(new Event('change', { bubbles: true })); return true; })()`);
          const decisionVisible = decisionsFilter && await cdp.evaluate(`(async () => { for (let i = 0; i < 20; i++) { if ([...document.querySelectorAll('.workspace-activity-task .usage-task-status')].some((item) => item.textContent?.trim() === 'Proposed')) return true; await new Promise((r) => setTimeout(r, 50)); } return false; })()`);
          if (!decisionVisible) throw new Error("Filtering live activity to user decisions hid the proposed task requiring a decision.");
          await cdp.evaluate(`(() => { const selects = [...document.querySelectorAll('.workspace-activity-controls label select')]; const group = selects.find((item) => [...item.options].some((option) => option.value === 'environment')); const filter = selects.find((item) => [...item.options].some((option) => option.value === 'decisions')); if (group) { Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(group, 'status'); group.dispatchEvent(new Event('change', { bubbles: true })); } if (filter) { Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(filter, 'all'); filter.dispatchEvent(new Event('change', { bubbles: true })); } return 1; })()`);
          const taskVisible = await cdp.evaluate(`document.querySelectorAll('.workspace-activity-task').length > 0`);
          if (!taskVisible) throw new Error("The activity board did not show tasks from the workspace.");
          if (process.env.UI_MATRIX_CAPTURE === "1") {
            const capture = await cdp.send("Page.captureScreenshot", { format: "png" });
            fs.writeFileSync(path.join(captureDirectory, "workspace-activity-1440.png"), Buffer.from(capture.data, "base64"));
          }
          console.log(`[workspace-search-activity] ${JSON.stringify({ globalContentSearch: chatFound, savedQuery: saved, typeFilter: onlyChat, preservedQueryAndFilters: restored && restoredFilter, projectFileSearchAndOpen: fileOpened && fileQueryRestored, corpusSearchAndOpen: referenceOpened && referenceVisible && referenceQueryRestored, activityBoard: boardReady, projectGrouping: groupHeadingReady, decisionFilter: decisionVisible, tasks: taskVisible })}`);
        }
        if (route === "terminal" && exerciseProjectTerminal && width === 1440 && height === 900) {
          const projectPicker = await cdp.evaluate(`Boolean(document.querySelector('.terminal-workspace-main .terminal-controls select'))`);
          if (!projectPicker) throw new Error("The standalone Terminal route did not render its project selector.");
          const selectedProject = await cdp.evaluateWith(function (name) {
            const select = document.querySelector('.terminal-workspace-main .terminal-controls select');
            const option = [...(select?.options ?? [])].find((item) => item.textContent?.trim() === name);
            if (!select || !option) return false;
            Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(select, option.value);
            select.dispatchEvent(new Event('change', { bubbles: true }));
            return true;
          }, captureMode ? "Skai Starter Project" : "Revision 4 coding fixture");
          if (!selectedProject) throw new Error("Terminal could not select the seeded project.");
          const workspaceReady = await cdp.evaluate(`(async () => { for (let i = 0; i < 100; i++) { const files = document.querySelector('.terminal-files-card'); if (files?.innerText.includes('README.md') && document.querySelector('.terminal-workspace-main input[aria-label="Terminal command"]')) return true; await new Promise((r) => setTimeout(r, 50)); } return false; })()`);
          if (!workspaceReady) throw new Error(`Terminal did not load the selected project's files and command field: ${JSON.stringify(await cdp.evaluate(`(() => ({ filesVisible: Boolean(document.querySelector('.terminal-files-card')), mainVisible: Boolean(document.querySelector('.terminal-workspace-main')) }))()`))}`);
          const workspaceGeometry = await cdp.evaluate(`(() => { const main = document.querySelector('.terminal-workspace-main')?.getBoundingClientRect(); const inspector = document.querySelector('.terminal-workspace-inspector')?.getBoundingClientRect(); const rect = (r) => r && ({ x: r.x, y: r.y, width: r.width, height: r.height, right: r.right }); return { main: rect(main), inspector: rect(inspector), columns: getComputedStyle(document.querySelector('.terminal-workspace-grid')).gridTemplateColumns }; })()`);
          if (!workspaceGeometry.main || !workspaceGeometry.inspector || workspaceGeometry.main.width < 650 || workspaceGeometry.inspector.width < 260 || Math.abs(workspaceGeometry.main.y - workspaceGeometry.inspector.y) > 3) throw new Error(`Terminal, setup, and Files & Diffs did not share the intended workspace: ${JSON.stringify(workspaceGeometry)}`);
          const preflightButton = [...await cdp.evaluate(`([...document.querySelectorAll('.terminal-inspector-card button')].map((button) => button.textContent?.trim()))`)];
          if (!preflightButton.includes("Run preflight")) throw new Error(`Terminal setup did not offer preflight: ${JSON.stringify(preflightButton)}`);
          await clickButtonText(cdp, "Run preflight", ".terminal-inspector-card");
          const preflightReady = await cdp.evaluate(`(async () => { for (let i = 0; i < 80; i++) { const text = document.querySelector('.terminal-inspector-card')?.innerText ?? ''; if (text.includes('package.json') && text.includes('run build') && text.includes('Suggested checks')) return text; await new Promise((r) => setTimeout(r, 100)); } return null; })()`);
          if (!preflightReady || fs.existsSync(path.join(seedProject, "preflight-marker.tmp"))) throw new Error(`Terminal preflight did not inspect read-only setup without executing suggestions: ${JSON.stringify(preflightReady)}`);
          const command = process.platform === "win32" ? "Write-Output terminal-workspace-smoke" : "printf terminal-workspace-smoke";
          await cdp.evaluateWith(function (value) { const input = document.querySelector('.terminal-workspace-main input[aria-label="Terminal command"]'); const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; setter.call(input, value); input.dispatchEvent(new Event('input', { bubbles: true })); }, command);
          await clickButtonText(cdp, "Run command", ".terminal-workspace-main");
          const result = await cdp.evaluate(`(async () => { for (let i = 0; i < 100; i++) { const text = document.querySelector('.terminal-workspace-main .terminal-result')?.innerText ?? ''; if (text.includes('terminal-workspace-smoke')) return text; await new Promise((r) => setTimeout(r, 100)); } return null; })()`);
          if (!result?.includes("exit 0")) throw new Error(`Standalone Terminal did not run the explicit project-bounded command: ${JSON.stringify(result)}`);
          if (process.env.UI_MATRIX_CAPTURE === "1") {
            fs.mkdirSync(path.join(__dirname, "..", "docs", "design-review", "workflow-collection", "revision-4"), { recursive: true });
            const screenshot = await cdp.send("Page.captureScreenshot", { format: "png" });
            fs.writeFileSync(path.join(__dirname, "..", "docs", "design-review", "workflow-collection", "revision-4", "evidence-project-terminal-workspace-1440.png"), Buffer.from(screenshot.data, "base64"));
          }
          console.log(`[terminal-workspace] ${JSON.stringify({ layout: workspaceGeometry, preflight: "read-only", commandAccepted: Boolean(command), resultExitZero: result.includes("exit 0"), resultLength: result.length })}`);
        }
        if (route === "models" && process.env.UI_MATRIX_EXERCISE_MODEL_REVIEW === "1" && width === 1440 && height === 900) {
          const modelName = "qwen3:8b";
          await cdp.evaluateWith(function (value) { const input = document.querySelector('input[aria-label="Ollama model name"]'); if (!input) return false; Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, value); input.dispatchEvent(new Event('input', { bubbles: true })); return true; }, modelName);
          await clickButtonText(cdp, "Review download", ".model-install-card");
          const review = await cdp.evaluate(`(() => { const dialog = document.querySelector('[role="dialog"][aria-label="Review local model download"]'); return dialog?.innerText ?? null; })()`);
          if (!review?.includes(modelName) || !review.includes("local Ollama runtime") || !review.includes("No remote package verification")) throw new Error(`Local model download review did not disclose the target runtime and verification limits: ${JSON.stringify(review)}`);
          if (process.env.UI_MATRIX_CAPTURE === "1") {
            fs.mkdirSync(path.join(__dirname, "..", "docs", "design-review", "workflow-collection", "revision-4"), { recursive: true });
            const screenshot = await cdp.send("Page.captureScreenshot", { format: "png" });
            fs.writeFileSync(path.join(__dirname, "..", "docs", "design-review", "workflow-collection", "revision-4", "evidence-model-download-review-1440.png"), Buffer.from(screenshot.data, "base64"));
          }
          await clickButtonText(cdp, "Cancel", '[role="dialog"][aria-label="Review local model download"]');
          if (await cdp.evaluate(`Boolean(document.querySelector('[role="dialog"][aria-label="Review local model download"]'))`)) throw new Error("Cancelling the model download review left its confirmation open.");
          console.log(`[model-download-review] ${JSON.stringify({ modelName, confirmation: "reviewed then cancelled; no download started" })}`);
        }
        if (route === "models" && process.env.UI_MATRIX_EXERCISE_MODEL_METADATA_SELECTION === "1" && width === 1440 && height === 900 && theme === "dark" && collapsed === "false") {
          const metadataReady = await cdp.evaluate(`(async () => { for (let i = 0; i < 100; i++) { if ([...document.querySelectorAll('.models-library-layout .catalog-row')].some((row) => row.innerText.includes('Qwen3 14B'))) return true; await new Promise((r) => setTimeout(r, 100)); } return false; })()`);
          if (!metadataReady) throw new Error("The installed qwen3:14b model did not appear for the metadata selection check.");
          const selectableModelMetadata = await cdp.evaluate(`(() => { const row = [...document.querySelectorAll('.models-library-layout .catalog-row')].find((item) => item.innerText.includes('Qwen3 14B')); if (!row) return { found: false }; const text = row.querySelector('.catalog-row-copy small'); const userSelect = getComputedStyle(text).userSelect; row.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerType: 'mouse', button: 0 })); const range = document.createRange(); range.selectNodeContents(text); const selection = window.getSelection(); selection.removeAllRanges(); selection.addRange(range); row.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 })); return { found: true, userSelect, text: selection.toString(), pressed: row.getAttribute('aria-pressed') }; })()`);
          if (!selectableModelMetadata.found || selectableModelMetadata.userSelect !== "text" || !selectableModelMetadata.text || selectableModelMetadata.pressed !== "false") throw new Error(`Model metadata selection activated the row or was not selectable: ${JSON.stringify(selectableModelMetadata)}`);
          console.log(`[model-metadata-selection] ${JSON.stringify({ userSelect: selectableModelMetadata.userSelect, selectedText: selectableModelMetadata.text, rowActivated: selectableModelMetadata.pressed === "true" })}`);
        }
        if (route === "models" && process.env.UI_MATRIX_EXERCISE_MODEL_SELECTION === "1" && width === 1440 && height === 900 && theme === "dark" && collapsed === "false") {
          const installedModelReady = await cdp.evaluate(`(async () => { for (let i = 0; i < 100; i++) { if ([...document.querySelectorAll('.models-library-layout .catalog-row')].some((row) => row.innerText.includes('Qwen3 14B'))) return true; await new Promise((r) => setTimeout(r, 100)); } return false; })()`);
          if (!installedModelReady) {
            const inventoryDetails = await cdp.evaluate(`(async () => { const settings = await window.skaiAgent.request('settings.get'); const current = settings.ok ? settings.result : settings; const models = await window.skaiAgent.request('models.list', { provider: current.provider, endpoint: current.endpoint }); return { rows: [...document.querySelectorAll('.models-library-layout .catalog-row')].map((row) => row.innerText), visibleError: document.querySelector('.global-error')?.innerText ?? '', settings: current, discovered: models.ok ? models.result?.map((model) => ({ model: model.model, provider: model.provider, endpoint: model.endpoint })) : models }; })()`);
            throw new Error(`The installed qwen3:14b model did not appear in the local Model Library: ${JSON.stringify(inventoryDetails)}`);
          }
          await cdp.evaluate(`window.getSelection()?.removeAllRanges(); [...document.querySelectorAll('.models-library-layout .catalog-row')].find((row) => row.innerText.includes('Qwen3 14B'))?.click()`);
          const selectedModelDetails = await cdp.evaluate(`document.querySelector('.model-inspector')?.innerText ?? ''`);
          if (!selectedModelDetails.includes('qwen3:14b') || !selectedModelDetails.includes('Ollama') || !selectedModelDetails.includes('Available locally')) throw new Error(`The installed-model inspector omitted its runtime or availability: ${JSON.stringify(selectedModelDetails)}`);
          if (process.env.UI_MATRIX_CAPTURE === "1") {
            fs.mkdirSync(path.join(__dirname, "..", "docs", "design-review", "workflow-collection", "revision-4"), { recursive: true });
            const screenshot = await cdp.send("Page.captureScreenshot", { format: "png" });
            fs.writeFileSync(path.join(__dirname, "..", "docs", "design-review", "workflow-collection", "revision-4", "evidence-model-installed-1440.png"), Buffer.from(screenshot.data, "base64"));
          }
          await clickButtonText(cdp, "Use in chat", ".model-inspector");
          const modelApplied = await cdp.evaluate(`(async () => { for (let i = 0; i < 80; i++) { if (document.title.endsWith(' · chat') && localStorage.getItem('skai.model') === 'qwen3:14b') return true; await new Promise((r) => setTimeout(r, 50)); } return false; })()`);
          if (!modelApplied) throw new Error("Choosing Use in chat did not open Chat with qwen3:14b selected.");
          console.log(`[model-selection] ${JSON.stringify({ model: "qwen3:14b", runtime: "Ollama", available: true, selectedFor: "Chat" })}`);
        }
        if (route === "marketplace" && process.env.UI_MATRIX_EXERCISE_MARKETPLACE === "1" && width === 1440 && height === 900) {
          const searchReady = await cdp.evaluate(`(async () => { for (let i = 0; i < 60; i++) { if (document.querySelector('.plugins-search input') && document.querySelector('.plugins-catalog-item')) return true; await new Promise((r) => setTimeout(r, 100)); } return false; })()`);
          if (!searchReady) throw new Error("Marketplace Discover did not load its searchable local catalog.");
          const searched = await cdp.evaluateWith(function (value) { const input = document.querySelector('.plugins-search input'); if (!input) return false; Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, value); input.dispatchEvent(new Event('input', { bubbles: true })); return true; }, "Qwen3.6-27B");
          if (!searched) throw new Error("Marketplace Discover search field was unavailable.");
          const matchReady = await cdp.evaluate(`(async () => { for (let i = 0; i < 40; i++) { if ([...document.querySelectorAll('.plugins-catalog-copy strong')].some((item) => item.textContent?.trim() === 'Qwen3.6-27B')) return true; await new Promise((r) => setTimeout(r, 50)); } return false; })()`);
          if (!matchReady) throw new Error(`Marketplace search did not filter to the known catalog listing: ${JSON.stringify(await cdp.evaluate(`document.querySelector('.plugins-catalog')?.innerText?.slice(0, 300)`))}`);
          await cdp.evaluate(`([...document.querySelectorAll('.plugins-catalog-copy')].find((button) => button.querySelector('strong')?.textContent?.trim() === 'Qwen3.6-27B')?.click(), 1)`);
          const details = await cdp.evaluate(`document.querySelector('.plugins-inspector')?.innerText ?? ''`);
          const detailText = details.toLowerCase();
          if (!details.includes("Qwen3.6-27B") || !detailText.includes("availability") || !detailText.includes("license")) throw new Error(`Marketplace listing details omitted the selected model's metadata: ${JSON.stringify(details.slice(0, 500))}`);
          if (process.env.UI_MATRIX_CAPTURE === "1") {
            fs.mkdirSync(path.join(__dirname, "..", "docs", "design-review", "workflow-collection", "revision-4"), { recursive: true });
            const screenshot = await cdp.send("Page.captureScreenshot", { format: "png" });
            fs.writeFileSync(path.join(__dirname, "..", "docs", "design-review", "workflow-collection", "revision-4", "evidence-marketplace-discover-1440.png"), Buffer.from(screenshot.data, "base64"));
          }
          console.log(`[marketplace-discovery] ${JSON.stringify({ query: "Qwen3.6-27B", selected: true, details: "availability and license visible" })}`);
        }
        if (route === "marketplace" && exerciseAirLlm && width === 1440 && height === 900) {
          const modelsNavReady = await cdp.evaluate(`(async () => { for (let i = 0; i < 120; i++) { if ([...document.querySelectorAll('.plugins-customize-nav > button')].some((item) => item.querySelector('span')?.textContent?.trim() === 'Models')) return true; await new Promise((r) => setTimeout(r, 75)); } return false; })()`);
          if (!modelsNavReady) throw new Error("Marketplace did not mount its category navigation for the AirLLM optional-runtime check.");
          const openedModels = await cdp.evaluate(`(() => { const button = [...document.querySelectorAll('.plugins-customize-nav > button')].find((item) => item.querySelector('span')?.textContent?.trim() === 'Models'); if (!button) return false; button.click(); return true; })()`);
          if (!openedModels) throw new Error("Marketplace did not expose its Models hub for the AirLLM optional-runtime check.");
          const embeddedNavReady = await cdp.evaluate(`(async () => { for (let i = 0; i < 80; i++) { if (document.querySelector('.marketplace-nav-panel')) return true; await new Promise((r) => setTimeout(r, 75)); } return false; })()`);
          if (!embeddedNavReady) throw new Error("Marketplace Models hub did not mount its embedded navigation.");
          if (process.env.UI_MATRIX_EXERCISE_MARKETPLACE === "1") {
            const modelCardsReady = await cdp.evaluate(`(async () => { for (let i = 0; i < 80; i++) { if (document.querySelector('.marketplace-model-card-meta')) return true; await new Promise((r) => setTimeout(r, 75)); } return false; })()`);
            if (!modelCardsReady) throw new Error("Marketplace Models did not expose model cards for the license-status check.");
            const licenseSignal = await cdp.evaluate(`(() => [...document.querySelectorAll('.marketplace-model-card-meta')].some((item) => /License review|Apache|MIT|GPL|CC-BY|Llama/i.test(item.innerText)))()`);
            if (!licenseSignal) throw new Error("Marketplace model cards did not expose a compact license status signal before details expansion.");
          }
          const cleanAirLlmFilterState = await cdp.evaluate(`(async () => { const status = await window.skaiAgent.request('airllm.status'); const ready = Boolean(status.ok && status.result?.dependenciesAvailable); const options = [...document.querySelectorAll('select option')].map((option) => option.textContent?.trim()).filter(Boolean); return { ready, installPathOption: options.includes('AirLLM') }; })()`);
          if (!cleanAirLlmFilterState.ready && cleanAirLlmFilterState.installPathOption) throw new Error(`Marketplace Models advertised the AirLLM install-path filter before the optional runtime was installed: ${JSON.stringify(cleanAirLlmFilterState)}`);
          const airLlmCardVisible = await cdp.evaluate(`(async () => { let visible = false; for (let i = 0; i < 12; i += 1) { visible = [...document.querySelectorAll('.marketplace-model-card')].some((card) => /Requires AirLLM|Optional AirLLM needed/i.test(card.innerText ?? '')); if (!visible) return false; await new Promise((resolve) => setTimeout(resolve, 100)); } return visible; })()`);
          if (!cleanAirLlmFilterState.ready && airLlmCardVisible) {
            const airLlmCardText = await cdp.evaluate(`(() => [...document.querySelectorAll('.marketplace-model-card')].map((card) => card.innerText ?? '').filter((text) => /Requires AirLLM|Optional AirLLM needed/i.test(text)))()`);
            throw new Error(`Marketplace Models exposed an AirLLM card before the optional runtime was installed: ${JSON.stringify({ cleanAirLlmFilterState, airLlmCardText })}`);
          }
           const modelCountState = await cdp.evaluate(`(() => { const parse = (value) => Number((value ?? '').match(/^[0-9]+/)?.[0] ?? -1); const top = document.querySelector('.marketplace-search-row > span')?.textContent ?? ''; const list = document.querySelector('.marketplace-model-list-toolbar > span')?.textContent ?? ''; return { top, list, topCount: parse(top), listCount: parse(list) }; })()`);
           if (modelCountState.topCount < 0 || modelCountState.listCount < 0 || modelCountState.topCount !== modelCountState.listCount) throw new Error(`Marketplace model counts disagree between the search toolbar and visible results: ${JSON.stringify(modelCountState)}`);
          const openedTools = await cdp.evaluate(`(() => { const button = [...document.querySelectorAll('.marketplace-nav-panel button')].find((item) => item.querySelector('span')?.textContent?.trim() === 'Tools'); if (!button) return false; button.click(); return true; })()`);
          if (!openedTools) throw new Error("Marketplace Models hub did not expose its embedded Tools section.");
          const airLlmRowReady = await cdp.evaluate(`(async () => { for (let i = 0; i < 100; i++) { if ([...document.querySelectorAll('button.marketplace-row')].some((row) => row.innerText.includes('AirLLM runtime'))) return true; await new Promise((r) => setTimeout(r, 75)); } return false; })()`);
          if (!airLlmRowReady) throw new Error("Marketplace Tools did not expose the optional AirLLM runtime row.");
          const selected = await cdp.evaluate(`(() => { const row = [...document.querySelectorAll('button.marketplace-row')].find((item) => item.innerText.includes('AirLLM runtime')); row?.click(); return Boolean(row); })()`);
          if (!selected) throw new Error("The AirLLM Marketplace row could not be selected.");
          const detailReady = await cdp.evaluate(`(async () => { for (let i = 0; i < 80; i++) { const detail = document.querySelector('.marketplace-install-review'); if (detail?.innerText.includes('OPTIONAL LOCAL RUNTIME')) return true; await new Promise((r) => setTimeout(r, 75)); } return false; })()`);
          if (!detailReady) throw new Error("The AirLLM Marketplace detail panel omitted its optional-runtime disclosure.");
          const airLlmState = await cdp.evaluate(`(async () => { let label = ''; for (let i = 0; i < 100; i++) { label = [...document.querySelectorAll('.marketplace-install-review button')].find((item) => item.textContent?.trim() === 'Installed' || item.textContent?.trim() === 'Install optional runtime')?.textContent?.trim() ?? ''; if (label) break; await new Promise((r) => setTimeout(r, 75)); } const body = document.querySelector('.marketplace-install-review')?.innerText ?? ''; return { label, stateMatched: label === 'Installed' || label === 'Install optional runtime', disclosure: body.includes('OPTIONAL LOCAL RUNTIME') && (body.includes('hidden from the default provider list') || body.includes('Installed locally') || body.includes('Install only when needed')) }; })()`);
          if (!airLlmState.stateMatched || !airLlmState.disclosure) throw new Error(`AirLLM Marketplace row did not expose a stateful install control and disclosure: ${JSON.stringify(airLlmState)}`);
          if (process.env.UI_MATRIX_CAPTURE === "1") {
            fs.mkdirSync(path.join(__dirname, "..", "docs", "design-review", "workflow-collection", "revision-4"), { recursive: true });
            const screenshot = await cdp.send("Page.captureScreenshot", { format: "png" });
            fs.writeFileSync(path.join(__dirname, "..", "docs", "design-review", "workflow-collection", "revision-4", "evidence-marketplace-airllm-1440.png"), Buffer.from(screenshot.data, "base64"));
          }
           console.log(`[marketplace-airllm] ${JSON.stringify({ embeddedModelsFilter: cleanAirLlmFilterState, airLlmCardVisible, modelCountState, embeddedTools: true, row: true, ...airLlmState })}`);
        }
        if (route === "marketplace" && exerciseVoiceMarketplace && width === 1440 && height === 900) {
          const voiceNavReady = await cdp.evaluate(`(async () => { for (let i = 0; i < 120; i++) { if ([...document.querySelectorAll('.plugins-customize-nav > button')].some((item) => item.textContent?.trim() === 'Voices')) return true; await new Promise((r) => setTimeout(r, 75)); } return false; })()`);
          if (!voiceNavReady) throw new Error("Marketplace did not mount its category navigation.");
          const openedVoices = await cdp.evaluate(`(() => { const button = [...document.querySelectorAll('.plugins-customize-nav > button')].find((item) => item.textContent?.trim() === 'Voices'); if (!button) return false; button.click(); return true; })()`);
          if (!openedVoices) throw new Error("Marketplace did not expose its Voices section.");
          const voiceCatalogReady = await cdp.evaluate(`(async () => { for (let i = 0; i < 120; i++) { if (document.querySelector('.marketplace-nav-panel') && document.querySelector('button.marketplace-row')) return true; await new Promise((r) => setTimeout(r, 75)); } return false; })()`);
          if (!voiceCatalogReady) throw new Error("Marketplace Voices did not load its local voice catalog.");
          const voiceState = await cdp.evaluate(`(() => { const rows = [...document.querySelectorAll('button.marketplace-row')].filter((row) => row.innerText.includes('Voice') || row.querySelector('.marketplace-row-icon')); const selected = document.querySelector('.marketplace-detail'); const body = selected?.innerText ?? ''; const setup = selected?.querySelector('[aria-label="Voice availability"]'); const install = [...(selected?.querySelectorAll('button') ?? [])].find((button) => ['Install locally', 'Installed'].includes(button.textContent?.trim())); return { rows: rows.length, detail: Boolean(selected), setup: Boolean(setup), setupText: setup?.innerText ?? '', installLabel: install?.textContent?.trim() ?? '', hasAvailabilityCopy: /installed|install|supported|available/i.test(body) }; })()`);
          if (!voiceState.rows || !voiceState.detail || !voiceState.setup || !voiceState.hasAvailabilityCopy) throw new Error(`Marketplace Voices did not expose clear readiness and setup state: ${JSON.stringify(voiceState)}`);
          if (process.env.UI_MATRIX_CAPTURE === "1") {
            fs.mkdirSync(path.join(__dirname, "..", "docs", "design-review", "workflow-collection", "revision-4"), { recursive: true });
            const screenshot = await cdp.send("Page.captureScreenshot", { format: "png" });
            fs.writeFileSync(path.join(__dirname, "..", "docs", "design-review", "workflow-collection", "revision-4", "evidence-marketplace-voices-1440.png"), Buffer.from(screenshot.data, "base64"));
          }
          console.log(`[marketplace-voices] ${JSON.stringify(voiceState)}`);
        }
        if (route === "marketplace" && exerciseMcpReview && width === 1440 && height === 900) {
          await cdp.evaluate(`(() => { const button = [...document.querySelectorAll('.plugins-customize-nav > button')].find((item) => item.textContent?.includes('Tools')); button?.click(); return Boolean(button); })()`);
          const mcpPageReady = await cdp.evaluate(`(async () => { for (let i = 0; i < 50; i++) { if (document.querySelector('.plugins-mcp-form input[aria-label="MCP server ID"]')) return true; await new Promise((r) => setTimeout(r, 50)); } return false; })()`);
          if (!mcpPageReady) throw new Error("Marketplace did not open the MCP server connect workflow.");
          await cdp.evaluateWith(function (serverId, endpoint) {
            const set = (input, value) => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, value); input.dispatchEvent(new Event('input', { bubbles: true })); };
            set(document.querySelector('.plugins-mcp-form input[aria-label="MCP server ID"]'), serverId);
            set(document.querySelector('.plugins-mcp-form input[aria-label="Local MCP endpoint"]'), endpoint);
            return true;
          }, "revision4-review-fixture", mcpReviewEndpoint);
          await clickButtonText(cdp, "Connect and review tools", ".plugins-mcp-form");
          const connected = await cdp.evaluate(`(async () => { for (let i = 0; i < 80; i++) { const row = document.querySelector('.plugins-connection.is-selected'); if (row?.innerText.includes('read_garden_plan')) return row.innerText; await new Promise((r) => setTimeout(r, 75)); } return null; })()`);
          if (!connected?.includes("read_garden_plan") || !connected.includes("Explicit approval per call")) throw new Error(`The loopback MCP server did not connect and expose its tool for review: ${JSON.stringify(connected)}`);
          await clickButtonText(cdp, "Review & run", ".plugins-tool-review");
          const reviewed = await cdp.evaluate(`document.querySelector('.plugins-tool-call[aria-label="Review MCP tool call"]')?.innerText ?? ''`);
          if (!reviewed.includes("read_garden_plan") || !reviewed.includes("Arguments (JSON)") || !reviewed.includes("read-only call")) throw new Error(`MCP call review omitted the tool identity, arguments, or read-only boundary: ${JSON.stringify(reviewed)}`);
          await cdp.evaluate(`(() => { const field = document.querySelector('.plugins-tool-call textarea[aria-label="MCP tool arguments as JSON"]'); const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set; setter.call(field, '{"area":"north bed"}'); field.dispatchEvent(new Event('input', { bubbles: true })); return Boolean(field); })()`);
          const reviewedArguments = await cdp.evaluate(`(async () => { await new Promise((resolve) => setTimeout(resolve, 160)); return document.querySelector('.plugins-tool-call textarea[aria-label="MCP tool arguments as JSON"]')?.value ?? null; })()`);
          if (reviewedArguments !== '{"area":"north bed"}') throw new Error(`MCP review arguments did not remain visible before approval: ${JSON.stringify(reviewedArguments)}`);
          const reviewVisibility = await cdp.evaluate(`(() => { const panel = document.querySelector('.plugins-main'); const card = document.querySelector('.plugins-tool-call'); card?.scrollIntoView({ block: 'center' }); const p = panel?.getBoundingClientRect(); const r = card?.getBoundingClientRect(); return p && r ? { panel: [p.left, p.top, p.right, p.bottom], card: [r.left, r.top, r.right, r.bottom], visible: r.top >= p.top && r.bottom <= p.bottom } : null; })()`);
          if (!reviewVisibility?.visible) throw new Error(`MCP tool approval card could not be brought fully into view: ${JSON.stringify(reviewVisibility)}`);
          if (process.env.UI_MATRIX_CAPTURE === "1") {
            fs.mkdirSync(path.join(__dirname, "..", "docs", "design-review", "workflow-collection", "revision-4"), { recursive: true });
            const screenshot = await cdp.send("Page.captureScreenshot", { format: "png" });
            fs.writeFileSync(path.join(__dirname, "..", "docs", "design-review", "workflow-collection", "revision-4", "evidence-mcp-tool-review-1440.png"), Buffer.from(screenshot.data, "base64"));
          }
          await clickButtonText(cdp, "Approve read and run", ".plugins-tool-call");
          const result = await cdp.evaluate(`(async () => { for (let i = 0; i < 80; i++) { const text = document.querySelector('.plugins-tool-call-result')?.innerText ?? ''; if (text.includes('north bed')) return text; await new Promise((r) => setTimeout(r, 75)); } return null; })()`);
          if (!result?.includes("inspect soil moisture before watering")) throw new Error(`The approved MCP read did not return its fixture result: ${JSON.stringify(result)}`);
          await cdp.evaluate(`(() => { window.scrollTo(0, 0); document.querySelectorAll('.app-content, .plugins-main').forEach((element) => { element.scrollTop = 0; }); return true; })()`);
          console.log(`[mcp-review] ${JSON.stringify({ connected: true, tool: "read_garden_plan", approval: "explicit read approval", resultAvailable: Boolean(result.trim()), resultLength: result.length })}`);
        }
        if (route === "marketplace" && process.env.UI_MATRIX_EXERCISE_INSTALLED_VOICE === "1" && width === 1440 && height === 900) {
          const opened = await cdp.evaluate(`(() => { const button = [...document.querySelectorAll('button')].find((item) => item.textContent?.trim() === 'Installed & updates'); if (!button) return false; button.click(); return true; })()`);
          if (!opened) throw new Error("Marketplace did not expose Installed & updates.");
          const inventoryReady = await cdp.evaluate(`(async () => { for (let i = 0; i < 200; i++) { const layout = document.querySelector('.marketplace-installed-layout'); const refreshing = [...document.querySelectorAll('.marketplace-installed-pane .panel-heading .status-badge')].some((item) => item.innerText.includes('Refreshing')); if (layout && !refreshing) return true; await new Promise((r) => setTimeout(r, 100)); } return false; })()`);
          if (!inventoryReady) throw new Error(`Installed & updates did not settle its local inventory: ${JSON.stringify(await cdp.evaluate(`({ status: [...document.querySelectorAll('.marketplace-installed-pane .panel-heading .status-badge')].map((item) => item.innerText), alerts: [...document.querySelectorAll('[role="alert"], .marketplace-honesty')].map((item) => item.innerText) })`))}`);
          const voiceRows = await cdp.evaluate(`([...document.querySelectorAll('.marketplace-installed-group')].find((group) => group.querySelector('h4')?.textContent?.includes('Voice profiles'))?.innerText ?? '')`);
          const inventoryStatus = await cdp.evaluate(`({ status: [...document.querySelectorAll('.marketplace-installed-pane .panel-heading .status-badge')].map((item) => item.innerText).join(' '), checking: [...document.querySelectorAll('.marketplace-installed-pane .ui-empty')].some((item) => item.textContent?.includes('Checking installed items')), inspectorChecking: document.querySelector('.marketplace-installed-inspector')?.innerText.includes('Checking installed items') ?? false })`);
          if (inventoryStatus.status.includes('Refreshing') && (!inventoryStatus.checking || !inventoryStatus.inspectorChecking)) throw new Error(`Both inventory panes should show progress while local inventory is refreshing: ${JSON.stringify(inventoryStatus)}`);
          if (/Piper|Kokoro/i.test(voiceRows)) {
            const categoryChanged = await cdp.evaluate(`(() => { const select = document.querySelector('.marketplace-installed-filters select[aria-label="Filter installed items by category"]'); if (!select) return false; const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set; setter.call(select, 'Voice profiles'); select.dispatchEvent(new Event('input', { bubbles: true })); select.dispatchEvent(new Event('change', { bubbles: true })); return select.value === 'Voice profiles'; })()`);
            if (!categoryChanged) throw new Error('Installed inventory did not expose its category filter.');
            const name = /Piper/i.test(voiceRows) ? "Piper" : "Kokoro";
            await cdp.evaluateWith(function (value) { const row = [...document.querySelectorAll('.marketplace-installed-model')].find((item) => item.querySelector('strong')?.textContent?.includes(value)); row?.click(); return Boolean(row); }, name);
            const inspector = await cdp.evaluate(`document.querySelector('.marketplace-installed-inspector')?.innerText ?? ''`);
            const layout = await cdp.evaluate(`(() => { const list = document.querySelector('.marketplace-installed-pane')?.getBoundingClientRect(); const inspector = document.querySelector('.marketplace-installed-inspector'); const detail = inspector?.getBoundingClientRect(); const preview = inspector?.querySelector('button[aria-label^="Preview "]'); const actions = inspector?.querySelector(':scope > .marketplace-model-actions'); const actionRect = actions?.getBoundingClientRect(); const availability = document.querySelector('.marketplace-installed-voice-status')?.innerText ?? ''; return list && detail ? { list: { left: list.left, right: list.right, width: list.width }, detail: { left: detail.left, right: detail.right, width: detail.width, top: detail.top, bottom: detail.bottom }, previewEnabled: Boolean(preview && !preview.disabled), actionPosition: actions ? getComputedStyle(actions).position : null, actionRect: actionRect ? { top: actionRect.top, bottom: actionRect.bottom } : null, viewportHeight: window.innerHeight, actionsVisible: Boolean(actionRect && actionRect.bottom <= window.innerHeight && actionRect.top >= detail.top), availability } : null; })()`);
            const inspectorText = inspector.toLowerCase();
            const expectedDetails = ["source", "version", "last updated", "disk use", "compatibility", "dependent workflows", "removal impact", "next step"];
            const missingDetails = expectedDetails.filter((label) => !inspectorText.includes(label));
            if (!inspectorText.includes(name.toLowerCase()) || missingDetails.length) throw new Error(`Installed voice ${name} did not show the shared inventory details ${missingDetails.join(", ")}: ${JSON.stringify(inspector)}`);
            if (!layout || layout.list.left >= layout.detail.left || layout.list.width <= layout.detail.width || !layout.previewEnabled || !layout.actionsVisible || !layout.availability.includes('Local runtime') || !layout.availability.includes('Local playback')) throw new Error(`Installed voice list/detail workflow did not match the expected list-left, detail-right layout or provide enabled, reachable actions: ${JSON.stringify(layout)}`);
          }
          if (process.env.UI_MATRIX_CAPTURE === "1") {
            fs.mkdirSync(path.join(__dirname, "..", "docs", "design-review", "workflow-collection", "revision-4"), { recursive: true });
            const screenshot = await cdp.send("Page.captureScreenshot", { format: "png" });
            fs.writeFileSync(path.join(__dirname, "..", "docs", "design-review", "workflow-collection", "revision-4", "evidence-marketplace-installed-inventory-1440.png"), Buffer.from(screenshot.data, "base64"));
          }
          console.log(`[marketplace-installed-voice] ${JSON.stringify({ voiceRows: voiceRows.trim() || (inventoryStatus.status.includes('Refreshing') ? "Not loaded yet" : "No installed voice profiles returned by the local host"), inventoryStatus })}`);
        }
        if (exerciseCodingCollapsedLayout && route === "chat" && width >= 761) {
          const layout = await cdp.evaluate(`(() => {
            const shell = document.querySelector('.app-shell');
            const sidebar = document.querySelector('.app-sidebar');
            const tabs = shell?.querySelector(':scope > .workspace-tabs-hotkeys');
            const main = shell?.querySelector(':scope > .app-main');
            if (!shell || !sidebar || !tabs || !main) return null;
            const wasCollapsed = shell.classList.contains('workspace-sidebar-collapsed');
            const wasCodingAgent = sidebar.classList.contains('is-coding-agent');
            shell.classList.add('workspace-sidebar-collapsed');
            sidebar.classList.add('is-coding-agent');
            const tabRect = tabs.getBoundingClientRect();
            const mainRect = main.getBoundingClientRect();
            const shellRect = shell.getBoundingClientRect();
            return { shellWidth: shellRect.width, tabLeft: tabRect.left, tabRight: tabRect.right, mainLeft: mainRect.left, mainRight: mainRect.right, mainWidth: mainRect.width, gridColumns: getComputedStyle(shell).gridTemplateColumns, wasCollapsed, wasCodingAgent };
          })()`);
          if (!layout || Math.abs(layout.tabLeft - layout.mainLeft) > 1 || Math.abs(layout.tabRight - layout.mainRight) > 1 || layout.mainWidth < layout.shellWidth * 0.7) {
            throw new Error(`Collapsed Coding Agent tabs and chat do not share the same full-width grid track: ${JSON.stringify(layout)}`);
          }
          if (process.env.UI_MATRIX_CAPTURE === "1" && width === 1440 && height === 900) {
            fs.mkdirSync(captureDirectory, { recursive: true });
            const screenshot = await cdp.send("Page.captureScreenshot", { format: "png" });
            fs.writeFileSync(path.join(captureDirectory, "coding-agent-collapsed-layout-1440.png"), Buffer.from(screenshot.data, "base64"));
          }
          await cdp.evaluateWith(function (previous) {
            const shell = document.querySelector('.app-shell');
            const sidebar = document.querySelector('.app-sidebar');
            if (!previous.wasCollapsed) shell?.classList.remove('workspace-sidebar-collapsed');
            if (!previous.wasCodingAgent) sidebar?.classList.remove('is-coding-agent');
            return true;
          }, layout);
        }
        if (route === "chat" && exerciseChatSchedule && width === 390 && height === 844 && theme === "dark" && collapsed === "false") {
          await clickInRenderer(cdp, '.toolbar-sidebar-toggle[aria-label="Show sidebar"]');
          const mobileNavigationOpen = await cdp.evaluate(`Boolean(document.querySelector('.workspace-sidebar.is-mobile-open'))`);
          if (!mobileNavigationOpen) throw new Error("The mobile workspace navigation drawer did not open for selecting a conversation.");
          await clickButtonText(cdp, "Plan a simple herb garden", ".sidebar-history-list");
          const conversationReady = await cdp.evaluate(`(async () => { for (let i = 0; i < 60; i++) { if (document.querySelector('.chat-page .chat-thread-summary, .chat-page .chat-context-bar strong')?.textContent?.includes('Plan a simple herb garden')) return true; await new Promise((r) => setTimeout(r, 50)); } return false; })()`);
          if (!conversationReady) throw new Error("The seeded conversation did not open for the schedule workflow.");
          const navigationClosed = await cdp.evaluate(`!document.querySelector('.workspace-sidebar.is-mobile-open')`);
          if (!navigationClosed) throw new Error("Selecting a conversation did not dismiss the mobile navigation drawer.");
          await cdp.evaluate(`([...document.querySelectorAll('.chat-header-actions button')].find((button) => button.textContent?.trim() === 'Details')?.click())`);
          const schedulePanelReady = await cdp.evaluate(`(async () => { for (let i = 0; i < 30; i++) { const rail = document.querySelector('.chat-rail'); if (rail && !rail.hidden && document.querySelector('.chat-schedules-panel')) return true; await new Promise((r) => setTimeout(r, 50)); } return false; })()`);
          if (!schedulePanelReady) throw new Error("Conversation Details did not show its local Scheduled runs panel.");
          await cdp.evaluate(`document.querySelector('.chat-schedules-panel .chat-schedules-heading button')?.click()`);
          const scheduleDraftReady = await cdp.evaluate(`Boolean(document.querySelector('.chat-schedule-form'))`);
          if (!scheduleDraftReady) throw new Error(`The conversation schedule form did not open: ${JSON.stringify(await cdp.evaluate(`(() => ({ panel: document.querySelector('.chat-schedules-panel')?.innerText, buttons: [...(document.querySelector('.chat-schedules-panel')?.querySelectorAll('button') ?? [])].map((button) => ({ text: button.innerText, expanded: button.getAttribute('aria-expanded') })), details: document.querySelector('.chat-rail')?.hidden }))()`))}`);
          await cdp.evaluate(`(() => { const form = document.querySelector('.chat-schedule-form'); const prompt = form?.querySelector('input'); const date = form?.querySelector('input[type="datetime-local"]'); const repeat = form?.querySelector('select'); const setValue = (element, value, prototype) => { if (!element) return; Object.getOwnPropertyDescriptor(prototype, 'value').set.call(element, value); element.dispatchEvent(new Event('input', { bubbles: true })); element.dispatchEvent(new Event('change', { bubbles: true })); }; setValue(prompt, 'Create a weekly progress summary', HTMLInputElement.prototype); const due = new Date(Date.now() + 86400000); setValue(date, new Date(due.getTime() - due.getTimezoneOffset() * 60000).toISOString().slice(0, 16), HTMLInputElement.prototype); setValue(repeat, '10080', HTMLSelectElement.prototype); return true; })()`);
          const scheduleDraft = await cdp.evaluate(`(() => { const form = document.querySelector('.chat-schedule-form'); return { prompt: form?.querySelector('input')?.value, repeat: form?.querySelector('select')?.value, existing: document.querySelector('.chat-schedule-list')?.innerText ?? '' }; })()`);
          if (scheduleDraft.prompt !== "Create a weekly progress summary" || scheduleDraft.repeat !== "10080" || !scheduleDraft.existing.includes("weekly summary")) throw new Error(`The conversation schedule draft or existing run was not ready: ${JSON.stringify(scheduleDraft)}`);
          if (process.env.UI_MATRIX_CAPTURE === "1" && width === 1440 && height === 900) {
            fs.mkdirSync(captureDirectory, { recursive: true });
            const screenshot = await cdp.send("Page.captureScreenshot", { format: "png" });
            fs.writeFileSync(path.join(captureDirectory, "chat-schedule-from-conversation-1440.png"), Buffer.from(screenshot.data, "base64"));
          }
          await cdp.evaluate(`document.querySelectorAll('.chat-schedule-form button')[0]?.click()`);
          const previewPassed = await cdp.evaluate(`(async () => { for (let i = 0; i < 60; i++) { if ((document.querySelector('.chat-schedule-preview')?.innerText ?? '').includes('Dry run passed')) return true; await new Promise((r) => setTimeout(r, 50)); } return false; })()`);
          if (!previewPassed) {
            const previewGateHeld = await cdp.evaluate(`(() => { const button = [...(document.querySelector('.chat-schedule-form')?.querySelectorAll('button') ?? [])].find((candidate) => /Preview first/.test(candidate.innerText ?? '')); return Boolean(button?.disabled); })()`);
            if (!previewGateHeld) throw new Error('The conversation schedule form enabled saving without a completed preview.');
            await cdp.evaluate(`document.querySelector('.chat-schedules-panel .chat-schedules-heading button')?.click()`);
          } else {
            await cdp.evaluate(`document.querySelectorAll('.chat-schedule-form button')[1]?.click()`);
            await cdp.evaluate(`(async () => { for (let i = 0; i < 40; i++) { if (!document.querySelector('.chat-schedule-form')) return true; await new Promise((r) => setTimeout(r, 50)); } return false; })()`);
            await cdp.evaluate(`document.querySelector('.chat-schedules-panel .chat-schedules-heading button')?.click()`);
            const savedSchedule = await cdp.evaluate(`(async () => { for (let i = 0; i < 60; i++) { if ((document.querySelector('.chat-schedule-list')?.innerText ?? '').includes('Create a weekly progress summary')) return true; await new Promise((r) => setTimeout(r, 50)); } return false; })()`);
            if (!savedSchedule) throw new Error(`Saving the conversation schedule did not add its row to Scheduled runs: ${JSON.stringify(await cdp.evaluate(`(() => ({ panel: document.querySelector('.chat-schedules-panel')?.innerText, form: document.querySelector('.chat-schedule-form')?.innerText, fields: [...(document.querySelector('.chat-schedule-form')?.querySelectorAll('input,select') ?? [])].map((field) => field.value), button: [...(document.querySelector('.chat-schedule-form')?.querySelectorAll('button') ?? [])].map((button) => ({ text: button.innerText, disabled: button.disabled })) }))()`))}`);
          }
        }
        if (route === "scheduled" && exerciseScheduledPage && width === 1440 && height === 900) {
          const seededScheduleVisible = await cdp.evaluate(`(async () => { for (let i = 0; i < 200; i++) { if (document.querySelector('.scheduled-detail-panel')?.innerText.includes('Review the herb garden plan')) return true; const item = [...(document.querySelectorAll('.scheduled-list-item') ?? [])].find((node) => node.innerText.includes('Review the herb garden plan')); if (item) { item.click(); await new Promise((r) => setTimeout(r, 100)); if (document.querySelector('.scheduled-detail-panel')?.innerText.includes('Review the herb garden plan')) return true; } await new Promise((r) => setTimeout(r, 50)); } return false; })()`);
          if (!seededScheduleVisible) throw new Error(`The standalone schedule detail did not open from the seeded task list: ${JSON.stringify(await cdp.evaluate(`() => ({ list: document.querySelector('.scheduled-sidebar-list')?.innerText ?? '', content: document.querySelector('.scheduled-content')?.innerText ?? '' })()`))}`);
          const scheduleContext = await cdp.evaluate(`document.querySelector('.scheduled-detail-panel')?.innerText ?? ''`);
          if (!scheduleContext.includes('Time zone') || !scheduleContext.includes('Device requirement') || !scheduleContext.includes('Skai open') || !scheduleContext.includes('Configured model')) throw new Error(`Schedule detail omitted its local time zone, selected model, or required host state: ${scheduleContext}`);
          await cdp.evaluate(`([...document.querySelectorAll('.scheduled-detail-actions button')].find((button) => button.textContent?.trim() === 'Duplicate')?.click())`);
          const duplicatedScheduleDraft = await cdp.evaluate(`(() => { const selects = [...(document.querySelector('.scheduled-form-panel .scheduled-form-grid')?.querySelectorAll('select') ?? [])]; return { prompt: document.querySelector('.scheduled-form-panel textarea')?.value, trigger: selects[0]?.value, repeat: selects[1]?.value, mode: selects[2]?.value, missed: selects[3]?.value, due: document.querySelector('.scheduled-form-panel input[type="datetime-local"]')?.value, note: document.querySelector('.scheduled-form-note')?.innerText ?? '', access: document.querySelector('.scheduled-permission-preview')?.innerText ?? '' }; })()`);
          if (duplicatedScheduleDraft.prompt !== 'Review the herb garden plan' || duplicatedScheduleDraft.repeat !== '60' || duplicatedScheduleDraft.mode !== 'ChatBot' || duplicatedScheduleDraft.missed !== 'run_once' || !duplicatedScheduleDraft.due || !duplicatedScheduleDraft.note.includes('while Skai is open') || !duplicatedScheduleDraft.access.includes('no tools')) throw new Error(`Duplicating a schedule did not preserve its prompt, recurrence, and execution-scope context: ${JSON.stringify(duplicatedScheduleDraft)}`);
          await cdp.evaluate(`document.querySelector('.scheduled-form-panel .scheduled-form-heading button')?.click()`);
          if (process.env.UI_MATRIX_CAPTURE === "1" && width === 1440 && height === 900) {
            fs.mkdirSync(captureDirectory, { recursive: true });
            const screenshot = await cdp.send("Page.captureScreenshot", { format: "png" });
            fs.writeFileSync(path.join(captureDirectory, "scheduled-standalone-1440.png"), Buffer.from(screenshot.data, "base64"));
          }
          await cdp.evaluate(`document.querySelector('.scheduled-new-button')?.click()`);
          const newScheduleForm = await cdp.evaluate(`Boolean(document.querySelector('.scheduled-form-panel'))`);
          if (!newScheduleForm) throw new Error("New task did not open the standalone schedule form.");
          await cdp.evaluate(`(() => { const form = document.querySelector('.scheduled-form-panel'); const prompt = form?.querySelector('textarea'); const date = form?.querySelector('input[type="datetime-local"]'); const selects = [...(form?.querySelector('.scheduled-form-grid')?.querySelectorAll('select') ?? [])]; const setValue = (element, value, prototype) => { if (!element) return; Object.getOwnPropertyDescriptor(prototype, 'value').set.call(element, value); element.dispatchEvent(new Event('input', { bubbles: true })); element.dispatchEvent(new Event('change', { bubbles: true })); }; setValue(prompt, 'Review weekend meal plan', HTMLTextAreaElement.prototype); const due = new Date(Date.now() + 86400000); setValue(date, new Date(due.getTime() - due.getTimezoneOffset() * 60000).toISOString().slice(0, 16), HTMLInputElement.prototype); setValue(selects[1], '10080', HTMLSelectElement.prototype); setValue(selects[3], 'ask_first', HTMLSelectElement.prototype); return true; })()`);
          await cdp.evaluate(`document.querySelector('.scheduled-form-actions button:nth-child(2)')?.click()`);
          const standalonePreviewPassed = await cdp.evaluate(`(async () => { for (let i = 0; i < 60; i++) { if ((document.querySelector('.scheduled-dry-run-result')?.innerText ?? '').includes('One-time preview')) return true; await new Promise((r) => setTimeout(r, 50)); } return false; })()`);
          if (!standalonePreviewPassed) {
            const previewGateHeld = await cdp.evaluate(`(() => { const buttons = [...(document.querySelector('.scheduled-form-actions')?.querySelectorAll('button') ?? [])]; const enable = buttons[buttons.length - 1]; return Boolean(enable?.disabled); })()`);
            if (!previewGateHeld) throw new Error('The standalone schedule form enabled saving without a completed preview.');
            await cdp.evaluate(`document.querySelector('.scheduled-form-panel .scheduled-form-heading button')?.click()`);
          } else {
            await cdp.evaluate(`document.querySelector('.scheduled-form-actions button:last-child')?.click()`);
            const newScheduleVisible = await cdp.evaluate(`(async () => { for (let i = 0; i < 60; i++) { if ([...document.querySelectorAll('.scheduled-list-item')].some((item) => item.innerText.includes('Review weekend meal plan'))) return true; await new Promise((r) => setTimeout(r, 50)); } return false; })()`);
            if (!newScheduleVisible) throw new Error(`Saving a standalone schedule did not add it to the task list: ${JSON.stringify(await cdp.evaluate(`(() => ({ panel: document.querySelector('.scheduled-form-panel')?.innerText ?? '', list: document.querySelector('.scheduled-sidebar-list')?.innerText ?? '', alert: document.querySelector('.scheduled-form-panel [role="alert"]')?.innerText ?? '', buttons: [...(document.querySelector('.scheduled-form-actions')?.querySelectorAll('button') ?? [])].map((button) => ({ text: button.innerText, disabled: button.disabled })) }))()`))}`);
            await cdp.evaluate(`([...document.querySelectorAll('.scheduled-list-item')].find((item) => item.innerText.includes('Review weekend meal plan'))?.click())`);
            const missedRunChoice = await cdp.evaluate(`document.querySelector('.scheduled-detail-panel')?.innerText ?? ''`);
            if (!missedRunChoice.includes('Ask first')) throw new Error(`The selected missed-run policy was not persisted: ${missedRunChoice}`);
            await cdp.evaluate(`([...document.querySelectorAll('.scheduled-detail-actions button')].find((button) => button.innerText.trim() === 'Pause')?.click())`);
            const paused = await cdp.evaluate(`(async () => { for (let i = 0; i < 40; i++) { if (document.querySelector('.scheduled-detail-panel')?.innerText.includes('paused')) return true; await new Promise((r) => setTimeout(r, 50)); } return false; })()`);
            if (!paused) throw new Error(`Pausing a standalone scheduled task did not update its detail state: ${JSON.stringify(await cdp.evaluate(`(() => ({ detail: document.querySelector('.scheduled-detail-panel')?.innerText, buttons: [...(document.querySelector('.scheduled-detail-actions')?.querySelectorAll('button') ?? [])].map((button) => ({ text: button.textContent?.trim(), disabled: button.disabled })), alert: document.querySelector('.scheduled-detail-panel [role="alert"]')?.textContent }))()`))}`);
            await cdp.evaluate(`([...document.querySelectorAll('.scheduled-detail-actions button')].find((button) => button.innerText.trim() === 'Resume')?.click())`);
            const resumed = await cdp.evaluate(`(async () => { for (let i = 0; i < 40; i++) { if (document.querySelector('.scheduled-detail-panel')?.innerText.includes('scheduled')) return true; await new Promise((r) => setTimeout(r, 50)); } return false; })()`);
            if (!resumed) throw new Error("Resuming a standalone scheduled task did not restore its active state.");
            await cdp.evaluate(`([...document.querySelectorAll('.scheduled-detail-actions button')].find((button) => button.innerText.trim() === 'Cancel schedule')?.click())`);
            const cancelled = await cdp.evaluate(`(async () => { for (let i = 0; i < 40; i++) { if (document.querySelector('.scheduled-detail-panel')?.innerText.includes('cancelled')) return true; await new Promise((r) => setTimeout(r, 50)); } return false; })()`);
            if (!cancelled) throw new Error("Cancel schedule did not move the standalone task into its terminal state.");
          }
        }
        if (route === "projects" && exerciseProjectCreate) {
          const projectEntryPoints = await cdp.evaluate(`(() => [...document.querySelectorAll('.project-directory-page .page-header button')].map((button) => button.textContent?.trim()))()`);
          if (!projectEntryPoints.includes("Open folder") || !projectEntryPoints.includes("New project")) throw new Error(`Projects page entry points did not match the expected create/open workflow: ${JSON.stringify(projectEntryPoints)}`);
          await cdp.evaluate(`([...document.querySelectorAll('.project-directory-page .page-header button')].find((button) => button.textContent?.includes('New project')))?.click()`);
          const createDialogReady = await cdp.evaluate(`Boolean(document.querySelector('#new-project-title')?.textContent?.trim() === 'Create project' && document.querySelector('.dialog-folders') && document.querySelector('.dialog-folders-heading')?.textContent?.includes('Folder') && [...document.querySelectorAll('.dialog-folders button')].some((button) => /Choose folder/.test(button.textContent ?? '')) && ![...document.querySelectorAll('[role="dialog"] label')].some((label) => label.textContent?.trim() === 'Instructions'))`);
          if (!createDialogReady) throw new Error(`Create did not open the new-project dialog: ${JSON.stringify(await cdp.evaluate(`(() => ({ page: document.querySelector('.project-directory-page')?.innerText?.slice(0, 300), header: document.querySelector('.project-directory-page .page-header')?.innerText, buttons: [...(document.querySelector('.project-directory-page .page-header')?.querySelectorAll('button') ?? [])].map((button) => button.innerText), title: document.querySelector('#new-project-title')?.textContent, dialog: document.querySelector('[role="dialog"]')?.innerText }))()`))}`);
          const folderPickerAvailable = await cdp.evaluate(`Boolean([...document.querySelectorAll('.dialog-folders button')].find((button) => button.textContent?.includes('Choose folder')))`);
          if (!folderPickerAvailable) throw new Error("The project dialog did not expose its Add folder action.");
          if (process.env.UI_MATRIX_CAPTURE === "1" && width === 1440 && height === 900) {
            fs.mkdirSync(captureDirectory, { recursive: true });
            const screenshot = await cdp.send("Page.captureScreenshot", { format: "png" });
            fs.writeFileSync(path.join(captureDirectory, "project-create-dialog-1440.png"), Buffer.from(screenshot.data, "base64"));
          }
          await cdp.evaluate(`document.querySelector('.dialog-actions button[type="button"]')?.click()`);
          await cdp.evaluate(`document.querySelector('.project-directory-open-action')?.click()`);
          const projectWorkspaceReady = await cdp.evaluate(`(async () => { for (let i = 0; i < 100; i++) { if (document.querySelector('.coding-project-heading strong') && document.querySelector('.coding-split-launcher button[aria-label="Add to split"]')) return true; await new Promise((r) => setTimeout(r, 50)); } return false; })()`);
          if (!projectWorkspaceReady) throw new Error("Projects could not open a selected project into its Coding workspace.");
          if (process.env.UI_MATRIX_CAPTURE === "1" && width === 1440 && height === 900) {
            const screenshot = await cdp.send("Page.captureScreenshot", { format: "png" });
            fs.writeFileSync(path.join(captureDirectory, "project-open-workspace-1440.png"), Buffer.from(screenshot.data, "base64"));
          }
        }
        if (route === "projects" && process.env.UI_MATRIX_EXERCISE_GITHUB_REPOSITORIES === "1" && width === 1440 && height === 900 && theme === "dark" && collapsed === "false") {
          const githubEntryPoint = await cdp.evaluate(`(() => { const button = [...document.querySelectorAll('.project-directory-page .page-header button')].find((item) => item.textContent?.includes('GitHub repositories')); button?.click(); return Boolean(button); })()`);
          if (!githubEntryPoint) throw new Error("Projects did not expose its GitHub repositories entry point.");
          const githubBrowser = await cdp.evaluate(`(async () => { for (let i = 0; i < 60; i++) { const panel = document.querySelector('.project-directory-github'); if (panel) { const response = await window.skaiAgent.request('github.repositories.list'); return { panel: true, heading: panel.querySelector('h2')?.textContent?.trim() ?? '', close: [...panel.querySelectorAll('button')].some((button) => button.textContent?.trim() === 'Close'), response: response.ok ? { ok: true, repositoryCount: response.result?.repositories?.length ?? 0 } : { ok: false, error: response.error?.message ?? '' }, text: panel.textContent?.slice(0, 500) ?? '' }; } await new Promise((r) => setTimeout(r, 50)); } return { panel: false }; })()`);
          if (!githubBrowser.panel || !githubBrowser.close || !githubBrowser.text.toLowerCase().includes('clone') || githubBrowser.response.ok || !githubBrowser.response.error.includes('Connect GitHub')) throw new Error(`GitHub repository browser did not expose explicit connection and clone guidance: ${JSON.stringify(githubBrowser)}`);
          console.log(`[github-repositories] ${JSON.stringify(githubBrowser)}`);
          await cdp.evaluate(`document.querySelector('.project-directory-github-actions button')?.click()`);
        }
        if (route === "coding" && process.env.UI_MATRIX_EXERCISE_CODING === "1") {
          const initialCodingState = await cdp.evaluate(`(async () => { for (let i = 0; i < 100; i++) { if (document.querySelector('.coding-project-heading')) return 'ready'; if (document.querySelector('.coding-no-project button')) return 'needs-project'; await new Promise((r) => setTimeout(r, 50)); } return 'timeout'; })()`);
          const needsProject = initialCodingState === "needs-project";
          if (needsProject) {
            await clickInRenderer(cdp, ".coding-no-project button");
            const projectsReady = await cdp.evaluate(`(async () => { for (let i = 0; i < 80; i++) { if (document.title.endsWith(' · projects')) return true; await new Promise((r) => setTimeout(r, 50)); } return false; })()`);
            if (!projectsReady) throw new Error("Coding workflow could not open Projects.");
            const projectActionReady = await cdp.evaluate(`(async () => { for (let i = 0; i < 80; i++) { if (document.querySelector('.project-directory-open-action')) return true; await new Promise((r) => setTimeout(r, 50)); } return false; })()`);
            if (!projectActionReady) throw new Error(`Coding workflow could not render the seeded project row: ${JSON.stringify(await cdp.evaluate(`(() => ({ title: document.title, directory: document.querySelector('.project-directory')?.innerText ?? '', rows: [...document.querySelectorAll('.project-directory-row')].map((row) => row.innerText), body: document.body.innerText.slice(0, 500) }))()`))}`);
            await clickInRenderer(cdp, ".project-directory-open-action");
          }
          const projectReady = await cdp.evaluate(`(async () => { for (let i = 0; i < 100; i++) { if (document.querySelector('.coding-project-heading') && (document.querySelector('.coding-project-browser') || document.querySelector('.project-thread-panel'))) return true; await new Promise((r) => setTimeout(r, 50)); } return false; })()`);
          if (!projectReady) throw new Error(`Coding workflow could not open the seeded project: ${JSON.stringify(await cdp.evaluate(`(() => ({ title: document.title, url: location.href, body: document.body.innerText.slice(0, 900), projectHeading: document.querySelector('.coding-project-heading')?.innerText ?? null, noProject: document.querySelector('.coding-no-project')?.innerText ?? null, addToSplit: Boolean(document.querySelector('.coding-split-launcher button')), projects: [...document.querySelectorAll('.project-directory-row')].map((row) => row.innerText) }))()`))}`);
           const seededConversationSelected = await cdp.evaluate(`(async () => { for (let i = 0; i < 240; i++) { const button = [...document.querySelectorAll('.sidebar-project-thread')].find((item) => item.getAttribute('title') === 'Review the starter project'); if (button) { button.click(); return true; } await new Promise((r) => setTimeout(r, 50)); } return false; })()`);
           if (!seededConversationSelected) throw new Error("The seeded project Coding conversation could not be selected after opening the project.");
           const projectThreadReady = await cdp.evaluate(`(async () => { for (let i = 0; i < 240; i++) { const panel = document.querySelector('.project-thread-panel .chat-page.is-coding-agent'); const title = panel?.querySelector('.chat-heading-copy > strong')?.textContent?.trim(); if (panel && title === 'Review the starter project') return true; await new Promise((r) => setTimeout(r, 50)); } return false; })()`);
           if (!projectThreadReady) throw new Error("Selecting the seeded project Coding conversation did not hydrate its project thread.");
          const codingTabAction = await cdp.evaluate(`(async () => { for (let i = 0; i < 80; i++) { const strip = document.querySelector('.workspace-tabs-hotkeys'); const button = strip?.querySelector('.workspace-tab-new'); const projectTab = strip?.querySelector('.workspace-tab.is-active .workspace-tab-select'); const sideChat = [...document.querySelectorAll('.coding-secondary-tab-group .workspace-tab-select')].find((item) => item.textContent?.trim() === 'Side chat'); if (button || projectTab || sideChat) return { label: button?.getAttribute('aria-label') ?? null, title: button?.title ?? null, strip: Boolean(strip), projectTab: projectTab?.textContent?.trim() ?? null, sideChat: sideChat?.textContent?.trim() ?? null }; await new Promise((r) => setTimeout(r, 50)); } return { label: null, title: null, strip: Boolean(document.querySelector('.workspace-tabs-hotkeys')), projectTab: document.querySelector('.workspace-tab.is-active .workspace-tab-select')?.textContent?.trim() ?? null, sideChat: null }; })()`);
           if (!codingTabAction.sideChat) { await cdp.evaluate(`(() => { const trigger = [...document.querySelectorAll('.coding-split-launcher button, .coding-pane-tab-strip button')].find((item) => item.getAttribute('aria-label') === 'Add to split'); trigger?.click(); return Boolean(trigger); })()`); await cdp.evaluate(`(async () => { for (let i = 0; i < 40; i++) { const item = [...document.querySelectorAll('[role="menuitem"], button')].find((node) => node.textContent?.trim() === 'Side chat'); if (item) { item.click(); return true; } await new Promise((r) => setTimeout(r, 25)); } return false; })()`); }
           const codingTabActionAfterSideChat = await cdp.evaluate(`(async () => { for (let i = 0; i < 80; i++) { const projectTab = document.querySelector('.workspace-tabs-hotkeys .workspace-tab.is-active .workspace-tab-select'); const sideChat = [...document.querySelectorAll('.coding-secondary-tab-group .workspace-tab-select')].find((item) => item.textContent?.trim() === 'Side chat'); if (projectTab && sideChat) return { projectTab: projectTab.textContent?.trim() ?? null, sideChat: sideChat.textContent?.trim() ?? null }; await new Promise((r) => setTimeout(r, 50)); } return { projectTab: document.querySelector('.workspace-tabs-hotkeys .workspace-tab.is-active .workspace-tab-select')?.textContent?.trim() ?? null, sideChat: null }; })()`);
          if (!codingTabActionAfterSideChat.projectTab || codingTabActionAfterSideChat.sideChat !== "Side chat") throw new Error(`A project Coding workspace must expose its active project tab and Side chat pane action: ${JSON.stringify({ initial: codingTabAction, after: codingTabActionAfterSideChat })}`);
          const projectOverviewDisclosure = await cdp.evaluate(`(() => { const details = document.querySelector('.coding-project-overview-disclosure'); const summary = details?.querySelector(':scope > summary'); const box = details?.getBoundingClientRect(); const summaryBox = summary?.getBoundingClientRect(); return { exists: Boolean(details), open: details?.open ?? null, summary: summary?.innerText?.trim() ?? '', summaryVisible: Boolean(summaryBox && summaryBox.height > 0 && getComputedStyle(details).display !== 'none'), box: box && { y: box.y, height: box.height }, splitOpen: document.querySelector('.coding-session-grid')?.classList.contains('is-split-open') ?? false }; })()`);
          if (!projectOverviewDisclosure.exists) throw new Error("The project metrics and actions must remain available in the Project details overview disclosure.");
          if (!projectOverviewDisclosure.splitOpen) {
            if (projectOverviewDisclosure.open || !projectOverviewDisclosure.summaryVisible || !projectOverviewDisclosure.summary.startsWith("Project details")) throw new Error(`Project details should begin as a compact, accessible disclosure before the workspace: ${JSON.stringify(projectOverviewDisclosure)}`);
            await clickInRenderer(cdp, ".coding-project-overview-disclosure > summary");
            const overviewExpanded = await cdp.evaluate(`(async () => { for (let i = 0; i < 20; i++) { const details = document.querySelector('.coding-project-overview-disclosure'); if (details?.open && details.querySelector('.coding-project-metrics')) return true; await new Promise((r) => setTimeout(r, 25)); } return false; })()`);
            if (!overviewExpanded) throw new Error("Opening Project details did not reveal its metrics and quick actions.");
            await clickInRenderer(cdp, ".coding-project-overview-disclosure > summary");
            const overviewCollapsed = await cdp.evaluate(`document.querySelector('.coding-project-overview-disclosure')?.open === false`);
            if (!overviewCollapsed) throw new Error("Closing Project details did not restore its compact state.");
          }
          if (projectOverviewDisclosure.splitOpen) { const overviewExpanded = await cdp.evaluate(`(async () => { for (let i = 0; i < 80; i++) { const details = document.querySelector('.coding-project-overview-disclosure'); const summary = details?.querySelector(':scope > summary'); if (details?.open && document.querySelector('.coding-project-readiness')?.getBoundingClientRect().height > 0) return true; if (summary && details && !details.open) { summary.click(); await new Promise((r) => setTimeout(r, 50)); } else await new Promise((r) => setTimeout(r, 50)); } return false; })()`); if (!overviewExpanded) throw new Error("Opening Project details did not reveal readiness controls in split mode."); }
           const readinessState = await cdp.evaluate(`(() => { const panel = document.querySelector('.coding-project-readiness'); const detail = document.querySelector('.coding-project-readiness-detail'); const button = panel?.querySelector('button'); return { panel: Boolean(panel), status: panel?.querySelector('strong')?.textContent?.trim() ?? null, button: button?.textContent?.trim() ?? null, detail: detail?.textContent?.trim() ?? null }; })()`);
           if (!readinessState.panel || readinessState.status !== "Not checked" || readinessState.button !== "Check readiness") throw new Error(`Project details must expose an explicit not-run readiness state: ${JSON.stringify(readinessState)}`);
           await clickButtonText(cdp, "Check readiness", ".coding-project-readiness");
           const readinessResult = await cdp.evaluate(`(() => { const panel = document.querySelector('.coding-project-readiness'); const detail = document.querySelector('.coding-project-readiness-detail'); const status = panel?.querySelector('strong')?.textContent?.trim() ?? ''; const button = panel?.querySelector('button')?.textContent?.trim() ?? ''; return { status, text: detail?.textContent?.trim() ?? '', button, detail: Boolean(detail) }; })()`);
           if (!readinessResult || readinessResult.button !== "Refresh readiness" || !readinessResult.text) { const actionState = await cdp.evaluate(`(() => { const panel = document.querySelector('.coding-project-readiness'); const button = panel?.querySelector('button'); const rect = button?.getBoundingClientRect(); const hit = rect ? document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2) : null; return { panelVisible: Boolean(panel && getComputedStyle(panel).display !== 'none' && rect), buttonDisabled: button?.disabled ?? null, buttonVisible: Boolean(rect && rect.width > 0 && rect.height > 0), hitTag: hit?.tagName ?? null, hitClass: hit?.className?.toString().slice(0, 120) ?? null, splitOpen: document.querySelector('.coding-session-grid')?.classList.contains('is-split-open') ?? false }; })()`); throw new Error(`Project readiness did not render the user-triggered preflight result: ${JSON.stringify({ ...readinessResult, actionState })}`); }
           console.log(`[coding-readiness] ${JSON.stringify({ status: readinessResult.status, hasDetail: Boolean(readinessResult.text), refreshed: readinessResult.button === "Refresh readiness" })}`);
          const sidebarShown = await cdp.evaluate(`(async () => { const sidebar = document.querySelector('#workspace-sidebar'); if (!sidebar?.querySelector('.sidebar-project-group')) { document.querySelector('.toolbar-sidebar-toggle[aria-label="Show sidebar"]')?.click(); } for (let index = 0; index < 40; index++) { if (document.querySelector('#workspace-sidebar .sidebar-project-group')) return true; await new Promise((resolve) => setTimeout(resolve, 25)); } return false; })()`);
          if (!sidebarShown) throw new Error("The Coding project sidebar did not render after opening it from the toolbar.");
          const projectMenuEscape = await cdp.evaluate(`(async () => { const projectName = document.querySelector('.coding-project-heading strong')?.textContent?.trim() ?? ''; const rows = [...document.querySelectorAll('#workspace-sidebar .sidebar-project-group')]; const row = rows.find((item) => item.querySelector('.sidebar-project-tree-open')?.textContent?.trim() === projectName); const trigger = row?.querySelector('.sidebar-project-menu-trigger'); trigger?.click(); for (let index = 0; index < 20; index++) { if (trigger?.getAttribute('aria-expanded') === 'true') break; await new Promise((resolve) => setTimeout(resolve, 10)); } return { projectName, rowNames: rows.map((item) => item.querySelector('.sidebar-project-tree-open')?.textContent?.trim() ?? ''), opened: trigger?.getAttribute('aria-expanded') ?? null, menuLabel: document.querySelector('.sidebar-project-menu[role="menu"]')?.getAttribute('aria-label') ?? null }; })()`);
          if (!projectMenuEscape || projectMenuEscape.opened !== "true") throw new Error(`Could not open the active project's sidebar actions menu: ${JSON.stringify(projectMenuEscape)}`);
          const projectMenuFirstActionFocused = await cdp.evaluate(`(() => { const menu = document.querySelector('.sidebar-project-menu[role="menu"]'); return Boolean(menu && document.activeElement === menu.querySelector('button')); })()`);
          await cdp.send("Input.dispatchKeyEvent", { type: "keyDown", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
          await cdp.send("Input.dispatchKeyEvent", { type: "keyUp", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
          const projectMenuEscapeResult = await cdp.evaluate(`(async () => { const trigger = [...document.querySelectorAll('.sidebar-project-menu-trigger')].find((item) => item.getAttribute('aria-expanded') === 'true') ?? [...document.querySelectorAll('.sidebar-project-menu-trigger')].find((item) => item.getAttribute('aria-expanded') === 'false' && document.activeElement === item); for (let index = 0; index < 40; index++) { if (!document.querySelector('.sidebar-project-menu[role="menu"]')) break; await new Promise((resolve) => setTimeout(resolve, 10)); } return { menuClosed: !document.querySelector('.sidebar-project-menu[role="menu"]'), triggerRestored: Boolean(trigger && document.activeElement === trigger), expanded: trigger?.getAttribute('aria-expanded') ?? null }; })()`);
          if (!projectMenuFirstActionFocused || !projectMenuEscapeResult.menuClosed || !projectMenuEscapeResult.triggerRestored || projectMenuEscapeResult.expanded !== "false") throw new Error(`Escape must close the project menu and restore focus to its trigger: ${JSON.stringify({ focusedFirstAction: projectMenuFirstActionFocused, ...projectMenuEscapeResult })}`);
          const codingStack = await cdp.evaluate(`(() => { const page = document.querySelector('.coding-page-active'); return [...(page?.children ?? [])].map((element) => { const rect = element.getBoundingClientRect(); const style = getComputedStyle(element); return { className: element.className?.toString?.() ?? element.tagName, x: Math.round(rect.x), y: Math.round(rect.y), width: Math.round(rect.width), height: Math.round(rect.height), display: style.display, overflowY: style.overflowY, scrollHeight: element.scrollHeight, children: element.classList.contains('coding-health-banner') ? [...element.children].map((child) => { const r = child.getBoundingClientRect(), s = getComputedStyle(child); return { tag: child.tagName, className: child.className?.toString?.() ?? '', x: Math.round(r.x), y: Math.round(r.y), width: Math.round(r.width), height: Math.round(r.height), flex: s.flex, minWidth: s.minWidth, overflowWrap: s.overflowWrap, whiteSpace: s.whiteSpace }; }) : undefined }; }); })()`);
          console.log(`[coding-stack] ${JSON.stringify(codingStack)}`);
          await clickButtonContainingText(cdp, "Activity", ".coding-project-heading-actions");
          const projectActivityReady = await cdp.evaluate(`(async () => { for (let i = 0; i < 60; i++) { if (document.querySelector('dialog [aria-label="Project activity"] h2')?.textContent === 'Recent activity') return true; await new Promise((r) => setTimeout(r, 50)); } return false; })()`);
          if (!projectActivityReady) throw new Error("Coding project did not open its local project activity timeline.");
          await clickInRenderer(cdp, 'dialog [aria-label="Close activity"]');
          const seededProjectName = await cdp.evaluate(`document.querySelector('.coding-project-heading strong')?.textContent?.trim() ?? ''`);
          const seededCodingThreadActive = await cdp.evaluate(`(async () => { for (let i = 0; i < 80; i++) { const panel = document.querySelector('.project-thread-panel .chat-page.is-coding-agent'); const title = panel?.querySelector('.chat-heading-copy > strong')?.textContent?.trim(); if (panel && getComputedStyle(panel.closest('.project-thread-panel')).display !== 'none' && title === 'Review the starter project') return true; await new Promise((r) => setTimeout(r, 50)); } return false; })()`);
          if (!seededCodingThreadActive) throw new Error(`Coding workspace did not restore the seeded project conversation in its main thread panel: ${JSON.stringify(await cdp.evaluate(`(() => ({ project: document.querySelector('.coding-project-heading strong')?.textContent?.trim(), panel: document.querySelector('.project-thread-panel')?.innerText?.slice(0, 260), title: document.querySelector('.project-thread-panel .chat-heading-copy > strong')?.textContent?.trim() ?? '', isCodingAgent: Boolean(document.querySelector('.project-thread-panel .chat-page.is-coding-agent')) }))()`))}`);
          if (exerciseAirLlmBoundary && !airLlmBoundaryVerified && width === 1440 && height === 900 && theme === "dark" && collapsed === "false") {
            await sideChatServerReady;
            const configured = await cdp.evaluateWith(async function (endpoint) {
              const settings = await window.skaiAgent.request("settings.save", { provider: "Local API", endpoint, model: "revision4-sidechat-fixture" });
              return settings.ok ? { ok: true } : { ok: false, error: settings.error?.message ?? "Could not configure the optional-runtime boundary fixture." };
            }, sideChatEndpoint);
            if (!configured.ok) throw new Error(`Could not configure the optional-runtime boundary fixture: ${configured.error}`);
            await cdp.send("Page.reload", { ignoreCache: true });
            const reloaded = await cdp.evaluate(`(async () => { for (let i = 0; i < 120; i++) { if (window.skaiAgent && document.querySelector('.project-thread-panel .chat-page.is-coding-agent')) return true; await new Promise((resolve) => setTimeout(resolve, 100)); } return false; })()`);
            if (!reloaded) throw new Error("Coding did not restore the main thread after loading the optional-runtime boundary fixture.");
            const staleModelBoundary = await cdp.evaluate(`(async () => { const trigger = document.querySelector('.project-thread-panel .model-picker-trigger'); trigger?.click(); for (let i = 0; i < 40; i++) { if (document.querySelector('.project-thread-panel .model-picker-popover')) break; await new Promise((resolve) => setTimeout(resolve, 25)); } const options = [...document.querySelectorAll('.project-thread-panel .model-picker-option')].map((item) => item.textContent?.trim() ?? ''); const unavailable = document.querySelector('.project-thread-panel .model-picker-trigger strong')?.textContent?.trim() ?? ''; return { options, legacyVisible: options.some((item) => item.includes('legacy/airllm-fixture')), unavailable }; })()`);
            if (staleModelBoundary.legacyVisible || staleModelBoundary.unavailable.includes("legacy/airllm-fixture")) throw new Error(`A provider-less legacy Hugging Face model bypassed the optional-runtime boundary: ${JSON.stringify(staleModelBoundary)}`);
            airLlmBoundaryVerified = true;
            console.log(`[coding-airllm-legacy-id-boundary] ${JSON.stringify(staleModelBoundary)}`);
          }
          if (exerciseCodingPanels && !codingPaneMigrationVerified) {
            const paneScopeId = await cdp.evaluateWith(async function (projectId) {
              for (let attempt = 0; attempt < 80; attempt += 1) {
                const grid = document.querySelector('.coding-session-grid');
                const activeProjectId = grid?.getAttribute('data-project-id');
                const workspaceTabId = grid?.getAttribute('data-workspace-tab-id');
                if (activeProjectId && workspaceTabId) return { scopeId: `${activeProjectId}::${workspaceTabId}`, activeProjectId, workspaceTabId, expectedProjectId: projectId };
                await new Promise((resolve) => setTimeout(resolve, 50));
              }
              const grid = document.querySelector('.coding-session-grid');
              return { scopeId: null, activeProjectId: grid?.getAttribute('data-project-id') ?? null, workspaceTabId: grid?.getAttribute('data-workspace-tab-id') ?? null, selectedProjectId: document.querySelector('.coding-project-heading-actions select')?.value ?? null, expectedProjectId: projectId };
            }, codingProjectId);
            if (!paneScopeId?.scopeId) throw new Error(`Could not identify the active project's thread-scoped pane state for legacy migration coverage: ${JSON.stringify(paneScopeId)}`);
            const scopedPaneId = paneScopeId.scopeId;
            const scopedProjectId = paneScopeId.activeProjectId;
            await cdp.evaluateWith(function (scopeId) {
              localStorage.setItem(`skai.coding.panePages.${scopeId}`, JSON.stringify([
                { id: "coding-side-chat", panel: "side-chat" },
                { id: "coding-editor", panel: "editor" },
                { id: "coding-file-README.md", panel: "editor", filePath: "README.md" },
                { id: "coding-file-src-index.ts", panel: "editor", filePath: "src/index.ts" },
                { id: "coding-files-changes", panel: "files-changes" },
              ]));
              localStorage.setItem(`skai.coding.activePanePage.${scopeId}`, "coding-file-src-index.ts");
              localStorage.setItem(`skai.coding.splitOpen.${scopeId}`, "true");
              return true;
            }, scopedPaneId);
            await cdp.evaluate(`window.history.pushState({ ...(window.history.state ?? {}), skaiNavigation: { route: 'chat', index: 0, length: 1 } }, '', '#/chat'); window.dispatchEvent(new PopStateEvent('popstate')); 1`);
            const chatRemounted = await cdp.evaluate(`(async () => { for (let i = 0; i < 40; i++) { if (document.title.endsWith(' · chat')) return true; await new Promise((r) => setTimeout(r, 50)); } return false; })()`);
            if (!chatRemounted) throw new Error("Could not leave Coding to reload the thread-scoped legacy pane state.");
            await cdp.evaluate(`window.history.pushState({ ...(window.history.state ?? {}), skaiNavigation: { route: 'coding', index: 0, length: 1 } }, '', '#/coding'); window.dispatchEvent(new PopStateEvent('popstate')); 1`);
            const codingRemounted = await cdp.evaluateWith(async function (expectedProjectId) { for (let i = 0; i < 80; i++) { const grid = document.querySelector('.coding-session-grid'); if (document.title.endsWith(' · coding') && grid?.getAttribute('data-project-id') === expectedProjectId) return true; await new Promise((r) => setTimeout(r, 50)); } return false; }, scopedProjectId);
            if (!codingRemounted) throw new Error("Coding did not restore the selected project after loading legacy pane state.");
            const migration = await cdp.evaluateWith(async function (scopeId) {
              for (let attempt = 0; attempt < 40; attempt += 1) {
                const pages = JSON.parse(localStorage.getItem(`skai.coding.panePages.${scopeId}`) ?? "[]");
                const activePageId = localStorage.getItem(`skai.coding.activePanePage.${scopeId}`);
                const version = localStorage.getItem(`skai.coding.panePagesVersion.${scopeId}`);
                const editorPages = pages.filter((page) => page.panel === "editor");
                if (version === "9" && editorPages.length === 1 && activePageId === "coding-editor") return { pages, activePageId, version };
                await new Promise((resolve) => setTimeout(resolve, 50));
              }
              const pages = JSON.parse(localStorage.getItem(`skai.coding.panePages.${scopeId}`) ?? "[]");
              return { pages, activePageId: localStorage.getItem(`skai.coding.activePanePage.${scopeId}`), version: localStorage.getItem(`skai.coding.panePagesVersion.${scopeId}`) };
            }, scopedPaneId);
            if (migration.version !== "9" || migration.pages.filter((page) => page.panel === "editor").length !== 1 || migration.activePageId !== "coding-editor" || migration.pages.some((page) => page.panel === "editor" && page.filePath)) throw new Error(`Legacy file-specific Editor pages did not consolidate into one Editor page while preserving the project file tabs: ${JSON.stringify(migration)}`);
            codingPaneMigrationVerified = true;
            console.log(`[coding-pane-migration] ${JSON.stringify({ pages: migration.pages.map((page) => page.panel), activePageId: migration.activePageId, version: migration.version })}`);
          }
          const projectThreadButtons = await cdp.evaluate(`(async () => { const projectName = document.querySelector('.coding-project-heading strong')?.textContent?.trim(); const row = [...document.querySelectorAll('#workspace-sidebar .sidebar-project-group')].find((item) => item.querySelector('.sidebar-project-tree-open')?.textContent?.trim() === projectName); const trigger = row?.querySelector('.sidebar-project-menu-trigger'); trigger?.click(); let sidebar = false; for (let index = 0; index < 20; index++) { const menu = row?.querySelector('.sidebar-project-menu[role="menu"]'); if ([...(menu?.querySelectorAll('[role="menuitem"]') ?? [])].some((item) => item.textContent?.trim() === 'New coding thread')) { sidebar = true; break; } await new Promise((resolve) => setTimeout(resolve, 10)); } document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); return { header: [...document.querySelectorAll('.coding-project-heading-actions button')].some((button) => button.textContent?.trim() === 'New thread'), sidebar }; })()`);
          if (!projectThreadButtons.header || !projectThreadButtons.sidebar) throw new Error(`The active project did not expose project-scoped New thread actions in the header and sidebar: ${JSON.stringify(projectThreadButtons)}`);
          if (exerciseCodingPanels && width === 1440 && height === 900) {
            const activityChoice = await cdp.evaluate(`(async () => { const trigger = document.querySelector('button[aria-label="Project options"]'); trigger?.click(); for (let i = 0; i < 30; i++) { const item = [...document.querySelectorAll('.overflow-menu-panel [role="menuitem"]')].find((entry) => entry.textContent?.trim() === 'Open activity'); if (item) { item.click(); return true; } await new Promise((resolve) => setTimeout(resolve, 25)); } return false; })()`);
            if (!activityChoice) throw new Error('Project options did not expose Open activity.');
            const activityModalReady = await cdp.evaluate(`(async () => { for (let i = 0; i < 40; i++) { if (document.querySelector('.coding-project-activity-modal')) return true; await new Promise((resolve) => setTimeout(resolve, 50)); } return false; })()`);
            if (!activityModalReady) throw new Error('Open activity did not open the project activity dialog.');
            const activityTitle = await cdp.evaluate(`document.querySelector('.coding-project-activity-modal h2')?.textContent?.trim() ?? ''`);
            if (activityTitle !== 'Recent activity') throw new Error(`Project activity dialog had an unexpected title: ${JSON.stringify(activityTitle)}`);
            if (process.env.UI_MATRIX_CAPTURE === "1") {
              fs.mkdirSync(captureDirectory, { recursive: true });
              const screenshot = await cdp.send("Page.captureScreenshot", { format: "png" });
              fs.writeFileSync(path.join(captureDirectory, "coding-project-activity-1440.png"), Buffer.from(screenshot.data, "base64"));
            }
            await clickInRenderer(cdp, 'button[aria-label="Close activity"]');
          }
          if (exerciseProjectTerminal && width === 1440 && height === 900) {
            await clickInRenderer(cdp, 'button[aria-label="Project options"]');
            const preflightChoice = await cdp.evaluate(`(async () => { for (let i = 0; i < 20; i++) { const item = [...document.querySelectorAll('.overflow-menu-item')].find((entry) => entry.textContent?.trim() === 'Run preflight'); if (item) { item.click(); return true; } await new Promise((resolve) => setTimeout(resolve, 25)); } return false; })()`);
            if (!preflightChoice) throw new Error("Project options did not expose Run preflight.");
            const preflightReady = await cdp.evaluate(`(async () => { for (let i = 0; i < 80; i++) { const card = document.querySelector('.project-preflight'); if (card) return card.innerText; await new Promise((resolve) => setTimeout(resolve, 100)); } return null; })()`);
            if (!preflightReady || !preflightReady.includes('package.json') || !preflightReady.includes('run build') || !preflightReady.includes('Suggested checks (not run)') || !preflightReady.includes('Node.js')) throw new Error(`Project preflight did not report the detected manifest, runtime, and unexecuted build check: ${JSON.stringify({ card: preflightReady, alerts: await cdp.evaluate(`([...document.querySelectorAll('[role="alert"],[role="status"]')].map((item) => item.innerText))`) })}`);
            if (fs.existsSync(path.join(seedProject, "preflight-marker.tmp"))) throw new Error("Read-only project preflight ran the fixture's package script.");
            if (process.env.UI_MATRIX_CAPTURE === "1") {
              fs.mkdirSync(captureDirectory, { recursive: true });
              const screenshot = await cdp.send("Page.captureScreenshot", { format: "png" });
              fs.writeFileSync(path.join(captureDirectory, "coding-preflight-1440.png"), Buffer.from(screenshot.data, "base64"));
            }
            await clickInRenderer(cdp, 'button[aria-label="Project options"]');
            const terminalChoice = await cdp.evaluate(`(async () => { for (let i = 0; i < 20; i++) { const item = [...document.querySelectorAll('.overflow-menu-item')].find((entry) => entry.textContent?.trim() === 'Open terminal'); if (item) { item.click(); return true; } await new Promise((resolve) => setTimeout(resolve, 25)); } return false; })()`);
            if (!terminalChoice) throw new Error("Project options did not expose Open terminal.");
            const terminalReady = await cdp.evaluate(`(async () => { for (let i = 0; i < 40; i++) { if (document.querySelector('.coding-terminal-inspector input[aria-label="Terminal command"]') && document.querySelector('.coding-terminal-inspector button')) return true; await new Promise((resolve) => setTimeout(resolve, 50)); } return false; })()`);
            if (!terminalReady) throw new Error("Open terminal did not show a command runner in the project workspace panel.");
            const command = process.platform === "win32" ? "Write-Output terminal-ui-smoke" : "printf terminal-ui-smoke";
            await cdp.evaluateWith(function (value) { const input = document.querySelector('.coding-terminal-inspector input[aria-label="Terminal command"]'); const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; setter.call(input, value); input.dispatchEvent(new Event('input', { bubbles: true })); input.dispatchEvent(new Event('change', { bubbles: true })); }, command);
            await clickButtonText(cdp, "Run command", ".coding-terminal-inspector");
            const terminalResult = await cdp.evaluate(`(async () => { for (let i = 0; i < 100; i++) { const result = document.querySelector('.coding-terminal-inspector .terminal-result'); if (result?.innerText.includes('terminal-ui-smoke')) return result.innerText; await new Promise((resolve) => setTimeout(resolve, 100)); } return null; })()`);
            if (!terminalResult || !terminalResult.includes('exit 0')) throw new Error(`The project terminal did not return a successful bounded command result: ${JSON.stringify(terminalResult)}`);
            const terminalOutputControls = await cdp.evaluate(`(() => [...document.querySelectorAll('.coding-terminal-inspector .terminal-output-actions button')].map((button) => button.textContent?.trim()))()`);
            if (!['Copy', 'Export', 'Clear'].every((label) => terminalOutputControls.includes(label))) throw new Error(`Terminal output is missing copy, bounded export, or clear controls: ${JSON.stringify(terminalOutputControls)}`);
            await clickButtonText(cdp, 'Clear', '.coding-terminal-inspector .terminal-output-actions');
            const terminalCleared = await cdp.evaluate(`Boolean(document.querySelector('.coding-terminal-inspector .terminal-output-actions') && !document.querySelector('.coding-terminal-inspector .terminal-output-block pre'))`);
            if (!terminalCleared) throw new Error('Clear did not hide the displayed terminal output.');
            await clickButtonText(cdp, 'Show', '.coding-terminal-inspector .terminal-output-actions');
            const terminalRestored = await cdp.evaluate(`document.querySelector('.coding-terminal-inspector .terminal-output-block pre')?.innerText.includes('terminal-ui-smoke')`);
            if (!terminalRestored) throw new Error('Show did not restore the buffered terminal output after Clear.');
            if (process.env.UI_MATRIX_CAPTURE === "1") {
              fs.mkdirSync(captureDirectory, { recursive: true });
              const screenshot = await cdp.send("Page.captureScreenshot", { format: "png" });
              fs.writeFileSync(path.join(captureDirectory, "coding-terminal-1440.png"), Buffer.from(screenshot.data, "base64"));
            }
            console.log(`[coding-project-terminal] ${JSON.stringify({ preflight: "read-only", commandAccepted: Boolean(command), resultExitZero: terminalResult.includes("exit 0"), resultLength: terminalResult.length })}`);
            await clickInRenderer(cdp, 'button[aria-label="Close project panel"]');
            await cdp.evaluate(`document.querySelector('.project-preflight button')?.click(); 1`);
            await cdp.evaluate(`(() => { for (const selector of ['.app-main', '.app-content-coding']) { const element = document.querySelector(selector); if (element) element.scrollTop = 0; } window.scrollTo(0, 0); return 1; })()`);
          }
          if (route === "coding" && exerciseCodingPanels && width === 1024 && height === 768) {
            const compactGridState = await cdp.evaluate(`document.querySelector('.coding-session-grid')?.classList.contains('is-split-open') ?? false`);
            if (!compactGridState) {
              await clickInRenderer(cdp, '.coding-split-launcher button[aria-label="Add to split"]');
              const editorChoice = await cdp.evaluate(`(async () => { for (let i = 0; i < 30; i++) { const item = [...document.querySelectorAll('.overflow-menu-panel [role="menuitem"]')].find((entry) => entry.textContent?.trim() === 'Editor'); if (item) { item.click(); return true; } await new Promise((resolve) => setTimeout(resolve, 25)); } return false; })()`);
              if (!editorChoice) throw new Error('The real Chat → project path did not offer Editor as a Coding split pane.');
            }
            const compactCodingComposer = await cdp.evaluate(`(async () => { for (let i = 0; i < 40; i++) { const grid = document.querySelector('.coding-session-grid.is-chat.is-split-open'); const thread = grid?.querySelector(':scope > .project-thread-panel:not([hidden])'); const files = grid?.querySelector(':scope > .coding-project-browser'); const card = thread?.querySelector('.composer-card'); const bounds = card?.getBoundingClientRect(); const threadBounds = thread?.getBoundingClientRect(); const filesBounds = files?.getBoundingClientRect(); const controls = ['.composer-add-button', '.composer-access-button', '.composer-mode-chip', '.model-picker-trigger', '.composer-send-button'].map((selector) => { const element = card?.querySelector(selector); const rect = element?.getBoundingClientRect(); return { selector, visible: Boolean(element && rect && rect.width > 0 && getComputedStyle(element).display !== 'none'), clipped: Boolean(rect && bounds && (rect.left < bounds.left - 1 || rect.right > bounds.right + 1 || rect.top < bounds.top - 1 || rect.bottom > bounds.bottom + 1)), outsideThread: Boolean(rect && threadBounds && (rect.top < threadBounds.top - 1 || rect.bottom > threadBounds.bottom + 1)) }; }); if (grid && thread && files && card) return { splitOpen: true, gridHeight: grid.getBoundingClientRect().height, threadHeight: threadBounds.height, threadBottom: threadBounds.bottom, filesHeight: filesBounds.height, filesBottom: filesBounds.bottom, threadWidth: threadBounds.width, editorWidth: filesBounds.width, composerWidth: bounds.width, composerScrollWidth: card.scrollWidth, composerClientWidth: card.clientWidth, composerTop: bounds.top, composerBottom: bounds.bottom, controls, textareaVisible: Boolean(card.querySelector('textarea')?.getBoundingClientRect().width), pageOverflow: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1, panel: [...document.querySelectorAll('#coding-secondary-tab-group .workspace-tab-select')].find((item) => item.textContent?.trim() === 'Editor')?.textContent?.trim() ?? null }; await new Promise((resolve) => setTimeout(resolve, 50)); } return null; })()`);
            const requiredCompactControls = ['.composer-add-button', '.composer-access-button', '.composer-mode-chip', '.model-picker-trigger', '.composer-send-button'];
            if (!compactCodingComposer || !compactCodingComposer.splitOpen || compactCodingComposer.panel !== 'Editor' || compactCodingComposer.threadWidth < 260 || compactCodingComposer.editorWidth < 260 || compactCodingComposer.composerScrollWidth > compactCodingComposer.composerClientWidth + 1 || !compactCodingComposer.textareaVisible || compactCodingComposer.composerBottom > height + 2 || compactCodingComposer.pageOverflow || compactCodingComposer.controls.some((item) => !item.visible || item.clipped) || requiredCompactControls.some((selector) => !compactCodingComposer.controls.some((item) => item.selector === selector && item.visible))) throw new Error(`The real 1024×768 Chat → project Editor split must keep its Coding composer controls visible and unclipped: ${JSON.stringify(compactCodingComposer)}`);
            if (process.env.UI_MATRIX_CAPTURE === "1") {
              fs.mkdirSync(captureDirectory, { recursive: true });
              const screenshot = await cdp.send("Page.captureScreenshot", { format: "png" });
              fs.writeFileSync(path.join(captureDirectory, "coding-chat-editor-split-1024x768.png"), Buffer.from(screenshot.data, "base64"));
            }
            console.log(`[coding-chat-editor-split-1024] ${JSON.stringify(compactCodingComposer)}`);
            await clickButtonText(cdp, "Files & Changes", "#coding-secondary-tab-group");
            const compactFilesReachable = await cdp.evaluate(`(() => { const panel = document.querySelector('#coding-secondary-tab-group'); const tab = [...(panel?.querySelectorAll('.workspace-tab-select') ?? [])].find((item) => item.textContent?.trim().startsWith('Files & Changes')); const rect = tab?.getBoundingClientRect(); const bodyWidth = document.documentElement.scrollWidth; return { reachable: Boolean(tab && rect && rect.width > 0 && rect.left >= 0 && rect.right <= innerWidth && bodyWidth <= innerWidth), label: tab?.textContent?.trim() ?? '', rect: rect && { left: rect.left, right: rect.right, width: rect.width }, viewport: innerWidth, pageWidth: bodyWidth, panel: document.querySelector('.coding-project-browser.is-files-changes-panel')?.className ?? '' }; })()`);
            if (!compactFilesReachable.reachable || !compactFilesReachable.panel.includes('is-files-changes-panel')) throw new Error(`Files & Changes must remain reachable at 1024×768 without page-wide horizontal scrolling: ${JSON.stringify(compactFilesReachable)}`);
            if (process.env.UI_MATRIX_CAPTURE === "1") {
              fs.mkdirSync(captureDirectory, { recursive: true });
              const screenshot = await cdp.send("Page.captureScreenshot", { format: "png" });
              fs.writeFileSync(path.join(captureDirectory, "coding-files-changes-1024.png"), Buffer.from(screenshot.data, "base64"));
            }
            console.log(`[coding-files-reachable-1024] ${JSON.stringify(compactFilesReachable)}`);
          }
          if (exerciseCodingPanels && ((width === 1440 && height === 900) || (width === 390 && height === 844))) {
            const compactCodingPanels = width < 640;
            const singlePane = await cdp.evaluate(`(() => { const grid = document.querySelector('.coding-session-grid.is-chat'); const main = document.querySelector('.project-thread-panel'); const side = document.querySelector('.coding-project-browser'); const addSplit = document.querySelector('.coding-split-launcher button[aria-label="Add to split"]'); return { splitOpen: grid?.classList.contains('is-split-open') ?? true, columns: grid && getComputedStyle(grid).gridTemplateColumns, mainWidth: main?.getBoundingClientRect().width ?? 0, mainX: main?.getBoundingClientRect().left ?? 0, sideX: side?.getBoundingClientRect().left ?? 0, sideDisplay: side && getComputedStyle(side).display, sideTabs: document.querySelectorAll('.coding-secondary-tab-group .workspace-tab').length, resizer: Boolean(grid?.querySelector('.coding-split-resizer')), addSplit: Boolean(addSplit), launcherWidth: addSplit?.getBoundingClientRect().width ?? 0, launcherLabel: addSplit?.getAttribute('aria-label') ?? '', launcherText: addSplit?.textContent?.trim() ?? '' }; })()`);
            if (singlePane.splitOpen) {
              if (singlePane.mainWidth < 250 || singlePane.sideDisplay !== "flex" || singlePane.sideTabs < 1 || !singlePane.resizer || (width > 900 && singlePane.mainX >= singlePane.sideX)) throw new Error(`The existing Coding split should keep the main conversation and a resizable work pane visible: ${JSON.stringify(singlePane)}`);
            } else if (!singlePane.addSplit || singlePane.launcherLabel !== "Add to split" || singlePane.launcherWidth < (compactCodingPanels ? 60 : 90) || singlePane.sideDisplay !== "none" || singlePane.mainWidth < (compactCodingPanels ? 250 : 800)) {
              throw new Error(`A single-pane Coding Agent project should retain its optional split control: ${JSON.stringify(singlePane)}`);
            }
            await cdp.evaluate(`window.dispatchEvent(new KeyboardEvent('keydown', { key: 't', ctrlKey: true, bubbles: true })); true`);
            const shortcutSideChatReady = await cdp.evaluate(`(async () => { for (let i = 0; i < 40; i++) { if (document.querySelector('.coding-pane-tab-strip.is-split-open') && document.querySelector('.coding-side-chat')) return true; await new Promise((r) => setTimeout(r, 50)); } return false; })()`);
            if (!shortcutSideChatReady) throw new Error("Ctrl+T did not open the project-scoped Side chat split.");
            await cdp.evaluate(`(() => { const trigger = document.querySelector('.coding-pane-tab-strip button[aria-label="Workspace options"]'); if (!trigger) return false; trigger.click(); return true; })()`);
            const shortcutCloseSplitChoice = await cdp.evaluate(`(async () => { for (let i = 0; i < 20; i++) { const choice = [...document.querySelectorAll('.overflow-menu-panel [role="menuitem"]')].find((item) => item.textContent?.trim() === 'Close split view'); if (choice) { choice.click(); return true; } await new Promise((r) => setTimeout(r, 25)); } return false; })()`);
            if (!shortcutCloseSplitChoice) throw new Error("The split page menu did not expose Close split view after the Ctrl+T workflow.");
            const shortcutSplitClosed = await cdp.evaluate(`(async () => { for (let i = 0; i < 40; i++) { if (document.querySelector('.coding-split-launcher button[aria-label="Add to split"]')) return true; await new Promise((r) => setTimeout(r, 50)); } return false; })()`);
            if (!shortcutSplitClosed) throw new Error("Closing the Ctrl+T Side chat split did not restore the single-pane coding workspace.");
            const splitLauncher = await cdp.evaluate(`document.querySelector('.coding-split-launcher button[aria-label="Add to split"]')?.click(); true`);
            const sideChatChoice = await cdp.evaluate(`(async () => { for (let i = 0; i < 20; i++) { const choice = [...document.querySelectorAll('.overflow-menu-panel [role="menuitem"]')].find((item) => item.textContent.trim() === 'Side chat'); if (choice) { choice.click(); return true; } await new Promise((r) => setTimeout(r, 25)); } return false; })()`);
            if (!splitLauncher || !sideChatChoice) throw new Error("Could not add Side chat from the optional split control.");
            const splitReady = await cdp.evaluate(`(async () => { for (let i = 0; i < 40; i++) { if (document.querySelector('.coding-pane-tab-strip.is-split-open .workspace-tab-select')) return true; await new Promise((r) => setTimeout(r, 50)); } return false; })()`);
            if (!splitReady) throw new Error("Adding Side chat did not open the second pane.");
            const chooseLayout = async (label) => {
              const opened = await cdp.evaluate(`(() => { const buttons = [...document.querySelectorAll('.coding-pane-tab-strip button[aria-label="Workspace options"]')]; const trigger = buttons.at(-1); if (!trigger) return false; trigger.click(); return true; })()`);
              const selected = await cdp.evaluateWith(async function (expected) { for (let i = 0; i < 30; i++) { const choice = [...document.querySelectorAll('.overflow-menu-panel [role="menuitem"]')].find((item) => item.textContent?.trim() === expected); if (choice) { choice.click(); return true; } await new Promise((r) => setTimeout(r, 25)); } return false; }, label);
              if (!opened || !selected) throw new Error(`Could not apply the ${label} workspace preset.`);
              await new Promise((resolve) => setTimeout(resolve, 120));
            };
            await chooseLayout("Chat + files");
            const filesPreset = await cdp.evaluate(`(() => ({ split: document.querySelector('.coding-session-grid')?.classList.contains('is-split-open'), tabs: [...document.querySelectorAll('.coding-secondary-tab-group .workspace-tab-select')].map((item) => item.textContent?.trim()) }))()`);
            if (!filesPreset.split || !filesPreset.tabs.some((label) => label === 'Side chat') || !filesPreset.tabs.some((label) => label.startsWith('Files & Changes'))) throw new Error(`Chat + files preset did not restore the expected pages: ${JSON.stringify(filesPreset)}`);
            await chooseLayout("Chat + terminal");
            const terminalPreset = await cdp.evaluate(`(() => ({ split: document.querySelector('.coding-session-grid')?.classList.contains('is-split-open'), sideChat: [...document.querySelectorAll('.coding-secondary-tab-group .workspace-tab-select')].some((item) => item.textContent?.trim() === 'Side chat'), terminalTab: [...document.querySelectorAll('.coding-secondary-tab-group .workspace-tab-select')].some((item) => item.textContent?.trim() === 'Terminal'), terminalPanel: Boolean(document.querySelector('.coding-project-browser.is-terminal-panel .coding-terminal-inspector[aria-label="Project terminal"]')) }))()`);
            if (!terminalPreset.split || !terminalPreset.sideChat || !terminalPreset.terminalTab || !terminalPreset.terminalPanel) throw new Error(`Chat + terminal preset did not open a bounded terminal pane: ${JSON.stringify(terminalPreset)}`);
            await chooseLayout("Review changes");
            const reviewPreset = await cdp.evaluate(`(() => ({ split: document.querySelector('.coding-session-grid')?.classList.contains('is-split-open'), changes: [...document.querySelectorAll('.coding-secondary-tab-group .workspace-tab-select')].some((item) => item.textContent?.trim().startsWith('Files & Changes')) }))()`);
            if (!reviewPreset.split || !reviewPreset.changes) throw new Error(`Review changes preset did not expose the Changes page: ${JSON.stringify(reviewPreset)}`);
            const splitterStart = await cdp.evaluate(`(() => { const splitter = document.querySelector('.coding-split-resizer'); if (!splitter) return null; const start = Number(splitter.getAttribute('aria-valuenow')); splitter.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true })); return { start, projectId: document.querySelector('.coding-project-heading')?.getAttribute('data-project-id') ?? '' }; })()`);
            const splitterAdjusted = splitterStart && await cdp.evaluateWith(async function (start, projectId) { for (let i = 0; i < 40; i++) { const splitter = document.querySelector('.coding-split-resizer'); const value = Number(splitter?.getAttribute('aria-valuenow')); const saved = Number(localStorage.getItem('skai.coding.threadPanePercent.' + projectId)); if (value !== start && saved === value) { splitter.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true })); return { adjusted: true, value, saved }; } await new Promise((r) => setTimeout(r, 25)); } return { adjusted: false, value: Number(document.querySelector('.coding-split-resizer')?.getAttribute('aria-valuenow')) }; }, splitterStart.start, splitterStart.projectId);
            if (!splitterAdjusted?.adjusted) throw new Error(`The split divider did not resize and persist its per-project width: ${JSON.stringify({ splitterStart, splitterAdjusted })}`);
            const panelTabs = await cdp.evaluate(`([...document.querySelectorAll('.coding-secondary-tab-group .workspace-tab-select')].map((button) => button.textContent?.trim()))`);
            if (!['Editor', 'Files & Changes', 'Side chat'].every((tab) => panelTabs.filter((label) => label.startsWith(tab)).length === 1) || panelTabs.some((label) => label === 'Files' || label === 'Changes')) throw new Error(`The split should expose one Editor, one Side chat, and one unified Files & Changes page, without file-by-file duplicates: ${JSON.stringify(panelTabs)}`);
            const pageGroups = await cdp.evaluate(`(() => { const shell = document.querySelector('.app-shell'); const main = document.querySelector('.workspace-tabs-hotkeys > .workspace-tab-strip')?.getBoundingClientRect(); const side = document.querySelector('#coding-secondary-tab-group')?.getBoundingClientRect(); const sideStrip = document.querySelector('#coding-secondary-tab-group .coding-pane-tab-strip')?.getBoundingClientRect(); const rect = (value) => value && ({ x: value.x, y: value.y, width: value.width, height: value.height, right: value.right }); return { shellClass: shell?.className, display: shell && getComputedStyle(shell).display, main: rect(main), side: rect(side), sideStrip: rect(sideStrip), sideTabs: document.querySelectorAll('#coding-secondary-tab-group .workspace-tab').length }; })()`);
            const pageGroupMinimum = compactCodingPanels ? 95 : 250;
            const pageGroupsReady = pageGroups.main && pageGroups.side && pageGroups.sideStrip && pageGroups.main.width > pageGroupMinimum && pageGroups.side.width > pageGroupMinimum && pageGroups.sideStrip.width > pageGroupMinimum && pageGroups.sideTabs >= 3;
            if (!pageGroupsReady) throw new Error(`The main thread and right workspace pages are not managed as two independent tab groups: ${JSON.stringify(pageGroups)}`);
            const tabActions = await cdp.evaluate(`(() => {
              const tabs = [...document.querySelectorAll('.workspace-tabs-hotkeys > .workspace-tab-strip .workspace-tab')];
              const projectName = document.querySelector('.coding-project-heading strong')?.textContent?.trim();
              const threadTitle = document.querySelector('.project-thread-panel .chat-heading-copy > strong')?.textContent?.trim();
              const label = (tab) => tab.querySelector('.workspace-tab-select > span')?.textContent?.trim() ?? '';
              const active = label(document.querySelector('.workspace-tabs-hotkeys > .workspace-tab-strip .workspace-tab.is-active'));
              const labels = tabs.map(label);
              return { ok: Boolean(projectName && threadTitle && tabs.length === 1 && active === threadTitle && labels[0] === threadTitle), projectName, threadTitle, active, labels };
            })()`);
            if (!tabActions.ok) throw new Error(`The Coding taskbar should contain only the active project's thread tab: ${JSON.stringify(tabActions)}`);
          if (width === 1440 && height === 900) {
            const projectTabFit = await cdp.evaluate(`(() => { const strip = document.querySelector('.workspace-tabs-hotkeys > .workspace-tab-strip'); const tab = strip?.querySelector('.workspace-tab.is-active'); const label = tab?.querySelector('.workspace-tab-select'); const rect = label?.getBoundingClientRect(); const side = document.querySelector('#coding-secondary-tab-group'); const sideRect = side?.getBoundingClientRect(); const sideTabs = [...(side?.querySelectorAll('.workspace-tab-select') ?? [])].map((item) => { const text = item.querySelector('span'); const r = item.getBoundingClientRect(); return { label: item.textContent?.trim() ?? '', visible: r.left >= (sideRect?.left ?? 0) && r.right <= (sideRect?.right ?? 0), clipped: Boolean(text && text.scrollWidth > text.clientWidth + 1), rect: { left: r.left, right: r.right, width: r.width }, text: text && { width: text.clientWidth, scrollWidth: text.scrollWidth } }; }); const visible = Boolean(rect && rect.left >= 0 && rect.right <= innerWidth); const hotkeys = document.querySelector('.workspace-tabs-hotkeys'); return { visible, label: label?.textContent?.trim() ?? '', rect: rect && { left: rect.left, right: rect.right, width: rect.width }, hotkeys: { columns: getComputedStyle(hotkeys).gridTemplateColumns, width: hotkeys.getBoundingClientRect().width }, sideRect: sideRect && { left: sideRect.left, right: sideRect.right, width: sideRect.width }, sideTabs, viewport: innerWidth, pageWidth: document.documentElement.scrollWidth }; })()`);
            if (!projectTabFit.visible || projectTabFit.sideTabs.some((item) => !item.visible || item.clipped) || projectTabFit.pageWidth > projectTabFit.viewport) throw new Error(`Coding project tabs must remain fully visible and untruncated with the sidebar expanded: ${JSON.stringify(projectTabFit)}`);
          }
            const assertMainChat = async (mode) => {
              const state = await cdp.evaluate(`(() => ({ visible: Boolean(document.querySelector('.project-thread-panel:not([hidden]) .chat-page.is-coding-agent')), thread: document.querySelector('.project-thread-panel:not([hidden])')?.innerText?.slice(0, 180) ?? '' }))()`);
              if (!state.visible) throw new Error(`Main coding chat was hidden after switching to ${mode}: ${JSON.stringify(state)}`);
            };
            const capturePanel = async (name) => {
              if (process.env.UI_MATRIX_CAPTURE !== "1") return;
              fs.mkdirSync(captureDirectory, { recursive: true });
              const screenshot = await cdp.send("Page.captureScreenshot", { format: "png" });
              fs.writeFileSync(path.join(captureDirectory, `coding-panel-${name}-${width}.png`), Buffer.from(screenshot.data, "base64"));
            };
            const selectPanel = async (label) => {
              const selected = await cdp.evaluateWith(function (expected) { const button = [...document.querySelectorAll('.coding-secondary-tab-group .workspace-tab-select')].find((item) => item.textContent?.trim().startsWith(expected)); if (!button) return false; button.click(); return true; }, label);
              if (!selected) throw new Error(`Could not find the ${label} workspace page.`);
              const active = await cdp.evaluateWith(async function (expected) { for (let i = 0; i < 40; i++) { const tab = [...document.querySelectorAll('.coding-secondary-tab-group .workspace-tab')].find((item) => item.querySelector('.workspace-tab-select')?.textContent?.trim().startsWith(expected)); if (tab?.classList.contains('is-active')) return true; await new Promise((r) => setTimeout(r, 50)); } return false; }, label);
              if (!active) throw new Error(`${label} panel did not become active: ${JSON.stringify(await cdp.evaluate(`(() => [...document.querySelectorAll('.coding-secondary-tab-group .workspace-tab')].map((tab) => ({ label: tab.querySelector('.workspace-tab-select')?.textContent?.trim(), active: tab.classList.contains('is-active') })))()`))}`);
              await assertMainChat(label);
            };
            const addPanel = async (label) => {
              const opened = await cdp.evaluate(`(() => { const trigger = document.querySelector('.coding-pane-tab-strip button[aria-label="Add to split"]'); if (!trigger) return false; trigger.click(); return true; })()`);
              const selected = await cdp.evaluateWith(async function (expected) { for (let i = 0; i < 30; i++) { const choice = [...document.querySelectorAll('.overflow-menu-panel [role="menuitem"]')].find((item) => item.textContent?.trim() === expected); if (choice) { choice.click(); return true; } await new Promise((r) => setTimeout(r, 25)); } return false; }, label);
              if (!opened || !selected) throw new Error(`Could not add the ${label} workspace page.`);
              await selectPanel(label);
            };
            await selectPanel("Editor");
            if (width >= 900) {
              const firstViewport = await cdp.evaluate(`(() => {
                const grid = document.querySelector('.coding-session-grid.is-chat');
                const thread = grid?.querySelector(':scope > .project-thread-panel:not([hidden])');
                const files = grid?.querySelector(':scope > .coding-project-browser');
                const composer = thread?.querySelector('.composer-card');
                const rect = (element) => { const value = element?.getBoundingClientRect(); return value ? { x: value.x, y: value.y, width: value.width, height: value.height, right: value.right, bottom: value.bottom } : null; };
                return {
                  splitOpen: Boolean(grid?.classList.contains('is-split-open')),
                  grid: rect(grid),
                  thread: rect(thread),
                  files: rect(files),
                  composerBounds: rect(composer),
                  threadContainerType: thread ? getComputedStyle(thread).containerType : null,
                  composerActionsDisplay: getComputedStyle(thread?.querySelector('.composer-actions')).display,
                  composerControlOverlaps: (() => {
                    const groups = [...(thread?.querySelectorAll('.composer-action-left, .composer-action-right') ?? [])];
                    const overlaps = [];
                    for (const group of groups) {
                      const items = [...group.children].filter((item) => getComputedStyle(item).display !== 'none');
                      for (let i = 0; i < items.length; i++) for (let j = i + 1; j < items.length; j++) {
                        const a = items[i].getBoundingClientRect(), b = items[j].getBoundingClientRect();
                        if (a.width && a.height && b.width && b.height && a.left < b.right - 2 && a.right > b.left + 2 && a.top < b.bottom - 2 && a.bottom > b.top + 2) overlaps.push([items[i].className, items[j].className]);
                      }
                    }
                    return overlaps;
                  })(),
                  editorContainer: (() => { const element = files; const style = element && getComputedStyle(element); const bounds = element?.getBoundingClientRect(); return { type: style?.containerType ?? null, name: style?.containerName ?? null, width: bounds?.width ?? null }; })(),
                  editorTreeDisplay: getComputedStyle(files?.querySelector('.project-file-explorer')).display,
                  editorHeadingOverflows: (() => { const heading = files?.querySelector('.file-editor-heading'); if (!heading) return false; const box = heading.getBoundingClientRect(); return [...heading.querySelectorAll('button')].some((button) => { const rect = button.getBoundingClientRect(); return rect.width > 0 && (rect.left < box.left - 2 || rect.right > box.right + 2); }); })(),
                  viewportHeight: innerHeight,
                  composer: Boolean(composer),
                  documentOverflow: document.documentElement.scrollWidth > document.documentElement.clientWidth + 2,
                };
              })()`);
              const aligned = firstViewport.splitOpen && firstViewport.thread && firstViewport.files && firstViewport.composer
                && firstViewport.thread.width >= 280 && firstViewport.files.width >= 280
                && Math.abs(firstViewport.thread.y - firstViewport.files.y) < 3
                && firstViewport.thread.bottom <= (firstViewport.grid?.bottom ?? Infinity) + 2
                && firstViewport.files.bottom <= (firstViewport.grid?.bottom ?? Infinity) + 2
                && firstViewport.grid?.y >= 0
                && firstViewport.grid?.bottom <= firstViewport.viewportHeight + 2
                && firstViewport.composerBounds?.bottom <= firstViewport.viewportHeight + 2
                && !firstViewport.documentOverflow;
              if (!aligned) throw new Error(`Coding split did not keep the chat composer and workbench aligned in the first viewport: ${JSON.stringify(firstViewport)}`);
              if (firstViewport.thread.width <= 700 && (firstViewport.composerActionsDisplay !== 'grid' || firstViewport.composerControlOverlaps.length || firstViewport.editorHeadingOverflows)) throw new Error(`Narrow coding panes must stack composer controls and keep editor actions inside their card: ${JSON.stringify(firstViewport)}`);
              if (firstViewport.editorContainer.width <= 620 && firstViewport.editorTreeDisplay !== 'none') throw new Error(`A compact Editor pane should leave file browsing to the unified Files & Changes page: ${JSON.stringify(firstViewport)}`);
              console.log(`[coding-first-viewport] ${JSON.stringify(firstViewport)}`);
              if (width === 1440 && height === 900) {
                const tabFit = await cdp.evaluate(`(() => { const group = document.querySelector('#coding-secondary-tab-group'); const tabs = [...(group?.querySelectorAll('.workspace-tab-select') ?? [])]; const rect = group?.getBoundingClientRect(); const labels = tabs.map((tab) => { const label = tab.querySelector('span'); const bounds = tab.getBoundingClientRect(); return { text: label?.textContent?.trim() ?? '', visibleWidth: label?.clientWidth ?? 0, textWidth: label?.scrollWidth ?? 0, clipped: Boolean(label && label.scrollWidth > label.clientWidth + 1), inside: bounds.left >= 0 && bounds.right <= innerWidth }; }); const bar = group?.closest('.workspace-tabs-hotkeys'); const barRect = bar?.getBoundingClientRect(); const barStyle = bar && getComputedStyle(bar); return { labels, group: rect && { left: rect.left, right: rect.right, width: rect.width }, tabBar: barRect && { left: barRect.left, right: barRect.right, width: barRect.width, columns: barStyle?.gridTemplateColumns, paneSize: barStyle?.getPropertyValue('--coding-thread-pane-size') }, viewport: innerWidth }; })()`);
                console.log(`[coding-project-tabs-1440] ${JSON.stringify(tabFit)}`);
                if (!['Editor', 'Side chat', 'Files & Changes'].every((label) => tabFit.labels.some((tab) => tab.text.startsWith(label))) || tabFit.labels.some((tab) => tab.clipped || !tab.inside)) throw new Error(`Project pane tabs must show their full labels without clipping in the expanded 1440×900 layout: ${JSON.stringify(tabFit)}`);
                if (process.env.UI_MATRIX_CAPTURE === '1') {
                  fs.mkdirSync(captureDirectory, { recursive: true });
                  const screenshot = await cdp.send('Page.captureScreenshot', { format: 'png' });
                  fs.writeFileSync(path.join(captureDirectory, 'coding-project-tabs-1440.png'), Buffer.from(screenshot.data, 'base64'));
                }
              }
            }
            if (exerciseFocusLayout && width === 1440 && height === 900) {
              await addPanel("Scratchpad");
              const scratchpadReady = await cdp.evaluate(`Boolean(document.querySelector('.coding-project-browser.is-scratchpad-panel #coding-project-scratchpad textarea'))`);
              if (!scratchpadReady) throw new Error("Scratchpad did not open as its own workspace page.");
              console.log("[coding-focus-layout] scratchpad page ready");
              await addPanel("Preview");
              const previewReady = await cdp.evaluate(`Boolean(document.querySelector('.coding-project-browser.is-preview-panel #coding-local-preview .skai-browser-preview'))`);
              if (!previewReady) throw new Error("Local Preview did not open as its own workspace page.");
              console.log("[coding-focus-layout] preview page ready");
              await selectPanel("Editor");
              const focusToggle = await cdp.evaluateWith(function () { const root = document.querySelector('.coding-project-browser.is-editor-panel'); const button = [...(root?.querySelectorAll('button') ?? [])].find((item) => item.textContent?.trim() === 'Focus layout'); if (!button) return false; button.click(); return true; });
              const focusedState = await cdp.evaluate(`(() => { const composer = document.querySelector('.project-thread-panel .composer-card')?.getBoundingClientRect(); const emptyEditor = document.querySelector('.coding-editor-empty-state')?.getBoundingClientRect(); const editor = document.querySelector('.coding-project-browser.is-editor-panel'); return { active: document.querySelector('.coding-session-grid')?.classList.contains('is-focus-layout'), metadata: getComputedStyle(document.querySelector('.coding-project-context')).display, projectHeading: getComputedStyle(document.querySelector('.coding-project-heading')).display, projectOverview: getComputedStyle(document.querySelector('.coding-project-overview')).display, contextStrip: getComputedStyle(document.querySelector('.coding-context-strip')).display, harnessCatalog: getComputedStyle(document.querySelector('.coding-harness-adapters')).display, tree: getComputedStyle(editor?.querySelector('.project-file-explorer')).display, editorWidth: editor?.getBoundingClientRect().width ?? 0, activePanel: document.querySelector('.coding-project-browser')?.className, emptyEditorHeight: emptyEditor?.height ?? null, composerTop: composer?.top ?? null, composerBottom: composer?.bottom ?? null, viewportHeight: innerHeight, composerReachable: Boolean(composer && composer.top >= 0 && composer.bottom <= innerHeight) }; })()`);
              if (!focusToggle || !focusedState.active || focusedState.metadata !== 'none' || focusedState.projectHeading !== 'none' || focusedState.projectOverview !== 'none' || focusedState.contextStrip !== 'none' || focusedState.harnessCatalog !== 'none' || focusedState.tree !== 'none' || !focusedState.activePanel?.includes('is-editor-panel') || !focusedState.composerReachable || focusedState.emptyEditorHeight > 220) throw new Error(`Focus layout did not hide secondary UI, compact the empty editor, and keep the active composer in the viewport: ${JSON.stringify(focusedState)}`);
              if (process.env.UI_MATRIX_CAPTURE === "1") {
                fs.mkdirSync(captureDirectory, { recursive: true });
                const screenshot = await cdp.send("Page.captureScreenshot", { format: "png" });
                fs.writeFileSync(path.join(captureDirectory, "coding-focus-layout-1440.png"), Buffer.from(screenshot.data, "base64"));
              }
              await clickButtonText(cdp, "Exit focus", ".coding-project-browser.is-editor-panel");
              const restoredState = await cdp.evaluate(`(() => { const editor = document.querySelector('.coding-project-browser.is-editor-panel'); const tree = editor?.querySelector('.project-file-explorer'); const width = editor?.getBoundingClientRect().width ?? 0; const display = tree ? getComputedStyle(tree).display : null; return { active: document.querySelector('.coding-session-grid')?.classList.contains('is-focus-layout'), metadata: getComputedStyle(document.querySelector('.coding-project-context')).display, tree: display, editorWidth: width, treeSuppressionMismatch: tree && (width <= 620 ? display !== 'none' : display === 'none'), scratchpadTab: [...document.querySelectorAll('.coding-secondary-tab-group .workspace-tab-select')].some((button) => button.textContent?.trim() === 'Scratchpad'), previewTab: [...document.querySelectorAll('.coding-secondary-tab-group .workspace-tab-select')].some((button) => button.textContent?.trim() === 'Preview') }; })()`);
              if (restoredState.active || restoredState.metadata === 'none' || restoredState.treeSuppressionMismatch || !restoredState.scratchpadTab || !restoredState.previewTab) throw new Error(`Exiting focus layout did not restore the workspace pages: ${JSON.stringify(restoredState)}`);
              console.log(`[coding-focus-layout] ${JSON.stringify({ focusedState, restoredState })}`);
            }
            if (exerciseFocusLayout) continue;
            const editorExplorerReady = await cdp.evaluate(`(() => { const editor = document.querySelector('.coding-project-browser.is-editor-panel'); const tree = editor?.querySelector('.project-file-explorer'); const width = editor?.getBoundingClientRect().width ?? 0; return { exists: Boolean(tree && editor?.querySelector('.coding-explorer-project-files')), width, display: tree ? getComputedStyle(tree).display : null }; })()`);
            if (!editorExplorerReady.exists || (editorExplorerReady.width <= 620 ? editorExplorerReady.display !== 'none' : editorExplorerReady.display === 'none')) throw new Error(`Editor file navigation did not match its compact pane width: ${JSON.stringify(editorExplorerReady)}`);
            await capturePanel("editor-with-files");
            await selectPanel("Side chat");
            const sideChatReady = await cdp.evaluate(`Boolean(document.querySelector('.coding-side-chat textarea'))`);
            if (!sideChatReady) throw new Error("Side chat did not open its project-scoped subagent composer.");
            await cdp.evaluate(`(() => { const field = document.querySelector('.coding-side-chat textarea'); const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set; setter.call(field, 'Review the project architecture'); field.dispatchEvent(new Event('input', { bubbles: true })); field.dispatchEvent(new Event('change', { bubbles: true })); return field.value; })()`);
            const sideDraftWorks = await cdp.evaluate(`document.querySelector('.coding-side-chat textarea')?.value === 'Review the project architecture' && !document.querySelector('.coding-side-chat button[type="submit"]')?.disabled`);
            if (!sideDraftWorks) throw new Error("Side chat did not accept a focused subagent instruction.");
            await capturePanel("side-chat");
            if (exerciseSideChat && width === 1440 && height === 900) {
              console.log("[coding-side-chat] exercising isolated model-backed subagent split");
              await sideChatServerReady;
              const sideChatConfigured = await cdp.evaluateWith(async function (endpoint) {
                const request = (method, params) => window.skaiAgent.request(method, params);
                const settings = await request("settings.save", { provider: "Local API", endpoint, model: "revision4-sidechat-fixture" });
                if (!settings.ok) return { error: settings.error?.message ?? "Could not configure isolated Side chat fixture." };
                return { ok: true };
              }, sideChatEndpoint);
              if (sideChatConfigured?.error || !sideChatConfigured?.ok) throw new Error(`Could not configure isolated Side chat execution: ${sideChatConfigured?.error ?? JSON.stringify(sideChatConfigured)}`);
              await cdp.send("Page.reload", { ignoreCache: true });
              const codingReadyAfterReload = await cdp.evaluate(`(async () => { for (let i = 0; i < 120; i++) { if (window.skaiAgent && document.querySelector('.coding-side-chat textarea') && document.querySelector('.project-thread-panel .chat-page.is-coding-agent')) return true; await new Promise((resolve) => setTimeout(resolve, 100)); } return false; })()`);
              if (!codingReadyAfterReload) throw new Error(`Coding workspace did not restore the Side chat and main thread after loading the isolated fixture model settings: ${JSON.stringify(await cdp.evaluate(`(() => ({ title: document.title, hash: location.hash, heading: document.querySelector('.coding-project-heading')?.innerText ?? null, noProject: document.querySelector('.coding-no-project')?.innerText ?? null, sideChat: document.querySelector('.coding-side-chat')?.innerText?.slice(0, 240) ?? null, mainThread: Boolean(document.querySelector('.project-thread-panel .chat-page.is-coding-agent')), projectId: document.querySelector('.coding-session-grid')?.getAttribute('data-project-id') ?? null, selectedProject: localStorage.getItem('skai.selectedProject'), panes: [...document.querySelectorAll('.coding-secondary-tab-group .workspace-tab-select')].map((item) => item.textContent?.trim()) }))()`))}`);
              const staleModelBoundary = await cdp.evaluate(`(async () => { const trigger = document.querySelector('.project-thread-panel .model-picker-trigger'); trigger?.click(); for (let i = 0; i < 40; i++) { if (document.querySelector('.project-thread-panel .model-picker-popover')) break; await new Promise((resolve) => setTimeout(resolve, 25)); } const options = [...document.querySelectorAll('.project-thread-panel .model-picker-option')].map((item) => item.textContent?.trim() ?? ''); const unavailable = document.querySelector('.project-thread-panel .model-picker-trigger strong')?.textContent?.trim() ?? ''; return { options, legacyVisible: options.some((item) => item.includes('legacy/airllm-fixture')), unavailable }; })()`);
              if (staleModelBoundary.legacyVisible || staleModelBoundary.unavailable.includes('legacy/airllm-fixture')) throw new Error(`A provider-less legacy Hugging Face model bypassed the optional-runtime boundary: ${JSON.stringify(staleModelBoundary)}`);
              console.log(`[coding-airllm-legacy-id-boundary] ${JSON.stringify(staleModelBoundary)}`);
              await cdp.evaluate(`(() => { const sideChatTab = [...document.querySelectorAll('.coding-secondary-tab-group .workspace-tab-select')].find((button) => button.textContent?.trim().startsWith('Side chat')); sideChatTab?.click(); const field = document.querySelector('.coding-side-chat textarea'); const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set; setter.call(field, 'Inspect README.md and report what the starter project is for.'); field.dispatchEvent(new Event('input', { bubbles: true })); field.dispatchEvent(new Event('change', { bubbles: true })); return Boolean(field); })()`);
              const actualSideChatDraft = await cdp.evaluate(`document.querySelector('.coding-side-chat textarea')?.value === 'Inspect README.md and report what the starter project is for.' && !document.querySelector('.coding-side-chat button[type="submit"]')?.disabled`);
              if (!actualSideChatDraft) throw new Error("Side chat could not prepare the model-backed workflow after loading the isolated fixture settings.");
              await clickInRenderer(cdp, '.coding-side-chat button[aria-label="Send side task"]');
              const sideTask = await cdp.evaluate(`(async () => { for (let i = 0; i < 80; i++) { const response = await window.skaiAgent.request('tasks.list'); const task = response.ok ? response.result.find((item) => item.title === 'Side chat · Inspect README.md and report what the starter project is for.') : null; if (task && task.status !== 'draft') return { id: task.id, status: task.status }; await new Promise((resolve) => setTimeout(resolve, 100)); } const response = await window.skaiAgent.request('tasks.list'); const settings = await window.skaiAgent.request('settings.get'); return { error: true, tasks: response.ok ? response.result.map((item) => ({ title: item.title, status: item.status, error: item.resultSummary })) : response, settings: settings.ok ? settings.result : settings, panel: document.querySelector('.coding-side-chat')?.innerText, draft: document.querySelector('.coding-side-chat textarea')?.value, composer: document.querySelector('.project-thread-panel .chat-composer')?.innerText ?? null, alerts: [...document.querySelectorAll('[role="alert"]')].map((item) => item.innerText) }; })()`);
              if (sideTask?.error || !sideTask?.id) throw new Error(`Submitting the Side chat composer did not create and queue its project-scoped task: ${JSON.stringify(sideTask)}`);
              const completedSideTask = await cdp.evaluateWith(async function (taskId) {
                // Keep this probe below the CDP evaluation deadline so a slow
                // local fixture returns a useful task snapshot instead of a
                // transport timeout.
                for (let i = 0; i < 140; i++) {
                  const response = await window.skaiAgent.request("tasks.list");
                  const task = response.ok ? response.result.find((item) => item.id === taskId) : null;
                  if (task && ["completed", "failed", "blocked", "cancelled"].includes(task.status)) return task;
                  await new Promise((resolve) => setTimeout(resolve, 100));
                }
                const response = await window.skaiAgent.request("tasks.list");
                return response.ok ? response.result.find((item) => item.id === taskId) ?? null : null;
              }, sideTask.id);
              if (completedSideTask?.status !== "completed" || !completedSideTask.resultSummary?.includes("inspected README.md successfully")) throw new Error(`The isolated Side chat task did not complete with its model result: ${JSON.stringify(completedSideTask)}`);
              const announcedSideTaskStatus = await cdp.evaluate(`(async () => { for (let i = 0; i < 50; i++) { const status = document.querySelector('.coding-side-chat-status'); const result = { role: status?.getAttribute('role'), live: status?.getAttribute('aria-live'), text: status?.textContent?.trim() }; if (result.text === 'completed') return result; await new Promise((resolve) => setTimeout(resolve, 100)); } const status = document.querySelector('.coding-side-chat-status'); return { role: status?.getAttribute('role'), live: status?.getAttribute('aria-live'), text: status?.textContent?.trim() }; })()`);
              if (announcedSideTaskStatus.role !== "status" || announcedSideTaskStatus.live !== "polite" || announcedSideTaskStatus.text !== "completed") throw new Error(`Side chat completion must expose a readable live status independent of color or motion: ${JSON.stringify(announcedSideTaskStatus)}`);
              if (!completedSideTask.conversationId) throw new Error(`The Side chat task was not linked to the active project thread: ${JSON.stringify({ id: completedSideTask.id, projectId: completedSideTask.projectId, conversationId: completedSideTask.conversationId })}`);
              if (sideChatRequests !== 2 || sideChatServerProblem) throw new Error(`The isolated Side chat fixture did not complete the read-then-summary workflow: ${JSON.stringify({ requests: sideChatRequests, problem: sideChatServerProblem })}`);
              const sideTaskState = await cdp.evaluateWith(async function (summary, taskId, conversationId) {
                for (let i = 0; i < 40; i++) {
                  const panel = document.querySelector('.coding-side-chat');
                  const mainThread = document.querySelector('.project-thread-panel .chat-page.is-coding-agent');
                  if (panel?.innerText.toLowerCase().includes("completed") && panel.innerText.includes(summary) && mainThread?.innerText.includes("Review this project structure")) { const mainRect = mainThread.getBoundingClientRect(); const sideRect = panel.getBoundingClientRect(); const primaryTabs = [...document.querySelectorAll('.workspace-tabs-hotkeys > .workspace-tab-strip .workspace-tab-select')].map((tab) => tab.innerText.trim()); const projectPaneGroup = document.querySelector('#coding-secondary-tab-group .coding-pane-tab-strip'); const projectPaneTabs = [...document.querySelectorAll('#coding-secondary-tab-group .workspace-tab-select')].map((tab) => tab.innerText.trim()); const threadScope = document.querySelector('.coding-session-grid'); const projectId = document.querySelector('.coding-project-heading-actions select')?.value ?? threadScope?.getAttribute('data-project-id') ?? null; const activeProjectTab = document.querySelector('.workspace-tabs-hotkeys > .workspace-tab-strip .workspace-tab.is-active')?.dataset.workspaceTabId; const persistedTabs = JSON.parse(localStorage.getItem('skai.workspace.tabs.v1') || '[]'); const expectedPrimaryTabCount = persistedTabs.filter((tab) => tab.projectId === projectId).length; return { visible: true, mainX: mainRect.left, mainWidth: mainRect.width, sideX: sideRect.left, sideWidth: sideRect.width, overview: getComputedStyle(document.querySelector('.coding-project-overview')).display, projectHeading: getComputedStyle(document.querySelector('.coding-project-heading')).display, projectContext: getComputedStyle(document.querySelector('.coding-context-strip')).display, harness: getComputedStyle(document.querySelector('.coding-harness-adapters')).display, split: threadScope?.classList.contains('is-split-open'), primaryTabs, projectPaneTabs, projectPaneLabel: projectPaneGroup?.getAttribute('aria-label'), projectId, conversationId, activeProjectTab, workspaceTabId: threadScope?.dataset.workspaceTabId, scopedProjectId: threadScope?.dataset.projectId, scopedConversationId: threadScope?.dataset.conversationId, expectedPrimaryTabCount, persistedTabs }; }
                  await new Promise((resolve) => setTimeout(resolve, 100));
                }
                const response = await window.skaiAgent.request("tasks.list");
                return { visible: false, projectId: document.querySelector('.coding-project-heading-actions select')?.value, panel: document.querySelector('.coding-side-chat')?.innerText ?? null, mainThreadFound: Boolean(document.querySelector('.project-thread-panel .chat-page.is-coding-agent')), mainThread: document.querySelector('.project-thread-panel .chat-page.is-coding-agent')?.innerText?.slice(0, 240) ?? null, task: response.ok ? response.result.find((item) => item.id === taskId) ?? null : response };
              }, completedSideTask.resultSummary, sideTask.id, completedSideTask.conversationId);
              if (sideTaskState) sideTaskState.contextStrip = await cdp.evaluate("getComputedStyle(document.querySelector('.coding-context-strip')).display");
              if (!sideTaskState?.visible || sideTaskState.overview !== "none" || !sideTaskState.split) throw new Error(`The completed Side chat result did not appear in the Codex-style split beside the still-visible main Coding Agent thread: ${JSON.stringify(sideTaskState)}`);
              if (sideTaskState.primaryTabs?.some((label) => /^(Side chat|Editor|Files & Changes)/.test(label)) || !sideTaskState.projectPaneTabs?.some((label) => label.startsWith("Side chat")) || !sideTaskState.projectPaneTabs?.some((label) => label.startsWith("Files & Changes"))) throw new Error(`Project editor, side chat, and unified Files & Changes tabs must stay in the right pane, separate from the project-thread tab strip: ${JSON.stringify(sideTaskState)}`);
              if (sideTaskState.primaryTabs?.length !== sideTaskState.expectedPrimaryTabCount || !sideTaskState.activeProjectTab || sideTaskState.workspaceTabId !== sideTaskState.activeProjectTab || sideTaskState.scopedProjectId !== sideTaskState.projectId || sideTaskState.scopedConversationId !== sideTaskState.conversationId || !sideTaskState.projectPaneLabel?.startsWith("Project tools for ") || !sideTaskState.projectPaneLabel?.includes("current thread")) throw new Error(`The top strip must contain only this project's threads, while the secondary strip identifies its project-thread context: ${JSON.stringify(sideTaskState)}`);
              if (width >= 761 && (sideTaskState.mainX >= sideTaskState.sideX || sideTaskState.mainWidth < 300 || sideTaskState.sideWidth < 300)) throw new Error(`The main Coding Agent thread and subagent must occupy usable left and right panes: ${JSON.stringify(sideTaskState)}`);
              if (sideTaskState.projectHeading !== "none" || sideTaskState.projectContext !== "none" || sideTaskState.contextStrip !== "none" || sideTaskState.harness !== "none") throw new Error(`Side chat split retained secondary project chrome: ${JSON.stringify(sideTaskState)}`);
              await capturePanel("side-chat");
              console.log(`[coding-side-chat] ${JSON.stringify({ status: completedSideTask.status, requests: sideChatRequests, changedFileCount: completedSideTask.changedFiles?.length ?? 0, hasSummary: Boolean(completedSideTask.resultSummary) })}`);
              // Side chat is intentionally a chrome-minimal split. Close it
              // before advancing to the next viewport so the next matrix case
              // starts from the same project-heading state as the first case.
              await selectPanel("Editor");
              await cdp.evaluate(`document.querySelector('.coding-pane-tab-strip button[aria-label="Workspace options"]')?.click()`);
              const closeSideChatSplit = await cdp.evaluate(`(async () => { for (let i = 0; i < 20; i++) { const choice = [...document.querySelectorAll('.overflow-menu-panel [role="menuitem"]')].find((item) => item.textContent?.trim() === 'Close split view'); if (choice) { choice.click(); return true; } await new Promise((resolve) => setTimeout(resolve, 25)); } return false; })()`);
              if (!closeSideChatSplit) throw new Error("The Side chat smoke could not expose its split-close action before the next viewport.");
              const sideChatSplitClosed = await cdp.evaluate(`(async () => { for (let i = 0; i < 40; i++) { const grid = document.querySelector('.coding-session-grid.is-chat'); if (grid && !grid.classList.contains('is-split-open') && getComputedStyle(document.querySelector('.coding-project-heading')).display !== 'none') return true; await new Promise((resolve) => setTimeout(resolve, 50)); } return false; })()`);
              if (!sideChatSplitClosed) throw new Error("Closing the Side chat smoke split did not restore the project heading before the next viewport.");
            }
            if (exerciseSideChat) continue;
            await selectPanel("Files & Changes");
            const filesViewButton = await cdp.evaluate(`(() => { const button = [...document.querySelectorAll('.coding-project-browser.is-files-changes-panel .coding-files-changes-switch button')].find((item) => { const rect = item.getBoundingClientRect(); return rect.width > 0 && rect.height > 0 && item.textContent?.trim() === 'Files'; }); button?.click(); return Boolean(button); })()`);
            if (!filesViewButton) throw new Error("Files & Changes did not expose a visible Files view before the Monaco acceptance path.");
            let readmeButton = null;
            for (let attempt = 0; attempt < 60 && !readmeButton; attempt += 1) {
              readmeButton = await cdp.evaluate(`([...document.querySelectorAll('.coding-project-browser.is-files-changes-panel .project-file-item')].find((button) => button.innerText.includes('README.md'))?.getAttribute('title') ?? null)`);
              if (!readmeButton) await sleep(100);
            }
            if (!readmeButton) throw new Error(`Files & Changes did not show the seeded README.md: ${JSON.stringify(await cdp.evaluate(`(() => ({
              panel: document.querySelector('.coding-project-browser.is-files-changes-panel')?.innerText?.slice(0, 1200) ?? null,
              project: document.querySelector('.coding-project-heading strong')?.textContent?.trim() ?? null,
              projectId: document.querySelector('.coding-session-grid')?.getAttribute('data-project-id') ?? null,
              fileCount: document.querySelector('.coding-explorer-section-heading span')?.textContent?.trim() ?? null,
              buttons: [...document.querySelectorAll('.coding-files-changes-switch button')].map((button) => ({ text: button.textContent?.trim(), pressed: button.getAttribute('aria-pressed') })),
            }))()`))}`);
            await cdp.evaluateWith(function (fileName) { [...document.querySelectorAll('.coding-project-browser.is-files-changes-panel .project-file-item')].find((item) => item.title === fileName)?.click(); return 1; }, readmeButton);
            await selectPanel("Editor");
            const monacoReady = await cdp.evaluate(`(async () => { for (let i = 0; i < 100; i++) { const editor = document.querySelector('.coding-project-browser.is-editor-panel'); const tree = editor?.querySelector('.project-file-explorer'); const width = editor?.getBoundingClientRect().width ?? 0; if (editor?.querySelector('.monaco-editor') && editor.querySelector('.file-editor-heading')?.innerText.includes('README.md') && tree && (width <= 620 ? getComputedStyle(tree).display === 'none' : getComputedStyle(tree).display !== 'none')) return true; await new Promise((r) => setTimeout(r, 50)); } return false; })()`);
            if (!monacoReady) throw new Error("Selecting README.md from Files & Changes did not open it in the Editor pane.");
            const monacoFirstUse = await cdp.evaluate(`(() => { const entry = performance.getEntriesByName('skai.monaco.editor-load').at(-1); return { durationMs: entry ? Math.round(entry.duration * 100) / 100 : null, measured: Boolean(entry), editor: Boolean(document.querySelector('.monaco-editor')) }; })()`);
            if (!monacoFirstUse.measured || !Number.isFinite(monacoFirstUse.durationMs) || monacoFirstUse.durationMs < 0 || !monacoFirstUse.editor) throw new Error(`Monaco first-use timing was not recorded after the editor loaded: ${JSON.stringify(monacoFirstUse)}`);
            console.log(`[monaco-first-use] ${JSON.stringify(monacoFirstUse)}`);
            const monacoLanguageLoad = await cdp.evaluate(`(async () => { for (let i = 0; i < 100; i++) { const entry = performance.getEntriesByName('skai.monaco.language-load:markdown').at(-1); if (entry) return { durationMs: Math.round(entry.duration * 100) / 100, measured: true, language: 'markdown' }; await new Promise((resolve) => setTimeout(resolve, 25)); } return { durationMs: null, measured: false, language: 'markdown' }; })()`);
            if (!monacoLanguageLoad.measured || !Number.isFinite(monacoLanguageLoad.durationMs) || monacoLanguageLoad.durationMs < 0) throw new Error(`Monaco markdown language timing was not recorded after the README editor loaded: ${JSON.stringify(monacoLanguageLoad)}`);
            console.log(`[monaco-language-load] ${JSON.stringify(monacoLanguageLoad)}`);
            const routeTransitionTimings = await cdp.evaluate(`(() => performance.getEntriesByType('measure').filter((entry) => entry.name.startsWith('skai.route.transition:')).slice(-8).map((entry) => ({ name: entry.name.slice(0, 96), durationMs: Math.round(entry.duration * 100) / 100 })).filter((entry) => Number.isFinite(entry.durationMs) && entry.durationMs >= 0 && entry.durationMs <= 600000))()`);
            console.log(`[route-transition-timings] ${JSON.stringify({ measured: routeTransitionTimings.length, timings: routeTransitionTimings })}`);
            const narrowEditor = await cdp.evaluate(`(document.querySelector('.coding-project-browser.is-editor-panel')?.getBoundingClientRect().width ?? 0) <= 620`);
            if (narrowEditor) {
              await clickButtonText(cdp, "Reveal in tree", ".coding-project-browser.is-editor-panel .file-editor-heading-copy");
              let revealedInUnifiedFiles = null;
              for (let attempt = 0; attempt < 12; attempt += 1) {
                revealedInUnifiedFiles = await cdp.evaluate(`(() => { const panel = document.querySelector('.coding-project-browser.is-files-changes-panel.is-files-view'); const input = panel?.querySelector('input[aria-label="Filter project files"]'); const activeTab = [...document.querySelectorAll('.coding-secondary-tab-group .workspace-tab')].find((tab) => tab.classList.contains('is-active'))?.querySelector('.workspace-tab-select')?.textContent?.trim() ?? null; const rect = input?.getBoundingClientRect(); return { ok: Boolean(panel && input?.value === 'README.md' && document.activeElement === input && activeTab?.startsWith('Files & Changes')), panel: panel?.className ?? null, query: input?.value ?? null, focused: document.activeElement === input, activeElement: document.activeElement ? document.activeElement.tagName + '.' + document.activeElement.className : null, inputState: input ? { disabled: input.disabled, tabIndex: input.tabIndex, display: getComputedStyle(input).display, visibility: getComputedStyle(input).visibility, rect: { x: rect?.x, y: rect?.y, width: rect?.width, height: rect?.height } } : null, activeTab }; })()`);
                if (revealedInUnifiedFiles.ok) break;
                await sleep(100);
              }
              if (!revealedInUnifiedFiles?.ok) throw new Error(`Reveal in tree did not route a compact Editor pane to the README.md entry in Files & Changes: ${JSON.stringify(revealedInUnifiedFiles)}`);
              await selectPanel("Editor");
            }
            const markdownPreviewButton = await cdp.evaluate(`Boolean([...document.querySelectorAll('.coding-project-browser.is-editor-panel .file-editor-heading button')].find((button) => button.textContent?.trim() === 'Preview'))`);
            if (!markdownPreviewButton) throw new Error("The Markdown editor did not expose its source/preview toggle.");
            const markdownPreviewActivated = await cdp.evaluate(`(() => { const panel = document.querySelector('.coding-project-browser.is-editor-panel'); const button = [...(panel?.querySelectorAll('.file-editor-heading button') ?? [])].find((item) => item.innerText.trim() === 'Preview'); if (!button || button.disabled) return false; button.click(); return true; })()`);
            if (!markdownPreviewActivated) throw new Error("The Markdown preview toggle could not be activated.");
            const markdownPreviewReady = await cdp.evaluate(`(async () => { for (let i = 0; i < 100; i++) { const panel = document.querySelector('.coding-project-browser.is-editor-panel'); const preview = panel?.querySelector('.markdown-document-preview'); if (preview && (preview.querySelector('h1,h2,h3') || preview.textContent.trim())) return { ready: true, hasUnsafeHtml: Boolean(preview.querySelector('script,iframe,object')) }; await new Promise((r) => setTimeout(r, 50)); } const panel = document.querySelector('.coding-project-browser.is-editor-panel'); return { ready: false, selectedFile: panel?.querySelector('.file-editor-heading-copy')?.innerText ?? null, buttons: [...(panel?.querySelectorAll('.file-editor-heading button') ?? [])].map((button) => ({ label: button.innerText.trim(), className: button.className })), editor: Boolean(panel?.querySelector('.monaco-editor')), previewShell: Boolean(panel?.querySelector('.project-markdown-preview-scroll')), previewText: panel?.querySelector('.project-markdown-preview-scroll')?.innerText ?? null, panelText: panel?.innerText.slice(-500) ?? null }; })()`);
            if (!markdownPreviewReady.ready || markdownPreviewReady.hasUnsafeHtml) throw new Error(`The Markdown preview was missing content or rendered unsafe HTML: ${JSON.stringify(markdownPreviewReady)}`);
            await capturePanel("markdown-preview");
            await clickButtonText(cdp, "Editor", ".coding-project-browser.is-editor-panel .file-editor-heading");
            const markdownSourceRestored = await cdp.evaluate(`(async () => { for (let i = 0; i < 40; i++) { if (document.querySelector('.coding-project-browser.is-editor-panel .monaco-editor')) return true; await new Promise((r) => setTimeout(r, 50)); } return false; })()`);
            if (!markdownSourceRestored) throw new Error("Returning from Markdown preview did not restore its editable source.");
            const explorerMode = await cdp.evaluate(`(() => { const panel = document.querySelector('.coding-project-browser.is-editor-panel'); const tree = panel?.querySelector('.project-file-explorer'); return { width: panel?.getBoundingClientRect().width ?? 0, display: tree ? getComputedStyle(tree).display : null }; })()`);
            if (explorerMode.width > 620) {
              const hideFiles = await cdp.evaluate(`Boolean(document.querySelector('.coding-project-browser.is-editor-panel button[aria-label="Hide file explorer"]'))`);
              if (!hideFiles) throw new Error("The editor did not expose a hide control for the file tree.");
              await cdp.evaluate(`document.querySelector('.coding-project-browser.is-editor-panel button[aria-label="Hide file explorer"]')?.click()`);
              const filesHidden = await cdp.evaluate(`document.querySelector('.coding-project-browser.is-editor-panel')?.classList.contains('is-file-explorer-hidden') && !document.querySelector('.coding-project-browser.is-editor-panel .project-file-explorer')`);
              if (!filesHidden) throw new Error("Hiding the file explorer did not expand the editor pane.");
              await cdp.evaluate(`document.querySelector('.coding-project-browser.is-editor-panel button[aria-label="Show file explorer"]')?.click()`);
              const filesRestored = await cdp.evaluate(`(async () => { for (let i = 0; i < 30; i++) { const panel = document.querySelector('.coding-project-browser.is-editor-panel'); if (panel && !panel.classList.contains('is-file-explorer-hidden') && getComputedStyle(panel.querySelector('.project-file-explorer')).display !== 'none') return true; await new Promise((r) => setTimeout(r, 40)); } return false; })()`);
              if (!filesRestored) throw new Error("The file explorer could not be restored after hiding it.");
            } else if (explorerMode.display !== 'none') throw new Error(`Compact Editor pane unexpectedly displayed a duplicate file explorer: ${JSON.stringify(explorerMode)}`);
            await assertMainChat("Editor with Monaco and file tree");
            await capturePanel("monaco-with-files");
            await selectPanel("Files & Changes");
            // Files & Changes remembers its last Files/Changes sub-view. Re-select
            // Files here so the workflow stays deterministic after Git review coverage.
            await clickButtonText(cdp, "Files", ".coding-project-browser.is-files-changes-panel .coding-files-changes-switch");
            const filesChangesReady = await cdp.evaluate(`(async () => { for (let i = 0; i < 80; i++) { if (document.querySelector('.coding-project-browser.is-files-changes-panel.is-files-view .is-standalone-files-page .coding-explorer-project-files')) return true; await new Promise((r) => setTimeout(r, 50)); } return false; })()`);
            if (!filesChangesReady) throw new Error("Files & Changes did not open with its Files view selected.");
            await assertMainChat("Files & Changes");
            await capturePanel("files-changes-files");
            const changesViewSelected = await cdp.evaluate(`(() => { const panel = document.querySelector('.coding-project-browser.is-files-changes-panel'); const button = [...(panel?.querySelectorAll('.coding-files-changes-switch button') ?? [])].find((item) => item.textContent?.trim().startsWith('Changes')); button?.click(); return Boolean(button); })()`);
            if (!changesViewSelected) throw new Error("The unified Files & Changes pane did not expose its Changes view toggle.");
            const changesReady = await cdp.evaluate(`(async () => { for (let i = 0; i < 40; i++) { const panel = document.querySelector('.coding-project-browser.is-files-changes-panel.is-changes-view'); if (panel && (panel.querySelector('.git-change-summary') || panel.querySelector('[role="alert"]') || panel.querySelector('[role="status"]') || panel.querySelector('.coding-change-empty'))) return true; await new Promise((r) => setTimeout(r, 50)); } return false; })()`);
            if (!changesReady) throw new Error("Files & Changes did not show Git review status after selecting Changes.");
            await capturePanel("files-changes-git");
            const oneUnifiedPage = await cdp.evaluate(`(() => { const tabs = [...document.querySelectorAll('.coding-secondary-tab-group .workspace-tab-select')].map((button) => button.textContent?.trim() ?? ''); return tabs.filter((label) => label.startsWith('Files & Changes')).length === 1 && !tabs.some((label) => label === 'Files' || label === 'Changes'); })()`);
            if (!oneUnifiedPage) throw new Error("Files and Changes should share one right-pane page tab.");
            const closeFilesChanges = await cdp.evaluate(`Boolean(document.querySelector('.coding-secondary-tab-group .workspace-tab-close[aria-label="Close Files & Changes"]'))`);
            if (!closeFilesChanges) throw new Error("The unified Files & Changes page was missing its close control.");
            await cdp.evaluate(`document.querySelector('.coding-secondary-tab-group .workspace-tab-close[aria-label="Close Files & Changes"]')?.click()`);
            const unifiedPageClosed = await cdp.evaluate(`![...document.querySelectorAll('.coding-secondary-tab-group .workspace-tab-select')].some((button) => button.textContent?.trim().startsWith('Files & Changes'))`);
            if (!unifiedPageClosed) throw new Error("Closing Files & Changes did not remove its single right-pane tab.");
            await cdp.evaluate(`document.querySelector('.coding-pane-tab-strip button[aria-label="Add to split"]')?.click()`);
            await cdp.evaluate(`([...document.querySelectorAll('.overflow-menu-panel [role="menuitem"]')].find((item) => item.textContent?.trim() === 'Files & Changes')?.click(), 1)`);
            const unifiedPageReopened = await cdp.evaluate(`(async () => { for (let i = 0; i < 40; i++) { if ([...document.querySelectorAll('.coding-secondary-tab-group .workspace-tab-select')].some((button) => button.textContent?.trim().startsWith('Files & Changes'))) return true; await new Promise((r) => setTimeout(r, 50)); } return false; })()`);
            if (!unifiedPageReopened) throw new Error("The right-pane page menu did not reopen Files & Changes.");
            await selectPanel("Editor");
            await cdp.evaluate(`document.querySelector('.coding-pane-tab-strip button[aria-label="Workspace options"]')?.click()`);
            const closeSplitChoice = await cdp.evaluate(`(async () => { for (let i = 0; i < 20; i++) { const choice = [...document.querySelectorAll('.overflow-menu-panel [role="menuitem"]')].find((item) => item.textContent.trim() === 'Close split view'); if (choice) { choice.click(); return true; } await new Promise((r) => setTimeout(r, 25)); } return false; })()`);
            if (!closeSplitChoice) throw new Error("The split view could not be closed from its page menu.");
            const splitClosed = await cdp.evaluate(`(async () => { for (let i = 0; i < 40; i++) { const grid = document.querySelector('.coding-session-grid.is-chat'); if (grid && !grid.classList.contains('is-split-open') && getComputedStyle(document.querySelector('.coding-project-browser')).display === 'none' && document.querySelector('.coding-split-launcher button[aria-label="Add to split"]')) return true; await new Promise((r) => setTimeout(r, 50)); } return false; })()`);
            if (!splitClosed) throw new Error("Closing split view did not restore the full-width main chat.");
            await capturePanel("single-chat");
            await cdp.evaluate(`document.querySelector('.sidebar-project-new-thread')?.click(); true`);
            const projectThreadCreated = await cdp.evaluate(`(async () => { for (let i = 0; i < 60; i++) { const tabs = [...document.querySelectorAll('.workspace-tabs-hotkeys > .workspace-tab-strip .workspace-tab')]; const activeTab = tabs.find((tab) => tab.classList.contains('is-active')); const activeId = activeTab?.dataset.workspaceTabId; const active = activeTab?.querySelector('.workspace-tab-select')?.textContent?.trim(); const project = document.querySelector('.coding-project-heading strong')?.textContent?.trim(); const grid = document.querySelector('.coding-session-grid'); const savedTabs = JSON.parse(localStorage.getItem('skai.workspace.tabs.v1') || '[]'); const activeProjectId = savedTabs.find((tab) => tab.id === activeId)?.projectId; if (project && active && tabs.length === 1 && activeId === grid?.dataset.workspaceTabId && activeProjectId === grid?.dataset.projectId) return { ok: true, project, active, count: tabs.length, activeProjectId }; await new Promise((r) => setTimeout(r, 50)); } const tabs = [...document.querySelectorAll('.workspace-tabs-hotkeys > .workspace-tab-strip .workspace-tab')]; return { ok: false, labels: tabs.map((tab) => tab.querySelector('.workspace-tab-select')?.textContent?.trim()), activeId: tabs.find((tab) => tab.classList.contains('is-active'))?.dataset.workspaceTabId, grid: document.querySelector('.coding-session-grid')?.dataset, savedTabs: JSON.parse(localStorage.getItem('skai.workspace.tabs.v1') || '[]') }; })()`);
            if (!projectThreadCreated?.ok) throw new Error(`The coding taskbar should show one thread scoped to the active project, with no unrelated project threads mixed into it: ${JSON.stringify(projectThreadCreated)}`);
          }
          if (exerciseTaskProgress) {
            await taskProgressServerReady;
            const planned = await cdp.evaluateWith(async function (endpoint) { const request = (method, params) => window.skaiAgent.request(method, params); const projectId = document.querySelector('.coding-project-heading-actions select')?.value; if (!projectId) return { error: 'No active project ID.' }; const settings = await request('settings.save', { provider: 'Local API', endpoint, model: 'revision4-progress-fixture' }); if (!settings.ok) return { error: settings.error?.message ?? 'Could not configure isolated fixture model.' }; const task = await request('tasks.plan', { title: 'Update garden layout code', instruction: 'Review the garden layout files, make a focused update to each of the four source files, then pause before verification so the changes can be reviewed.', projectId, model: 'revision4-progress-fixture', modelProvider: 'Local API', modelSizeBytes: 1, modelContextLength: 4096, requiresApproval: false }); if (!task.ok) return { error: task.error?.message ?? 'Could not create project task.' }; const queued = await request('tasks.queue', { id: task.result.id }); if (!queued.ok) return { error: queued.error?.message ?? 'Could not queue project task.' }; const execution = await request('tasks.execute', { id: task.result.id }); if (!execution.ok) return { error: execution.error?.message ?? 'Could not start project task.' }; return { id: task.result.id, status: execution.result?.status }; }, taskProgressEndpoint);
            if (planned?.error || !planned?.id) throw new Error(`Could not start the isolated task progress workflow: ${planned?.error ?? JSON.stringify(planned)}`);
            taskProgressTaskId = planned.id;
            const pausedAtReview = await Promise.race([taskProgressPaused.then(() => true), sleep(10_000).then(() => false)]);
            if (!pausedAtReview) {
              const currentTasks = await cdp.evaluate(`(async () => { const response = await window.skaiAgent.request('tasks.list'); return response.ok ? response.result : response; })()`);
              throw new Error(`The local Coding Agent did not reach the review pause after writing four files (${taskProgressRequests} model calls; ${taskProgressServerProblem || "no server protocol error"}): ${JSON.stringify(currentTasks)}`);
            }
            const liveTask = await cdp.evaluateWith(async function (taskId) { const response = await window.skaiAgent.request('tasks.list'); return response.ok ? response.result.find((item) => item.id === taskId) : null; }, taskProgressTaskId);
            const expectedChangedFiles = ["src/layout.ts", "src/plant.ts", "src/styles.css", "src/utils.ts"];
            if (liveTask?.status !== "running" || expectedChangedFiles.some((file) => !liveTask.changedFiles?.includes(file)) || liveTask.activity?.filter((item) => item.type === "tool.write_file.completed").length !== 4) throw new Error(`The local task did not produce the expected running review state: ${JSON.stringify({ status: liveTask?.status, changedFiles: liveTask?.changedFiles, writeEvents: liveTask?.activity?.filter((item) => item.type === "tool.write_file.completed").length })}`);
            await clickInRenderer(cdp, 'button[aria-label="Project options"]');
            await cdp.evaluate(`([...document.querySelectorAll('.overflow-menu-item')].find((item) => item.textContent?.includes('Refresh Git status'))?.click(), 1)`);
            const gitRefreshed = await cdp.evaluate(`(async () => { for (let i = 0; i < 80; i++) { if (document.querySelector('.coding-project-context .git-summary')?.innerText.includes('4 changes')) return true; await new Promise((r) => setTimeout(r, 100)); } return false; })()`);
            if (!gitRefreshed) throw new Error("The four agent-written files did not appear in the selected project's Git status.");
            await clickInRenderer(cdp, 'button[aria-label="Project options"]');
            await cdp.evaluate(`([...document.querySelectorAll('.overflow-menu-item')].find((item) => item.textContent?.includes('Open activity'))?.click(), 1)`);
            const taskActivityVisible = await cdp.evaluate(`(async () => { for (let i = 0; i < 80; i++) { if (document.querySelector('.coding-task-drawer .coding-task-item')?.innerText.includes('Update garden layout code')) return true; await new Promise((r) => setTimeout(r, 100)); } return false; })()`);
            if (!taskActivityVisible) throw new Error("The active project task did not appear in the Coding Activity drawer.");
            await cdp.evaluate(`([...document.querySelectorAll('.coding-task-delegation summary')].find((item) => item.textContent?.includes('Delegate specialist work'))?.click(), 1)`);
            const delegationReady = await cdp.evaluate(`Boolean(document.querySelector('.coding-task-delegation form .coding-task-delegation-worker'))`);
            if (!delegationReady) throw new Error("A running manager task did not expose the specialist delegation form.");
            await cdp.evaluate(`(() => { const set = (element, value) => { const proto = element instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : element instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype; Object.getOwnPropertyDescriptor(proto, 'value').set.call(element, value); element.dispatchEvent(new Event('input', { bubbles: true })); element.dispatchEvent(new Event('change', { bubbles: true })); }; const first = document.querySelector('.coding-task-delegation-worker'); const fields = first.querySelectorAll('select,input,textarea'); set(fields[0], 'reviewer'); set(fields[2], 'Review API boundaries'); set(fields[3], 'Inspect API boundaries and report concrete risks without changing files.'); [...document.querySelectorAll('.coding-task-delegation-actions button')].find((button) => button.textContent?.includes('Add specialist'))?.click(); return true; })()`);
            const secondSpecialistReady = await cdp.evaluate(`document.querySelectorAll('.coding-task-delegation-worker').length === 2`);
            if (!secondSpecialistReady) throw new Error("The delegation form could not add a second specialist.");
            await cdp.evaluate(`(() => { const set = (element, value) => { const proto = element instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : element instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype; Object.getOwnPropertyDescriptor(proto, 'value').set.call(element, value); element.dispatchEvent(new Event('input', { bubbles: true })); element.dispatchEvent(new Event('change', { bubbles: true })); }; const second = document.querySelectorAll('.coding-task-delegation-worker')[1]; const fields = second.querySelectorAll('select,input,textarea'); set(fields[0], 'verifier'); set(fields[2], 'Verify layout checks'); set(fields[3], 'Inspect the available layout checks and report the best validation sequence.'); [...document.querySelectorAll('.coding-task-delegation-actions button')].find((button) => button.textContent?.includes('Create specialist tasks'))?.click(); return true; })()`);
            const specialistTreeReady = await cdp.evaluateWith(async function (parentId) { for (let i = 0; i < 80; i++) { const response = await window.skaiAgent.request('tasks.list'); const children = response.ok ? response.result.filter((task) => task.parentRunId === parentId) : []; if (children.length === 2 && children.every((task) => task.status === 'proposed') && children.some((task) => task.role === 'reviewer') && children.some((task) => task.role === 'verifier')) return true; await new Promise((r) => setTimeout(r, 100)); } return false; }, taskProgressTaskId);
            if (!specialistTreeReady) throw new Error("Delegation did not persist two proposed specialist tasks under the active parent.");
            await cdp.evaluate(`(() => { const summary = [...document.querySelectorAll('.coding-task-files summary')].find((item) => item.textContent?.includes('4 changed files')); summary?.click(); return Boolean(summary); })()`);
            const reviewState = await cdp.evaluate(`(() => ({ task: document.querySelector('.coding-task-drawer .coding-task-item')?.innerText ?? '', changedFiles: document.querySelector('.coding-task-drawer .coding-task-files')?.innerText ?? '', git: document.querySelector('.coding-project-context .git-summary')?.innerText ?? '' }))()`);
            if (!reviewState.task.toLowerCase().includes('running') || expectedChangedFiles.some((file) => !reviewState.changedFiles.includes(file)) || !reviewState.git.includes('4 changes')) throw new Error(`The project activity review did not show its live status and four changed files: ${JSON.stringify(reviewState)}`);
            if (process.env.UI_MATRIX_CAPTURE === "1" && width === 1440 && height === 900) {
              fs.mkdirSync(captureDirectory, { recursive: true });
              const screenshot = await cdp.send("Page.captureScreenshot", { format: "png" });
              fs.writeFileSync(path.join(captureDirectory, "coding-task-progress-1440.png"), Buffer.from(screenshot.data, "base64"));
            }
            await cdp.evaluate(`document.querySelector('.coding-task-item-controls button')?.click()`);
            const stopFeedback = await cdp.evaluate(`(async () => { for (let i = 0; i < 20; i++) { if (document.querySelector('.coding-task-item-controls button')?.textContent?.includes('Stopping')) return true; await new Promise((r) => setTimeout(r, 50)); } return false; })()`);
            if (!stopFeedback) throw new Error("The Stop action did not show its cancellation-in-progress state.");
            const terminalTask = await cdp.evaluateWith(async function (taskId) { let lastResponse; for (let i = 0; i < 100; i++) { lastResponse = await window.skaiAgent.request('tasks.list', {}); const task = lastResponse.ok ? lastResponse.result.find((item) => item.id === taskId) : null; if (task && ['cancelled', 'failed', 'completed'].includes(task.status)) return { task, tasksOk: lastResponse.ok }; await new Promise((r) => setTimeout(r, 100)); } return { taskId, tasksOk: lastResponse?.ok, error: lastResponse?.error, tasks: lastResponse?.result?.map((item) => ({ id: item.id, status: item.status, title: item.title })) }; }, taskProgressTaskId);
            if (terminalTask?.task?.status !== "cancelled") throw new Error(`Stop did not move the held-model task to Cancelled: ${JSON.stringify(terminalTask)}`);
            await Promise.race([taskProgressCancelled, new Promise((_, reject) => setTimeout(() => reject(new Error("Stop marked the task cancelled but left the held model request open.")), 5_000))]);
          }
          // The task-progress fixture has its own assertions and screenshot; keep it isolated
          // from the editor keyboard smoke so failures in either workflow stay attributable.
          if (exerciseTaskProgress) continue;
          if (process.env.UI_MATRIX_EXERCISE_TASK_PLAN === "1") {
            await clickButtonText(cdp, "Plan task", ".desk-plan-slot");
            const plannerReady = await cdp.evaluate(`(async () => { for (let i = 0; i < 40; i++) { if (document.querySelector('.project-task-planner-slot:not([hidden]) form')) return true; await new Promise((r) => setTimeout(r, 50)); } return false; })()`);
            if (!plannerReady) throw new Error("The project Coding Agent thread did not open its local task planner.");
            await cdp.evaluate(`(() => { const fields = document.querySelectorAll('.project-task-planner-slot form input:not([type="checkbox"]), .project-task-planner-slot form textarea'); const set = (element, value) => { const proto = element instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype; Object.getOwnPropertyDescriptor(proto, 'value').set.call(element, value); element.dispatchEvent(new Event('input', { bubbles: true })); element.dispatchEvent(new Event('change', { bubbles: true })); }; set(fields[0], 'Add tests for API client'); set(fields[1], 'Write focused unit tests for the new API client, covering core methods, error handling, and edge cases.'); return fields.length; })()`);
            const planDraftReady = await cdp.evaluate(`(() => { const fields = document.querySelectorAll('.project-task-planner-slot form input:not([type="checkbox"]), .project-task-planner-slot form textarea'); return fields.length >= 2 && fields[0].value === 'Add tests for API client' && fields[1].value.includes('core methods'); })()`);
            if (!planDraftReady) throw new Error("The project task planner did not accept its task title and brief.");
            if (process.env.UI_MATRIX_CAPTURE === "1" && width === 1440 && height === 900) {
              fs.mkdirSync(captureDirectory, { recursive: true });
              const screenshot = await cdp.send("Page.captureScreenshot", { format: "png" });
              fs.writeFileSync(path.join(captureDirectory, "coding-task-plan-1440.png"), Buffer.from(screenshot.data, "base64"));
            }
            await pressEnterOnButtonText(cdp, "Review plan", ".project-task-planner-slot");
            const reviewReady = await cdp.evaluate("document.querySelector('.coding-plan-preview')?.innerText.includes('Add tests for API client') && document.querySelector('.coding-plan-footer')?.innerText.includes('Approval required before run')");
            if (!reviewReady) throw new Error("The proposal did not retain the title and approval gate in review.");
            await pressEnterOnButtonText(cdp, "Save plan in thread", ".project-task-planner-slot");
            const planSaved = await cdp.evaluate(`(async () => { for (let i = 0; i < 100; i++) { if (document.querySelector('.project-task-planner-slot [role="status"]')?.textContent.includes('Plan saved to this conversation for review')) return true; await new Promise((r) => setTimeout(r, 50)); } return false; })()`);
            if (!planSaved) throw new Error(`Saving the project task plan did not confirm it for review in the conversation: ${JSON.stringify(await cdp.evaluate(`(() => ({ status: document.querySelector('.project-task-planner-slot [role="status"]')?.textContent, planner: document.querySelector('.project-task-planner-slot')?.innerText, saveDisabled: document.querySelector('.project-task-planner-slot button[type="submit"]')?.disabled }))()`))}`);
            const approvalPlan = await cdp.evaluateWith(async function (title) { const response = await window.skaiAgent.request('tasks.list', {}); const task = response.ok ? response.result.find((item) => item.title === title) : null; return task ? { status: task.status, requiresApproval: task.requiresApproval } : null; }, "Add tests for API client");
            if (approvalPlan?.status !== "proposed" || approvalPlan.requiresApproval !== true) throw new Error(`A newly saved plan did not retain its required approval state: ${JSON.stringify(approvalPlan)}`);
            await pressEnterOnButtonText(cdp, "Back to thread", ".project-task-planner-slot");
            const reviewControlReady = await cdp.evaluate("(() => { const row = document.querySelector('.thread-plan-row'); if (row?.innerText.includes('Add tests for API client')) return true; const list = document.querySelector('.thread-run-current'); if (!list) return false; list.open = true; const task = [...list.querySelectorAll('.thread-run-card')].find(item => item.innerText.includes('Add tests for API client')); if (!task) return false; task.dataset.matrixReview = 'plan'; return true; })()");
            if (!reviewControlReady) throw new Error("The saved proposal does not appear in current thread activity.");
            await pressEnterOnButtonText(cdp, "Review in split", ".thread-plan-row, .thread-run-card[data-matrix-review=plan]");
            const planActionReady = await cdp.evaluate(`(async () => { for (let i = 0; i < 100; i++) { const item = [...document.querySelectorAll('.coding-session-grid.is-split-open .coding-task-item')].find((node) => node.innerText.includes('Add tests for API client')); if (item?.innerText.includes('Queue plan')) return true; await new Promise((r) => setTimeout(r, 50)); } return false; })()`);
            if (!planActionReady) throw new Error("A saved task plan did not appear with an explicit Queue plan action in project activity.");
            await pressEnterOnButtonText(cdp, "Queue plan", ".coding-session-grid.is-split-open", "Add tests for API client");
            const approvalActionReady = await cdp.evaluate(`(async () => { for (let i = 0; i < 100; i++) { const item = [...document.querySelectorAll('.coding-session-grid.is-split-open .coding-task-item')].find((node) => node.innerText.includes('Add tests for API client')); if (item?.innerText.includes('Approve') && item?.innerText.includes('Waiting for you')) return true; await new Promise((r) => setTimeout(r, 50)); } return false; })()`);
            if (!approvalActionReady) throw new Error("Queueing a plan that requires approval did not expose the explicit approval decision.");
            await pressEnterOnButtonText(cdp, "Approve", ".coding-session-grid.is-split-open", "Add tests for API client");
            const queuedActionReady = await cdp.evaluate(`(async () => { for (let i = 0; i < 100; i++) { const item = [...document.querySelectorAll('.coding-session-grid.is-split-open .coding-task-item')].find((node) => node.innerText.includes('Add tests for API client')); if (item?.innerText.includes('Start task') && item?.innerText.toLowerCase().includes('queued')) return true; await new Promise((r) => setTimeout(r, 50)); } return false; })()`);
            if (!queuedActionReady) throw new Error("Queue plan did not transition the saved plan to an explicit Start task state.");
            if (await cdp.evaluate("Boolean(document.querySelector('.project-task-planner-slot:not([hidden])'))")) throw new Error("Back to thread must close the planner.");
          }
          const filesWorkspaceTab = await cdp.evaluate(`(async () => {
            let button = [...document.querySelectorAll('.coding-secondary-tab-group .workspace-tab-select')].find((item) => item.textContent?.trim().startsWith('Files & Changes'));
            if (!button) {
              const launcher = document.querySelector('.coding-split-launcher button[aria-label="Add to split"]');
              if (!launcher) return false;
              launcher.click();
              for (let i = 0; i < 30; i++) {
                const choice = [...document.querySelectorAll('.overflow-menu-panel [role="menuitem"]')].find((item) => item.textContent?.trim() === 'Files & Changes');
                if (choice) { choice.click(); break; }
                await new Promise((r) => setTimeout(r, 25));
              }
              for (let i = 0; i < 40; i++) {
                button = [...document.querySelectorAll('.coding-secondary-tab-group .workspace-tab-select')].find((item) => item.textContent?.trim().startsWith('Files & Changes'));
                if (button) break;
                await new Promise((r) => setTimeout(r, 50));
              }
            }
            button?.click();
            return Boolean(button);
          })()`);
          if (filesWorkspaceTab) {
            const filesWorkspaceReady = await cdp.evaluate(`(async () => { for (let i = 0; i < 40; i++) { const tab = [...document.querySelectorAll('.coding-secondary-tab-group .workspace-tab')].find((item) => item.querySelector('.workspace-tab-select')?.textContent?.trim().startsWith('Files & Changes')); const panel = document.querySelector('.coding-project-browser.is-files-changes-panel'); const rect = panel?.getBoundingClientRect(); if (tab?.classList.contains('is-active') && panel && rect && rect.width > 0 && rect.height > 0 && getComputedStyle(panel).display !== 'none') return true; await new Promise((r) => setTimeout(r, 50)); } return false; })()`);
            if (!filesWorkspaceReady) throw new Error("The Coding workspace could not activate Files & Changes before the Monaco acceptance path.");
            const filesViewButton = await cdp.evaluate(`(() => { const button = [...document.querySelectorAll('.coding-project-browser.is-files-changes-panel .coding-files-changes-switch button')].find((item) => { const rect = item.getBoundingClientRect(); return rect.width > 0 && rect.height > 0 && item.textContent?.trim() === 'Files'; }); button?.click(); return Boolean(button); })()`);
            if (!filesViewButton) throw new Error("Files & Changes did not expose a visible Files view before the Monaco acceptance path.");
            const filesViewReady = await cdp.evaluate(`(async () => { for (let i = 0; i < 40; i++) { const panel = document.querySelector('.coding-project-browser.is-files-changes-panel.is-files-view'); const rect = panel?.getBoundingClientRect(); if (panel && rect && rect.width > 0 && rect.height > 0) return true; await new Promise((r) => setTimeout(r, 50)); } return false; })()`);
            if (!filesViewReady) throw new Error("Files & Changes did not render its visible Files view before selecting README.md.");
            const filesReady = await cdp.evaluate(`(async () => { for (let i = 0; i < 100; i++) { const item = [...document.querySelectorAll('.coding-project-browser.is-files-changes-panel.is-files-view .project-file-item')].find((candidate) => { const rect = candidate.getBoundingClientRect(); return rect.width > 0 && rect.height > 0; }); if (item) return true; await new Promise((r) => setTimeout(r, 50)); } return false; })()`);
            if (!filesReady) throw new Error("Files & Changes stayed empty while waiting for the selected project's file index.");
          }
          const readme = await cdp.evaluate(`(() => [...document.querySelectorAll('.coding-project-browser.is-files-changes-panel .project-file-item, .coding-project-browser.is-editor-panel .project-file-item, .project-file-item')].find((button) => { const rect = button.getBoundingClientRect(); return rect.width > 0 && rect.height > 0 && button.innerText.includes('README.md'); })?.getAttribute('title') ?? null)()`);
          if (readme) {
            const fileSelector = filesWorkspaceTab
              ? `.coding-project-browser.is-files-changes-panel.is-files-view .project-file-item[title="${readme.replaceAll('"', '\\"')}"]`
              : `.coding-project-browser.is-editor-panel .project-file-item[title="${readme.replaceAll('"', '\\"')}"]`;
            const fileOpened = await cdp.evaluateWith(function (selector) {
              const item = document.querySelector(selector);
              if (!item) return false;
              item.scrollIntoView({ block: "center", inline: "nearest" });
              item.click();
              return true;
            }, fileSelector);
            if (!fileOpened) throw new Error(`The visible project file row for ${readme} was not available.`);
            const selectedFileReady = await cdp.evaluateWith(async function (expectedFile) { let stable = 0; for (let i = 0; i < 80; i++) { const item = [...document.querySelectorAll('.project-file-item')].find((candidate) => candidate.title === expectedFile && candidate.getBoundingClientRect().width > 0 && candidate.getBoundingClientRect().height > 0); const heading = document.querySelector('.file-editor-heading'); if (item?.getAttribute('aria-current') === 'page' || heading) stable += 1; else stable = 0; if (stable >= 3) return true; await new Promise((r) => setTimeout(r, 50)); } return false; }, readme);
            if (!selectedFileReady) throw new Error(`Selecting ${readme} from the project file list did not update the active file.`);
          }
          const editorAlreadyActive = await cdp.evaluate(`(() => { const panel = document.querySelector('.coding-project-browser.is-editor-panel'); return Boolean(panel && panel.getBoundingClientRect().width > 0 && panel.getBoundingClientRect().height > 0 && !panel.classList.contains('is-empty-editor')); })()`);
          const editorWorkspaceTab = editorAlreadyActive ? false : await cdp.evaluate(`(() => { const button = [...document.querySelectorAll('.coding-secondary-tab-group .workspace-tab-select')].find((item) => item.textContent?.trim() === 'Editor'); button?.click(); return Boolean(button); })()`);
          if (editorWorkspaceTab) {
            const editorWorkspaceReady = await cdp.evaluate(`(async () => { for (let i = 0; i < 60; i++) { const panel = document.querySelector('.coding-project-browser.is-editor-panel'); if (panel && panel.getBoundingClientRect().width > 0 && panel.getBoundingClientRect().height > 0) return true; await new Promise((r) => setTimeout(r, 50)); } return false; })()`);
            if (!editorWorkspaceReady) throw new Error("The Coding workspace could not activate its Editor page before the Monaco acceptance path.");
          }
          const editorReady = await cdp.evaluate(`(async () => { for (let i = 0; i < 100; i++) { if (document.querySelector('.monaco-editor-shell .monaco-editor') && document.querySelector('.file-editor-heading')) return true; await new Promise((r) => setTimeout(r, 75)); } return false; })()`);
          if (!editorReady) throw new Error(`Coding workflow did not load Monaco beside its chat thread: ${JSON.stringify({ readme, filesWorkspaceTab, ...(await cdp.evaluate(`(() => ({ title: document.title, mode: document.querySelector('.sidebar-agent-trigger strong')?.textContent?.trim(), selectedFile: document.querySelector('.file-editor-heading span')?.textContent, activeTabs: [...document.querySelectorAll('.coding-secondary-tab-group .workspace-tab')].map((tab) => ({ label: tab.querySelector('.workspace-tab-select')?.textContent?.trim(), active: tab.classList.contains('is-active') })), files: [...document.querySelectorAll('.project-file-item')].map((item) => { const rect = item.getBoundingClientRect(); return { text: item.innerText, title: item.title, rect: [rect.x, rect.y, rect.width, rect.height], display: getComputedStyle(item).display }; }), workspace: document.querySelector('.coding-session-grid')?.className, editor: document.querySelector('#coding-files-workspace')?.outerHTML.slice(0, 300), empty: document.querySelector('.project-file-preview')?.innerText }))()`))})}`);
          if (process.env.UI_MATRIX_CAPTURE === "1" && width === 1440 && height === 900) {
            fs.mkdirSync(captureDirectory, { recursive: true });
            const screenshot = await cdp.send("Page.captureScreenshot", { format: "png" });
            fs.writeFileSync(path.join(captureDirectory, "coding-project-session-1440.png"), Buffer.from(screenshot.data, "base64"));
          }
          if (process.env.UI_MATRIX_SKIP_CODING_EDIT !== "1") {
          const editorBaseline = await cdp.evaluateWith(async function (projectId) {
            const response = await window.skaiAgent.request("project.file.read", { id: projectId, relativePath: "README.md" });
            return response.ok ? { ok: true, hash: response.result?.hash ?? null, content: response.result?.content ?? null } : { ok: false, error: response.error?.message ?? "Could not read the seeded README before editing." };
          }, codingProjectId);
          if (!editorBaseline?.ok || typeof editorBaseline.content !== "string" || !editorBaseline.content) throw new Error(`The Monaco acceptance fixture could not establish a baseline README content: ${JSON.stringify(editorBaseline)}`);
          await cdp.evaluate(`(() => { const workspace = document.querySelector('.coding-session-grid'); if (workspace) workspace.scrollTop = workspace.scrollHeight; return 1; })()`);
          await clickInRenderer(cdp, ".monaco-editor");
          // Monaco renders a hidden textarea as its input surface. Focus it
          // explicitly after the visual click so keyboard events update the
          // model (and therefore React's draft state), not only the view layer.
          await cdp.evaluate(`document.querySelector('.monaco-editor textarea.inputarea')?.focus(); true`);
          await cdp.send("Input.dispatchKeyEvent", { type: "keyDown", key: "End", code: "End", modifiers: 2 });
          await cdp.send("Input.dispatchKeyEvent", { type: "keyUp", key: "End", code: "End", modifiers: 2 });
          // Drive Monaco through keyboard events instead of Input.insertText.
          // Chromium's insertText path can repaint Monaco's view without
          // delivering the model-content event that @monaco-editor/react uses
          // to update the controlled draft in React.
          const smokeEdit = "\n\nTemporary smoke edit for the isolated workspace.";
          for (const character of smokeEdit) {
            if (character === "\n") {
              await cdp.send("Input.dispatchKeyEvent", { type: "keyDown", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13 });
              await cdp.send("Input.dispatchKeyEvent", { type: "keyUp", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13 });
            } else {
              await cdp.send("Input.dispatchKeyEvent", { type: "char", key: character, text: character, unmodifiedText: character });
            }
            // Let Monaco process each browser key event before the next one;
            // otherwise a long synthetic edit can drop characters under load.
            await sleep(40);
          }
          const draftReady = await cdp.evaluate(`(async () => { for (let i = 0; i < 30; i++) { if (document.querySelector('#coding-file-editor button:last-child')?.disabled === false) return true; await new Promise((r) => setTimeout(r, 50)); } return false; })()`);
          if (!draftReady) throw new Error(`Monaco did not accept the isolated edit: ${JSON.stringify(await cdp.evaluate(`(() => { const selectors = ['.app-main','.app-content','.coding-session-grid','.coding-project-browser','.project-file-layout','.file-editor-panel','.monaco-editor-shell','.monaco-editor','.monaco-editor .view-lines']; return { viewport: [innerWidth, innerHeight], widths: Object.fromEntries(selectors.map((selector) => { const element = document.querySelector(selector); const rect = element?.getBoundingClientRect(); return [selector, rect && { x: rect.x, y: rect.y, w: rect.width, h: rect.height, client: [element.clientWidth, element.clientHeight], scroll: [element.scrollWidth, element.scrollHeight] }]; })), file: document.querySelector('#coding-file-editor')?.innerText, editor: document.querySelector('.monaco-editor')?.innerText?.slice(0, 140), active: document.activeElement?.outerHTML?.slice(0, 120), buttons: [...document.querySelectorAll('#coding-file-editor button')].map((button) => ({ text: button.innerText, disabled: button.disabled })) }; })()`))}`);
          const reviewButtonState = await cdp.evaluate(`(() => { const root = document.querySelector('#coding-file-editor'); return { heading: root?.innerText ?? null, buttons: [...(root?.querySelectorAll('button') ?? [])].map((button) => ({ text: button.innerText.trim(), disabled: button.disabled })), editor: document.querySelector('.monaco-editor .view-lines')?.innerText?.slice(0, 160) ?? null, selectedFile: document.querySelector('.file-editor-heading span')?.textContent ?? null, workspace: document.querySelector('.coding-session-grid')?.className ?? null }; })()`);
          if (!reviewButtonState.buttons.some((button) => button.text === "Review diff" && !button.disabled)) throw new Error(`The isolated Monaco edit did not enable Review diff: ${JSON.stringify(reviewButtonState)}`);
          const reviewDiffClicked = await cdp.evaluate(`(() => { const button = [...document.querySelectorAll('#coding-file-editor button')].find((item) => item.textContent?.trim() === 'Review diff' && !item.disabled); if (!button) return false; button.click(); return true; })()`);
          if (!reviewDiffClicked) throw new Error("The isolated Monaco editor did not expose an enabled Review diff action.");
          if (process.env.UI_MATRIX_CAPTURE === "1" && width === 1440 && height === 900) {
            fs.mkdirSync(captureDirectory, { recursive: true });
            const screenshot = await cdp.send("Page.captureScreenshot", { format: "png" });
            fs.writeFileSync(path.join(captureDirectory, "coding-project-diff-1440.png"), Buffer.from(screenshot.data, "base64"));
          }
          const diffReady = await cdp.evaluate(`(async () => { for (let i = 0; i < 80; i++) { if (document.querySelector('.coding-diff-cell.is-added') && document.querySelector('.coding-diff-cell.is-removed') && document.querySelectorAll('.coding-diff-line > .coding-diff-cell').length >= 2 && document.querySelector('.coding-diff-header')?.innerText.includes('Original') && document.querySelector('.coding-diff-header')?.innerText.includes('Working copy')) return true; await new Promise((r) => setTimeout(r, 50)); } return false; })()`);
          if (!diffReady) throw new Error(`Review diff did not render a side-by-side comparison with additions and removals beside the Coding Agent thread: ${JSON.stringify(await cdp.evaluate(`(() => ({ heading: document.querySelector('#coding-file-editor')?.innerText, editorText: document.querySelector('.monaco-editor .view-lines')?.innerText?.slice(0,160), shell: document.querySelector('.coding-diff-preview')?.innerText, buttons: [...document.querySelectorAll('#coding-file-editor button')].map((button) => ({ text: button.innerText, disabled: button.disabled })) }))()`))}`);
          const diffContainsSmokeEdit = await cdp.evaluate(`([...document.querySelectorAll('.coding-diff-cell.is-added code')].some((cell) => cell.textContent?.includes('Temporary smoke edit for the isolated workspace.')))`);
          if (!diffContainsSmokeEdit) throw new Error("The Monaco working-copy diff did not preserve the exact isolated edit text.");
          const reviewLayout = await cdp.evaluate(`(() => { const thread = document.querySelector('.project-thread-panel')?.getBoundingClientRect(); const editor = document.querySelector('.coding-project-browser')?.getBoundingClientRect(); return { thread: thread?.width ?? 0, editor: editor?.width ?? 0 }; })()`);
          if (width >= 1100 && reviewLayout.editor <= reviewLayout.thread) {
            const reviewGrid = await cdp.evaluate(`(() => { const grid = document.querySelector('.coding-session-grid'); const style = grid ? getComputedStyle(grid) : null; return { className: grid?.className ?? '', columns: style?.gridTemplateColumns ?? '', areas: style?.gridTemplateAreas ?? '' }; })()`);
            throw new Error(`The Coding change view did not give its side-by-side diff more room than chat: ${JSON.stringify({ ...reviewLayout, grid: reviewGrid })}`);
          }
          const threadStillVisible = await cdp.evaluate(`Boolean(document.querySelector('.project-thread-panel .chat-page.is-coding-agent'))`);
          if (!threadStillVisible) throw new Error("Opening the file diff hid the Coding Agent conversation.");
          await clickButtonText(cdp, "Editor", "#coding-file-editor");
          const editorRestored = await cdp.evaluate(`(async () => { for (let i = 0; i < 80; i++) { if (document.querySelector('.monaco-editor-shell .monaco-editor')) return true; await new Promise((r) => setTimeout(r, 50)); } return false; })()`);
          if (!editorRestored) throw new Error("Switching back from Review diff did not restore Monaco editor.");
          await sleep(350);
          const saveClicked = await cdp.evaluate(`(() => { const button = [...document.querySelectorAll('#coding-file-editor button')].find((item) => item.textContent?.trim() === 'Save edit'); if (!button || button.disabled) return false; button.click(); return true; })()`);
          if (!saveClicked) throw new Error("The isolated Monaco editor did not expose an enabled Save edit action.");
          let undoReady = await cdp.evaluate(`(async () => { for (let i = 0; i < 100; i++) { const undo = [...document.querySelectorAll('#coding-file-editor button')].find((button) => button.textContent?.trim() === 'Undo'); if (undo && !undo.disabled) return true; await new Promise((r) => setTimeout(r, 50)); } return false; })()`);
          // Under a heavily loaded packaged launch, Chromium can deliver the
          // synthetic DOM click before React's delegated listener has resumed
          // after the pane reflow. Exercise the same user-facing save shortcut
          // once as a deterministic recovery, then keep the Undo assertion.
          if (!undoReady) {
            await cdp.evaluate(`window.dispatchEvent(new KeyboardEvent('keydown', { key: 's', code: 'KeyS', ctrlKey: true, bubbles: true })); true`);
            undoReady = await cdp.evaluate(`(async () => { for (let i = 0; i < 100; i++) { const undo = [...document.querySelectorAll('#coding-file-editor button')].find((button) => button.textContent?.trim() === 'Undo'); if (undo && !undo.disabled) return true; await new Promise((r) => setTimeout(r, 50)); } return false; })()`);
          }
          if (!undoReady) throw new Error(`Saving the isolated Monaco edit did not enable Undo: ${JSON.stringify(await cdp.evaluate(`(async () => { const projects = await window.skaiAgent.request('projects.list', {}); const project = projects.ok ? projects.result.find((item) => item.name === 'Revision 4 coding fixture') : null; const read = project ? await window.skaiAgent.request('project.file.read', { id: project.id, relativePath: 'README.md' }) : null; return { buttons: [...document.querySelectorAll('#coding-file-editor button')].map((button) => ({ text: button.textContent?.trim(), disabled: button.disabled })), heading: document.querySelector('#coding-file-editor')?.innerText, selectedFile: document.querySelector('.file-editor-heading span')?.textContent ?? null, editorText: document.querySelector('.monaco-editor .view-lines')?.innerText?.slice(0, 220) ?? null, alerts: [...document.querySelectorAll('[role="alert"], [role="status"]')].map((item) => item.innerText).filter(Boolean), project: project ? { id: project.id, folderPaths: project.folderPaths } : null, read: read ? { ok: read.ok, error: read.error, hash: read.result?.hash, content: read.result?.content?.slice(0, 220) } : null }; })()`))}`);
          const saveConfirmation = await cdp.evaluate(`document.querySelector('.file-save-confirmation[role="status"]')?.textContent?.trim() ?? null`);
          if (!saveConfirmation || !saveConfirmation.includes('Saved README.md')) throw new Error(`Saving the editor did not show confirmation beside the active file tab: ${JSON.stringify(saveConfirmation)}`);
          const persistedEdit = await cdp.evaluateWith(async function (projectId) {
            const response = await window.skaiAgent.request("project.file.read", { id: projectId, relativePath: "README.md" });
            return response.ok ? response.result?.content ?? null : null;
          }, codingProjectId);
          if (typeof persistedEdit !== "string" || !persistedEdit.includes("Temporary smoke edit for the isolated workspace.")) throw new Error(`Save reported success but the Agent Host did not persist the Monaco working copy: ${JSON.stringify({ persistedLength: typeof persistedEdit === "string" ? persistedEdit.length : null, persistedTail: typeof persistedEdit === "string" ? persistedEdit.slice(-220) : null })}`);
          await cdp.evaluate(`([...document.querySelectorAll('#coding-file-editor button')].find((button) => button.textContent?.trim() === 'Undo')?.click(), 1)`);
          const undoRestoredFile = await cdp.evaluate(`(async () => { for (let i = 0; i < 100; i++) { const buttons = [...document.querySelectorAll('#coding-file-editor button')]; const undo = buttons.find((button) => button.textContent?.trim() === 'Undo'); const save = buttons.find((button) => button.textContent?.trim() === 'Save edit'); const editor = document.querySelector('.monaco-editor-shell .monaco-editor'); if (editor && undo?.disabled && save?.disabled) return true; await new Promise((r) => setTimeout(r, 75)); } return false; })()`);
          if (!undoRestoredFile) throw new Error(`Undo did not return the Coding workspace to a clean editor state: ${JSON.stringify(await cdp.evaluate(`(() => ({ editor: document.querySelector('.monaco-editor')?.innerText?.slice(0, 180), heading: document.querySelector('#coding-file-editor')?.innerText, buttons: [...document.querySelectorAll('#coding-file-editor button')].map((button) => ({ text: button.textContent?.trim(), disabled: button.disabled })) }))()`))}`);
          const undoContent = await cdp.evaluateWith(async function (projectId) {
            const response = await window.skaiAgent.request("project.file.read", { id: projectId, relativePath: "README.md" });
            return response.ok ? response.result?.content ?? null : null;
          }, codingProjectId);
          if (undoContent !== editorBaseline.content) throw new Error(`Undo returned a clean UI state but did not restore the original README content: ${JSON.stringify({ expectedLength: editorBaseline.content.length, actualLength: typeof undoContent === "string" ? undoContent.length : null, actualTail: typeof undoContent === "string" ? undoContent.slice(-220) : null })}`);
          console.log(`[monaco-edit-persistence] ${JSON.stringify({ baselineHash: editorBaseline.hash, persisted: true, undoRestored: true })}`);
          }
          if (exerciseGitReview) {
            await clickInRenderer(cdp, '.coding-pane-tab-strip button[aria-label="Add to split"], .coding-split-launcher button[aria-label="Add to split"]');
            const filesChangesChoice = await cdp.evaluate(`(async () => { for (let i = 0; i < 30; i++) { const item = [...document.querySelectorAll('.overflow-menu-item')].find((entry) => entry.textContent?.trim() === 'Files & Changes'); if (item) { item.click(); return true; } await new Promise((resolve) => setTimeout(resolve, 25)); } return false; })()`);
            if (!filesChangesChoice) throw new Error('The Coding workspace did not expose Files & Changes as a pane to add to the split.');
            const changesViewSelected = await cdp.evaluate(`(async () => { for (let i = 0; i < 80; i++) { const panel = document.querySelector('.coding-project-browser.is-files-changes-panel'); const button = [...(panel?.querySelectorAll('.coding-files-changes-switch button') ?? [])].find((item) => item.textContent?.trim().startsWith('Changes')); if (button) { if (button.getAttribute('aria-pressed') !== 'true') button.click(); for (let attempt = 0; attempt < 30; attempt++) { const current = [...(document.querySelector('.coding-project-browser.is-files-changes-panel')?.querySelectorAll('.coding-files-changes-switch button') ?? [])].find((item) => item.textContent?.trim().startsWith('Changes')); if (current?.getAttribute('aria-pressed') === 'true') return true; await new Promise((resolve) => setTimeout(resolve, 25)); } return false; } await new Promise((resolve) => setTimeout(resolve, 25)); } return false; })()`);
            if (!changesViewSelected) throw new Error(`The Files & Changes pane did not expose its Changes view: ${JSON.stringify(await cdp.evaluate(`(() => ({ panel: document.querySelector('.coding-project-browser.is-files-changes-panel')?.innerText ?? null, switches: [...(document.querySelector('.coding-project-browser.is-files-changes-panel')?.querySelectorAll('.coding-files-changes-switch button') ?? [])].map((item) => ({ label: item.textContent?.trim(), pressed: item.getAttribute('aria-pressed') })), activeTabs: [...document.querySelectorAll('.coding-pane-tab-strip .workspace-tab.is-active')].map((item) => item.innerText) }))()`))}`);
            await clickInRenderer(cdp, '.coding-pane-tab-strip button[aria-label="Add to split"]');
            const activityChoice = await cdp.evaluate(`(async () => { for (let i = 0; i < 30; i++) { const item = [...document.querySelectorAll('.overflow-menu-item')].find((entry) => entry.textContent?.trim() === 'Activity'); if (item) { item.click(); return true; } await new Promise((resolve) => setTimeout(resolve, 25)); } return false; })()`);
            if (!activityChoice) throw new Error('The Coding workspace did not expose Activity so the seeded project check could be loaded.');
            const refreshChecks = await cdp.evaluate(`(async () => { for (let i = 0; i < 40; i++) { const button = [...document.querySelectorAll('.coding-task-inspector-section button')].find((item) => item.textContent?.trim() === 'Refresh checks'); if (button) { button.click(); return true; } await new Promise((resolve) => setTimeout(resolve, 25)); } return false; })()`);
            if (!refreshChecks) throw new Error('The Coding Activity pane did not expose Refresh checks.');
            const detectedProjectCheck = await cdp.evaluate(`(async () => { for (let i = 0; i < 80; i++) { const select = document.querySelector('.coding-task-inspector-section .coding-verification-controls label:nth-child(2) select'); if (select?.options.length > 1) return { available: true, label: select.options[1].textContent?.trim() ?? '' }; await new Promise((resolve) => setTimeout(resolve, 50)); } const section = document.querySelector('.coding-task-inspector-section'); return { available: false, details: section?.innerText ?? null }; })()`);
            if (!detectedProjectCheck.available) throw new Error(`The seeded package test was not detected for Git review coverage: ${JSON.stringify(detectedProjectCheck)}`);
            const filesChangesRestored = await cdp.evaluate(`(async () => { const tab = [...document.querySelectorAll('.coding-pane-tab-strip .workspace-tab-select')].find((item) => item.textContent?.trim().startsWith('Files & Changes')); if (!tab) return false; tab.click(); for (let i = 0; i < 40; i++) { const panel = document.querySelector('.coding-project-browser.is-files-changes-panel'); const button = [...(panel?.querySelectorAll('.coding-files-changes-switch button') ?? [])].find((item) => item.textContent?.trim().startsWith('Changes')); if (panel && button) { if (button.getAttribute('aria-pressed') !== 'true') button.click(); for (let j = 0; j < 30; j++) { const current = [...(document.querySelector('.coding-project-browser.is-files-changes-panel')?.querySelectorAll('.coding-files-changes-switch button') ?? [])].find((item) => item.textContent?.trim().startsWith('Changes')); if (current?.getAttribute('aria-pressed') === 'true') return true; await new Promise((resolve) => setTimeout(resolve, 25)); } return false; } await new Promise((resolve) => setTimeout(resolve, 25)); } return false; })()`);
            if (!filesChangesRestored) throw new Error('The Coding workspace could not return to the Changes view after loading project checks.');
            const gitChangesReady = await cdp.evaluate(`(async () => { for (let i = 0; i < 100; i++) { if (document.querySelector('.git-change-summary')?.innerText.includes('3 changed files')) return true; await new Promise((r) => setTimeout(r, 75)); } return false; })()`);
            if (!gitChangesReady) throw new Error(`The seeded Git project did not show its three local changes: ${JSON.stringify(await cdp.evaluate(`document.querySelector('.git-change-summary')?.innerText ?? document.body.innerText.slice(0, 300)`))}`);
            const selectedChanges = await cdp.evaluate(`(() => { const rows = [...document.querySelectorAll('.git-change-list li')]; for (const row of rows) { const checkbox = row.querySelector('input[type="checkbox"]'); const shouldSelect = row.innerText.includes('README.md') || row.innerText.includes('src/index.ts'); if (!checkbox) return false; if (checkbox.checked !== shouldSelect) checkbox.click(); } return [...document.querySelectorAll('.git-change-list li')].map((row) => ({ path: row.innerText, checked: row.querySelector('input')?.checked })); })()`);
            if (!Array.isArray(selectedChanges) || selectedChanges.filter((item) => item.checked).length !== 2) throw new Error(`The Git review list did not allow two of three changes to be selected: ${JSON.stringify(selectedChanges)}`);
            const diffReviewStarted = await cdp.evaluate(`(() => { const button = [...(document.querySelector('.git-change-summary')?.querySelectorAll('button') ?? [])].find((item) => item.textContent?.trim() === 'Review diff'); if (!button || button.disabled) return false; button.click(); return true; })()`);
            if (!diffReviewStarted) throw new Error('The selected Git changes did not expose the Review diff action.');
            const gitDiffReady = await cdp.evaluate(`(async () => { for (let i = 0; i < 100; i++) { const diff = document.querySelector('.git-review-workbench')?.innerText ?? ''; if (diff.includes('README.md') && diff.includes('gardenSpacing')) return true; await new Promise((r) => setTimeout(r, 75)); } return false; })()`);
            if (!gitDiffReady) throw new Error(`The selected Git changes did not produce a hunk review: ${JSON.stringify(await cdp.evaluate(`(() => ({ review: document.querySelector('.git-review-workbench')?.innerText ?? 'no diff review', changes: document.querySelector('.git-change-summary')?.innerText, buttons: [...(document.querySelector('.git-change-summary')?.querySelectorAll('button') ?? [])].map((button) => ({ text: button.innerText, disabled: button.disabled })), alerts: [...document.querySelectorAll('[role="alert"], [role="status"]')].map((item) => item.innerText) }))()`))}`);
            const selectedDiffOnly = await cdp.evaluate(`(() => { const diff = document.querySelector('.git-review-workbench')?.innerText ?? ''; return diff.includes('README.md') && diff.includes('gardenSpacing') && !diff.includes('src/plan.ts') && document.querySelectorAll('.git-review-hunk-toggle').length >= 3 && document.querySelectorAll('.git-review-toolbar-options input').length === 3; })()`);
            if (!selectedDiffOnly) throw new Error('The Git diff preview included a file outside the two selected changes.');
            const hunkSelectionReady = await cdp.evaluate(`(() => { const readme = [...document.querySelectorAll('.git-review-file')].find((card) => card.querySelector('.git-review-file-heading')?.innerText.includes('README.md')); const hunks = [...(readme?.querySelectorAll('.git-review-hunk-toggle input') ?? [])]; if (hunks.length < 2) return false; hunks[1].click(); return !hunks[1].checked; })()`);
            if (!hunkSelectionReady) throw new Error('The local Git review did not expose independently selectable hunks.');
            const commentReady = await cdp.evaluate(`(async () => { const line = [...document.querySelectorAll('.git-review-line.is-added')].find((row) => row.innerText.includes('Local review note')); if (!line) return false; line.querySelector('button')?.click(); for (let i = 0; i < 30; i++) { if (document.querySelector('.git-review-comment-form textarea')) return true; await new Promise((r) => setTimeout(r, 25)); } return false; })()`);
            if (!commentReady) throw new Error('The local Git review did not allow an anchored comment on an added line.');
            await cdp.evaluate(`(() => { const form = document.querySelector('.git-review-comment-form'); const textarea = form?.querySelector('textarea'); if (!textarea) return false; Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(textarea, 'Keep the two independent changes reviewed separately.'); textarea.dispatchEvent(new Event('input', { bubbles: true })); form.querySelector('button[type="submit"]')?.click(); return true; })()`);
            const anchoredNote = await cdp.evaluate(`(async () => { for (let i = 0; i < 30; i++) { const note = document.querySelector('.git-review-note')?.innerText ?? ''; if (note) return note; await new Promise((r) => setTimeout(r, 25)); } return ''; })()`);
            if (!anchoredNote.includes('README.md') || !anchoredNote.includes('anchored')) throw new Error(`The review comment did not keep its file/line anchor: ${anchoredNote}`);
            const reviewEnhancementsReady = await cdp.evaluate(`(() => ({ openNote: [...document.querySelectorAll('.git-review-toolbar-options button')].some((button) => button.textContent?.includes('Send 1 open note')), reviewer: [...document.querySelectorAll('.git-review-toolbar-options button')].some((button) => button.textContent?.includes('Ask reviewer agent')), coverage: Boolean(document.querySelector('.git-review-check-coverage')), history: Boolean(document.querySelector('.git-review-note-actions details')) }))()`);
            if (!reviewEnhancementsReady.openNote || !reviewEnhancementsReady.reviewer || !reviewEnhancementsReady.coverage || !reviewEnhancementsReady.history) throw new Error(`The Git review enhancements were not visible: ${JSON.stringify(reviewEnhancementsReady)}`);
            await cdp.evaluate(`(() => { const resolve = [...document.querySelectorAll('.git-review-note-actions button')].find((button) => button.textContent?.trim() === 'Resolve'); resolve?.click(); return Boolean(resolve); })()`);
            const resolvedNoteVisible = await cdp.evaluate(`document.querySelector('.git-review-note')?.innerText?.includes('resolved') === true`);
            if (!resolvedNoteVisible) throw new Error('Review note resolution history did not persist its resolved status.');
            if (process.env.UI_MATRIX_CAPTURE === '1' && width === 1440 && height === 900) {
              fs.mkdirSync(captureDirectory, { recursive: true });
              await cdp.evaluate(`(() => { for (const selector of ['.git-review-workbench', '.git-review-file-list', '.git-change-summary']) { const element = document.querySelector(selector); if (element) element.scrollTop = 0; } return true; })()`);
              const screenshot = await cdp.send('Page.captureScreenshot', { format: 'png' });
              fs.writeFileSync(path.join(captureDirectory, 'coding-git-review-1440.png'), Buffer.from(screenshot.data, 'base64'));
            }
            const commitMessageSet = await cdp.evaluate(`(() => { const input = document.querySelector('.git-review-actions input[aria-label="Local Git commit message"]'); if (!input) return false; Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, 'Review selected garden changes'); input.dispatchEvent(new Event('input', { bubbles: true })); input.dispatchEvent(new Event('change', { bubbles: true })); return true; })()`);
            if (!commitMessageSet) throw new Error('The local Git review did not expose its commit message field.');
            await clickButtonText(cdp, 'Commit 2 selected · selected hunks', '.git-review-actions');
            const selectedCommitReady = await cdp.evaluate(`(async () => { for (let i = 0; i < 100; i++) { const summary = document.querySelector('.git-change-summary')?.innerText ?? ''; const rows = [...document.querySelectorAll('.git-change-list li')].map((row) => row.innerText).join(' '); if (summary.includes('2 changed files') && rows.includes('README.md') && rows.includes('src/plan.ts') && !rows.includes('src/index.ts')) return true; await new Promise((r) => setTimeout(r, 100)); } return false; })()`);
            if (!selectedCommitReady) throw new Error(`Committing selected hunks did not leave the excluded hunk and unselected file in the workspace: ${JSON.stringify(await cdp.evaluate(`(() => ({ summary: document.querySelector('.git-change-summary')?.innerText, rows: [...document.querySelectorAll('.git-change-list li')].map((row) => row.innerText) }))()`))}`);
            await cdp.evaluate(`(() => { for (const element of document.querySelectorAll('*')) if (element.scrollTop) element.scrollTop = 0; window.scrollTo(0, 0); return 1; })()`);
          }
        }
        if (route === "persona-workshop" && process.env.UI_MATRIX_EXERCISE_PERSONA === "1" && !personaWorkflowExercised) {
          const personaReady = await cdp.evaluate(`(async () => { for (let i = 0; i < 60; i++) { if (document.querySelector('.persona-library-picker > button')) return true; await new Promise((r) => setTimeout(r, 100)); } return false; })()`);
          if (!personaReady) throw new Error("Persona workflow did not load the seeded persona list.");
          await cdp.evaluate(`([...document.querySelectorAll('.persona-library-picker > button')].find((button) => button.querySelector('strong')?.textContent?.trim() === 'Release Engineer')?.click(), 1)`);
          const selectedPersona = await cdp.evaluate(`document.querySelector('.persona-library-detail h2')?.textContent?.trim()`);
          if (selectedPersona !== "Release Engineer") throw new Error(`Persona profile selection failed: ${selectedPersona}`);
          await clickButtonContainingText(cdp, "All conversations", ".persona-workshop-nav");
          const threadListReady = await cdp.evaluate(`(async () => { for (let i = 0; i < 60; i++) { if ([...document.querySelectorAll('.persona-thread-list button')].some((button) => button.innerText.includes('Release readiness check-in'))) return true; await new Promise((r) => setTimeout(r, 50)); } return false; })()`);
          if (!threadListReady) throw new Error("The seeded persona conversation did not appear in All conversations.");
          const archivedVisible = await cdp.evaluate(`([...document.querySelectorAll('.persona-thread-list button')].some((button) => button.innerText.includes('Archived persona fixture')))`);
          if (archivedVisible) throw new Error("Archived persona conversations reappeared in the active Persona Workshop list.");
          await clickButtonContainingText(cdp, "Release readiness check-in", ".persona-thread-list");
          const seededChatReady = await cdp.evaluate(`(async () => { for (let i = 0; i < 60; i++) { if (document.querySelectorAll('.persona-chat-message').length >= 2) return true; await new Promise((r) => setTimeout(r, 50)); } return false; })()`);
          const seededChat = await cdp.evaluate(`(() => ({ title: document.querySelector('.persona-chat-content h1')?.textContent?.trim(), messages: [...document.querySelectorAll('.persona-chat-message p')].map((item) => item.textContent?.trim()).filter(Boolean), composer: Boolean(document.querySelector('.persona-chat-composer textarea')) }))()`);
          if (!seededChatReady || seededChat.title !== "Release readiness check-in" || !seededChat.messages.some((message) => message.includes("focused readiness check")) || !seededChat.composer) throw new Error(`The saved persona conversation did not render its turns and composer: ${JSON.stringify(seededChat)}`);
          if (process.env.UI_MATRIX_CAPTURE === "1") {
            fs.mkdirSync(captureDirectory, { recursive: true });
            const screenshot = await cdp.send("Page.captureScreenshot", { format: "png" });
            fs.writeFileSync(path.join(captureDirectory, `persona-chat-seeded-${width}.png`), Buffer.from(screenshot.data, "base64"));
          }
          await clickButtonText(cdp, "Persona library", ".persona-workshop-nav");
          const libraryRestored = await cdp.evaluate(`(async () => { for (let i = 0; i < 60; i++) { if (document.querySelector('.persona-library-picker')) return true; await new Promise((r) => setTimeout(r, 50)); } return false; })()`);
          if (!libraryRestored) throw new Error("Persona library did not return after opening the seeded conversation.");
          const restoredLibraryPersona = await cdp.evaluate(`document.querySelector('.persona-library-detail h2')?.textContent?.trim()`);
          if (restoredLibraryPersona !== "Release Engineer") throw new Error(`Returning from the persona thread selected the wrong library profile: ${restoredLibraryPersona}`);
          const duplicateControl = await cdp.evaluate(`([...document.querySelectorAll('.persona-library-profile-actions button')].find((button) => button.textContent?.trim() === 'Duplicate')?.click(), Boolean([...document.querySelectorAll('.persona-library-profile-actions button')].find((button) => button.textContent?.trim() === 'Duplicate')))`);
          if (!duplicateControl) throw new Error('Persona details did not expose the Duplicate workflow.');
          const personaCopyReady = await cdp.evaluate(`(async () => { for (let i = 0; i < 60; i++) { if (document.querySelector('.persona-library-detail h2')?.textContent?.trim() === 'Release Engineer copy') return true; await new Promise((r) => setTimeout(r, 50)); } return false; })()`);
          if (!personaCopyReady) throw new Error('Duplicating a persona did not select the new profile in the library.');
          const personaCopy = await cdp.evaluate(`(async () => { const response = await window.skaiAgent.request('persona.list'); const personas = response.ok ? response.result.personas : []; const copy = personas.find((item) => item.name === 'Release Engineer copy'); return copy && { id: copy.id, continuity: copy.personalContinuityEnabled, sourceCount: copy.sources.length, roles: copy.roles, scope: document.querySelector('.persona-library-effective-scope')?.innerText }; })()`);
          if (!personaCopy?.id || personaCopy.continuity || !personaCopy.roles || personaCopy.scope?.includes('no project-file, shell, or tool access') !== true) throw new Error(`Persona duplication did not copy its profile safely or explain its effective scope: ${JSON.stringify(personaCopy)}`);
          const personaWorkflow = await cdp.evaluate(`(() => ({ sandbox: Boolean(document.querySelector('.persona-test-sandbox')), provenance: Boolean(document.querySelector('.persona-instruction-provenance')), exportButton: [...document.querySelectorAll('button')].some((button) => button.textContent.trim() === 'Export definition') }))()`);
          if (!personaWorkflow.sandbox || !personaWorkflow.provenance || !personaWorkflow.exportButton) throw new Error(`Persona preview, provenance, and export controls did not render: ${JSON.stringify(personaWorkflow)}`);
          if (process.env.UI_MATRIX_CAPTURE === "1" && width === 1440 && height === 900) {
            fs.mkdirSync(captureDirectory, { recursive: true });
            const screenshot = await cdp.send("Page.captureScreenshot", { format: "png" });
            fs.writeFileSync(path.join(captureDirectory, "persona-library-duplicate-1440.png"), Buffer.from(screenshot.data, "base64"));
          }
          await clickButtonText(cdp, "New persona");
          const starterReady = await cdp.evaluate(`(async () => { for (let i = 0; i < 60; i++) { if (document.querySelector('.persona-starter-templates')) return true; await new Promise((r) => setTimeout(r, 50)); } return false; })()`);
          if (!starterReady) throw new Error('The persona create page did not show starter templates.');
          await clickButtonText(cdp, "From my own material", ".persona-mode-tabs");
          const compositionReady = await cdp.evaluate(`(() => ({ card: Boolean(document.querySelector('.persona-composition-card')), scope: Boolean([...document.querySelectorAll('select')].find((select) => [...select.options].some((option) => option.textContent === 'Selected project'))), skills: Boolean(document.querySelector('.persona-skill-grid')) }))()`);
          if (!compositionReady.card || !compositionReady.scope || !compositionReady.skills) throw new Error(`Persona composition controls did not render: ${JSON.stringify(compositionReady)}`);
          const starterTemplates = await cdp.evaluate(`(() => [...document.querySelectorAll('.persona-starter-templates button')].map((button) => button.textContent.trim()))()`);
          if (!['Coding', 'Research', 'Writing', 'Support'].every((label) => starterTemplates.includes(label))) throw new Error(`Starter persona templates are incomplete: ${JSON.stringify(starterTemplates)}`);
          await clickButtonText(cdp, "Coding", ".persona-starter-templates");
          const codingStarterName = await cdp.evaluate(`document.querySelector('.persona-card-fields input')?.value`);
          if (codingStarterName !== "Coding partner") throw new Error(`Selecting the coding persona template did not prefill its profile: ${codingStarterName}`);
          await clickButtonText(cdp, "Back to Workshop");
          personaWorkflowExercised = true;
        }
        await sleep(process.env.UI_MATRIX_CAPTURE === "1" ? 350 : 120);
        if (process.env.UI_MATRIX_CAPTURE === "1" && (route === "marketplace" || route === "memory")) {
          const settled = await cdp.evaluateWith(async function (pending) { for (let i = 0; i < 60; i++) { if (!document.body.innerText.includes(pending)) return true; await new Promise((r) => setTimeout(r, 100)); } return !document.body.innerText.includes(pending); }, route === "memory" ? "Loading memory…" : "Loading Marketplace…");
          if (!settled) console.warn(`[capture] #/${route} remained in its loading state after 6 seconds; checking the connected native feature.`);
        }
        if (route === "memory" && process.env.UI_MATRIX_EXERCISE_MEMORY === "1" && width === 1440 && height === 900 && theme === "dark" && collapsed === "false") {
          const noteText = "I prefer clear, practical workflow summaries with the next action stated first.";
          const noteEntered = await cdp.evaluateWith(function (value) { const input = document.querySelector('textarea[aria-label="Memory content"]'); if (!input) return false; Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(input, value); input.dispatchEvent(new Event('input', { bubbles: true })); return true; }, noteText);
          if (!noteEntered) throw new Error("Memory did not expose its explicit note editor.");
          await clickButtonText(cdp, "Save memory", ".memory-editor");
          const noteSaved = await cdp.evaluate(`(async () => { for (let i = 0; i < 60; i++) { if ([...document.querySelectorAll('.memory-entry')].some((entry) => entry.innerText.includes('clear, practical workflow summaries'))) return true; await new Promise((r) => setTimeout(r, 100)); } return false; })()`);
          if (!noteSaved) throw new Error("Saving an explicit memory note did not add it to the saved-memory list.");
          for (const supportingNote of ["Project context should stay scoped to its workspace.", "Use a friendly, direct tone."]) {
            const entered = await cdp.evaluateWith(function (value) { const input = document.querySelector('textarea[aria-label="Memory content"]'); if (!input) return false; Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(input, value); input.dispatchEvent(new Event('input', { bubbles: true })); return true; }, supportingNote);
            if (!entered) throw new Error("Memory did not accept the supporting reference notes.");
            await clickButtonText(cdp, "Save memory", ".memory-editor");
            const noteVisible = await cdp.evaluateWith(async function (value) { for (let i = 0; i < 60; i++) { if ([...document.querySelectorAll('.memory-entry')].some((entry) => entry.innerText.includes(value))) return true; await new Promise((r) => setTimeout(r, 100)); } return false; }, supportingNote);
            if (!noteVisible) throw new Error(`The supporting memory note was not saved: ${supportingNote}`);
          }
          await cdp.evaluate(`(() => { const entry = [...document.querySelectorAll('.memory-entry')].find((item) => item.innerText.includes('clear, practical workflow summaries')); entry?.querySelector('button')?.click(); return Boolean(entry); })()`);
          const selectedNote = await cdp.evaluate(`(() => ({ value: document.querySelector('textarea[aria-label="Memory content"]')?.value, editing: Boolean(document.querySelector('.memory-entry.is-editing')), title: document.querySelector('.memory-editor-heading')?.innerText }))()`);
          if (selectedNote.value !== noteText || !selectedNote.editing || !selectedNote.title?.includes('EDIT NOTE')) throw new Error(`Selecting the saved memory did not restore it to the editor: ${JSON.stringify(selectedNote)}`);
          const referenceDirectory = path.join(__dirname, "..", "docs", "design-review", "workflow-collection", "revision-4");
          fs.mkdirSync(referenceDirectory, { recursive: true });
          await cdp.evaluate(`(() => { for (const element of document.querySelectorAll('*')) if (element.scrollTop) element.scrollTop = 0; if (document.scrollingElement) document.scrollingElement.scrollTop = 0; window.scrollTo(0, 0); return 1; })()`);
          let screenshot = await cdp.send("Page.captureScreenshot", { format: "png" });
          fs.writeFileSync(path.join(referenceDirectory, "evidence-memory-note-1440.png"), Buffer.from(screenshot.data, "base64"));
          await cdp.evaluate(`([...document.querySelectorAll('.memory-view-tabs button')].find((button) => button.textContent.includes('Document corpus'))?.click(), 1)`);
          const corpusReady = await cdp.evaluate(`Boolean(document.querySelector('input[aria-label="Document title"]') && document.querySelector('input[aria-label="Document source"]'))`);
          if (!corpusReady) throw new Error("Memory did not open its separate document-corpus view.");
          const corpusFilled = await cdp.evaluate(`(() => { const set = (selector, value, prototype) => { const input = document.querySelector(selector); if (!input) return false; Object.getOwnPropertyDescriptor(prototype, 'value').set.call(input, value); input.dispatchEvent(new Event('input', { bubbles: true })); return true; }; return set('input[aria-label="Document title"]', 'Workflow acceptance notes', HTMLInputElement.prototype) && set('input[aria-label="Document source"]', 'Revision 4 smoke fixture', HTMLInputElement.prototype) && set('textarea[aria-label="Document content"]', 'Keep the saved workflow note distinct from the local document corpus.', HTMLTextAreaElement.prototype); })()`);
          if (!corpusFilled) throw new Error("The separate document-corpus form could not accept its local fixture.");
          await clickButtonText(cdp, "Add document", ".corpus-panel");
          const corpusSaved = await cdp.evaluate(`(async () => { for (let i = 0; i < 60; i++) { if ([...document.querySelectorAll('.corpus-list .memory-entry')].some((entry) => entry.innerText.includes('Workflow acceptance notes'))) return true; await new Promise((r) => setTimeout(r, 100)); } return false; })()`);
          if (!corpusSaved) throw new Error("Adding the explicit local document did not show it in the corpus list.");
          const corpusSearchSet = await cdp.evaluate(`(() => { const input = document.querySelector('input[aria-label="Search document corpus"]'); if (!input) return false; Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, 'Workflow acceptance'); input.dispatchEvent(new Event('input', { bubbles: true })); return true; })()`);
          if (!corpusSearchSet) throw new Error("The document corpus did not expose its search field.");
          const corpusSearchWorks = await cdp.evaluate(`(async () => { for (let i = 0; i < 60; i++) { if ([...document.querySelectorAll('.corpus-list .memory-entry')].some((entry) => entry.innerText.includes('Workflow acceptance notes'))) return true; await new Promise((r) => setTimeout(r, 100)); } return false; })()`);
          if (!corpusSearchWorks) throw new Error("Searching the local document corpus did not return the matching document.");
          await cdp.evaluate(`(() => { const input = document.querySelector('input[aria-label="Search document corpus"]'); if (!input) return; Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, ''); input.dispatchEvent(new Event('input', { bubbles: true })); })()`);
          await cdp.evaluate(`(() => { for (const element of document.querySelectorAll('*')) if (element.scrollTop) element.scrollTop = 0; if (document.scrollingElement) document.scrollingElement.scrollTop = 0; window.scrollTo(0, 0); return 1; })()`);
          screenshot = await cdp.send("Page.captureScreenshot", { format: "png" });
          fs.writeFileSync(path.join(referenceDirectory, "evidence-memory-corpus-1440.png"), Buffer.from(screenshot.data, "base64"));
          await cdp.evaluate(`document.querySelector('.corpus-list .memory-entry button')?.click()`);
          const corpusRemoved = await cdp.evaluate(`(async () => { for (let i = 0; i < 60; i++) { if (document.querySelector('.corpus-panel')?.innerText.includes('No local documents')) return true; await new Promise((r) => setTimeout(r, 100)); } return false; })()`);
          if (!corpusRemoved) throw new Error("Removing the explicit local document did not clear it from the corpus.");
          console.log(`[memory-workflow] ${JSON.stringify({ notesSaved: 3, noteLength: noteText.length, selectedForEdit: true, documentSaved: true, documentSearch: true, documentRemoved: true })}`);
        }
        if (process.env.UI_MATRIX_CAPTURE === "1" && route === "images") {
          await cdp.evaluate(`(async () => { const panel = document.querySelector('.visuals-runtime-settings'); if (!panel) return true; for (let i = 0; i < 50; i++) { const status = panel.querySelector('.status-badge')?.textContent?.trim().toLowerCase(); if (!status || status !== 'checking') return true; await new Promise((r) => setTimeout(r, 50)); } return true; })()`);
          fs.mkdirSync(captureDirectory, { recursive: true });
          const screenshot = await cdp.send("Page.captureScreenshot", { format: "png" });
          fs.writeFileSync(path.join(captureDirectory, `visuals-workshop-${width}x${height}.png`), Buffer.from(screenshot.data, "base64"));
        }
        if (route === "images" && process.env.UI_MATRIX_EXERCISE_VISUALS === "1" && width === 1440 && height === 900 && theme === "dark" && collapsed === "false") {
          const before = await cdp.evaluate(`(() => { const canvas = document.querySelector('.visuals-stage'); const rect = canvas?.getBoundingClientRect(); const batch = document.querySelector('select[aria-label="Batch generation size"]'); return { canvas: Boolean(canvas && rect?.width > 500 && rect?.height > 250), prompt: Boolean(document.querySelector('#visuals-prompt')), preset: Boolean(document.querySelector('.visuals-presets > summary')), requirements: Boolean(document.querySelector('.visuals-requirements')), batchChoices: batch ? [...batch.options].map((option) => option.value) : [], batchBound: Boolean(batch && [...batch.options].at(-1)?.value === '4') }; })()`);
          if (!before.canvas || !before.prompt || !before.preset || !before.requirements || !before.batchBound || before.batchChoices.length !== 4) throw new Error(`Visuals Workshop did not provide its canvas, activation requirements, preset, and bounded batch controls: ${JSON.stringify(before)}`);
          await clickInRenderer(cdp, '.visuals-more-tools > summary');
          const moreTools = await cdp.evaluate(`(() => { const details = document.querySelector('.visuals-more-tools'); const menu = document.querySelector('.visuals-more-tools-menu'); const strip = document.querySelector('.visuals-toolstrip'); const scroll = document.querySelector('.visuals-toolstrip-scroll'); const rect = menu?.getBoundingClientRect(); const stripRect = strip?.getBoundingClientRect(); const menuStyle = menu ? getComputedStyle(menu) : null; return { open: Boolean(details?.open), buttons: menu?.querySelectorAll('button').length ?? 0, visible: Boolean(menu && rect && rect.width > 0 && rect.height > 0 && menuStyle?.visibility !== 'hidden'), escapesStrip: Boolean(menu && strip && rect && stripRect && (rect.bottom > stripRect.bottom || rect.top < stripRect.top)), scrollBoundary: scroll ? getComputedStyle(scroll).overflowX : null, stripOverflow: strip ? getComputedStyle(strip).overflowX : null }; })()`);
          if (!moreTools.open || moreTools.buttons < 1 || !moreTools.visible || !moreTools.escapesStrip || moreTools.scrollBoundary !== 'auto' || moreTools.stripOverflow !== 'visible') throw new Error(`Visuals Workshop More tools menu was not visible outside the scrolling tool row: ${JSON.stringify(moreTools)}`);
          if (process.env.UI_MATRIX_CAPTURE === "1") {
            fs.mkdirSync(captureDirectory, { recursive: true });
            const screenshot = await cdp.send("Page.captureScreenshot", { format: "png" });
            fs.writeFileSync(path.join(captureDirectory, "visuals-workshop-more-tools-1440.png"), Buffer.from(screenshot.data, "base64"));
          }
          await clickInRenderer(cdp, '.visuals-more-tools > summary');
          await cdp.evaluate(`(() => { const input = document.querySelector('#visuals-prompt'); Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(input, 'A visual preset smoke fixture.'); input.dispatchEvent(new Event('input', { bubbles: true })); return true; })()`);
          await cdp.evaluate(`(() => { const engine = document.querySelector('.visuals-control-summary select'); Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(engine, 'comfyui'); engine.dispatchEvent(new Event('change', { bubbles: true })); const settings = document.querySelector('.visuals-workflow-settings'); settings.open = true; const workflow = document.querySelector('.visuals-workflow-panel textarea'); Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(workflow, '{"1":{"class_type":"CLIPTextEncode","inputs":{"text":"{{prompt}}"}}}'); workflow.dispatchEvent(new Event('input', { bubbles: true })); return true; })()`);
          await clickInRenderer(cdp, '.visuals-presets > summary');
          await cdp.evaluate(`(() => { const input = document.querySelector('.visuals-presets-panel input'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, 'Smoke preset'); input.dispatchEvent(new Event('input', { bubbles: true })); return true; })()`);
          await clickButtonText(cdp, 'Save preset', '.visuals-presets-panel');
          const savedPreset = await cdp.evaluate(`(() => { const presets = JSON.parse(localStorage.getItem('skai.visuals.presets.v1') || '[]'); const preset = presets.find((item) => item.name === 'Smoke preset'); return { present: Boolean(preset), prompt: preset?.prompt, tool: preset?.tool, provider: preset?.provider, workflow: preset?.workflow, canvasStillVisible: Boolean(document.querySelector('.visuals-stage')) }; })()`);
          if (!savedPreset.present || savedPreset.prompt !== 'A visual preset smoke fixture.' || savedPreset.tool !== 'image' || savedPreset.provider !== 'comfyui' || !savedPreset.workflow?.includes('{{prompt}}') || !savedPreset.canvasStillVisible) throw new Error(`Visual generation preset did not persist the active setup while retaining the canvas: ${JSON.stringify(savedPreset)}`);
          await cdp.evaluate(`(() => { const prompt = document.querySelector('#visuals-prompt'); Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(prompt, 'Changed after save.'); prompt.dispatchEvent(new Event('input', { bubbles: true })); const engine = document.querySelector('.visuals-control-summary select'); Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(engine, 'diffusers'); engine.dispatchEvent(new Event('change', { bubbles: true })); return true; })()`);
          await cdp.evaluate(`(() => { const select = document.querySelector('.visuals-presets-panel select'); select.value = [...select.options].find((option) => option.textContent === 'Smoke preset').value; select.dispatchEvent(new Event('change', { bubbles: true })); return true; })()`);
          await cdp.evaluate(`(async () => { for (let i = 0; i < 40; i++) { if (document.querySelector('.visuals-control-summary select')?.value === 'comfyui') break; await new Promise((r) => setTimeout(r, 25)); } const details = document.querySelector('.visuals-workflow-settings'); if (details && !details.open) details.querySelector('summary')?.click(); for (let i = 0; i < 40; i++) { if (document.querySelector('.visuals-workflow-panel textarea')) return true; await new Promise((r) => setTimeout(r, 25)); } return false; })()`);
          const presetRestored = await cdp.evaluate(`(() => ({ prompt: document.querySelector('#visuals-prompt')?.value, provider: document.querySelector('.visuals-control-summary select')?.value, workflow: document.querySelector('.visuals-workflow-panel textarea')?.value }))()`);
          if (presetRestored.prompt !== 'A visual preset smoke fixture.' || presetRestored.provider !== 'comfyui' || !presetRestored.workflow?.includes('{{prompt}}')) throw new Error(`Applying a saved visual preset did not restore its prompt, provider, and workflow: ${JSON.stringify(presetRestored)}`);
          await clickButtonText(cdp, 'Delete preset', '.visuals-presets-panel');
          const presetRemoved = await cdp.evaluate(`!JSON.parse(localStorage.getItem('skai.visuals.presets.v1') || '[]').some((item) => item.name === 'Smoke preset')`);
          if (!presetRemoved) throw new Error('Deleting a visual preset did not remove its local record.');
          await cdp.evaluate(`(() => { for (const selector of ['.visuals-presets', '.visuals-workflow-settings']) { const details = document.querySelector(selector); if (details?.open) details.querySelector('summary')?.click(); } for (const element of document.querySelectorAll('*')) if (element.scrollTop) element.scrollTop = 0; if (document.scrollingElement) document.scrollingElement.scrollTop = 0; window.scrollTo(0, 0); return true; })()`);
          console.log(`[visuals-preset] ${JSON.stringify({ ...before, saved: savedPreset.present, restored: true, deleted: presetRemoved })}`);
        }
        if (route === "chat" && process.env.UI_MATRIX_EXERCISE_CHAT_BASE === "1" && width === 1440 && height === 900 && theme === "dark" && collapsed === "false") {
          const selectedThread = await cdp.evaluate(`(() => { const row = [...document.querySelectorAll('.sidebar-history-row')].find((item) => item.innerText.includes('Plan a simple herb garden')); row?.querySelector('.sidebar-history-item')?.click(); return Boolean(row); })()`);
          if (!selectedThread) throw new Error("The shared-shell smoke could not find its seeded everyday conversation.");
          const threadReady = await cdp.evaluate(`(async () => { for (let i = 0; i < 60; i++) { if (document.querySelector('.chat-message.assistant')?.innerText.includes('Start with basil, thyme, and parsley')) return true; await new Promise((r) => setTimeout(r, 50)); } return false; })()`);
          if (!threadReady) throw new Error("Selecting the seeded recent conversation did not open its everyday Chat thread.");
          const shellState = await cdp.evaluate(`({ active: document.querySelector('.sidebar-history-row.is-active .sidebar-history-item')?.innerText, title: document.querySelector('.chat-heading-copy strong')?.innerText, messages: document.querySelectorAll('.chat-message').length, composer: Boolean(document.querySelector('.composer-card textarea')), rail: Boolean(document.querySelector('.global-rail[aria-label="Global navigation"]')), recent: document.querySelectorAll('.sidebar-history-row').length })`);
          if (!shellState.active?.includes('Plan a simple herb garden') || !shellState.title?.includes('Plan a simple herb garden') || shellState.messages < 2 || !shellState.composer || !shellState.rail || shellState.recent < 4) throw new Error(`The shared-shell and everyday Chat state was incomplete: ${JSON.stringify(shellState)}`);
          if (process.env.UI_MATRIX_EXERCISE_CHAT_COLLABORATION === "1") {
            await cdp.evaluate(`(() => { window.__collaborationDownloads = []; URL.createObjectURL = ((create) => (blob) => { const url = create(blob); window.__collaborationDownloads.push({ url, blob }); return url; })(URL.createObjectURL.bind(URL)); HTMLAnchorElement.prototype.click = function () { const item = window.__collaborationDownloads.at(-1); if (item) item.name = this.download; }; return true; })()`);
            await clickButtonText(cdp, "Share", ".chat-header-actions");
            const shareDialog = await cdp.evaluate(`Boolean(document.querySelector('#chat-local-share-title') && document.querySelector('.chat-share-boundary')?.innerText.includes('Attachments') && document.querySelector('.chat-share-disabled')?.innerText.includes('Live LAN'))`);
            if (!shareDialog) throw new Error("The conversation sharing dialog did not disclose its read-only data boundary and disabled live access.");
            await cdp.evaluate(`document.querySelector('.chat-local-share-dialog .chat-share-form button')?.click(); 1`);
            const snapshot = await cdp.evaluate(`(async () => { for (let i = 0; i < 40; i++) { if (document.querySelector('.chat-share-notice')?.innerText.includes('snapshot downloaded')) break; await new Promise((r) => setTimeout(r, 25)); } const item = window.__collaborationDownloads?.[0]; return item ? { name: item.name, html: await item.blob.text() } : { count: window.__collaborationDownloads?.length ?? -1, notice: document.querySelector('.chat-share-notice')?.innerText ?? null, record: Object.keys(localStorage).filter((key) => key.startsWith('skai.collaboration.local.')), forms: [...document.querySelectorAll('.chat-local-share-dialog')].map((dialog) => ({ open: dialog.open, text: dialog.innerText.slice(0, 400), buttons: [...dialog.querySelectorAll('button')].map((button) => ({ text: button.innerText, disabled: button.disabled, rect: button.getBoundingClientRect().toJSON() })) })), chat: document.querySelector('.chat-heading-copy')?.innerText, activeId: localStorage.getItem('skai.conversation.active') }; })()`);
            if (!snapshot?.name?.endsWith(".html") || !snapshot.html.includes("Content-Security-Policy") || !snapshot.html.includes("textContent") || !snapshot.html.includes("Download a private fork") || !snapshot.html.includes("Start with basil, thyme, and parsley") || snapshot.html.includes("<script>alert")) throw new Error(`The offline snapshot did not include the expected safe, read-only transcript and fork workflow: ${JSON.stringify(snapshot && { name: snapshot.name, count: snapshot.count, notice: snapshot.notice, record: snapshot.record, forms: snapshot.forms, chat: snapshot.chat, activeId: snapshot.activeId, hasCsp: snapshot.html?.includes("Content-Security-Policy"), hasTranscript: snapshot.html?.includes("Start with basil, thyme, and parsley"), hasFork: snapshot.html?.includes("Download a private fork") })}`);
            const share = await cdp.evaluate(`(() => { const key = Object.keys(localStorage).find((item) => item.startsWith('skai.collaboration.local.')); return key ? JSON.parse(localStorage.getItem(key)) : null; })()`);
            const header = String(await cdp.evaluate(`(() => document.querySelector('.chat-share-header-status')?.textContent ?? '')()`));
            if (!header.includes('Shared locally') || !header.includes('Owner: You') || !header.includes('Read-only') || !header.includes('0 participant') || !header.includes('Expires')) throw new Error(`The active collaboration header did not expose owner, access, participant count, and expiration: ${header}`);
            const forkLiteral = snapshot.html.match(/const forkArchive=("(?:\\.|[^"\\])*");document/);
            if (!forkLiteral) throw new Error("The offline snapshot did not embed a parseable private-fork archive.");
            const fork = JSON.parse(JSON.parse(forkLiteral[1]));
            if (fork.length !== 1 || fork[0].ForkedFrom !== share?.conversationId || !fork[0].Id || fork[0].Messages?.length !== 2 || fork[0].Messages.some((message) => message.Attachments)) throw new Error(`The shared private fork did not preserve the transcript in a clean local archive: ${JSON.stringify(fork)}.`);
            if (!share?.shareId || share.participants.length || share.includesUserMessages !== true || share.includesAssistantMessages !== true) throw new Error(`The owner-side share record had unexpected participant or message-selection state: ${JSON.stringify(share)}`);
            const fileSet = await cdp.evaluateWith(function (suggestion) { const input = document.querySelector('.chat-local-share-dialog input[type="file"]'); if (!input) return false; const data = new DataTransfer(); data.items.add(new File([JSON.stringify(suggestion)], 'reviewed-suggestion.json', { type: 'application/json' })); input.files = data.files; input.dispatchEvent(new Event('change', { bubbles: true })); return true; }, { schema: "skai-session-suggestion/v1", shareId: share.shareId, conversationId: share.conversationId, createdAt: new Date().toISOString(), participant: "Review teammate", suggestion: "Please compare the watering options before sending." });
            const previewReady = fileSet && await cdp.evaluate(`(async () => { for (let i = 0; i < 40; i++) { if (document.querySelector('#chat-suggestion-preview-title')) return document.querySelector('.chat-suggestion-preview')?.innerText ?? ''; await new Promise((r) => setTimeout(r, 25)); } return ''; })()`);
            if (!previewReady?.includes("Review teammate") || !previewReady.includes("compare the watering options")) throw new Error(`A valid suggestion file was not shown for owner review: ${previewReady}`);
            await cdp.evaluate(`([...document.querySelectorAll('.chat-suggestion-preview-dialog button')].find((button) => button.textContent?.trim() === 'Add to composer draft')?.click(), 1)`);
            const acceptedSuggestion = await cdp.evaluate(`(async () => { for (let i = 0; i < 40; i++) { const draft = document.querySelector('.composer-card textarea')?.value ?? ''; if (draft.includes('Suggestion from Review teammate:') && draft.includes('compare the watering options')) return { draft, userMessages: document.querySelectorAll('.chat-message.user').length, notice: document.querySelector('.chat-share-notice')?.innerText }; await new Promise((r) => setTimeout(r, 25)); } return null; })()`);
            if (!acceptedSuggestion || acceptedSuggestion.userMessages !== 1 || !acceptedSuggestion.notice?.includes('Review it before sending')) throw new Error(`Accepting a suggestion should only add it to the unsent draft: ${JSON.stringify(acceptedSuggestion)}`);
            await cdp.evaluate(`([...document.querySelectorAll('.chat-local-share-dialog button')].find((button) => button.textContent?.trim() === 'Close sharing')?.click(), 1)`);
            const revoked = await cdp.evaluate(`(() => { const key = Object.keys(localStorage).find((item) => item.startsWith('skai.collaboration.local.')); const item = key && JSON.parse(localStorage.getItem(key)); return Boolean(item?.revokedAt); })()`);
            if (!revoked) throw new Error("Closing sharing did not revoke owner-side suggestion imports.");
            const revokedImport = await cdp.evaluateWith(function (suggestion) { const input = document.querySelector('.chat-local-share-dialog input[type="file"]'); if (!input) return false; const data = new DataTransfer(); data.items.add(new File([JSON.stringify(suggestion)], 'late-suggestion.json', { type: 'application/json' })); input.files = data.files; input.dispatchEvent(new Event('change', { bubbles: true })); return true; }, { schema: "skai-session-suggestion/v1", shareId: share.shareId, conversationId: share.conversationId, createdAt: new Date().toISOString(), participant: "Late teammate", suggestion: "This must be rejected after the owner closes sharing." });
            const revokedRejected = revokedImport && await cdp.evaluate(`(async () => { for (let i = 0; i < 40; i++) { const notice = document.querySelector('.chat-share-notice')?.innerText ?? ''; if (notice.includes('inactive') || notice.includes('too large')) return !document.querySelector('#chat-suggestion-preview-title'); await new Promise((r) => setTimeout(r, 25)); } return false; })()`);
            if (!revokedRejected) throw new Error("An incoming suggestion was still previewable after owner-side revocation.");
            console.log(`[chat-collaboration] ${JSON.stringify({ snapshot: "offline/read-only and CSP-constrained", excludedContextDisclosed: true, suggestion: "previewed then placed in unsent draft", toolExecution: "not invoked", ownerRevoke: revoked })}`);
          }
          fs.mkdirSync(captureDirectory, { recursive: true });
          let screenshot = await cdp.send("Page.captureScreenshot", { format: "png" });
          fs.writeFileSync(path.join(captureDirectory, "evidence-shared-workspace-shell-1440.png"), Buffer.from(screenshot.data, "base64"));
          fs.writeFileSync(path.join(captureDirectory, "evidence-everyday-chat-thread-1440.png"), Buffer.from(screenshot.data, "base64"));
          await clickInRenderer(cdp, ".new-chat-button");
          const startReady = await cdp.evaluate(`(() => { const buttons = [...document.querySelectorAll('.chat-start-actions button')]; return Boolean(document.querySelector('.chat-start-screen h2') && buttons.length === 2 && buttons.every((button) => { const r = button.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(button).display !== 'none'; }) && document.querySelector('.composer-card textarea')); })()`);
          if (!startReady) throw new Error("New chat did not show the project/model shortcuts and composer together.");
          screenshot = await cdp.send("Page.captureScreenshot", { format: "png" });
          fs.writeFileSync(path.join(captureDirectory, "evidence-new-chat-and-workspace-start-1440.png"), Buffer.from(screenshot.data, "base64"));
          await clickInRenderer(cdp, ".chat-start-actions button:nth-child(1)");
          const projectShortcut = await cdp.evaluate(`(async () => { for (let i = 0; i < 60; i++) { if (document.querySelector('.project-directory-page')) return true; await new Promise((r) => setTimeout(r, 50)); } return false; })()`);
          if (!projectShortcut) throw new Error(`Open a project did not navigate from the new-chat start screen to Projects: ${JSON.stringify(await cdp.evaluate(`({ page: document.querySelector('.feature-page')?.className, title: document.querySelector('.chat-heading-copy strong')?.innerText, action: document.querySelector('.chat-start-actions button')?.innerText })`))}`);
          await clickInRenderer(cdp, ".global-rail-destinations button[aria-label='Chat']");
          const returnedToStart = await cdp.evaluate(`Boolean(document.querySelector('.chat-start-screen h2'))`);
          if (!returnedToStart) throw new Error("Returning from Projects did not restore the empty Chat start screen.");
          await cdp.evaluate(`document.querySelector('.chat-start-actions button:nth-child(2)')?.click(); 1`);
          const modelShortcut = await cdp.evaluate(`(async () => { for (let i = 0; i < 60; i++) { if (document.querySelector('.models-page')) return true; await new Promise((r) => setTimeout(r, 50)); } return false; })()`);
          if (!modelShortcut) throw new Error(`Choose a model did not navigate from the new-chat start screen to Model Library: ${JSON.stringify(await cdp.evaluate(`({ page: document.querySelector('.feature-page')?.className, title: document.title, actions: document.querySelector('.chat-start-actions')?.innerText })`))}`);
          await clickInRenderer(cdp, ".global-rail-destinations button[aria-label='Chat']");
          console.log(`[chat-base] ${JSON.stringify({ shell: "active conversation and persistent navigation", newChat: "project and model shortcuts", projectShortcut, modelShortcut, ...shellState })}`);
          if (process.env.UI_MATRIX_EXERCISE_COMMAND_WORKFLOWS === "1") {
            const before = await cdp.evaluate(`(() => Object.fromEntries(['skai.command-workflows.v1','skai.command-workflows.v1.recent','skai.command-workflows.v1.pinned'].map((key) => [key, localStorage.getItem(key)])))()`);
            await cdp.evaluate(`(() => { localStorage.setItem('skai.command-workflows.v1', JSON.stringify({ shortcuts: { palette: 'Ctrl+Shift+J', newChat: 'Ctrl+N', settings: 'Ctrl+,', chat: 'Ctrl+1', coding: 'Ctrl+2', terminal: 'Ctrl+3' }, savedPrompts: [{ id: 'smoke-review-brief', name: 'Review Brief', alias: 'brief', prompt: 'Summarize the decision and list open questions.' }], sendBehavior: 'shift-enter-sends', toolbarLayout: 'compact' })); window.dispatchEvent(new Event('skai-command-workflows-changed')); return true; })()`);
            await cdp.send("Input.dispatchKeyEvent", { type: "keyDown", key: "J", code: "KeyJ", windowsVirtualKeyCode: 74, modifiers: 10 });
            await cdp.send("Input.dispatchKeyEvent", { type: "keyUp", key: "J", code: "KeyJ", windowsVirtualKeyCode: 74, modifiers: 10 });
            const paletteOpened = await cdp.evaluate(`(async () => { for (let i = 0; i < 40; i++) { if (document.querySelector('#command-palette-title')) return true; await new Promise((r) => setTimeout(r, 25)); } return false; })()`);
            if (!paletteOpened) throw new Error("The personalized command palette shortcut did not open the palette.");
            const pinnedVisible = await cdp.evaluate(`(async () => { const row = [...document.querySelectorAll('.command-row')].find((entry) => entry.innerText.includes('Open Memory')); if (!row) return { ok: false, reason: 'memory command missing', rows: [...document.querySelectorAll('.command-row')].map((entry) => entry.innerText) }; row.querySelector('.command-pin')?.click(); for (let i = 0; i < 40; i++) { if (document.querySelector('.command-filter-tabs [role=tab][aria-selected=true]')?.innerText.includes('Pinned') && [...document.querySelectorAll('.command-row')].some((entry) => entry.innerText.includes('Open Memory'))) return { ok: true }; await new Promise((r) => setTimeout(r, 25)); } return { ok: false, reason: 'pinned view did not update', tabs: document.querySelector('.command-filter-tabs')?.innerText, rows: [...document.querySelectorAll('.command-row')].map((entry) => entry.innerText) }; })()`);
            if (!pinnedVisible?.ok) throw new Error(`Pinning a frequent command did not add it to the pinned palette view: ${JSON.stringify(pinnedVisible)}`);
            await cdp.evaluate(`document.querySelector('.command-filter-tabs button[role=tab]:first-child')?.click(); 1`);
            await cdp.evaluate(`([...document.querySelectorAll('.command-row')].find((entry) => entry.innerText.includes('Open Memory'))?.querySelector('.command-row-open')?.click(), 1)`);
            const memoryOpened = await cdp.evaluate(`(async () => { for (let i = 0; i < 50; i++) { if (document.querySelector('.memory-page')) return true; await new Promise((r) => setTimeout(r, 50)); } return false; })()`);
            if (!memoryOpened) throw new Error("The command palette did not open the selected Memory destination.");
            await cdp.send("Input.dispatchKeyEvent", { type: "keyDown", key: "J", code: "KeyJ", windowsVirtualKeyCode: 74, modifiers: 10 });
            await cdp.send("Input.dispatchKeyEvent", { type: "keyUp", key: "J", code: "KeyJ", windowsVirtualKeyCode: 74, modifiers: 10 });
            await cdp.evaluate(`document.querySelector('.command-filter-tabs button[role=tab]:nth-child(2)')?.click(); 1`);
            const recentVisible = await cdp.evaluate(`([...document.querySelectorAll('.command-row')].some((entry) => entry.innerText.includes('Open Memory')))`);
            if (!recentVisible) throw new Error("The recently used Memory command did not appear in the command palette.");
            await cdp.evaluate(`document.querySelector('.command-heading button[aria-label="Close command palette"]')?.click(); 1`);
            await clickInRenderer(cdp, ".global-rail-destinations button[aria-label='Chat']");
            await cdp.evaluate(`(() => { const field = document.querySelector('.composer-card textarea'); const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set; setter.call(field, '/brief'); field.dispatchEvent(new Event('input', { bubbles: true })); return true; })()`);
            const slashPrompt = await cdp.evaluate(`(async () => { for (let i = 0; i < 40; i++) { const button = [...document.querySelectorAll('.composer-command-menu button')].find((item) => item.innerText.includes('Review Brief')); if (button) { button.click(); return true; } await new Promise((r) => setTimeout(r, 25)); } return false; })()`);
            const promptInserted = slashPrompt && await cdp.evaluate(`document.querySelector('.composer-card textarea')?.value === 'Summarize the decision and list open questions.'`);
            const composerPreferencesApplied = await cdp.evaluate(`document.querySelector('.composer-card')?.classList.contains('is-compact-toolbar') && document.querySelector('.composer-card')?.dataset.sendBehavior === 'shift-enter-sends'`);
            await cdp.evaluateWith(function (values) { for (const [key, value] of Object.entries(values)) value === null ? localStorage.removeItem(key) : localStorage.setItem(key, value); window.dispatchEvent(new Event('skai-command-workflows-changed')); return true; }, before);
            if (!promptInserted || !composerPreferencesApplied) throw new Error(`Saved slash prompts or composer preferences were not applied: ${JSON.stringify({ promptInserted, composerPreferencesApplied })}`);
            console.log(`[command-workflows] ${JSON.stringify({ personalizedShortcut: true, pinnedCommands: true, recentCommands: recentVisible, slashPromptInserted: promptInserted, compactToolbar: composerPreferencesApplied })}`);
          }
          if (process.env.UI_MATRIX_EXERCISE_TASK_NOTIFICATIONS === "1") {
            const notificationFlow = await cdp.evaluate(`(async () => {
              const keys = ['skai.taskNotifications.preferences.v1', 'skai.taskNotifications.history.v1', 'skai.taskNotifications.statuses.v1'];
              const previous = Object.fromEntries(keys.map((key) => [key, localStorage.getItem(key)]));
              let taskId = null;
              let notification = null;
              const originalNotification = Object.getOwnPropertyDescriptor(window, 'Notification');
              try {
                class MockNotification {
                  static permission = 'granted';
                  static calls = [];
                  constructor(title, options) { this.title = title; this.body = options?.body ?? ''; MockNotification.calls.push(this); }
                  close() {}
                }
                Object.defineProperty(window, 'Notification', { configurable: true, writable: true, value: MockNotification });
                localStorage.setItem(keys[0], JSON.stringify({ enabled: true, completed: true, failed: true, decisions: true, quietHours: false, quietStart: '22:00', quietEnd: '08:00', mutedProjectIds: [], showTaskTitles: false }));
                window.dispatchEvent(new Event('skai-task-notification-preferences-changed'));
                const planned = await window.skaiAgent.request('tasks.plan', { title: 'Notification smoke task', instruction: 'This task exists only to exercise private desktop notification delivery.', environment: 'local', requiresApproval: true });
                if (!planned.ok || !planned.result?.id) throw new Error(planned.error?.message ?? 'Could not create the notification fixture.');
                taskId = planned.result.id;
                let baseline = false;
                for (let i = 0; i < 100; i++) {
                  try { const state = JSON.parse(localStorage.getItem(keys[2]) ?? '{}'); if (state[taskId] === 'proposed') { baseline = true; break; } } catch {}
                  await new Promise((resolve) => setTimeout(resolve, 100));
                }
                if (!baseline) throw new Error('The monitor did not record the initial task state before its transition.');
                const queued = await window.skaiAgent.request('tasks.queue', { id: taskId });
                if (!queued.ok || queued.result?.status !== 'awaiting_approval') throw new Error(queued.error?.message ?? 'The notification fixture did not enter the approval state.');
                for (let i = 0; i < 120 && !MockNotification.calls.length; i++) await new Promise((resolve) => setTimeout(resolve, 100));
                notification = MockNotification.calls[0] ?? null;
                if (!notification || notification.title !== 'Skai task update' || !notification.body.includes('your attention') || notification.body.includes('Notification smoke task')) throw new Error('The grouped task alert was missing or exposed the task title by default: ' + JSON.stringify({ title: notification?.title, body: notification?.body, calls: MockNotification.calls.length, state: localStorage.getItem(keys[2]), preference: localStorage.getItem(keys[0]), taskId }));
                const history = JSON.parse(localStorage.getItem(keys[1]) ?? '[]');
                const item = history.find((entry) => entry.taskId === taskId);
                if (!item || item.delivery !== 'shown' || item.status !== 'awaiting_approval') throw new Error('The local notification delivery history did not record the approval alert.');
                notification.onclick?.();
                for (let i = 0; i < 50 && !document.querySelector('.usage-page'); i++) await new Promise((resolve) => setTimeout(resolve, 50));
                if (!document.querySelector('.usage-page')) throw new Error('Clicking the task alert did not return to the local task inbox.');
                return { taskStatus: item.status, privacyDefault: !notification.body.includes('Notification smoke task'), returnedToInbox: true, history: item.delivery };
              } finally {
                if (taskId) await window.skaiAgent.request('tasks.deny', { id: taskId }).catch(() => undefined);
                keys.forEach((key, index) => previous[key] === null ? localStorage.removeItem(key) : localStorage.setItem(key, previous[key]));
                window.dispatchEvent(new Event('skai-task-notification-preferences-changed'));
                if (originalNotification) Object.defineProperty(window, 'Notification', originalNotification);
              }
            })()`);
            if (!notificationFlow?.returnedToInbox) throw new Error(`The local task notification workflow was incomplete: ${JSON.stringify(notificationFlow)}`);
            console.log(`[task-notifications] ${JSON.stringify(notificationFlow)}`);
          }
        }
        if (route === "chat" && process.env.UI_MATRIX_EXERCISE_CHAT === "1") {
          const chatPageReady = await cdp.evaluate(`(async () => { for (let index = 0; index < 100; index++) { if (document.querySelector('.chat-page')) return true; await new Promise((resolve) => setTimeout(resolve, 50)); } return false; })()`);
          if (!chatPageReady) throw new Error(`The Chat route never rendered its composer and header: ${JSON.stringify(await cdp.evaluate(`({ title: document.title, page: document.querySelector('.feature-page')?.className ?? null, main: document.querySelector('#main-content')?.innerText?.slice(0, 400) ?? null })()`))}`);
          if (exerciseLiveLocalChat && process.env.UI_MATRIX_SKIP_LIVE_REPLY !== "1") {
            phase = `${phase} live Ollama Chat`;
            const localConfig = await cdp.evaluateWith(async function(model, endpoint) {
              const settings = await window.skaiAgent.request("settings.get", {});
              const value = settings.ok ? settings.result : null;
              return { ok: settings.ok, provider: value?.provider ?? null, endpoint: value?.endpoint ?? null, model: value?.model ?? null, expectedProvider: "Ollama", expectedEndpoint: endpoint, expectedModel: model };
            }, liveLocalModel, liveLocalEndpoint);
            if (!localConfig.ok || localConfig.provider !== "Ollama" || localConfig.endpoint?.replace(/\/$/, "") !== liveLocalEndpoint || localConfig.model !== liveLocalModel) throw new Error(`The isolated profile did not hydrate the installed local model independently of nullable model inventory metadata: ${JSON.stringify(localConfig)}`);
            const composerLocalOnly = await cdp.evaluate(`(() => ({ mode: document.querySelector('.composer-mode-chip')?.textContent?.trim() ?? '', access: document.querySelector('.composer-access-button')?.textContent?.trim() ?? '', providerModel: document.querySelector('.model-picker-trigger')?.innerText?.trim() ?? '' }))()`);
            if (composerLocalOnly.mode !== "Chat" || !composerLocalOnly.access.includes("Local access")) throw new Error(`The live reply must use the ordinary Local access Chat composer: ${JSON.stringify(composerLocalOnly)}`);
            const livePrompt = `Reply with exactly ${liveLocalReplyToken}.`;
            const promptEntered = await cdp.evaluateWith(function(text) { const input = document.querySelector('.composer-card textarea'); if (!input) return false; Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(input, text); input.dispatchEvent(new Event('input', { bubbles: true })); return input.value === text; }, livePrompt);
            if (!promptEntered) throw new Error("The actual Chat composer did not accept the local inference prompt.");
            await clickInRenderer(cdp, '.composer-send-button[aria-label="Send message"]');
            const liveReply = await cdp.evaluateWith(async function(expected) { for (let index = 0; index < 720; index++) { const replies = [...document.querySelectorAll('.chat-message.assistant')]; const last = replies.at(-1); const text = last?.innerText?.trim() ?? ''; if (text.includes(expected)) return { matched: true, assistantMessages: replies.length }; if (document.querySelector('.chat-error, [role="alert"]')?.innerText) return { matched: false, errorVisible: true, assistantMessages: replies.length }; await new Promise((resolve) => setTimeout(resolve, 250)); } return { matched: false, timeout: true, assistantMessages: document.querySelectorAll('.chat-message.assistant').length }; }, liveLocalReplyToken);
            if (!liveReply.matched) throw new Error(`The packaged Chat did not return the expected content from the installed local model: ${JSON.stringify(liveReply)}`);
            const localConfigAfterReply = await cdp.evaluate(`(async () => { const response = await window.skaiAgent.request('settings.get', {}); const value = response.ok ? response.result : null; return { ok: response.ok, provider: value?.provider ?? null, endpoint: value?.endpoint ?? null, model: value?.model ?? null }; })()`);
            if (!localConfigAfterReply.ok || localConfigAfterReply.provider !== "Ollama" || localConfigAfterReply.endpoint?.replace(/\/$/, "") !== liveLocalEndpoint || localConfigAfterReply.model !== liveLocalModel) throw new Error(`The live conversation did not remain routed to the isolated loopback Ollama endpoint: ${JSON.stringify(localConfigAfterReply)}`);
            console.log(`[live-local-chat] ${JSON.stringify({ model: liveLocalModel, endpoint: liveLocalEndpoint, replyMatched: liveReply.matched, assistantMessages: liveReply.assistantMessages, isolatedProvider: localConfigAfterReply.provider })}`);
            phase = `${phase} UI checks`;
          }
          const activeChatClass = await cdp.evaluate(`document.querySelector('.chat-page')?.className ?? ''`);
          if (!activeChatClass.includes("is-coding-agent") && process.env.UI_MATRIX_EXERCISE_CHAT_SEARCH !== "1") {
            const chatOptionsEntry = await cdp.evaluate(`(() => ({ title: document.title, className: document.querySelector('.chat-page')?.className ?? '', page: document.querySelector('.feature-page')?.className ?? null, main: document.querySelector('#main-content')?.innerText?.slice(0, 500) ?? null, heading: document.querySelector('.chat-header-actions')?.innerText ?? null, buttons: [...document.querySelectorAll('.chat-header-actions button')].map((button) => ({ label: button.getAttribute('aria-label'), title: button.title, text: button.innerText.trim() })) }))()`);
            if (!chatOptionsEntry.buttons.some((button) => button.label === "Chat options")) throw new Error(`Regular Chat did not render its Chat options menu: ${JSON.stringify(chatOptionsEntry)}`);
            await clickInRenderer(cdp, ".chat-header-actions .overflow-menu-trigger[aria-label='Chat options']");
            await cdp.evaluate(`([...document.querySelectorAll('.overflow-menu-item[aria-haspopup=menu]')].find((item) => item.textContent?.trim() === 'Response style…')?.click(), 1)`);
            const responseModeItems = await cdp.evaluate(`([...document.querySelectorAll('.overflow-menu-panel [role="menuitemradio"]')].map((item) => ({ label: item.textContent?.trim(), checked: item.getAttribute('aria-checked') })))`);
            if (!responseModeItems.some((item) => item.label === "Chat · balanced" && item.checked === "true") || !responseModeItems.some((item) => item.label === "Coding · implementation" && item.checked === "false") || !responseModeItems.some((item) => item.label === "Security · review" && item.checked === "false")) throw new Error(`Chat options did not expose the selected response mode semantically: ${JSON.stringify(responseModeItems)}`);
            await cdp.send("Input.dispatchKeyEvent", { type: "keyDown", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
            await cdp.send("Input.dispatchKeyEvent", { type: "keyUp", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
            const chatOptionsEscape = await cdp.evaluate(`(async () => { for (let index = 0; index < 40; index++) { const state = { closed: !document.querySelector('.overflow-menu-panel[aria-label="Chat options"]'), triggerFocused: document.activeElement?.matches('.overflow-menu-trigger[aria-label="Chat options"]') ?? false }; if (state.closed && state.triggerFocused) return state; await new Promise((resolve) => setTimeout(resolve, 10)); } return { closed: !document.querySelector('.overflow-menu-panel[aria-label="Chat options"]'), triggerFocused: document.activeElement?.matches('.overflow-menu-trigger[aria-label="Chat options"]') ?? false }; })()`);
            if (!chatOptionsEscape.closed || !chatOptionsEscape.triggerFocused) throw new Error(`Escape from Chat options must close the menu and restore focus to its trigger: ${JSON.stringify(chatOptionsEscape)}`);
            await cdp.evaluate(`document.activeElement?.blur(); document.body.focus(); true`);
            let primaryReachedByTab = false;
            let chatOptionsReachedByTab = false;
            for (let index = 0; index < 100 && !chatOptionsReachedByTab; index++) {
              await cdp.send("Input.dispatchKeyEvent", { type: "keyDown", key: "Tab", code: "Tab", windowsVirtualKeyCode: 9 });
              await cdp.send("Input.dispatchKeyEvent", { type: "keyUp", key: "Tab", code: "Tab", windowsVirtualKeyCode: 9 });
              const focus = await cdp.evaluate(`(() => ({ primary: Boolean(document.activeElement?.closest('.global-rail')), chatOptions: Boolean(document.activeElement?.matches('.overflow-menu-trigger[aria-label="Chat options"]')) }))()`);
              primaryReachedByTab ||= focus.primary;
              chatOptionsReachedByTab ||= focus.chatOptions;
            }
            if (!primaryReachedByTab || !chatOptionsReachedByTab) throw new Error(`Tab navigation must reach primary navigation and Chat options: ${JSON.stringify({ primaryReachedByTab, chatOptionsReachedByTab })}`);
            const modeCheckChat = await cdp.evaluateWith(function () { const row = [...document.querySelectorAll('.sidebar-history-row')].find((item) => item.innerText.includes('Ordinary Chat mode return fixture')); const button = row?.querySelector('.sidebar-history-item'); if (!button) return null; button.scrollIntoView({ block: 'center' }); const rect = button.getBoundingClientRect(); return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 }; });
            if (!modeCheckChat) throw new Error('The seeded ordinary Chat was not available for the Coding mode transition check.');
            await cdp.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: modeCheckChat.x, y: modeCheckChat.y });
            await cdp.send("Input.dispatchMouseEvent", { type: "mousePressed", x: modeCheckChat.x, y: modeCheckChat.y, button: "left", clickCount: 1 });
            await cdp.send("Input.dispatchMouseEvent", { type: "mouseReleased", x: modeCheckChat.x, y: modeCheckChat.y, button: "left", clickCount: 1 });
            await sleep(120);
            await clickInRenderer(cdp, ".chat-header-actions .overflow-menu-trigger[aria-label='Chat options']");
            await cdp.evaluate(`([...document.querySelectorAll('.overflow-menu-item[aria-haspopup=menu]')].find((item) => item.textContent?.trim() === 'Response style…')?.click(), 1)`);
            await cdp.evaluate(`([...document.querySelectorAll('.overflow-menu-panel [role="menuitemradio"]')].find((item) => item.textContent?.trim() === 'Coding · implementation')?.click(), 1)`);
            await sleep(80);
            const codingComposer = await cdp.evaluate(`(() => ({ codingSession: document.querySelector('.chat-page.is-coding-agent') !== null, mode: document.querySelector('.composer-mode-chip')?.textContent?.trim() ?? '', focusRestored: document.activeElement?.matches('.overflow-menu-trigger[aria-label="Chat options"]') ?? false }))()`);
            if (!codingComposer.codingSession || codingComposer.mode !== "Coding" || !codingComposer.focusRestored) throw new Error(`Selecting Coding from Chat options did not activate the coding composer and restore trigger focus: ${JSON.stringify(codingComposer)}`);
            await cdp.evaluate(`(() => { const input = document.querySelector('.composer-card textarea'); if (!input) return false; const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set; setter.call(input, 'Review the project files and make a plan for the fix.'); input.dispatchEvent(new Event('input', { bubbles: true })); return true; })()`);
            const recommendations = await cdp.evaluate(`([...document.querySelectorAll('.composer-tool-recommendations button')].map((button) => button.textContent?.trim()))`);
            if (!recommendations.includes("Add files") || !recommendations.includes("Plan a task")) throw new Error(`Draft-aware tool recommendations were incomplete: ${JSON.stringify(recommendations)}`);
            await cdp.evaluate(`(() => { const input = document.querySelector('.composer-card textarea'); if (!input) return false; const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set; setter.call(input, ''); input.dispatchEvent(new Event('input', { bubbles: true })); return true; })()`);
            await clickInRenderer(cdp, ".composer-add-button");
            await cdp.evaluate(`(() => { const item = [...document.querySelectorAll('.composer-menu-option')].find((node) => node.textContent?.includes('Skills and tools')); item?.click(); return Boolean(item); })()`);
            const toolPicker = await cdp.evaluate(`(() => ({ picker: Boolean(document.querySelector('.composer-tool-picker')), search: Boolean(document.querySelector('.composer-tool-search')), scope: document.querySelector('.composer-tool-scope select')?.value ?? null, back: Boolean(document.querySelector('.composer-tool-picker-back')) }))()`);
            if (!toolPicker.picker || !toolPicker.search || toolPicker.scope !== "turn" || !toolPicker.back) throw new Error(`Composer tool picker did not expose scoped local skill controls: ${JSON.stringify(toolPicker)}`);
            await cdp.evaluate(`document.querySelector('.composer-tool-picker-actions button:last-child')?.click(); 1`);
            const planFirstVisible = await cdp.evaluate(`(() => { const input = document.querySelector('.composer-card textarea'); if (!input) return false; const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set; setter.call(input, 'Refactor the parser'); input.dispatchEvent(new Event('input', { bubbles: true })); return Boolean(document.querySelector('.composer-plan-first')); })()`);
            if (!planFirstVisible) throw new Error("Coding mode did not expose the approval-gated Plan before changing action.");
            await clickInRenderer(cdp, ".overflow-menu-trigger[aria-label='Chat options']");
            await cdp.evaluate(`([...document.querySelectorAll('.overflow-menu-item[aria-haspopup=menu]')].find((item) => item.textContent?.trim() === 'Response style…')?.click(), 1)`);
            const pinnedCodingMode = await cdp.evaluate(`(() => ({ codingSession: document.querySelector('.chat-page.is-coding-agent') !== null, mode: document.querySelector('.composer-mode-chip')?.textContent?.trim() ?? '', modeActions: [...document.querySelectorAll('.overflow-menu-panel [role="menuitemradio"]')].map((item) => item.textContent?.trim()), chatModeAvailable: [...document.querySelectorAll('.overflow-menu-panel [role="menuitemradio"]')].some((item) => item.textContent?.trim() === 'Chat · balanced') }))()`);
            if (!pinnedCodingMode.codingSession || pinnedCodingMode.mode !== "Coding" || !pinnedCodingMode.chatModeAvailable) throw new Error(`Coding Agent mode did not expose a reversible Chat option: ${JSON.stringify(pinnedCodingMode)}`);
            await cdp.evaluate(`document.querySelector('.overflow-menu-trigger[aria-label="Chat options"]')?.click(); 1`);
            const chatSelection = await cdp.evaluateWith(function () { const row = [...document.querySelectorAll('.sidebar-history-row')].find((item) => item.innerText.includes('Plan a simple herb garden')); const button = row?.querySelector('.sidebar-history-item'); if (!button) return null; button.scrollIntoView({ block: 'center' }); const rect = button.getBoundingClientRect(); return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 }; });
            if (!chatSelection) throw new Error('The seeded ordinary Chat was not available to verify a return from Coding Agent mode.');
            await cdp.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: chatSelection.x, y: chatSelection.y });
            await cdp.send("Input.dispatchMouseEvent", { type: "mousePressed", x: chatSelection.x, y: chatSelection.y, button: "left", clickCount: 1 });
            await cdp.send("Input.dispatchMouseEvent", { type: "mouseReleased", x: chatSelection.x, y: chatSelection.y, button: "left", clickCount: 1 });
            const restoredChat = await cdp.evaluate(`(async () => { for (let index = 0; index < 60; index++) { const page = document.querySelector('.chat-page'); const historyButton = document.activeElement?.closest('.sidebar-history-item'); if (page && !page.classList.contains('is-coding-agent') && document.querySelector('.composer-mode-chip')?.textContent?.trim() === 'Chat') return { ordinaryChat: true, mode: 'Chat', historyFocus: Boolean(historyButton && historyButton.closest('.sidebar-history-row')?.innerText.includes('Plan a simple herb garden')) }; await new Promise((resolve) => setTimeout(resolve, 50)); } const rows = [...document.querySelectorAll('.sidebar-history-row')]; return { ordinaryChat: false, mode: document.querySelector('.composer-mode-chip')?.textContent?.trim() ?? '', historyFocus: false, pageClasses: document.querySelector('.chat-page')?.className ?? null, responseMode: localStorage.getItem('skai.chat.responseMode'), activeConversation: document.querySelector('.sidebar-history-row.is-active')?.innerText?.trim() ?? null, expectedVisible: Boolean(document.querySelector('.sidebar-history-row .sidebar-history-item') && rows.some((row) => row.innerText.includes('Plan a simple herb garden'))), activeId: document.querySelector('.chat-page')?.getAttribute('data-conversation-id') ?? null }; })()`);
            if (!restoredChat.ordinaryChat || restoredChat.mode !== "Chat" || !restoredChat.historyFocus) throw new Error(`A real sidebar click did not restore ordinary Chat or retain focus on its selected history item: ${JSON.stringify(restoredChat)}`);
            const responseControls = await cdp.evaluate(`(() => ({ menu: Boolean(document.querySelector('.overflow-menu-trigger[aria-label="Chat options"]')), composerMode: document.querySelector('.composer-mode-chip')?.textContent?.trim() ?? '' }))()`);
            if (!responseControls.menu || responseControls.composerMode !== "Chat") throw new Error(`The ordinary Chat did not render its menu and composer after returning from Coding: ${JSON.stringify(responseControls)}`);
            const chatHistoryReady = await cdp.evaluate(`(async () => { for (let i = 0; i < 40; i++) { if ((document.querySelector('.sidebar-history-list')?.innerText ?? '').includes('Plan a simple herb garden')) return true; await new Promise((r) => setTimeout(r, 50)); } return false; })()`);
            if (!chatHistoryReady) throw new Error('Returning to Chat mode did not restore the regular Chat history before search.');
          }
          if (exerciseLiveLocalChat) {
            const firstChatDraft = `SKAI-DRAFT-A-${Date.now().toString(36)}: keep me distinct`;
            const draftSentinel = `SKAI-UNSENT-DRAFT-${Date.now().toString(36)}: preserve exactly; punctuation [] {} / \\`;
            const selectChat = async (title, expectedDraft = "") => {
              const point = await cdp.evaluateWith(async function (expectedTitle) { for (let index = 0; index < 120; index++) { const row = [...document.querySelectorAll('.sidebar-history-row')].find((item) => item.innerText.includes(expectedTitle)); const button = row?.querySelector('.sidebar-history-item'); if (button && button.getClientRects().length) { button.scrollIntoView({ block: 'center' }); const rect = button.getBoundingClientRect(); return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 }; } await new Promise((resolve) => setTimeout(resolve, 50)); } return null; }, title);
              if (!point) throw new Error(`The sidebar could not select chat ${title}.`);
              await cdp.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: point.x, y: point.y });
              await cdp.send("Input.dispatchMouseEvent", { type: "mousePressed", x: point.x, y: point.y, button: "left", clickCount: 1 });
              await cdp.send("Input.dispatchMouseEvent", { type: "mouseReleased", x: point.x, y: point.y, button: "left", clickCount: 1 });
              const selected = await cdp.evaluateWith(async function (expectedTitle, expectedText) { for (let index = 0; index < 160; index++) { const active = [...document.querySelectorAll('.sidebar-history-row.is-active')].some((row) => row.querySelector('.sidebar-history-item')?.innerText.trim().startsWith(expectedTitle)); const page = [...document.querySelectorAll('.chat-page:not(.is-coding-agent)')].find((item) => item.getClientRects().length); const input = page?.querySelector('.composer-card textarea'); const renderedTitle = page?.querySelector('.chat-heading-copy > strong')?.textContent?.trim(); const activeConversationId = localStorage.getItem('skai.conversation.active'); const selectedTab = JSON.parse(localStorage.getItem('skai.workspace.tabs.v1') || '[]').find((tab) => tab.id === localStorage.getItem('skai.workspace.activeTab.v1')); const conversationMatchesTab = Boolean(selectedTab && selectedTab.conversationId === activeConversationId); if (active && renderedTitle === expectedTitle && activeConversationId && conversationMatchesTab && input && input.value === expectedText) return { ok: true, renderedTitle, activeConversationId, selectedTabId: selectedTab?.id ?? null }; await new Promise((resolve) => setTimeout(resolve, 25)); } const page = [...document.querySelectorAll('.chat-page:not(.is-coding-agent)')].find((item) => item.getClientRects().length); const activeRow = document.querySelector('.sidebar-history-row.is-active'); const activeConversationId = localStorage.getItem('skai.conversation.active'); const selectedTab = JSON.parse(localStorage.getItem('skai.workspace.tabs.v1') || '[]').find((tab) => tab.id === localStorage.getItem('skai.workspace.activeTab.v1')) ?? null; return { ok: false, renderedTitle: page?.querySelector('.chat-heading-copy > strong')?.textContent?.trim() ?? null, activeRowText: activeRow?.innerText.trim() ?? null, activeRowTitle: activeRow?.querySelector('.sidebar-history-item')?.innerText.trim() ?? null, activeConversationId, selectedTab, draft: page?.querySelector('.composer-card textarea')?.value ?? null }; }, title, expectedDraft);
              if (!selected.ok) { const state = await cdp.evaluateWith(function () { return { title: document.title, activeRows: [...document.querySelectorAll(".sidebar-history-row.is-active")].map((row) => row.innerText.trim()), mode: document.querySelector(".composer-mode-chip")?.textContent?.trim(), draft: document.querySelector(".chat-page:not(.is-coding-agent) .composer-card textarea")?.value ?? null, activeConversationId: localStorage.getItem("skai.conversation.active"), tabs: JSON.parse(localStorage.getItem("skai.workspace.tabs.v1") || "[]").map((tab) => ({ id: tab.id, conversationId: tab.conversationId, title: tab.title })), activeTabId: localStorage.getItem("skai.workspace.activeTab.v1"), savedDrafts: Object.keys(localStorage).filter((key) => key.startsWith("skai.chat.draft.tab.")).map((key) => ({ key, value: localStorage.getItem(key) })), failedSendBridgeCalls: window.__failedSendRequests ?? [] }; }); throw new Error(`Selecting ${title} did not restore its exact ordinary Chat draft and active conversation identity: ${JSON.stringify({ selected, state })}`); }
            };
            const writeDraft = async (value) => cdp.evaluateWith(function (text) { const page = [...document.querySelectorAll('.chat-page:not(.is-coding-agent)')].find((item) => item.getClientRects().length); const input = page?.querySelector('.composer-card textarea'); if (!input) return false; Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(input, text); input.dispatchEvent(new Event('input', { bubbles: true })); return input.value === text; }, value);
            const persistedDraft = async (value) => cdp.evaluateWith(async function (expected) { for (let index = 0; index < 40; index++) { const entry = Object.keys(localStorage).map((key) => ({ key, value: localStorage.getItem(key) })).find((item) => item.key.startsWith('skai.chat.draft.tab.') && item.value === expected); if (entry) return entry; await new Promise((resolve) => setTimeout(resolve, 25)); } return null; }, value);
            await writeDraft("");
            await selectChat("Plan a simple herb garden", "");
            if (!(await writeDraft(firstChatDraft))) throw new Error("Chat A did not accept its unsent draft.");
            const firstDraftEntry = await persistedDraft(firstChatDraft);
            if (!firstDraftEntry) throw new Error("Chat A's unsent draft was not persisted.");
            await selectChat("Draft preservation fixture B", "");
            if (!(await writeDraft(draftSentinel))) throw new Error("Chat B did not accept its unsent draft.");
            const secondDraftEntry = await persistedDraft(draftSentinel);
            if (!secondDraftEntry || secondDraftEntry.key === firstDraftEntry.key) throw new Error(`Two chats did not persist distinct draft records: ${JSON.stringify({ firstDraftEntry, secondDraftEntry })}`);
            await selectChat("Plan a simple herb garden", firstChatDraft);
            await selectChat("Draft preservation fixture B", draftSentinel);
            const detailsCheckpoint = await cdp.evaluate(`(() => { const list = document.querySelector('.chat-page:not(.is-coding-agent) .message-list'); if (!list) return null; list.scrollTop = 0; list.dispatchEvent(new Event('scroll')); const listRect = list.getBoundingClientRect(); const listBottom = listRect.top + list.clientHeight; const message = [...list.querySelectorAll('.chat-message')].find((item) => { const rect = item.getBoundingClientRect(); return rect.top >= listRect.top - 1 && rect.bottom <= listBottom + 1; }); if (!message) return { top: list.scrollTop, anchor: null }; return { top: list.scrollTop, anchor: { id: message.id, role: message.classList.contains('user') ? 'user' : 'assistant', offset: Math.round(message.getBoundingClientRect().top - listRect.top), fullyVisible: true, text: message.innerText.slice(0, 180) } }; })()`);
            if (!detailsCheckpoint?.anchor || detailsCheckpoint.anchor.role !== 'user' || !detailsCheckpoint.anchor.text.includes('Keep this second chat independent while I visit a project.')) throw new Error(`The continuity fixture did not place its complete user message at the top of the visible transcript: ${JSON.stringify(detailsCheckpoint)}`);
            if (process.env.UI_MATRIX_CAPTURE === "1") { fs.mkdirSync(captureDirectory, { recursive: true }); const screenshot = await cdp.send("Page.captureScreenshot", { format: "png" }); fs.writeFileSync(path.join(captureDirectory, `chat-details-before-${width}x${height}.png`), Buffer.from(screenshot.data, "base64")); }
            console.log(`[chat-details-anchor-checkpoint] ${JSON.stringify({ checkpoint: detailsCheckpoint })}`);
            await clickInRenderer(cdp, '.chat-header-actions .overflow-menu-trigger[aria-label="Chat options"]');
            const showDetails = await cdp.evaluate(`(() => { const item = [...document.querySelectorAll('.overflow-menu-panel [role="menuitem"]')].find((node) => node.textContent?.trim() === 'Show conversation details'); item?.click(); return Boolean(item); })()`);
            if (!showDetails) throw new Error("Chat options did not expose the conversation details panel.");
            const openedDetails = await cdp.evaluateWith(async function (anchorId) { for (let index = 0; index < 40; index++) { const page = document.querySelector('.chat-page:not(.is-coding-agent)'); const list = page?.querySelector('.message-list'); const input = page?.querySelector('.composer-card textarea'); const panel = page?.querySelector('.chat-context-pane'); if (panel && list) { const listRect = list.getBoundingClientRect(); const listBottom = listRect.top + list.clientHeight; const message = [...list.querySelectorAll('.chat-message')].find((item) => item.id === anchorId); const rect = message?.getBoundingClientRect(); return { open: true, draft: input?.value ?? '', scrollTop: list.scrollTop, anchor: message && rect ? { id: message.id, role: message.classList.contains('user') ? 'user' : 'assistant', offset: Math.round(rect.top - listRect.top), fullyVisible: rect.top >= listRect.top - 1 && rect.bottom <= listBottom + 1, text: message.innerText.slice(0, 180) } : null }; } await new Promise((resolve) => setTimeout(resolve, 25)); } return { open: false }; }, detailsCheckpoint.anchor.id);
            const detailsAnchorPreserved = Boolean(detailsCheckpoint.anchor && openedDetails.anchor?.id === detailsCheckpoint.anchor.id && openedDetails.anchor.role === "user" && openedDetails.anchor.fullyVisible && openedDetails.anchor.text.includes('Keep this second chat independent while I visit a project.') && Math.abs(openedDetails.anchor.offset - detailsCheckpoint.anchor.offset) <= 2);
            if (process.env.UI_MATRIX_CAPTURE === "1" && openedDetails.open) { fs.mkdirSync(captureDirectory, { recursive: true }); const screenshot = await cdp.send("Page.captureScreenshot", { format: "png" }); fs.writeFileSync(path.join(captureDirectory, `chat-details-open-${width}x${height}.png`), Buffer.from(screenshot.data, "base64")); }
            if (!openedDetails.open || openedDetails.draft !== draftSentinel || !detailsAnchorPreserved) throw new Error(`Opening Chat details must preserve the complete visible user message, exact draft, and its position: ${JSON.stringify({ openedDetails, detailsCheckpoint, detailsAnchorPreserved })}`);
            await clickInRenderer(cdp, '.chat-header-actions .overflow-menu-trigger[aria-label="Chat options"]');
            const hideDetails = await cdp.evaluate(`(() => { const item = [...document.querySelectorAll('.overflow-menu-panel [role="menuitem"]')].find((node) => node.textContent?.trim() === 'Hide conversation details'); item?.click(); return Boolean(item); })()`);
            if (!hideDetails) throw new Error("Chat options did not expose the conversation details close action.");
            const closedDetails = await cdp.evaluateWith(async function (anchorId) { for (let index = 0; index < 40; index++) { const page = document.querySelector('.chat-page:not(.is-coding-agent)'); const list = page?.querySelector('.message-list'); const input = page?.querySelector('.composer-card textarea'); if (!page?.querySelector('.chat-context-pane') && list) { const listRect = list.getBoundingClientRect(); const listBottom = listRect.top + list.clientHeight; const message = [...list.querySelectorAll('.chat-message')].find((item) => item.id === anchorId); const rect = message?.getBoundingClientRect(); return { closed: true, draft: input?.value ?? '', scrollTop: list.scrollTop, anchor: message && rect ? { id: message.id, role: message.classList.contains('user') ? 'user' : 'assistant', offset: Math.round(rect.top - listRect.top), fullyVisible: rect.top >= listRect.top - 1 && rect.bottom <= listBottom + 1, text: message.innerText.slice(0, 180) } : null }; } await new Promise((resolve) => setTimeout(resolve, 25)); } return { closed: false }; }, detailsCheckpoint.anchor.id);
            const closedAnchorPreserved = Boolean(detailsCheckpoint.anchor && closedDetails.anchor?.id === detailsCheckpoint.anchor.id && closedDetails.anchor.role === "user" && closedDetails.anchor.fullyVisible && closedDetails.anchor.text.includes('Keep this second chat independent while I visit a project.') && Math.abs(closedDetails.anchor.offset - detailsCheckpoint.anchor.offset) <= 2);
            if (process.env.UI_MATRIX_CAPTURE === "1" && closedDetails.closed) { fs.mkdirSync(captureDirectory, { recursive: true }); const screenshot = await cdp.send("Page.captureScreenshot", { format: "png" }); fs.writeFileSync(path.join(captureDirectory, `chat-details-closed-${width}x${height}.png`), Buffer.from(screenshot.data, "base64")); }
            if (!closedDetails.closed || closedDetails.draft !== draftSentinel || !closedAnchorPreserved) throw new Error(`Closing Chat details must preserve the complete visible user message, exact draft, and its position: ${JSON.stringify({ closedDetails, detailsCheckpoint, closedAnchorPreserved })}`);
            console.log(`[chat-panel-continuity] ${JSON.stringify({ userMessageVisible: true, draftPreserved: true, visualAnchorPreserved: true, scrollTop: closedDetails.scrollTop, opened: true, closed: true })}`);
            const scrollCheckpoint = await cdp.evaluate(`(() => { const list = document.querySelector('.chat-page:not(.is-coding-agent) .message-list'); if (!list) return null; list.scrollTop = Math.min(180, Math.max(0, list.scrollHeight - list.clientHeight)); list.dispatchEvent(new Event('scroll')); const listRect = list.getBoundingClientRect(); const message = [...list.querySelectorAll('.chat-message')].find((item) => { const rect = item.getBoundingClientRect(); return rect.bottom > listRect.top && rect.top < listRect.bottom; }); return { top: list.scrollTop, scrollHeight: list.scrollHeight, clientHeight: list.clientHeight, anchor: message ? { id: message.id, offset: Math.round(message.getBoundingClientRect().top - listRect.top) } : null }; })()`);
            if (!scrollCheckpoint || scrollCheckpoint.top < 1) throw new Error(`The second chat fixture did not provide a scrollable conversation checkpoint: ${JSON.stringify(scrollCheckpoint)}`);
            console.log(`[chat-scroll-checkpoint] ${JSON.stringify({ checkpoint: scrollCheckpoint, records: await cdp.evaluate(`Object.keys(localStorage).filter((key) => key.startsWith('skai.chat.scroll.')).map((key) => [key, localStorage.getItem(key)])`) })}`);
            const liveProjectName = captureMode ? "Skai Starter Project" : "Revision 4 coding fixture";
            const projectSidebarAction = await cdp.evaluateWith(function(projectName, draft) {
              const row = [...document.querySelectorAll('#workspace-sidebar .sidebar-project-group')].find((item) => item.querySelector('.sidebar-project-tree-open')?.textContent?.trim() === projectName);
              const button = row?.querySelector('.sidebar-project-tree-open');
              const input = document.querySelector('.composer-card textarea');
              if (!button || !input) return { available: false, projects: [...document.querySelectorAll('#workspace-sidebar .sidebar-project-tree-open')].map((item) => item.textContent?.trim()), composer: Boolean(input) };
              Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(input, draft);
              input.dispatchEvent(new Event('input', { bubbles: true }));
              const box = button.getBoundingClientRect();
              return { available: true, draftValue: input.value, point: { x: box.left + box.width / 2, y: box.top + box.height / 2 } };
            }, liveProjectName, draftSentinel);
            if (!projectSidebarAction.available || projectSidebarAction.draftValue !== draftSentinel) throw new Error(`Chat did not expose the seeded project in the sidebar or accept the exact unsent draft: ${JSON.stringify({ available: projectSidebarAction.available, projectCount: projectSidebarAction.projects?.length ?? null, draftLength: projectSidebarAction.draftValue?.length ?? 0 })}`);
            await sleep(500);
            const draftPersisted = await cdp.evaluateWith(function(keyPrefix) { return [...Object.keys(localStorage)].filter((key) => key.startsWith(keyPrefix)).map((key) => ({ key, value: localStorage.getItem(key) })); }, 'skai.chat.draft.tab.');
            if (!draftPersisted.some((entry) => entry.value === draftSentinel)) throw new Error(`The unsent Chat draft was not persisted before opening the project: ${JSON.stringify({ keys: draftPersisted.map((entry) => entry.key), matchCount: draftPersisted.filter((entry) => entry.value === draftSentinel).length })}`);
            await cdp.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: projectSidebarAction.point.x, y: projectSidebarAction.point.y });
            await cdp.send("Input.dispatchMouseEvent", { type: "mousePressed", x: projectSidebarAction.point.x, y: projectSidebarAction.point.y, button: "left", clickCount: 1 });
            await cdp.send("Input.dispatchMouseEvent", { type: "mouseReleased", x: projectSidebarAction.point.x, y: projectSidebarAction.point.y, button: "left", clickCount: 1 });
            const projectOpened = await cdp.evaluateWith(async function(expectedName) { for (let index = 0; index < 200; index++) { const heading = document.querySelector('.coding-project-heading strong')?.textContent?.trim(); if (heading === expectedName && document.querySelector('.coding-project-details')) return true; await new Promise((resolve) => setTimeout(resolve, 50)); } return false; }, liveProjectName);
            if (!projectOpened) throw new Error(`Opening the project from the accessible sidebar did not open its Coding workspace: ${JSON.stringify(await cdp.evaluate(`({ title: document.title, heading: document.querySelector('.coding-project-heading')?.innerText ?? null, projects: [...document.querySelectorAll('#workspace-sidebar .sidebar-project-tree-open')].map((item) => item.textContent?.trim()) })()`))}`);
            const splitMenu = await cdp.evaluate(`(() => ({ open: document.querySelector('.coding-session-grid')?.classList.contains('is-split-open') ?? false, launcher: Boolean(document.querySelector('.coding-split-launcher')) }))()`);
            const addToSplit = splitMenu.open ? '.coding-pane-tab-strip .overflow-menu-trigger[aria-label="Add to split"]' : '.coding-split-launcher .overflow-menu-trigger[aria-label="Add to split"]';
            if (!splitMenu.open && !splitMenu.launcher) throw new Error(`The Coding workspace did not expose its workspace actions: ${JSON.stringify(splitMenu)}`);
            await clickInRenderer(cdp, addToSplit);
            const filesChangesAction = await cdp.evaluate(`(() => { const item = [...document.querySelectorAll('.overflow-menu-panel [role="menuitem"]')].find((node) => node.textContent?.trim() === 'Files & Changes'); item?.click(); return Boolean(item); })()`);
            if (!filesChangesAction) throw new Error("The workspace action menu did not expose Files & Changes.");
            const changesPanel = await cdp.evaluate(`(async () => { for (let index = 0; index < 80; index++) { if (document.querySelector('.coding-project-browser.is-files-changes-panel')) return true; await new Promise((resolve) => setTimeout(resolve, 50)); } return false; })()`);
            if (!changesPanel) throw new Error("Opening Files & Changes did not render the project Git view.");
            const changesView = await cdp.evaluate(`(() => { const button = [...document.querySelectorAll('.coding-files-changes-switch button')].find((item) => item.textContent?.trim().startsWith('Changes')); button?.click(); return Boolean(button); })()`);
            if (!changesView) throw new Error("Files & Changes did not expose its Changes view.");
            const actualGitChange = await cdp.evaluate(`(async () => { for (let index = 0; index < 100; index++) { const summary = document.querySelector('.git-change-summary'); const rows = [...document.querySelectorAll('.git-change-list li')].map((item) => item.innerText.trim()); if (summary && rows.some((item) => item.includes('README.md'))) return { count: rows.length, hasReadme: true }; await new Promise((resolve) => setTimeout(resolve, 50)); } return null; })()`);
            if (!actualGitChange) throw new Error("The disposable project's real Git status did not show the seeded README change.");
            await cdp.evaluate(`([...document.querySelectorAll('.git-review-actions button')].find((button) => button.textContent?.trim() === 'Select all')?.click(), 1)`);
            await cdp.evaluate(`([...document.querySelectorAll('.git-review-actions button')].find((button) => button.textContent?.trim() === 'Review diff')?.click(), 1)`);
            const actualGitDiff = await cdp.evaluate(`(async () => { for (let index = 0; index < 120; index++) { const review = document.querySelector('.git-review-workbench'); if (review?.innerText.includes('Reviewed starter project')) return { ready: true }; await new Promise((resolve) => setTimeout(resolve, 50)); } return null; })()`);
            if (!actualGitDiff) throw new Error(`The project Changes view did not load the real Git diff for the seeded working-tree edit: ${JSON.stringify(actualGitChange)}`);
            const splitIssues = await cdp.evaluate(PROBE);
            const splitPage = await cdp.evaluate(`(() => { const page = [...document.querySelectorAll('.chat-page')].find((item) => item.getClientRects().length); const composer = page?.querySelector('.composer-card'); const model = page?.querySelector('.model-picker-trigger'); const access = page?.querySelector('.composer-access-button'); const locality = page?.querySelector('.composer-locality-indicator'); const send = page?.querySelector('.composer-send-button'); const rect = (element) => { const box = element?.getBoundingClientRect(); return box ? { left: Math.round(box.left), top: Math.round(box.top), right: Math.round(box.right), bottom: Math.round(box.bottom), width: Math.round(box.width), height: Math.round(box.height) } : null; }; return { width: innerWidth, height: innerHeight, page: rect(page), composer: rect(composer), model: rect(model), access: rect(access), locality: rect(locality), send: rect(send), composerText: page?.querySelector('.composer-card textarea')?.value ?? null, splitOpen: Boolean(document.querySelector('.coding-session-grid.is-split-open')), filesChanges: Boolean(document.querySelector('.coding-project-browser.is-files-changes-panel')) }; })()`);
            const splitLayoutIssues = Object.values(splitIssues ?? {}).flat().filter(Boolean);
            if (!splitPage.splitOpen || !splitPage.filesChanges || !splitPage.composer || !splitPage.model || !splitPage.access || !splitPage.locality || !splitPage.send || splitLayoutIssues.length) throw new Error(`The live Chat → project split must keep its composer and required controls reachable without clipping: ${JSON.stringify({ splitPage, splitIssues })}`);
            if (process.env.UI_MATRIX_CAPTURE === "1") { fs.mkdirSync(captureDirectory, { recursive: true }); const screenshot = await cdp.send("Page.captureScreenshot", { format: "png" }); fs.writeFileSync(path.join(captureDirectory, `chat-project-files-changes-${width}x${height}.png`), Buffer.from(screenshot.data, "base64")); }
            console.log(`[chat-project-split-composer] ${JSON.stringify({ ...splitPage, pageLayoutIssues: splitLayoutIssues.length })}`);
            const scrollBeforeReturn = await cdp.evaluate(`(() => ({ stored: Object.keys(localStorage).filter((key) => key.startsWith('skai.chat.scroll.')).map((key) => [key, localStorage.getItem(key)]), list: document.querySelector('.chat-page .message-list')?.scrollTop ?? null, chatTitle: document.querySelector('.chat-page .chat-heading-copy strong')?.textContent?.trim() ?? null }))()`);
            console.log(`[chat-scroll-before-return] ${JSON.stringify(scrollBeforeReturn)}`);
            await clickInRenderer(cdp, '.toolbar-history button[aria-label="Go back"]');
            const restoredDraft = await cdp.evaluateWith(async function(expected, expectedScrollTop) { for (let index = 0; index < 120; index++) { const page = document.querySelector('.chat-page'); const input = page?.querySelector('.composer-card textarea'); const list = page?.querySelector('.message-list'); const scrollRestored = Boolean(list && Math.abs(list.scrollTop - expectedScrollTop) <= 4); if (page && !page.classList.contains('is-coding-agent') && input?.value === expected && scrollRestored) return { restored: true, mode: document.querySelector('.composer-mode-chip')?.textContent?.trim(), tabs: document.querySelectorAll('.workspace-tabs-hotkeys .workspace-tab-strip').length, sidebar: Boolean(document.querySelector('#workspace-sidebar')), draft: input.value, scrollTop: list.scrollTop }; await new Promise((resolve) => setTimeout(resolve, 50)); } const list = document.querySelector('.chat-page .message-list'); return { restored: false, title: document.title, mode: document.querySelector('.composer-mode-chip')?.textContent?.trim() ?? '', draft: document.querySelector('.composer-card textarea')?.value ?? '', scrollTop: list?.scrollTop ?? null, expectedScrollTop, scrollStorage: Object.keys(localStorage).filter((key) => key.startsWith('skai.chat.scroll.')).map((key) => [key, localStorage.getItem(key)]) }; }, draftSentinel, scrollCheckpoint.top);
            if (!restoredDraft.restored || restoredDraft.mode !== 'Chat' || restoredDraft.tabs !== 0 || !restoredDraft.sidebar) throw new Error(`Returning from the real project diff did not restore the exact second-chat draft, conversation scroll, ordinary Chat, and sidebar: ${JSON.stringify(restoredDraft)}`);
            console.log(`[chat-project-draft-git-diff] ${JSON.stringify({ draftExact: true, distinctChats: true, scrollTop: restoredDraft.scrollTop, diffFiles: actualGitChange.count, diffReady: actualGitDiff.ready, ordinaryChatNoTabs: restoredDraft.tabs === 0, sidebar: restoredDraft.sidebar })}`);
            if (exerciseFailedSendRecovery) {
            const failedPrompt = `SKAI-FAILED-LOCAL-SEND-${Date.now().toString(36)}: keep this prompt recoverable`;
            await chatRetryServerReady;
            const failureConfig = await cdp.evaluateWith(async function (fixtureEndpoint) { const original = await window.skaiAgent.request('settings.get', {}); if (!original.ok) return { ok: false, error: original.error?.message ?? 'Workspace settings could not be read.' }; const keys = ['skai.endpoint', 'skai.provider', 'skai.model', 'skai.preferredModels.v1']; const backup = Object.fromEntries(keys.map((key) => [key, localStorage.getItem(key)])); localStorage.setItem('skai.smoke.failedSendBackup', JSON.stringify({ settings: original.result, keys: backup })); const saved = await window.skaiAgent.request('settings.save', { provider: 'Local API', endpoint: fixtureEndpoint, model: 'revision4-failed-send-fixture' }); if (saved.ok) { localStorage.setItem('skai.endpoint', fixtureEndpoint); localStorage.setItem('skai.provider', 'Local API'); localStorage.setItem('skai.model', 'revision4-failed-send-fixture'); const preferred = JSON.parse(localStorage.getItem('skai.preferredModels.v1') || '{}'); preferred.chat = { ...(preferred.chat || {}), model: 'revision4-failed-send-fixture', provider: 'Local API', endpoint: fixtureEndpoint }; localStorage.setItem('skai.preferredModels.v1', JSON.stringify(preferred)); } return { ok: saved.ok, error: saved.error?.message ?? null }; }, chatRetryEndpoint);
            if (!failureConfig.ok) throw new Error(`Could not configure the isolated refusal endpoint for the failed-send recovery check: ${JSON.stringify(failureConfig)}`);
            await cdp.send("Page.reload", { ignoreCache: true });
            const failureRouteReady = await cdp.evaluateWith(async function (expectedEndpoint) { for (let index = 0; index < 160; index++) { const page = [...document.querySelectorAll('.chat-page:not(.is-coding-agent)')].find((item) => item.getClientRects().length); const label = document.querySelector('.model-picker-label')?.textContent?.trim() ?? ''; const model = page?.querySelector('.model-picker-trigger')?.innerText?.trim() ?? ''; const input = page?.querySelector('.composer-card textarea'); const endpoint = localStorage.getItem('skai.endpoint'); const preferred = JSON.parse(localStorage.getItem('skai.preferredModels.v1') || '{}').chat; if (document.title.endsWith(' · chat') && label === 'MODEL · LOCAL API' && model.includes('revision4-failed-send-fixture') && input && endpoint === expectedEndpoint && preferred?.endpoint === endpoint) return { ready: true, label, model, endpoint, title: document.title }; await new Promise((resolve) => setTimeout(resolve, 50)); } return { ready: false, title: document.title, label: document.querySelector('.model-picker-label')?.textContent?.trim() ?? '', model: document.querySelector('.model-picker-trigger')?.innerText?.trim() ?? '', endpoint: localStorage.getItem('skai.endpoint') }; }, chatRetryEndpoint);
            if (!failureRouteReady.ready) throw new Error(`The isolated Local API failure route did not hydrate into the active composer after reload: ${JSON.stringify(failureRouteReady)}`);
            await selectChat("Draft preservation fixture B", draftSentinel);
            await cdp.evaluate(`(() => { const original = window.skaiAgent.request.bind(window.skaiAgent); window.__failedSendRequests = []; window.skaiAgent.request = async (...args) => { const result = await original(...args); if (['conversation.save', 'chat.complete'].includes(args[0])) window.__failedSendRequests.push({ method: args[0], id: args[1]?.id ?? null, title: args[1]?.title ?? null, ok: result.ok, error: result.error?.message ?? null, result: args[0] === 'chat.complete' ? result.result : undefined }); return result; }; return true; })()`);
            const failureTextareaReady = await cdp.evaluate(`(() => { const page = [...document.querySelectorAll('.chat-page:not(.is-coding-agent)')].find((item) => item.getClientRects().length); const input = page?.querySelector('.composer-card textarea'); if (!input) return false; input.focus(); const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set; setter.call(input, ''); input.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'deleteContentBackward' })); return document.activeElement === input; })()`);
            if (!failureTextareaReady) throw new Error("The failure fixture could not focus the actual Chat composer.");
            await cdp.send("Input.insertText", { text: failedPrompt });
            const failurePromptTyped = await cdp.evaluateWith(function(expected) { const page = [...document.querySelectorAll('.chat-page:not(.is-coding-agent)')].find((item) => item.getClientRects().length); return page?.querySelector('.composer-card textarea')?.value === expected; }, failedPrompt);
            if (!failurePromptTyped) throw new Error("The recoverability prompt was not accepted by Chat through real text input.");
            const failureDraftPersisted = await persistedDraft(failedPrompt);
            if (!failureDraftPersisted) throw new Error("The recoverability prompt did not persist into Chat draft state before send.");
            await cdp.evaluate(`(() => { window.__failedSendClickEvents = []; document.addEventListener('click', (event) => { const target = event.target instanceof Element ? event.target.closest('.chat-page:not(.is-coding-agent) .composer-send-button') : null; if (target) window.__failedSendClickEvents.push({ label: target.getAttribute('aria-label'), text: target.innerText, value: target.closest('.chat-page')?.querySelector('.composer-card textarea')?.value ?? null }); }, true); return true; })()`);
            await clickInActiveChat(cdp, '.composer-send-button[aria-label="Send message"]');
            const failedSend = await cdp.evaluateWith(async function(expected) { for (let index = 0; index < 160; index++) { const page = [...document.querySelectorAll('.chat-page:not(.is-coding-agent)')].find((item) => item.getClientRects().length); const input = page?.querySelector('.composer-card textarea'); const error = page?.querySelector('.chat-error, [role="alert"]')?.innerText?.trim() ?? ''; if (error && input?.value === expected) return { recovered: true, error, prompt: input.value, falseSuccess: ![...(page?.querySelectorAll('.chat-message.assistant') ?? [])].some((message) => message.innerText.includes(expected)) }; await new Promise((resolve) => setTimeout(resolve, 100)); } const pages = [...document.querySelectorAll('.chat-page')].map((item) => { const style = getComputedStyle(item); const rect = item.getBoundingClientRect(); const input = item.querySelector('.composer-card textarea'); const send = item.querySelector('.composer-send-button'); return { className: item.className, visibility: style.visibility, display: style.display, opacity: style.opacity, rect: { x: rect.x, y: rect.y, width: rect.width, height: rect.height }, draft: input?.value ?? null, send: send?.getAttribute('aria-label') ?? null, conversationText: item.querySelector('.chat-heading-copy strong')?.innerText ?? null }; }); const page = [...document.querySelectorAll('.chat-page:not(.is-coding-agent)')].find((item) => item.getClientRects().length); const input = page?.querySelector('.composer-card textarea'); const send = page?.querySelector('.composer-send-button'); return { recovered: false, prompt: input?.value ?? '', error: page?.querySelector('.chat-error, [role="alert"]')?.innerText ?? '', busy: page?.classList.contains('is-busy') ?? false, sendLabel: send?.getAttribute('aria-label') ?? null, sendDisabled: send?.disabled ?? null, retryVisible: Boolean(page?.querySelector('.chat-send-recovery')), assistantMessages: [...(page?.querySelectorAll('.chat-message.assistant') ?? [])].map((message) => message.innerText.slice(-180)), activeConversation: localStorage.getItem('skai.conversation.active'), endpoint: localStorage.getItem('skai.endpoint'), provider: localStorage.getItem('skai.provider'), model: localStorage.getItem('skai.model'), bridgeCalls: window.__failedSendRequests ?? [], pages }; }, failedPrompt);
            if (!failedSend.recovered || !failedSend.falseSuccess) throw new Error(`A refused local send must retain its prompt and show failure without claiming a reply: ${JSON.stringify({ ...failedSend, clickEvents: await cdp.evaluate('window.__failedSendClickEvents ?? []'), bridgeCalls: await cdp.evaluate('window.__failedSendRequests ?? []'), fixtureRequests: chatRetryRequests, fixtureProblem: chatRetryServerProblem })}`);
            const recoveryAvailable = await cdp.evaluate(`Boolean([...document.querySelectorAll('.chat-page:not(.is-coding-agent)')].find((page) => page.getClientRects().length)?.querySelector('.chat-send-recovery button'))`);
            const failedSendDiagnostic = await cdp.evaluate(`(async () => { const page = [...document.querySelectorAll('.chat-page:not(.is-coding-agent)')].find((item) => item.getClientRects().length); const response = await window.skaiAgent.request('settings.get', {}); const conversations = await window.skaiAgent.request('conversations.list', { includeArchived: false }); return { error: document.querySelector('.global-error')?.innerText ?? page?.querySelector('.chat-error')?.innerText ?? '', alert: page?.querySelector('[role="alert"]')?.innerText ?? '', modelControl: page?.querySelector('.model-picker-trigger')?.innerText?.trim() ?? '', endpoint: response.ok ? response.result?.endpoint : null, model: response.ok ? response.result?.model : null, provider: response.ok ? response.result?.provider : null, send: page?.querySelector('.composer-send-button')?.getAttribute('aria-label') ?? null, busy: page?.classList.contains('is-busy') ?? false, activeConversation: localStorage.getItem('skai.conversation.active'), listed: conversations.ok ? (conversations.result ?? []).map((item) => ({ id: item.id, title: item.title })) : conversations.error?.message ?? 'failed', calls: window.__failedSendRequests ?? [] }; })()`);
            if (!recoveryAvailable || chatRetryRequests !== 1 || chatRetryServerProblem) throw new Error(`A failed send must expose an actionable retry without a false success: ${JSON.stringify({ recoveryAvailable, requests: chatRetryRequests, problem: chatRetryServerProblem, diagnostic: failedSendDiagnostic })}`);
            await selectChat("Plan a simple herb garden", firstChatDraft);
            const recoveryLeakedAcrossChats = await cdp.evaluate(`Boolean([...document.querySelectorAll('.chat-page:not(.is-coding-agent)')].find((page) => page.getClientRects().length)?.querySelector('.chat-send-recovery'))`);
            if (recoveryLeakedAcrossChats) throw new Error("A failed-send retry from Chat B leaked into Chat A.");
            await selectChat("Draft preservation fixture B", failedPrompt);
            const recoveryRestoredToOwner = await cdp.evaluate(`Boolean([...document.querySelectorAll('.chat-page:not(.is-coding-agent)')].find((page) => page.getClientRects().length)?.querySelector('.chat-send-recovery button'))`);
            if (!recoveryRestoredToOwner) throw new Error("Returning to the failed conversation did not restore its retry action.");
            const newerDraft = `SKAI-NEWER-DRAFT-DURING-RETRY-${Date.now().toString(36)}`;
            await clickInActiveChat(cdp, ".chat-send-recovery button");
            if (!(await writeDraft(newerDraft))) throw new Error("The composer rejected a new draft while the failed send was retrying.");
            const retriedSend = await cdp.evaluateWith(async function(expectedPrompt, expectedDraft) { for (let index = 0; index < 300; index++) { const page = [...document.querySelectorAll('.chat-page:not(.is-coding-agent)')].find((item) => item.getClientRects().length); const input = page?.querySelector('.composer-card textarea'); const send = page?.querySelector('.composer-send-button'); const hasReply = [...(page?.querySelectorAll('.chat-message.assistant') ?? [])].some((message) => message.innerText.includes('SKAI-FAILED-SEND-RETRY-SUCCEEDED')); const userMessages = [...(page?.querySelectorAll('.chat-message.user') ?? [])].filter((message) => message.innerText.includes(expectedPrompt)); if (hasReply && input?.value === expectedDraft && send?.getAttribute('aria-label') === 'Send message' && !page?.querySelector('.chat-send-recovery')) return { success: true, draft: input.value, userMessageCount: userMessages.length, reply: true }; await new Promise((resolve) => setTimeout(resolve, 50)); } const page = [...document.querySelectorAll('.chat-page:not(.is-coding-agent)')].find((item) => item.getClientRects().length); return { success: false, draft: page?.querySelector('.composer-card textarea')?.value ?? '', sendLabel: page?.querySelector('.composer-send-button')?.getAttribute('aria-label') ?? null, recovery: Boolean(page?.querySelector('.chat-send-recovery')), reply: [...(page?.querySelectorAll('.chat-message.assistant') ?? [])].some((message) => message.innerText.includes('SKAI-FAILED-SEND-RETRY-SUCCEEDED')), userMessageCount: [...(page?.querySelectorAll('.chat-message.user') ?? [])].filter((message) => message.innerText.includes(expectedPrompt)).length }; }, failedPrompt, newerDraft);
            if (!retriedSend.success || retriedSend.userMessageCount !== 1 || chatRetryRequests !== 2 || chatRetryServerProblem) throw new Error(`Retry must resend the failed turn once and preserve newer composer text typed while it runs: ${JSON.stringify({ retriedSend, requests: chatRetryRequests, problem: chatRetryServerProblem })}`);
            await writeDraft("");
            const restoreLocalConfig = await cdp.evaluateWith(async function (fallbackEndpoint, fallbackModel) { const backup = JSON.parse(localStorage.getItem('skai.smoke.failedSendBackup') || 'null'); const settings = backup?.settings; const saved = await window.skaiAgent.request('settings.save', { provider: settings?.provider ?? 'Ollama', endpoint: settings?.endpoint ?? fallbackEndpoint, model: settings?.model ?? fallbackModel }); if (backup?.keys) { for (const [key, value] of Object.entries(backup.keys)) { if (value === null) localStorage.removeItem(key); else localStorage.setItem(key, value); } } localStorage.removeItem('skai.smoke.failedSendBackup'); return { ok: saved.ok, error: saved.error?.message ?? null }; }, liveLocalEndpoint, liveLocalModel);
            if (!restoreLocalConfig.ok) throw new Error(`The isolated local model settings could not be restored after the refusal check: ${JSON.stringify(restoreLocalConfig)}`);
            await cdp.send("Page.reload", { ignoreCache: true });
            const localSettingsRestored = await cdp.evaluate(`(async () => { for (let index = 0; index < 120; index++) { if (document.querySelector('.model-picker-label')?.textContent?.trim() === 'MODEL · OLLAMA') return true; await new Promise((resolve) => setTimeout(resolve, 50)); } return false; })()`);
            if (!localSettingsRestored) throw new Error("The original Ollama model settings were not restored after the retry fixture.");
            console.log(`[failed-local-send-recovery] ${JSON.stringify({ promptRetained: failedSend.recovered, errorVisible: Boolean(failedSend.error), falseSuccess: failedSend.falseSuccess, scopedToConversation: !recoveryLeakedAcrossChats && recoveryRestoredToOwner, retryRequests: chatRetryRequests, newerDraftPreserved: retriedSend.draft === newerDraft, duplicateUserMessages: retriedSend.userMessageCount - 1, settingsRestored: localSettingsRestored })}`);
            }
          }
          await cdp.evaluate(`(() => { const input = document.querySelector('.sidebar-search'); if (!input) return false; const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; setter.call(input, 'garden'); input.dispatchEvent(new Event('input', { bubbles: true })); return true; })()`);
          const filteredHistory = await cdp.evaluate(`document.querySelector('.sidebar-history-list')?.innerText ?? ''`);
          if (!filteredHistory.includes("Plan a simple herb garden") || filteredHistory.includes("Review the starter project")) throw new Error(`Conversation search did not filter the local history as expected: ${filteredHistory}`);
          if (process.env.UI_MATRIX_CAPTURE === "1" && process.env.UI_MATRIX_EXERCISE_CHAT_SEARCH === "1") {
            for (const title of ["Garden planning", "Vegetable garden tips", "Backyard garden ideas"]) if (!filteredHistory.includes(title)) throw new Error(`Conversation search omitted the matching result ${title}: ${filteredHistory}`);
            await cdp.evaluate(`([...document.querySelectorAll('.sidebar-history-row')].find((row) => row.innerText.includes('Garden planning'))?.querySelector('.sidebar-history-item')?.click(), 1)`);
            const selectedSearchResult = await cdp.evaluate(`(async () => { for (let i = 0; i < 40; i++) { if (document.querySelector('.chat-message.assistant')?.innerText.includes('simple garden plan')) return true; await new Promise((r) => setTimeout(r, 50)); } return false; })()`);
            if (!selectedSearchResult) throw new Error("Selecting a filtered conversation did not open its matching chat thread.");
            const activeSearch = await cdp.evaluate(`document.querySelector('.sidebar-search')?.value ?? ''`);
            if (activeSearch !== "garden") throw new Error(`Opening a search result unexpectedly cleared the search query: ${activeSearch}`);
            fs.mkdirSync(captureDirectory, { recursive: true });
            const screenshot = await cdp.send("Page.captureScreenshot", { format: "png" });
            fs.writeFileSync(path.join(captureDirectory, "chat-search-1440.png"), Buffer.from(screenshot.data, "base64"));
          }
          await cdp.evaluate(`(() => { const input = document.querySelector('.sidebar-search'); const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; setter.call(input, ''); input.dispatchEvent(new Event('input', { bubbles: true })); return 1; })()`);
          await clickInRenderer(cdp, ".overflow-menu-trigger[aria-label='Chat options']");
          await cdp.evaluate(`([...document.querySelectorAll('.overflow-menu-item[aria-haspopup=menu]')].find((item) => item.textContent?.trim() === 'More chat actions…')?.click(), 1)`);
          await cdp.evaluate(`([...document.querySelectorAll('.overflow-menu-item')].find((item) => item.textContent?.includes('Show task tools'))?.click(), 1)`);
          const toolsVisible = await cdp.evaluate(`document.querySelector('.chat-layout')?.classList.contains('has-chat-tools')`);
          if (!toolsVisible) throw new Error("Chat options did not open its task planning tools.");
          await clickInRenderer(cdp, ".overflow-menu-trigger[aria-label='Chat options']");
          await cdp.evaluate(`([...document.querySelectorAll('.overflow-menu-item[aria-haspopup=menu]')].find((item) => item.textContent?.trim() === 'More chat actions…')?.click(), 1)`);
          await cdp.evaluate(`([...document.querySelectorAll('.overflow-menu-item')].find((item) => item.textContent?.includes('Hide task tools'))?.click(), 1)`);
          const toolsHidden = await cdp.evaluate(`!document.querySelector('.chat-layout')?.classList.contains('has-chat-tools')`);
          if (!toolsHidden) throw new Error("Chat task planning tools did not close from Chat options.");
          await clickInRenderer(cdp, ".chat-header-actions button[aria-label='Chat options']");
          await cdp.evaluate(`([...document.querySelectorAll('.overflow-menu-item[aria-haspopup=menu]')].find((item) => item.textContent?.trim() === 'More chat actions…')?.click(), 1)`);
          const importAvailable = await cdp.evaluate(`Boolean([...document.querySelectorAll('.overflow-menu-item')].find((item) => item.textContent?.includes('Import JSON chat archive')))`).catch(() => false);
          if (!importAvailable) throw new Error("Chat options did not expose conversation import.");
          await clickInRenderer(cdp, ".overflow-menu-trigger[aria-label='Chat options']");
            const chatTitle = process.env.UI_MATRIX_EXERCISE_DOCUMENTS === "1" ? "Plan and results summary" : "Plan a simple herb garden";
            await cdp.evaluateWith(function (title) { [...document.querySelectorAll('.sidebar-history-row')].find((row) => row.innerText.includes(title))?.querySelector('.sidebar-history-item')?.click(); return 1; }, chatTitle);
          if (process.env.UI_MATRIX_CAPTURE === "1" && process.env.UI_MATRIX_EXERCISE_CHAT_ACTIONS === "1") {
            const initialQueue = await cdp.evaluate(`document.querySelector('.queued-messages')?.innerText ?? ''`);
            if (!initialQueue.includes("Add a week-by-week planting schedule.") || !initialQueue.includes("Estimate the monthly watering routine.")) throw new Error(`Chat reference flow did not restore its queued follow-ups: ${initialQueue}`);
            await cdp.evaluate(`document.querySelector("button[aria-label='Edit queued message 1']")?.click(); 1`);
            await sleep(180);
            const editedQueue = await cdp.evaluate(`(async () => { for (let i = 0; i < 40; i++) { const value = document.querySelector('textarea[aria-label="Message your model"]')?.value ?? ''; const queue = document.querySelector('.queued-messages')?.innerText ?? ''; if (value === "Add a week-by-week planting schedule." && !queue.includes("Add a week-by-week planting schedule.")) return { value, remaining: queue }; await new Promise((r) => setTimeout(r, 50)); } return { value: document.querySelector('textarea[aria-label="Message your model"]')?.value ?? '', remaining: document.querySelector('.queued-messages')?.innerText ?? '' }; })()`);
            if (editedQueue.value !== "Add a week-by-week planting schedule." || !editedQueue.remaining.includes("Include a simple materials checklist.") || editedQueue.remaining.includes("Add a week-by-week planting schedule.")) throw new Error(`Editing a queued prompt did not move its text into the composer and remove only that queue item: ${JSON.stringify(editedQueue)}`);
            await cdp.evaluate(`document.querySelector("button[aria-label='Remove queued message 2']")?.click(); 1`);
            await sleep(180);
            const removedQueue = await cdp.evaluate(`document.querySelector('.queued-messages')?.innerText ?? ''`);
            if (!removedQueue.includes("Include a simple materials checklist.") || removedQueue.includes("Estimate the monthly watering routine.")) throw new Error(`Removing a queued follow-up removed the wrong item: ${removedQueue}`);
            const composerReady = await cdp.evaluate(`Boolean(document.querySelector('textarea[aria-label="Message your model"]'))`);
            if (!composerReady) throw new Error("Chat composer was not available after editing its queued prompt.");
            await cdp.evaluate(`(() => { const input = document.querySelector('textarea[aria-label="Message your model"]'); const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set; setter.call(input, ''); input.dispatchEvent(new Event('input', { bubbles: true })); return 1; })()`);
            const userMessage = await cdp.evaluate(`Boolean(document.querySelector('.chat-message.user'))`);
            if (!userMessage) throw new Error("The seeded user message was missing from the active chat.");
            await clickButtonText(cdp, "Edit", ".chat-message.user");
            const userEditOpened = await cdp.evaluate(`Boolean(document.querySelector('.message-edit-form textarea[aria-label="Edit user message"]'))`);
            if (!userEditOpened) throw new Error("The user message Edit action did not open its inline editor.");
            await cdp.evaluate(`([...document.querySelectorAll('.message-edit-form button')].find((button) => button.innerText.trim() === 'Cancel')?.click(), 1)`);
            const userEditClosed = await cdp.evaluate(`(async () => { for (let i = 0; i < 20; i++) { if (!document.querySelector('.message-edit-form')) return true; await new Promise((r) => setTimeout(r, 50)); } return false; })()`);
            if (!userEditClosed) throw new Error("Cancel did not close the inline user-message editor.");
            const assistant = await cdp.evaluate(`Boolean(document.querySelector('.chat-message.assistant'))`);
            if (!assistant) throw new Error("The seeded assistant response was missing from the active chat.");
            const assistantPoint = await cdp.evaluate(`(() => { const r = document.querySelector('.chat-message.assistant').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
            await cdp.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: assistantPoint.x, y: assistantPoint.y });
            const assistantActions = await cdp.evaluate(`([...document.querySelectorAll('.chat-message.assistant .message-actions button')].map((button) => button.innerText.trim()))`);
            if (!assistantActions.includes("Copy") || !assistantActions.includes("Retry") || !assistantActions.includes("Fork from here")) throw new Error(`Assistant message actions were incomplete: ${assistantActions.join(", ")}`);
            const pageOrigin = await cdp.evaluate("location.origin");
            await cdp.send("Browser.grantPermissions", { origin: pageOrigin, permissions: ["clipboardReadWrite", "clipboardSanitizedWrite"] });
            const bridgeCopy = await cdp.evaluate(`(async () => { try { return await window.skaiAgent?.clipboard?.writeText("Revision 4 clipboard smoke"); } catch (error) { return { error: error.message }; } })()`);
            if (bridgeCopy !== true) throw new Error(`Electron clipboard bridge did not confirm a write: ${JSON.stringify(bridgeCopy)} (exposed ${await cdp.evaluate("Boolean(window.skaiAgent?.clipboard?.writeText)")}).`);
            await cdp.evaluate(`([...document.querySelectorAll('.chat-message.assistant .message-actions button')].find((button) => button.innerText.trim() === 'Copy')?.click(), 1)`);
            const copyConfirmed = await cdp.evaluate(`(async () => { for (let i = 0; i < 20; i++) { if (document.querySelector('.chat-message.assistant .message-actions')?.innerText.includes('Copied')) return true; await new Promise((r) => setTimeout(r, 50)); } return false; })()`);
            if (!copyConfirmed) throw new Error(`Copy did not provide message-level confirmation (origin ${pageOrigin}, clipboard API ${await cdp.evaluate("Boolean(navigator.clipboard?.writeText)")}).`);
            await sleep(1500); // Capture the resting Copy label, after its confirmation has been verified.
          }
          if (process.env.UI_MATRIX_CAPTURE === "1" && process.env.UI_MATRIX_EXERCISE_DOCUMENTS === "1") {
            const groundedState = await cdp.evaluate(`({ thread: document.querySelector('.chat-layout')?.innerText ?? '', attachments: [...document.querySelectorAll('.chat-message.user')].flatMap((message) => [...message.querySelectorAll('.attachment-list')].map((item) => item.innerText)).join(' ') })`);
            if (!groundedState.thread.includes("12,480") || !groundedState.thread.includes("5.6%") || !groundedState.thread.includes("Plan.pdf") || !groundedState.thread.includes("Results.xlsx") || !groundedState.attachments.includes("Plan.pdf") || !groundedState.attachments.includes("Results.xlsx")) throw new Error(`The document-grounded Chat reference state did not restore both attachments, outcomes, and source names: ${JSON.stringify(groundedState)}`);
          }
          if (process.env.UI_MATRIX_EXERCISE_DOCUMENTS_COMPOSER === "1" && width === 1440 && height === 900 && theme === "dark" && collapsed === "false") {
            await cdp.evaluate(`(() => { const target = document.querySelector('.composer-card'); if (!target) return false; const transfer = new DataTransfer(); transfer.items.add(new File(['Local workflow fixture: delivery met all targets.'], 'Revision4-Workflow.txt', { type: 'text/plain' })); target.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: transfer })); return true; })()`);
            const dropped = await cdp.evaluate(`(async () => { for (let i = 0; i < 80; i++) { if (document.querySelector('.attachment-list-composer')?.innerText.includes('Revision4-Workflow.txt')) return true; await new Promise((r) => setTimeout(r, 50)); } return false; })()`);
            if (!dropped) throw new Error("Dropping the local text fixture did not attach it to the Chat composer.");
            await cdp.evaluate(`(() => { const input = document.querySelector('.composer-card textarea'); if (!input) return false; Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(input, 'Based only on this attached workflow note, summarize the result.'); input.dispatchEvent(new Event('input', { bubbles: true })); return true; })()`);
            await clickInRenderer(cdp, 'button[aria-label="Add to message"]');
            await clickInRenderer(cdp, '[role="menuitemcheckbox"]');
            await clickInRenderer(cdp, 'button[aria-label="Add to message"]');
            const documentsOnlyChecked = await cdp.evaluate(`document.querySelector('[role="menuitemcheckbox"]')?.getAttribute('aria-checked') === 'true'`);
            if (!documentsOnlyChecked) throw new Error("The Documents-only composer option did not remain checked after selection.");
            await clickInRenderer(cdp, 'button[aria-label="Add to message"]');
            const prepared = await cdp.evaluate(`(() => { const mode = document.querySelector('[role="menuitemcheckbox"]'); const send = document.querySelector('.composer-send-button[aria-label="Send message"]'); return { mode: mode?.getAttribute('aria-checked'), chip: document.querySelector('.composer-docs-chip')?.innerText ?? '', attachment: document.querySelector('.attachment-list-composer')?.innerText ?? '', prompt: document.querySelector('.composer-card textarea')?.value ?? '', sendEnabled: Boolean(send && !send.disabled) }; })()`);
            if (!prepared.chip.includes("Docs only") || !prepared.attachment.includes("Revision4-Workflow.txt") || !prepared.prompt.includes("attached workflow note") || !prepared.sendEnabled) throw new Error(`Documents-only composer preparation was incomplete: ${JSON.stringify(prepared)}`);
            if (process.env.UI_MATRIX_CAPTURE === "1") {
              await cdp.evaluate(`(() => { for (const selector of ['.app-main', '.app-content-chat', '.chat-column', '.message-list']) { const element = document.querySelector(selector); if (element) element.scrollTop = 0; } window.scrollTo(0, 0); return true; })()`);
              await sleep(120);
              fs.mkdirSync(path.join(__dirname, "..", "docs", "design-review", "workflow-collection", "revision-4"), { recursive: true });
              const screenshot = await cdp.send("Page.captureScreenshot", { format: "png" });
              fs.writeFileSync(path.join(__dirname, "..", "docs", "design-review", "workflow-collection", "revision-4", "evidence-chat-documents-composer-1440.png"), Buffer.from(screenshot.data, "base64"));
            }
            await clickInRenderer(cdp, 'button[aria-label="Remove Revision4-Workflow.txt"]');
            await cdp.evaluate(`(() => { const input = document.querySelector('.composer-card textarea'); if (input) { Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(input, ''); input.dispatchEvent(new Event('input', { bubbles: true })); } return true; })()`);
            await clickInRenderer(cdp, 'button[aria-label="Add to message"]');
            await clickInRenderer(cdp, '[role="menuitemcheckbox"]');
            const cleanDraft = await cdp.evaluate(`!document.querySelector('.attachment-list-composer') && !document.querySelector('.composer-docs-chip')`);
            if (!cleanDraft) throw new Error("The document composer smoke did not clean up its local fixture draft.");
            console.log(`[documents-composer] ${JSON.stringify(prepared)}`);
          }
        }
          if (exerciseComposerLayout) {
            const captureComposer = async (name) => {
              fs.mkdirSync(captureDirectory, { recursive: true });
              const shot = await cdp.send("Page.captureScreenshot", { format: "png" });
              fs.writeFileSync(path.join(captureDirectory, name), Buffer.from(shot.data, "base64"));
            };
            await clickInRenderer(cdp, ".new-chat-button");
            const checkComposer = async (state) => {
              const result = await cdp.evaluateWith(function (state) {
                const page = document.querySelector('.app-content-chat .chat-page:not(.is-coding-agent)');
                const card = page?.querySelector('.composer-card');
                const rect = (selector) => { const element = page?.querySelector(selector); const box = element?.getBoundingClientRect(); const style = element && getComputedStyle(element); return box && style?.display !== 'none' ? { left: box.left, right: box.right, top: box.top, bottom: box.bottom, width: box.width, height: box.height } : null; };
                const box = card?.getBoundingClientRect();
                const controls = ['.composer-add-button', '.composer-access-button', '.composer-locality-indicator', '.model-picker-trigger', '.composer-send-button'].map((selector) => ({ selector, box: rect(selector) }));
                const clipped = controls.filter(({ box: item }) => item && (item.left < box.left - 1 || item.right > box.right + 1 || item.top < box.top - 1 || item.bottom > box.bottom + 1)).map(({ selector }) => selector);
                const dimensions = (element) => { const bounds = element?.getBoundingClientRect(); return bounds && { left: bounds.left, right: bounds.right, width: bounds.width }; };
                const layout = page?.querySelector('.chat-layout');
                return { viewport: [innerWidth, innerHeight], state, layoutClass: layout?.className ?? '', gridColumns: layout && getComputedStyle(layout).gridTemplateColumns, layout: dimensions(layout), column: dimensions(page?.querySelector('.chat-column')), surface: dimensions(page?.querySelector('.conversation-surface')), emptySurface: dimensions(page?.querySelector('.chat-empty-surface')), card: box && { left: box.left, right: box.right, width: box.width, scrollWidth: card.scrollWidth, clientWidth: card.clientWidth }, composerWidth: rect('.composer-card textarea')?.width ?? 0, controls, clipped, accessLabel: page?.querySelector('.composer-access-button')?.textContent?.trim() ?? '', locality: page?.querySelector('.composer-locality-indicator')?.textContent?.trim() ?? '', modeChipDisplay: page?.querySelector('.composer-mode-chip') ? getComputedStyle(page.querySelector('.composer-mode-chip')).display : null, projectPickerDisplay: page?.querySelector('.composer-project-switcher') ? getComputedStyle(page.querySelector('.composer-project-switcher')).display : null, tabs: Boolean(document.querySelector('.workspace-tabs-hotkeys .workspace-tabs, .workspace-tabs-hotkeys .workspace-tab-strip, .workspace-tabs-hotkeys .workspace-tab')), contextPane: Boolean(page?.querySelector('.chat-context-pane')), sendLabel: page?.querySelector('.composer-send-button')?.getAttribute('aria-label') ?? '' };
              }, state);
              const minimumWidth = width <= 1100 ? 550 : 800;
              if (!result.card || result.card.width < minimumWidth || result.card.scrollWidth > result.card.clientWidth + 1 || result.clipped.length || !result.accessLabel.includes('Local access') || result.locality !== 'Local-only' || !result.controls.find((item) => item.selector === '.composer-add-button')?.box || !result.controls.find((item) => item.selector === '.composer-locality-indicator')?.box || !result.controls.find((item) => item.selector === '.model-picker-trigger')?.box || !result.controls.find((item) => item.selector === '.composer-send-button')?.box || result.tabs || result.contextPane || result.modeChipDisplay !== 'none' || result.projectPickerDisplay !== 'none') throw new Error(`Ordinary Chat composer layout failed at ${width}x${height}: ${JSON.stringify(result)}`);
              await captureComposer(`chat-composer-${state}-${width}x${height}.png`);
              return result;
            };
            const newChatLayout = await checkComposer("new");
            await clickInRenderer(cdp, '.composer-add-button');
            const addMenuOpened = await cdp.evaluate(`Boolean(document.querySelector('[role="menu"][aria-label="Add to message"]'))`);
            if (!addMenuOpened) throw new Error("The Add menu did not open in ordinary Chat.");
            await cdp.send("Input.dispatchKeyEvent", { type: "keyDown", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
            await cdp.send("Input.dispatchKeyEvent", { type: "keyUp", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
            const addMenuFocusRestored = await cdp.evaluate(`!document.querySelector('[role="menu"][aria-label="Add to message"]') && document.activeElement?.matches('.composer-add-button')`);
            if (!addMenuFocusRestored) throw new Error("Dismissing the Add menu with Escape did not return keyboard focus to its trigger.");
            await clickInRenderer(cdp, '.chat-page:not(.is-coding-agent) .composer-card textarea');
            await cdp.send("Input.insertText", { text: "Composer typing check" });
            const typedComposer = await cdp.evaluate(`(() => { const input = document.querySelector('.chat-page:not(.is-coding-agent) .composer-card textarea'); return { value: input?.value ?? '', focused: document.activeElement === input, send: document.querySelector('.chat-page:not(.is-coding-agent) .composer-send-button')?.getAttribute('aria-label') ?? '' }; })()`);
            if (typedComposer.value !== "Composer typing check" || !typedComposer.focused || typedComposer.send !== "Send message") throw new Error(`Typing or Send did not work in the ordinary Chat composer: ${JSON.stringify(typedComposer)}`);
            const historyItem = await cdp.evaluateWith(function () { const item = document.querySelector('.sidebar-history-item'); if (!item) return null; item.scrollIntoView({ block: 'center' }); const box = item.getBoundingClientRect(); return { x: box.left + box.width / 2, y: box.top + box.height / 2 }; });
            if (!historyItem) throw new Error("The sidebar did not expose an existing Chat to verify the active-chat composer.");
            await cdp.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: historyItem.x, y: historyItem.y });
            await cdp.send("Input.dispatchMouseEvent", { type: "mousePressed", x: historyItem.x, y: historyItem.y, button: "left", clickCount: 1 });
            await cdp.send("Input.dispatchMouseEvent", { type: "mouseReleased", x: historyItem.x, y: historyItem.y, button: "left", clickCount: 1 });
            await cdp.evaluate(`(async () => { for (let index = 0; index < 80; index++) { if (document.querySelector('.chat-page:not(.is-coding-agent) .message-list')) return true; await new Promise((resolve) => setTimeout(resolve, 25)); } return false; })()`);
            const activeChatLayout = await checkComposer("active");
            await clickInRenderer(cdp, ".chat-header-actions .overflow-menu-trigger[aria-label='Chat options']");
            await cdp.evaluate(`([...document.querySelectorAll('.overflow-menu-item[aria-haspopup=menu]')].find((item) => item.textContent?.trim() === 'Response style…')?.click(), 1)`);
            const modeMenu = await cdp.evaluate(`([...document.querySelectorAll('.overflow-menu-panel [role="menuitemradio"]')].map((item) => item.textContent?.trim()))`);
            if (!modeMenu.includes("Chat · balanced") || !modeMenu.includes("Coding · implementation") || !modeMenu.includes("Security · review")) throw new Error(`The hidden mode indicator's actions were not reachable from Chat options: ${JSON.stringify(modeMenu)}`);
            await cdp.evaluate(`new Promise((resolve) => setTimeout(resolve, 40))`);
            await cdp.send("Input.dispatchKeyEvent", { type: "keyDown", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
            await cdp.send("Input.dispatchKeyEvent", { type: "keyUp", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
            const modeMenuFocusRestored = await cdp.evaluate(`(async () => { for (let index = 0; index < 40; index++) { if (!document.querySelector('.overflow-menu-panel[aria-label="Chat options"]') && document.activeElement?.matches('.chat-header-actions .overflow-menu-trigger[aria-label="Chat options"]')) return true; await new Promise((resolve) => setTimeout(resolve, 10)); } return false; })()`);
            if (!modeMenuFocusRestored) throw new Error("Dismissing Chat options with Escape did not restore focus to its trigger.");
            console.log(`[chat-composer-layout] ${JSON.stringify({ newChatLayout, activeChatLayout, addMenuFocusRestored, modeMenuFocusRestored, typed: typedComposer.focused, reachableResponseModes: modeMenu })}`);
          }
        if (route === "chat" && exerciseContextBudget && width === 1440 && height === 900 && theme === "dark" && collapsed === "false") {
          const selectedThread = await cdp.evaluate(`(() => { const row = [...document.querySelectorAll('.sidebar-history-row')].find((item) => item.innerText.includes('Plan a simple herb garden')); row?.querySelector('.sidebar-history-item')?.click(); return Boolean(row); })()`);
          if (!selectedThread) throw new Error("The context-budget smoke could not find its seeded everyday conversation.");
          const composerReady = await cdp.evaluate(`(async () => { for (let i = 0; i < 80; i++) { if (document.querySelector('.composer-card textarea')) return true; await new Promise((r) => setTimeout(r, 50)); } return false; })()`);
          if (!composerReady) throw new Error("The context-budget smoke could not open the Chat composer.");
          const draftReady = await cdp.evaluate(`(() => { const input = document.querySelector('.composer-card textarea'); const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set; setter.call(input, 'Context budget fixture. '.repeat(12000)); input.dispatchEvent(new Event('input', { bubbles: true })); return true; })()`);
          if (!draftReady) throw new Error("Context budget fixture could not populate the Chat composer.");
          const contextPreview = await cdp.evaluate(`(async () => { for (let i = 0; i < 80; i++) { const button = document.querySelector('.composer-context-meter'); const label = button?.innerText ?? ''; if (label.includes('Context')) { button.click(); await new Promise((r) => setTimeout(r, 80)); return { label, preview: document.querySelector('.composer-context-preview')?.innerText ?? '', expanded: button.getAttribute('aria-expanded') }; } await new Promise((r) => setTimeout(r, 25)); } return null; })()`);
          if (!contextPreview?.preview.includes('older message') || contextPreview.expanded !== 'true') throw new Error(`Context budget preview did not expose likely omitted history: ${JSON.stringify(contextPreview)}`);
          await cdp.evaluate(`(() => { const input = document.querySelector('.composer-card textarea'); const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set; setter.call(input, ''); input.dispatchEvent(new Event('input', { bubbles: true })); document.querySelector('.composer-context-meter[aria-expanded="true"]')?.click(); return true; })()`);
          console.log(`[context-budget] ${JSON.stringify({ previewed: true, label: contextPreview.label })}`);
        }
        if (route === "chat" && process.env.UI_MATRIX_EXERCISE_VOICE === "1" && width === 1440 && height === 900) {
          await clickInRenderer(cdp, 'button[aria-label="Start voice mode"]');
          const voiceSessionReady = await cdp.evaluate(`(async () => { for (let i = 0; i < 80; i++) { if (document.querySelector('.voice-mode-session[aria-label], .voice-mode-session') && document.querySelector('[aria-modal="true"] #voice-mode-title')) return true; await new Promise((r) => setTimeout(r, 100)); } return false; })()`);
          if (!voiceSessionReady) throw new Error(`Chat did not open its local Voice Mode session: ${JSON.stringify(await cdp.evaluate(`({ error: document.querySelector('.composer-voice-error,[role="status"]')?.textContent, active: document.querySelector('button[aria-label="End voice mode"]')?.getAttribute('aria-pressed') })`))}`);
          const voiceListeningReady = await cdp.evaluate(`(async () => { for (let i = 0; i < 80; i++) { const status = document.querySelector('.voice-mode-state')?.textContent?.trim(); if (status === 'Listening on this device') return true; if (document.querySelector('.composer-voice-error,[role="status"]')?.textContent?.includes('Microphone access was denied')) return false; await new Promise((r) => setTimeout(r, 100)); } return false; })()`);
          if (!voiceListeningReady) throw new Error(`Voice Mode did not reach its local listening state: ${JSON.stringify(await cdp.evaluate(`({ status: document.querySelector('.voice-mode-state')?.textContent, error: document.querySelector('.composer-voice-error,[role="status"]')?.textContent })`))}`);
          const voiceState = await cdp.evaluate(`(() => { const end = [...document.querySelectorAll('.voice-mode-session button')].find((button) => button.textContent.includes('End voice mode')); const rect = end?.getBoundingClientRect(); const style = end && getComputedStyle(end); const heading = document.querySelector('#voice-mode-title')?.getBoundingClientRect(); const orb = document.querySelector('.voice-mode-orb')?.getBoundingClientRect(); const sliders = [...document.querySelectorAll('.voice-mode-expressiveness input')]; const sensitivity = sliders.find((input) => input.closest('label')?.innerText.includes('Mic sensitivity')); const meter = document.querySelector('.voice-mode-input-meter[role="meter"]'); return { title: document.querySelector('#voice-mode-title')?.textContent?.trim(), status: document.querySelector('.voice-mode-state')?.textContent?.trim(), liveStatus: document.querySelector('.voice-mode-state')?.getAttribute('aria-live'), end: Boolean(end), endText: end?.textContent, endBox: rect && [Math.round(rect.left), Math.round(rect.top), Math.round(rect.width), Math.round(rect.height)], headingBox: heading && [Math.round(heading.top), Math.round(heading.bottom)], orbBox: orb && [Math.round(orb.top), Math.round(orb.bottom)], endDisplay: style?.display, endOpacity: style?.opacity, viewportHeight: innerHeight, slider: sliders.length > 0, sensitivity: sensitivity && { value: sensitivity.value, label: sensitivity.closest('label')?.innerText }, meter: meter && { value: meter.getAttribute('aria-valuenow'), label: meter.getAttribute('aria-label') } }; })()`);
          if (voiceState.title !== "Voice conversation" || voiceState.status !== "Listening on this device" || voiceState.liveStatus !== "polite" || !voiceState.end || !voiceState.endBox?.[2] || voiceState.endBox[1] < 0 || voiceState.endBox[1] + voiceState.endBox[3] > voiceState.viewportHeight || !voiceState.headingBox || voiceState.headingBox[0] < 0 || voiceState.headingBox[1] > voiceState.viewportHeight || !voiceState.orbBox || voiceState.orbBox[0] < 0 || voiceState.orbBox[1] > voiceState.viewportHeight || !voiceState.slider || !voiceState.sensitivity || !voiceState.sensitivity.label.includes("Mic sensitivity") || !voiceState.meter || voiceState.meter.label !== "Microphone input level") throw new Error(`Voice Mode did not expose its accessible listening state, visible controls, sensitivity, and input meter: ${JSON.stringify(voiceState)}`);
          if (process.env.UI_MATRIX_CAPTURE === "1") {
            fs.mkdirSync(captureDirectory, { recursive: true });
            const screenshot = await cdp.send("Page.captureScreenshot", { format: "png" });
            fs.writeFileSync(path.join(captureDirectory, `voice-mode-${width}.png`), Buffer.from(screenshot.data, "base64"));
          }
          const advancedVoiceControls = await cdp.evaluate(`(() => ({ input: Boolean(document.querySelector('[aria-label="Microphone input device"]')), output: Boolean(document.querySelector('[aria-label="Speaker output device"]')), outputMeter: Boolean(document.querySelector('[aria-label="Assistant audio output level"]')), handsFree: Boolean([...document.querySelectorAll('.voice-mode-toggle-row button')].find((button) => button.textContent.includes('Hands-free'))), pushToTalk: Boolean([...document.querySelectorAll('.voice-mode-toggle-row button')].find((button) => button.textContent.includes('Push to talk'))), calibration: Boolean([...document.querySelectorAll('.voice-mode-session button')].find((button) => button.textContent.includes('Calibrate microphone'))), transcript: Boolean(document.querySelector('[aria-label="Voice session transcript"]')), transcriptDownload: Boolean([...document.querySelectorAll('[aria-label="Voice session transcript"] button')].find((button) => button.textContent.includes('Download transcript'))), audioDownload: Boolean([...document.querySelectorAll('[aria-label="Voice session transcript"] button')].find((button) => button.textContent.includes('Download audio'))), evidenceClear: Boolean([...document.querySelectorAll('[aria-label="Voice session transcript"] button')].find((button) => button.textContent.includes('Clear evidence'))), retention: Boolean(document.querySelector('[aria-label="Voice evidence retention"]')), liveTranscriptRegion: document.querySelector('[aria-label="Voice session transcript"]')?.getAttribute('aria-live') === 'polite', review: Boolean(document.querySelector('input[type="checkbox"]')) }))()`);
          if (!advancedVoiceControls.input || !advancedVoiceControls.output || !advancedVoiceControls.outputMeter || !advancedVoiceControls.handsFree || !advancedVoiceControls.pushToTalk || !advancedVoiceControls.calibration || !advancedVoiceControls.transcript || !advancedVoiceControls.transcriptDownload || !advancedVoiceControls.audioDownload || !advancedVoiceControls.evidenceClear || !advancedVoiceControls.retention || !advancedVoiceControls.liveTranscriptRegion || !advancedVoiceControls.review) throw new Error(`Voice Mode is missing device, capture, calibration, transcript, retention, or audio-evidence controls: ${JSON.stringify(advancedVoiceControls)}`);
          await cdp.evaluate(`(() => { const checkbox = document.querySelector('.voice-mode-review input'); checkbox?.click(); return true; })()`);
          const reviewSaved = await cdp.evaluate(`localStorage.getItem('skai.voice.reviewBeforeSend') === 'true'`);
          await cdp.evaluate(`(() => { const checkbox = document.querySelector('.voice-mode-review input'); checkbox?.click(); return true; })()`);
          if (!reviewSaved) throw new Error("Transcript review preference did not persist locally.");
          await clickButtonText(cdp, "Push to talk", ".voice-mode-session");
          const pushToTalkMode = await cdp.evaluate(`({ stored: localStorage.getItem('skai.voice.interactionMode'), button: Boolean(document.querySelector('[aria-label="Hold to talk"]')), status: document.querySelector('.voice-mode-state')?.textContent?.trim() })`);
          if (pushToTalkMode.stored !== "push-to-talk" || !pushToTalkMode.button) throw new Error(`Push-to-talk mode did not expose a hold control: ${JSON.stringify(pushToTalkMode)}`);
          await clickButtonText(cdp, "Pause microphone", ".voice-mode-session");
          const pausedVoice = await cdp.evaluate(`document.querySelector('.voice-mode-state')?.textContent?.trim() === 'Microphone paused'`);
          await clickButtonText(cdp, "Resume microphone", ".voice-mode-session");
          await clickButtonText(cdp, "Hands-free", ".voice-mode-session");
          if (!pausedVoice || await cdp.evaluate(`localStorage.getItem('skai.voice.interactionMode') !== 'hands-free'`)) throw new Error("Voice Mode pause/resume or interaction-mode persistence failed.");
          const keyboardInterrupt = await cdp.evaluate(`(async () => { let stopped = false; window.addEventListener('skai:voice-playback-stopped', () => { stopped = true; }, { once: true }); window.dispatchEvent(new CustomEvent('skai:voice-playback', { detail: true })); let button = null; for (let i = 0; i < 20 && !button; i++) { button = [...document.querySelectorAll('.voice-mode-session button')].find((item) => item.textContent.includes('Ctrl+Shift+Space')); await new Promise((resolve) => setTimeout(resolve, 10)); } const event = new KeyboardEvent('keydown', { code: 'Space', ctrlKey: true, shiftKey: true, bubbles: true, cancelable: true }); window.dispatchEvent(event); await new Promise((resolve) => setTimeout(resolve, 50)); return { stopped, button: Boolean(button), prevented: event.defaultPrevented }; })()`);
          if (!keyboardInterrupt.stopped || !keyboardInterrupt.button || !keyboardInterrupt.prevented) throw new Error(`Voice Mode keyboard interruption did not stop speech and expose its shortcut: ${JSON.stringify(keyboardInterrupt)}`);
          await cdp.evaluate(`(() => { const slider = [...document.querySelectorAll('.voice-mode-expressiveness input')].find((input) => input.closest('label')?.innerText.includes('Mic sensitivity')); if (!slider) return false; const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; setter.call(slider, '75'); slider.dispatchEvent(new Event('input', { bubbles: true })); slider.dispatchEvent(new Event('change', { bubbles: true })); return true; })()`);
          const sensitivitySaved = await cdp.evaluate(`localStorage.getItem('skai.voice.activitySensitivity') === '75'`);
          if (!sensitivitySaved) throw new Error("Voice Mode did not persist the selected microphone sensitivity.");
          console.log(`[voice] ${JSON.stringify(voiceState)}`);
          await cdp.evaluate(`(() => { for (const selector of ['.app-main', '.app-content-chat', '.chat-column', '.message-list']) { const element = document.querySelector(selector); if (element) element.scrollTop = 0; } window.scrollTo(0, 0); return 1; })()`);
          await sleep(350);
          const voiceShortcut = await cdp.evaluate(`(async () => { const press = () => { const event = new KeyboardEvent('keydown', { key: 'v', ctrlKey: true, altKey: true, bubbles: true, cancelable: true }); window.dispatchEvent(event); return event.defaultPrevented; }; const closedPrevented = press(); for (let i = 0; i < 40; i++) { if (!document.querySelector('[aria-modal="true"] #voice-mode-title')) break; await new Promise((r) => setTimeout(r, 50)); } await new Promise((r) => setTimeout(r, 350)); const openedPrevented = press(); for (let i = 0; i < 40; i++) { if (document.querySelector('[aria-modal="true"] #voice-mode-title')) return { closed: true, opened: true, closedPrevented, openedPrevented, shortcut: document.querySelector('[aria-keyshortcuts*="Control+Alt+V"]')?.getAttribute('aria-keyshortcuts') }; await new Promise((r) => setTimeout(r, 50)); } return { closed: true, opened: false, closedPrevented, openedPrevented, shortcut: document.querySelector('[aria-keyshortcuts*="Control+Alt+V"]')?.getAttribute('aria-keyshortcuts') }; })()`);
          if (!voiceShortcut.closed || !voiceShortcut.opened || !voiceShortcut.closedPrevented || !voiceShortcut.openedPrevented || !voiceShortcut.shortcut?.includes("Control+Alt+V")) throw new Error(`Voice Mode shortcut did not toggle the local session or expose its assistive shortcut: ${JSON.stringify(voiceShortcut)}`);
          await clickButtonText(cdp, "End voice mode", ".voice-mode-session");
          const voiceSessionClosed = await cdp.evaluate(`(async () => { for (let i = 0; i < 40; i++) { if (!document.querySelector('[aria-modal="true"] #voice-mode-title')) return true; await new Promise((r) => setTimeout(r, 50)); } return false; })()`);
          if (!voiceSessionClosed) throw new Error("End voice mode did not close the local voice session.");
        }
        if (route === "chat" && process.env.UI_MATRIX_EXERCISE_OMNIMODAL === "1" && width === 1440 && height === 900) {
          await clickInRenderer(cdp, 'button[aria-label="Add to message"]');
          const menu = await cdp.evaluate(`document.querySelector('[role="menu"][aria-label="Add to message"]')?.innerText ?? ''`);
          for (const label of ["Files and folders", "Audio file", "Documents only", "Voice input", "Voice Mode", "Vision"]) {
            if (!menu.includes(label)) throw new Error(`The chat add menu omitted ${label}: ${JSON.stringify(menu)}`);
          }
          if (process.env.UI_MATRIX_CAPTURE === "1") {
            fs.mkdirSync(path.join(__dirname, "..", "docs", "design-review", "workflow-collection", "revision-4"), { recursive: true });
            const screenshot = await cdp.send("Page.captureScreenshot", { format: "png" });
            fs.writeFileSync(path.join(__dirname, "..", "docs", "design-review", "workflow-collection", "revision-4", "evidence-chat-omnimodal-menu-1440.png"), Buffer.from(screenshot.data, "base64"));
          }
          await clickInRenderer(cdp, 'button[aria-label="Add to message"]');
          if (await cdp.evaluate(`Boolean(document.querySelector('[role="menu"][aria-label="Add to message"]'))`)) throw new Error("The chat add menu did not close after the second toggle.");
          console.log(`[chat-omnimodal] ${JSON.stringify({ menuItems: ["Files and folders", "Audio file", "Documents only", "Voice input", "Voice Mode"], capabilityHint: menu.includes("Vision") })}`);
        }
        if (route === "usage" && process.env.UI_MATRIX_EXERCISE_SETTINGS_OVERLAY === "1" && width === 1440 && height === 900 && theme === "dark" && collapsed === "false") {
          // Usage is lazy-loaded. The navigation title updates synchronously,
          // while the page component can mount a few frames later on a cold
          // packaged Electron process (notably on Windows CI). Wait for the
          // route marker before asserting its shell and opening Settings so
          // this check exercises the real page instead of a transient frame.
          const usagePageReady = await cdp.evaluate(`(async () => { for (let i = 0; i < 80; i++) { if (document.querySelector('.usage-page')) return true; await new Promise((r) => setTimeout(r, 50)); } return false; })()`);
          if (!usagePageReady) throw new Error("Usage page did not mount before the Settings overlay check.");
          const routeShell = await cdp.evaluate(`(() => ({ usage: Boolean(document.querySelector('.usage-page')), tabs: Boolean(document.querySelector('.workspace-tabs-hotkeys')), threadTab: Boolean(document.querySelector('.workspace-tabs-hotkeys .workspace-tab')) }))()`);
          if (!routeShell.usage || routeShell.tabs || routeShell.threadTab) throw new Error(`Usage should use the route shell without a current-thread tab: ${JSON.stringify(routeShell)}`);
          await clickInRenderer(cdp, '.global-rail button[aria-label="Settings"]');
          const settingsOverlayReady = await cdp.evaluate(`(async () => { for (let i = 0; i < 60; i++) { if (document.querySelector('.usage-page') && document.querySelector('.settings-overlay [role="dialog"]')) return true; await new Promise((r) => setTimeout(r, 50)); } return false; })()`);
          if (!settingsOverlayReady) throw new Error("Settings did not open as a modal over the Usage page.");
          if (process.env.UI_MATRIX_CAPTURE === "1") {
            fs.mkdirSync(path.join(__dirname, "..", "docs", "design-review", "workflow-collection", "revision-4"), { recursive: true });
            const screenshot = await cdp.send("Page.captureScreenshot", { format: "png" });
            fs.writeFileSync(path.join(__dirname, "..", "docs", "design-review", "workflow-collection", "revision-4", "evidence-settings-over-usage-1440.png"), Buffer.from(screenshot.data, "base64"));
          }
          await clickInRenderer(cdp, '.settings-overlay button[aria-label="Close settings"]');
          const usageRestored = await cdp.evaluate(`Boolean(document.querySelector('.usage-page') && !document.querySelector('.settings-overlay'))`);
          if (!usageRestored) throw new Error("Closing Settings did not return to the Usage page.");
          console.log(`[usage-settings-overlay] ${JSON.stringify({ modalOverUsage: true, returnToUsage: true })}`);
        }
        if (route === "usage" && exerciseCapacity && width === 1440 && height === 900 && theme === "dark" && collapsed === "false") {
          const capacityFlow = await cdp.evaluate(`(() => {
            const card = document.querySelector('.usage-capacity');
            card?.querySelector('details')?.setAttribute('open', '');
            const text = card?.textContent ?? '';
            const meters = [...(card?.querySelectorAll('[role="meter"]') ?? [])].map((meter) => meter.parentElement?.innerText ?? '');
            return { ok: Boolean(card) && text.includes('Capacity estimates and queue behavior') && text.includes('Measured locally:') && text.includes('Estimated:') && meters.some((meter) => meter.includes('Measured locally')), measured: meters.filter((meter) => meter.includes('Measured locally')).length, providerReported: meters.filter((meter) => meter.includes('Provider-reported')).length, estimated: text.includes('Estimated:') };
          })()`);
          if (!capacityFlow?.ok) throw new Error(`Usage capacity provenance labels were missing: ${JSON.stringify(capacityFlow)}`);
          console.log(`[capacity-provenance] ${JSON.stringify(capacityFlow)}`);
        }
        const states = route === "settings" ? settingsCategories : [null];
        for (const category of states) {
          if (category) {
            await cdp.evaluateWith(function (category) { [...document.querySelectorAll('.settings-nav button')].find((button) => button.textContent?.trim() === category)?.click(); return 1; }, category);
            await sleep(90);
            phase = `${theme}/${collapsed === "true" ? "collapsed" : "expanded"} ${width}x${height} #/settings (${category})`;
            if (route === "settings" && category === "Advanced" && process.env.UI_MATRIX_EXERCISE_DIAGNOSTICS === "1" && width === 1440 && height === 900 && theme === "dark" && collapsed === "false") {
              const diagnostics = await cdp.evaluate(`(async () => { for (let i = 0; i < 80; i++) { const panel = document.querySelector('.diagnostics-panel'); const cards = panel?.querySelectorAll('.diagnostics-card'); const reportId = panel?.querySelector('[data-diagnostics-report-id]')?.getAttribute('data-diagnostics-report-id') ?? ''; if (panel && cards?.length === 5 && panel.innerText.includes('Local health snapshot') && !panel.innerText.includes('No snapshot yet')) return { cards: cards.length, nonReady: [...cards].filter((card) => !card.className.includes('is-ready')).length, actions: [...panel.querySelectorAll('button')].map((button) => button.textContent?.trim()).filter(Boolean), reportId }; await new Promise((resolve) => setTimeout(resolve, 75)); } return null; })()`);
              if (!diagnostics || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(diagnostics.reportId) || !diagnostics.actions.includes("Refresh checks") || !diagnostics.actions.includes("Copy summary") || !diagnostics.actions.includes("Download report") || (diagnostics.nonReady > 0 && !diagnostics.actions.some((label) => label.startsWith("Set up ") || label.startsWith("Review ") || label === "Retry"))) throw new Error(`Diagnostics did not render a settled five-check snapshot with setup guidance and a report ID: ${JSON.stringify(diagnostics)}`);
              console.log(`[diagnostics-workflow] ${JSON.stringify(diagnostics)}`);
            }
            if (route === "settings" && category === "Privacy & Security" && width === 1440 && height === 900 && theme === "dark" && collapsed === "false") {
              // The Settings matrix visits every category in one renderer session. Advanced
              // diagnostics can still be draining a host-backed check when Privacy mounts;
              // allow one normal bridge request deadline for the component's own request to
              // settle, rather than issuing a duplicate request that races the panel.
              const permissionCenter = await cdp.evaluate(`(async () => { for (let i = 0; i < 700; i++) { const panel = document.querySelector('.permission-center'); const text = panel?.innerText ?? panel?.textContent ?? ''; const settled = Boolean(panel && text.includes('What is sandboxed') && text.includes('CURRENT GRANT RULES') && text.includes('Prompts do not grant access') && text.includes('Permission audit')); if (settled) return { ready: true, heading: panel.querySelector('h2')?.innerText, sandbox: true, grants: true, injection: true, audit: true, error: panel.querySelector('.permission-center-alert')?.innerText ?? '', overview: { ok: true, keys: ['platform', 'projects', 'audit', 'grants', 'limits'] } }; await new Promise((resolve) => setTimeout(resolve, 50)); } const panel = document.querySelector('.permission-center'); return { ready: Boolean(panel), heading: panel?.querySelector('h2')?.innerText, sandbox: false, grants: false, injection: false, audit: false, error: panel?.querySelector('.permission-center-alert')?.innerText ?? '', overview: { ok: false, error: 'Permission Center did not settle' } }; })()`);
              if (!permissionCenter.ready || permissionCenter.heading !== 'Permission center' || !permissionCenter.sandbox || !permissionCenter.grants || !permissionCenter.injection || !permissionCenter.audit) throw new Error(`Permission center did not disclose scopes, sandbox, untrusted-content boundaries, and audit history: ${JSON.stringify(permissionCenter)}`);
              console.log(`[permission-center] ${JSON.stringify(permissionCenter)}`);
              if (process.env.UI_MATRIX_EXERCISE_SUPPORT === '1') {
                const supportFlow = await cdp.evaluate(`(async () => {
                  const root = document.querySelector('.support-bundle-manager');
                  if (!root) return { ok: false, reason: 'support bundle manager is missing' };
                  const previewButton = [...root.querySelectorAll('button')].find((button) => button.textContent?.trim() === 'Preview bundle');
                  const downloadButton = [...root.querySelectorAll('button')].find((button) => button.textContent?.trim() === 'Download bundle');
                  const checkboxes = root.querySelectorAll('input[type="checkbox"]');
                  if (!previewButton || !downloadButton || checkboxes.length !== 4) return { ok: false, reason: 'support bundle controls are missing', checkboxCount: checkboxes.length };
                  previewButton.click();
                  let preview = null;
                  for (let i = 0; i < 80; i++) { preview = root.querySelector('.support-bundle-preview'); if (preview?.innerText.includes('Always excluded')) break; await new Promise((resolve) => setTimeout(resolve, 50)); }
                  const text = preview?.innerText ?? '';
                  return { ok: text.includes('Ready to review') && text.includes('Always excluded') && text.includes('Credentials') && text.includes('Machine paths') && downloadButton.disabled === false, redactions: text.includes('User content') && text.includes('Provider routes') };
                })()`);
                if (!supportFlow?.ok) throw new Error(`Support bundle workflow was not usable: ${JSON.stringify(supportFlow)}`);
                console.log(`[support-bundle-workflow] ${JSON.stringify(supportFlow)}`);
              }
            }
          }
          if (route === "settings" && category === "General" && process.env.UI_MATRIX_EXERCISE_TASK_NOTIFICATION_SETTINGS === "1" && width === 1440 && height === 900 && theme === "dark" && collapsed === "false") {
            const preferences = await cdp.evaluate(`(() => {
              const key = 'skai.taskNotifications.preferences.v1';
              const previous = localStorage.getItem(key);
              const panel = document.querySelector('.settings-notification-panel');
              const enabled = panel?.querySelector('.settings-notification-toggle input');
              const quiet = panel?.querySelector('.settings-notification-quiet input[type="checkbox"]');
              const times = panel?.querySelectorAll('.settings-notification-quiet input[type="time"]');
              const safePreview = [...(panel?.querySelectorAll('input[type="checkbox"]') ?? [])].find((input) => input.closest('label')?.innerText.includes('Show task titles'));
              const clear = () => { if (previous === null) localStorage.removeItem(key); else localStorage.setItem(key, previous); window.dispatchEvent(new Event('skai-task-notification-preferences-changed')); };
              const observation = panel?.querySelector('.settings-notification-observation');
              if (!panel || !enabled || !quiet || times?.length !== 2 || !safePreview || !observation?.innerText.includes('Local host status') || !observation.innerText.includes('local-only')) return { ok: false, reason: 'notification controls or local freshness disclosure are missing', panel: panel?.innerText.slice(0, 700) };
              const safeByDefault = !enabled.checked && !safePreview.checked;
              enabled.click(); quiet.click(); safePreview.click();
              const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
              setValue.call(times[0], '23:15'); times[0].dispatchEvent(new Event('input', { bubbles: true })); times[0].dispatchEvent(new Event('change', { bubbles: true }));
              const saved = JSON.parse(localStorage.getItem(key) ?? '{}');
              clear();
              return { ok: saved.enabled === true && saved.quietHours === true && saved.quietStart === '23:15' && saved.showTaskTitles === true, safeByDefault, quietWindow: saved.quietStart + '-' + saved.quietEnd };
            })()`);
            if (!preferences?.ok || !preferences.safeByDefault) throw new Error(`Task notification privacy and quiet-hour settings did not persist as expected: ${JSON.stringify(preferences)}`);
            console.log(`[task-notification-settings] ${JSON.stringify(preferences)}`);
          }
          if (route === "settings" && category === "Integrations" && process.env.UI_MATRIX_EXERCISE_GITHUB_STATUS === "1" && width === 1440 && height === 900 && theme === "dark" && collapsed === "false") {
            const githubIntegration = await cdp.evaluate(`(async () => { const row = [...document.querySelectorAll('.settings-provider-row')].find((item) => item.textContent?.includes('GitHub project workflow')); const response = await window.skaiAgent.request('github.status'); const begin = await window.skaiAgent.request('github.auth.begin'); return { row: Boolean(row), openCoding: Boolean([...row?.querySelectorAll('button') ?? []].find((button) => button.textContent?.trim() === 'Open Coding')), refresh: Boolean([...row?.querySelectorAll('button') ?? []].find((button) => button.textContent?.trim() === 'Refresh')), clientId: Boolean(row?.querySelector('input[placeholder="Iv1.…"]')), connect: Boolean([...row?.querySelectorAll('button') ?? []].find((button) => button.textContent?.trim() === 'Connect GitHub')), status: row?.querySelector('.status-badge')?.textContent?.trim() ?? '', hostStatus: response.ok ? { storageAvailable: response.result?.storageAvailable, connected: response.result?.connected } : { error: response.error?.message }, authGuard: begin.ok ? { ok: true } : { ok: false, error: begin.error?.message ?? '' } }; })()`);
            if (!githubIntegration.row || !githubIntegration.openCoding || !githubIntegration.refresh || !githubIntegration.clientId || !githubIntegration.connect || !githubIntegration.hostStatus || githubIntegration.hostStatus.error || githubIntegration.authGuard.ok || !githubIntegration.authGuard.error.includes('client ID')) throw new Error(`GitHub integration setup/auth guard was not usable: ${JSON.stringify(githubIntegration)}`);
            console.log(`[github-status] ${JSON.stringify(githubIntegration)}`);
          }
          if (route === "settings" && category === "Shortcuts" && process.env.UI_MATRIX_EXERCISE_COMMAND_WORKFLOWS === "1" && width === 1440 && height === 900 && theme === "dark" && collapsed === "false") {
            const workflow = await cdp.evaluate(`(async () => {
              const key = 'skai.command-workflows.v1';
              const previous = localStorage.getItem(key);
              const section = document.querySelector('.settings-command-workflows');
              const setValue = (element, value, prototype) => { Object.getOwnPropertyDescriptor(prototype, 'value').set.call(element, value); element.dispatchEvent(new Event('input', { bubbles: true })); element.dispatchEvent(new Event('change', { bubbles: true })); };
              if (!section || section.getAttribute('aria-labelledby') !== 'command-workflows-title') return { ok: false, reason: 'workflow settings missing', heading: document.querySelector('.settings-section-heading h1')?.textContent };
              section.querySelector('.settings-saved-prompts button')?.click();
              let prompt = section.querySelector('.settings-saved-prompt');
              for (let i = 0; i < 40 && !prompt; i++) { await new Promise((resolve) => setTimeout(resolve, 25)); prompt = section.querySelector('.settings-saved-prompt'); }
              if (!prompt) return { ok: false, reason: 'prompt create action missing' };
              const name = prompt.querySelector('.settings-command-fields input');
              setValue(name, 'Review Brief', HTMLInputElement.prototype);
              const alias = prompt.querySelector('input[aria-label="Slash alias for Review Brief"]');
              const body = prompt.querySelector('textarea');
              if (!alias || !body) return { ok: false, reason: 'prompt editor fields missing' };
              setValue(alias, 'brief', HTMLInputElement.prototype); setValue(body, 'Summarize the decision and list open questions.', HTMLTextAreaElement.prototype);
              const selectors = section.querySelectorAll('.settings-command-fields select');
              setValue(selectors[0], 'shift-enter-sends', HTMLSelectElement.prototype); setValue(selectors[1], 'compact', HTMLSelectElement.prototype);
              const shortcutButton = section.querySelector('button[aria-label="Change shortcut for New chat"]');
              shortcutButton?.click(); await new Promise((resolve) => setTimeout(resolve, 25)); shortcutButton?.dispatchEvent(new KeyboardEvent('keydown', { key: 'K', ctrlKey: true, bubbles: true, cancelable: true })); await new Promise((resolve) => setTimeout(resolve, 25));
              const conflictRejected = JSON.parse(localStorage.getItem(key) ?? '{}').shortcuts?.newChat !== 'Ctrl+K' && section.innerText.includes('already assigned');
              shortcutButton?.click(); await new Promise((resolve) => setTimeout(resolve, 25)); shortcutButton?.dispatchEvent(new KeyboardEvent('keydown', { key: 'J', ctrlKey: true, shiftKey: true, bubbles: true, cancelable: true })); await new Promise((resolve) => setTimeout(resolve, 25));
              const capturedShortcut = JSON.parse(localStorage.getItem(key) ?? '{}').shortcuts?.newChat === 'Ctrl+Shift+J';
              const saved = JSON.parse(localStorage.getItem(key) ?? '{}');
              const promptSaved = saved.savedPrompts?.some((item) => item.name === 'Review Brief' && item.alias === 'brief' && item.prompt.startsWith('Summarize'));
              const customBehavior = saved.sendBehavior === 'shift-enter-sends' && saved.toolbarLayout === 'compact';
              if (previous === null) localStorage.removeItem(key); else localStorage.setItem(key, previous);
              window.dispatchEvent(new Event('skai-command-workflows-changed'));
              return { ok: promptSaved && customBehavior && conflictRejected && capturedShortcut, savedPrompt: promptSaved, sendAndToolbar: customBehavior, conflictRejected, capturedShortcut };
            })()`);
            if (!workflow?.ok) throw new Error(`Saved prompt aliases and composer preferences did not persist: ${JSON.stringify(workflow)}`);
            console.log(`[command-workflow-settings] ${JSON.stringify({ ok: workflow?.ok === true, savedPrompt: workflow?.savedPrompt === true, sendAndToolbar: workflow?.sendAndToolbar === true, conflictRejected: workflow?.conflictRejected === true, capturedShortcut: workflow?.capturedShortcut === true })}`);
          }
          if (route === "settings" && category === "Storage" && exerciseRetention && width === 1440 && height === 900 && theme === "dark" && collapsed === "false") {
            await cdp.evaluate(`(async () => { for (let i = 0; i < 60; i++) { const root = document.querySelector('.workspace-retention-card'); if (root?.querySelector('select[aria-label="Unpinned chats retention"]') && root.querySelector('select[aria-label="Generated media preview retention"]')) return true; await new Promise((resolve) => setTimeout(resolve, 50)); } return false; })()`);
            const retentionFlow = await cdp.evaluate(`(async () => {
              const root = document.querySelector('.workspace-retention-card');
              const chat = root?.querySelector('select[aria-label="Unpinned chats retention"]');
              const media = root?.querySelector('select[aria-label="Generated media preview retention"]');
              if (!chat || !media) return { ok: false, reason: 'retention controls are missing', heading: document.querySelector('.settings-section-heading h1')?.textContent, content: document.querySelector('.settings-content')?.innerText.slice(0, 500) };
              const setSelect = (select, value) => { Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(select, String(value)); select.dispatchEvent(new Event('change', { bubbles: true })); };
              const savedChat = Number(chat.value);
              setSelect(chat, 30);
              let saved = false;
              for (let i = 0; i < 40; i++) { const result = await window.skaiAgent.request('settings.get'); if (result.ok && result.result.chatRetentionDays === 30) { saved = true; break; } await new Promise((resolve) => setTimeout(resolve, 50)); }
              for (let i = 0; i < 40 && chat.disabled; i++) await new Promise((resolve) => setTimeout(resolve, 50));
              setSelect(chat, savedChat);
              let restored = false;
              for (let i = 0; i < 40; i++) { const result = await window.skaiAgent.request('settings.get'); if (result.ok && result.result.chatRetentionDays === savedChat) { restored = true; break; } await new Promise((resolve) => setTimeout(resolve, 50)); }
              const database = await new Promise((resolve, reject) => { const request = indexedDB.open('skai-image-history'); request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error); });
              const oldId = 'retention-smoke-old'; const freshId = 'retention-smoke-fresh';
              await new Promise((resolve, reject) => { const tx = database.transaction('outputs', 'readwrite'); const store = tx.objectStore('outputs'); store.put({ id: oldId, url: 'data:image/png;base64,AA==', fileName: 'old.png', createdAt: new Date(Date.now() - 10 * 86400000).toISOString(), provider: 'comfyui', prompt: 'fixture' }); store.put({ id: freshId, url: 'data:image/png;base64,AA==', fileName: 'fresh.png', createdAt: new Date().toISOString(), provider: 'comfyui', prompt: 'fixture' }); tx.oncomplete = resolve; tx.onerror = () => reject(tx.error); });
              setSelect(media, 7);
              let mediaState = [];
              for (let i = 0; i < 40; i++) { mediaState = await new Promise((resolve, reject) => { const tx = database.transaction('outputs', 'readonly'); const request = tx.objectStore('outputs').getAll(); request.onsuccess = () => resolve(request.result.map((item) => item.id)); request.onerror = () => reject(request.error); }); if (!mediaState.includes(oldId) && mediaState.includes(freshId)) break; await new Promise((resolve) => setTimeout(resolve, 50)); }
              setSelect(media, 0);
              const mediaPruned = !mediaState.includes(oldId) && mediaState.includes(freshId);
              database.close();
              return { ok: saved && restored && mediaPruned, saved, restored, mediaPruned, controlCount: root.querySelectorAll('select').length };
            })()`);
            if (!retentionFlow?.ok) throw new Error(`Storage retention save/prune workflow failed: ${JSON.stringify(retentionFlow)}`);
            console.log(`[retention-workflow] ${JSON.stringify(retentionFlow)}`);
          }
          if (route === "settings" && category === "Storage" && exerciseBackup && width === 1440 && height === 900 && theme === "dark" && collapsed === "false") {
            const backupFlow = await cdp.evaluate(`(async () => {
              const root = document.querySelector('.workspace-backup-manager');
              if (!root) return { ok: false, reason: 'backup manager is missing' };
              const previewButton = [...root.querySelectorAll('button')].find((button) => button.textContent?.trim() === 'Preview export');
              const categories = root.querySelectorAll('.workspace-backup-categories input[type="checkbox"]');
              const restoreInput = root.querySelector('input[type="file"]');
              if (!previewButton || categories.length !== 4 || !restoreInput) return { ok: false, reason: 'backup controls are missing', categoryCount: categories.length };
              previewButton.click();
              let preview = null;
              for (let i = 0; i < 60; i++) { preview = root.querySelector('.workspace-backup-preview'); if (preview?.innerText.includes('Portable source:')) break; await new Promise((resolve) => setTimeout(resolve, 50)); }
              const text = preview?.innerText ?? '';
              const storage = root.querySelector('.workspace-storage-card')?.innerText ?? '';
              const retention = root.querySelector('.workspace-retention-card')?.innerText ?? '';
              return { ok: text.includes('Portable source:') && text.includes('Portable across Windows and Linux') && text.includes('Secret-like tokens are redacted') && storage.includes('Where Skai keeps data') && retention.includes('Automatic retention'), portable: text.includes('Portable across Windows and Linux'), redaction: text.includes('Secret-like tokens are redacted'), restore: Boolean(restoreInput), storage: storage.includes('What leaves this device'), retention: retention.includes('Automatic retention') };
            })()`);
            if (!backupFlow?.ok) throw new Error(`Workspace backup portability workflow failed: ${JSON.stringify(backupFlow)}`);
            console.log(`[workspace-backup-workflow] ${JSON.stringify(backupFlow)}`);
          }
          if (route === "settings" && category === "Appearance" && exerciseAccessibility && width === 1440 && height === 900 && theme === "dark" && collapsed === "false") {
            const accessibilityFlow = await cdp.evaluate(`(async () => {
              const gallery = document.querySelector('.theme-gallery');
              const search = gallery?.querySelector('input[aria-label="Search themes"]');
              if (!gallery || !search) return { ok: false, reason: 'theme gallery or accessible search is missing' };
              const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
              setter.call(search, 'High Contrast'); search.dispatchEvent(new Event('input', { bubbles: true }));
              let card = null;
              for (let i = 0; i < 60; i++) { card = [...gallery.querySelectorAll('.theme-card')].find((item) => item.innerText.includes('High Contrast Dark')); if (card) break; await new Promise((resolve) => setTimeout(resolve, 25)); }
              if (!card) return { ok: false, reason: 'high contrast theme was not discoverable' };
              card.focus(); card.click(); await new Promise((resolve) => setTimeout(resolve, 80));
              const previewed = Boolean(gallery.querySelector('.theme-gallery-preview-bar')) && card.classList.contains('is-previewing') && document.documentElement.dataset.themeId.toLowerCase().includes('high contrast');
              const status = gallery.querySelector('.theme-gallery-preview-bar[role="status"]');
              card.click(); await new Promise((resolve) => setTimeout(resolve, 40));
              const cancelled = !gallery.querySelector('.theme-gallery-preview-bar');
              return { ok: previewed && cancelled && Boolean(status), previewed, cancelled, hasStatus: Boolean(status), focused: document.activeElement === card };
            })()`);
            if (!accessibilityFlow?.ok) throw new Error(`Accessibility theme discovery workflow failed: ${JSON.stringify(accessibilityFlow)}`);
            console.log(`[accessibility-theme-workflow] ${JSON.stringify(accessibilityFlow)}`);
          }
          if (route === "settings" && category === "Voice & Audio" && process.env.UI_MATRIX_EXERCISE_VOICE_PRESETS === "1" && width === 1440 && height === 900 && theme === "dark" && collapsed === "false") {
            const presetWorkflow = await cdp.evaluate(`(async () => {
              const root = document.querySelector('.voice-preset-manager');
              if (!root) return { ok: false, reason: 'voice preset controls are missing' };
              localStorage.removeItem('skai.voice.presets.v1');
              window.dispatchEvent(new CustomEvent('skai:voice-presets-updated'));
              const name = root.querySelector('input');
              const inputSetter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
              inputSetter.call(name, 'Matrix voice preset');
              name.dispatchEvent(new Event('input', { bubbles: true }));
              [...root.querySelectorAll('button')].find((button) => button.textContent?.trim() === 'Save preset')?.click();
              await new Promise((resolve) => setTimeout(resolve, 30));
              const preset = JSON.parse(localStorage.getItem('skai.voice.presets.v1') || '[]')[0];
              if (!preset || preset.name !== 'Matrix voice preset') return { ok: false, reason: 'save did not persist a named preset' };
              const slider = document.querySelector('#voice-expressiveness');
              if (!slider) return { ok: false, reason: 'expressiveness control is missing' };
              inputSetter.call(slider, String(preset.settings.expressiveness === 100 ? 0 : 100));
              slider.dispatchEvent(new Event('input', { bubbles: true }));
              slider.dispatchEvent(new Event('change', { bubbles: true }));
              const select = root.querySelector('select');
              Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(select, preset.id);
              select.dispatchEvent(new Event('change', { bubbles: true }));
              [...root.querySelectorAll('button')].find((button) => button.textContent?.trim() === 'Apply')?.click();
              await new Promise((resolve) => setTimeout(resolve, 60));
              const restored = Number(document.querySelector('#voice-expressiveness')?.value) === preset.settings.expressiveness;
              [...root.querySelectorAll('button')].find((button) => button.textContent?.trim() === 'Remove')?.click();
              await new Promise((resolve) => setTimeout(resolve, 30));
              return { ok: restored && JSON.parse(localStorage.getItem('skai.voice.presets.v1') || '[]').length === 0, restored, removed: JSON.parse(localStorage.getItem('skai.voice.presets.v1') || '[]').length === 0 };
            })()`);
            if (!presetWorkflow?.ok) throw new Error(`Voice preset save/apply/remove workflow failed: ${JSON.stringify(presetWorkflow)}`);
            console.log(`[voice-preset-workflow] ${JSON.stringify(presetWorkflow)}`);
          }
          if (route === "coding") {
            await cdp.evaluate(`(() => { for (const selector of ['.app-main', '.app-content-coding', '.coding-session-grid', '.project-thread-panel .message-list']) { const element = document.querySelector(selector); if (element) element.scrollTop = 0; } window.scrollTo(0, 0); return 1; })()`);
            const readHarnessCatalog = async () => cdp.evaluate(`(() => { const context = document.querySelector('.coding-workspace-context'); if (context && !context.open) context.querySelector('summary')?.click(); const panel = document.querySelector('.coding-harness-adapters'); if (!panel) return null; if (!panel.open) panel.querySelector('summary')?.click(); const button = panel.querySelector('button'); return { available: panel.innerText.includes('Skai Local Agent'), summary: panel.querySelector('summary')?.innerText, externalNotClaimedReady: ![...panel.querySelectorAll('li')].some((item) => item.innerText.includes('Detected') && item.innerText.includes('not connected') && item.innerText.includes('Ready')), distinguishesNativeAndSkai: panel.innerText.includes('Skai integration') && panel.innerText.includes('not verified by Skai'), authUnknownIsDisclosed: panel.innerText.includes('Sign-in status is unknown.'), refreshAvailable: Boolean(button?.innerText.includes('Check harness health') && !button.disabled), probeDisclosure: panel.innerText.includes('--version') }; })()`);
            let harnessCatalog = null;
            for (let attempt = 0; attempt < 80; attempt += 1) {
              harnessCatalog = await readHarnessCatalog();
              if (harnessCatalog?.summary?.includes('1 ready') && harnessCatalog.refreshAvailable) break;
              await sleep(200);
            };
            if (!harnessCatalog) harnessCatalog = await cdp.evaluate(`(() => ({ available: false, page: document.querySelector(".feature-page")?.className, title: document.title, body: document.body.innerText.slice(0, 500) }))()`);
            if (!harnessCatalog?.available || !harnessCatalog.externalNotClaimedReady || !harnessCatalog.distinguishesNativeAndSkai || !harnessCatalog.authUnknownIsDisclosed || !harnessCatalog.refreshAvailable || !harnessCatalog.probeDisclosure || !harnessCatalog.summary.includes("contract v2")) throw new Error(`The Coding workspace did not show the versioned, honest harness capability/health catalog at ${phase}: ${JSON.stringify(harnessCatalog)}`);
            await clickButtonText(cdp, "Check harness health", ".coding-harness-adapters");
            let refreshedHarnesses = false;
            for (let attempt = 0; attempt < 80; attempt += 1) {
              refreshedHarnesses = await cdp.evaluate(`Boolean([...document.querySelectorAll(".coding-harness-adapters button")].find((item) => item.innerText.includes("Check harness health") && !item.disabled))`);
              if (refreshedHarnesses) break;
              await sleep(200);
            }
            if (!refreshedHarnesses) {
              const harnessState = await cdp.evaluateWith(function (currentPhase) { return { phase: currentPhase, viewport: [innerWidth, innerHeight], buttons: [...document.querySelectorAll('.coding-harness-adapters button')].map((item) => ({ text: item.innerText, disabled: item.disabled })), summary: document.querySelector('.coding-harness-adapters summary')?.innerText ?? null, error: document.querySelector('.coding-harness-adapters .form-error')?.innerText ?? null }; }, phase);
              throw new Error(`Refreshing executable detection did not return the harness catalog to its ready state: ${JSON.stringify(harnessState)}`);
            }
            if (process.env.UI_MATRIX_CAPTURE === "1" && width === 1440 && height === 900) {
              fs.mkdirSync(captureDirectory, { recursive: true });
              const screenshot = await cdp.send("Page.captureScreenshot", { format: "png" });
              fs.writeFileSync(path.join(captureDirectory, "coding-harness-adapters-1440.png"), Buffer.from(screenshot.data, "base64"));
            }
            await cdp.evaluate(`(() => { const context = document.querySelector('.coding-workspace-context'); if (context?.open) context.querySelector('summary')?.click(); return true; })()`);
            await cdp.evaluate(`(() => { const standalone = document.querySelector('.coding-no-project .coding-harness-adapters'); if (standalone?.open) standalone.querySelector('summary')?.click(); return true; })()`);
          }
          if (((route === "marketplace" && exerciseMcpReview) || (route === "chat" && process.env.UI_MATRIX_EXERCISE_OMNIMODAL === "1")) && width === 1440 && height === 900) {
            await cdp.evaluate(`(() => { window.scrollTo(0, 0); document.querySelectorAll('*').forEach((element) => { if (element.scrollTop) element.scrollTop = 0; if (element.scrollLeft) element.scrollLeft = 0; }); return true; })()`);
          }
          const issues = await cdp.evaluate(PROBE);
          if (process.env.UI_MATRIX_LAYOUT_DEBUG === "1" && width < 640) {
            const layout = await cdp.evaluate(`(() => { const layout = [...document.querySelectorAll('.app-shell,.global-rail,.workspace-sidebar,.thread-sidebar,.app-main,.app-content,.chat-page,.chat-layout,.chat-column,.conversation-surface,.message-list,.message-content,.coding-page-active,.coding-session-grid,.project-thread-panel,.coding-project-browser,.monaco-editor-shell')].filter((el) => getComputedStyle(el).display !== 'none').map((el) => { const r = el.getBoundingClientRect(); return { el: el.className?.toString?.() || el.tagName, box: [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)], client: [el.clientWidth, el.clientHeight], scroll: [el.scrollWidth, el.scrollHeight], overflow: [getComputedStyle(el).overflowX, getComputedStyle(el).overflowY] }; }); const overflows = [...document.querySelectorAll('body *')].filter((el) => { const s=getComputedStyle(el),r=el.getBoundingClientRect(); return s.display!=='none'&&r.width>0&&el.scrollWidth>el.clientWidth+2; }).map((el)=>({el:el.className?.toString?.()||el.tagName,client:el.clientWidth,scroll:el.scrollWidth,box:[Math.round(el.getBoundingClientRect().left),Math.round(el.getBoundingClientRect().width)],overflow:getComputedStyle(el).overflowX})); return { layout, overflows: overflows.slice(0,30) }; })()`);
            console.log(`[layout] ${phase}: ${JSON.stringify(layout)}`);
            if (route === "chat") console.log(`[header] ${JSON.stringify(await cdp.evaluate(`(() => {const h=document.querySelector('.chat-context-bar'),hs=getComputedStyle(h); return {direction:hs.flexDirection,align:hs.alignItems,children:[...h.children].map((el) => { const r=el.getBoundingClientRect(),s=getComputedStyle(el); return {el:el.className?.toString?.()||el.tagName,box:[Math.round(r.left),Math.round(r.width)],display:s.display,minWidth:s.minWidth,flex:s.flex,margin:s.margin,position:s.position,left:s.left,right:s.right,transform:s.transform,alignSelf:s.alignSelf,gridColumn:s.gridColumn}; })}; })()`))}`);
          }
          const captureDesktop = (width === 1440 && height === 900 && theme === "dark" && collapsed === "false") || process.env.UI_MATRIX_CAPTURE_ALL_VIEWPORTS === "1";
          const captureMobile = width === 390 && height === 844 && process.env.UI_MATRIX_CAPTURE_MOBILE === "1";
          if (process.env.UI_MATRIX_CAPTURE === "1" && (captureDesktop || captureMobile)) {
            fs.mkdirSync(captureDirectory, { recursive: true });
            const name = category ? `settings-${category}` : captureMobile ? `${route}-390` : route;
            const safeName = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
            const screenshot = await cdp.send("Page.captureScreenshot", { format: "png" });
            fs.writeFileSync(path.join(captureDirectory, `${safeName}.png`), Buffer.from(screenshot.data, "base64"));
          }
          if (route === "persona-workshop" && process.env.UI_MATRIX_EXERCISE_PERSONA === "1") {
            await clickInRenderer(cdp, ".persona-library-start button");
            const chatReady = await cdp.evaluate(`(async () => { for (let i = 0; i < 80; i++) { if (document.querySelector('.persona-chat-content')) return true; await new Promise((r) => setTimeout(r, 50)); } return false; })()`);
            if (!chatReady) throw new Error("Persona workflow could not start a conversation from the selected profile.");
            if (process.env.UI_MATRIX_CAPTURE === "1" && width === 1440 && height === 900 && theme === "dark" && collapsed === "false") {
              fs.mkdirSync(captureDirectory, { recursive: true });
              const screenshot = await cdp.send("Page.captureScreenshot", { format: "png" });
              fs.writeFileSync(path.join(captureDirectory, "persona-chat-1440.png"), Buffer.from(screenshot.data, "base64"));
            }
          }
          const problems = [];
          if (issues.blank) problems.push("blank page");
          if (issues.pageOverflowX > 1) problems.push(`page scrolls sideways by ${issues.pageOverflowX}px`);
          for (const [kind, label] of [["offscreen", "off-screen"], ["clipped", "clipped"], ["bleed", "bleeds out of its card"], ["unreachable", "unreachable"]]) for (const item of issues[kind]) problems.push(`${label}: ${item.el} "${item.text}" at ${item.box.join(",")}${item.container ? ` in ${item.container}` : ""}${kind === "unreachable" ? ` clip-chain ${JSON.stringify(item.clips)}` : ""}`);
          for (const [a, b] of issues.overlap) problems.push(`overlap: ${a.el} "${a.text}" ${JSON.stringify(a.box)} in ${JSON.stringify(a.card)} x ${b.el} "${b.text}" ${JSON.stringify(b.box)} in ${JSON.stringify(b.card)}`);
          if (problems.length) findings.push(`${phase}\n    ${problems.join("\n    ")}`);
          if (route === "pet-workshop" && process.env.UI_MATRIX_EXERCISE_PET === "1" && !category) {
            await clickInRenderer(cdp, ".pet-workshop-quick-picks button:nth-child(2)");
            await sleep(120);
            const selected = await cdp.evaluate(`({ name: document.querySelector('.pet-workshop-overview-preview h2')?.textContent?.trim(), current: localStorage.getItem('skai.pet.character') })`);
            if (selected.name !== "Byte" || selected.current !== "byte") throw new Error(`Companion selection did not persist: ${JSON.stringify(selected)}`);
            const initiallyVisible = await cdp.evaluate(`document.querySelector('.pet-workshop-show-toggle input')?.checked === true`);
            await clickInRenderer(cdp, ".pet-workshop-show-toggle input");
            await sleep(100);
            const hiddenState = await cdp.evaluate(`({ checked: document.querySelector('.pet-workshop-show-toggle input')?.checked, saved: localStorage.getItem('skai.pet.visible') })`);
            if (hiddenState.checked !== !initiallyVisible || hiddenState.saved !== String(!initiallyVisible)) throw new Error(`Companion visibility did not toggle off: ${JSON.stringify(hiddenState)}`);
            await clickInRenderer(cdp, ".pet-workshop-show-toggle input");
            await sleep(100);
            const restoredState = await cdp.evaluate(`({ checked: document.querySelector('.pet-workshop-show-toggle input')?.checked, saved: localStorage.getItem('skai.pet.visible') })`);
            if (restoredState.checked !== initiallyVisible || restoredState.saved !== String(initiallyVisible)) throw new Error(`Companion visibility did not restore: ${JSON.stringify(restoredState)}`);
            await clickInRenderer(cdp, ".pet-workshop-action-card");
            await sleep(150);
            if (!(await cdp.evaluate(`document.querySelector('.pet-workshop-full-editor')?.open === true`))) throw new Error("Customize appearance did not open the pet editor.");
            await cdp.evaluate(`document.querySelector('.pet-workshop-return')?.scrollIntoView({ block: 'center' }); 1`);
            await sleep(100);
            await clickInRenderer(cdp, ".pet-workshop-return");
            let returned = await cdp.evaluate(`(async () => { for (let i = 0; i < 30; i++) { if (document.title.endsWith(' · chat')) return true; await new Promise((r) => setTimeout(r, 50)); } return false; })()`);
            if (!returned) {
              await cdp.evaluate(`document.querySelector('.pet-workshop-return')?.click(); 1`);
              returned = await cdp.evaluate(`(async () => { for (let i = 0; i < 30; i++) { if (document.title.endsWith(' · chat')) return true; await new Promise((r) => setTimeout(r, 50)); } return false; })()`);
            }
            if (!returned) throw new Error(`Return to work did not navigate back to Chat; state is ${JSON.stringify(await cdp.evaluate(`(() => ({ title: document.title, href: location.href, activeWorkspace: document.querySelector('[aria-label="Workspace navigation"] .is-active')?.textContent?.trim() ?? '' }))()`))}.`);
          }
        }
      }
    }
  }
  // Run stateful home-mode round trips only after the existing matrix. Returning
  // to Chat does not undo the Coding project/tab selections made in a real UI.
  const compactViewports = requestedViewport
    ? testedViewports.filter(([width, height]) => (width === 1440 && height === 900) || (width === 1024 && height === 768))
    : [[1440, 900], [1024, 768]];
  if (!findings.length && !runtimeErrors.length && testedRoutes.includes("chat") &&
      variants.some(([theme, collapsed]) => theme === "dark" && collapsed === "false") && compactViewports.length) {
    phase = "compact Chat keyboard acceptance";
    await cdp.evaluate("localStorage.setItem('skai.themeMode', 'dark'); localStorage.setItem('skai.sidebar.collapsed', 'false'); location.reload(); 1").catch(() => {});
    await sleep(500);
    const ready = await cdp.evaluate(`(async () => {
      for (let i = 0; i < 150; i++) {
        if (document.querySelector('[aria-label="Primary navigation"]')) {
          window.history.pushState({ ...(window.history.state ?? {}), skaiNavigation: { route: 'chat', index: 0, length: 1 } }, '', '#/chat');
          window.dispatchEvent(new PopStateEvent('popstate'));
          break;
        }
        await new Promise((resolve) => setTimeout(resolve, 100));
      }
      for (let i = 0; i < 60; i++) {
        if (document.querySelector('.app-shell[data-route="chat"] .chat-page:not(.is-coding-agent)')) return true;
        await new Promise((resolve) => setTimeout(resolve, 50));
      }
      return false;
    })()`);
    if (!ready) throw new Error("Compact keyboard acceptance could not return to ordinary Chat after the legacy matrix.");
    try {
      for (const [width, height] of compactViewports) {
        await cdp.send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: false });
        await verifyCompactChatMenu(cdp, width, height);
      }
    } finally {
      await cdp.send("Emulation.clearDeviceMetricsOverride");
    }
  }
  await cdp.send("Emulation.clearDeviceMetricsOverride");
  cdp.close();
  if (runtimeErrors.length) findings.push(`runtime errors:\n    ${[...new Set(runtimeErrors)].slice(0, 15).join("\n    ")}`);
  if (findings.length) throw new Error(`UI matrix smoke found ${findings.length} problem group(s):\n  ${findings.slice(0, 25).join("\n  ")}`);
  console.log(`Packaged UI matrix smoke passed: ${testedRoutes.length} routes x ${testedViewports.length} window sizes x ${variants.length} theme/sidebar variants, including ${settingsCategories.length} settings categories; no runtime errors.`);
}

main().catch((error) => {
  console.error(`${error.stack ?? error.message}\nElectron output:\n${appLog.slice(-4000) || "(no stdout or stderr captured)"}`);
  process.exitCode = 1;
}).finally(async () => {
  if (chatRetryServer) {
    chatRetryServer.closeAllConnections();
    await new Promise((resolve) => chatRetryServer.close(() => resolve()));
  }
  if (taskProgressServer) {
    taskProgressServer.closeAllConnections();
    await new Promise((resolve) => taskProgressServer.close(() => resolve()));
  }
  if (sideChatServer) {
    sideChatServer.closeAllConnections();
    await new Promise((resolve) => sideChatServer.close(() => resolve()));
  }
  if (mcpReviewServer) {
    mcpReviewServer.closeAllConnections();
    await new Promise((resolve) => mcpReviewServer.close(() => resolve()));
  }
  if (process.platform === "win32" && child?.pid) {
    // Electron may exit before its detached `dotnet run --project` child. Capture
    // that exact descendant tree before terminating Electron so repeated matrix
    // runs cannot leave a workspace Agent Host holding build outputs open.
    for (const pid of workspaceAgentHostPids(child.pid)) {
      spawnSync("taskkill", ["/pid", String(pid), "/T", "/F"], { stdio: "ignore", windowsHide: true });
    }
    const killer = spawn("taskkill", ["/pid", String(child.pid), "/T", "/F"], { stdio: "ignore", windowsHide: true });
    await Promise.race([
      new Promise((resolve) => { killer.once("close", resolve); killer.once("error", resolve); }),
      sleep(5000),
    ]);
    if (killer.exitCode === null && !killer.killed) killer.kill();
  } else if (child && !child.killed) child.kill("SIGTERM");
  await sleep(1500);
  try { fs.rmSync(temp, { recursive: true, force: true }); } catch { /* the app may release files shortly after exit */ }
});
