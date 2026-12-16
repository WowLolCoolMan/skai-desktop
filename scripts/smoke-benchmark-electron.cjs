const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { setTimeout: delay } = require("node:timers/promises");
const { invokeFunction } = require("./lib/cdp-function-call.cjs");

const desktopRoot = path.resolve(__dirname, "../apps/desktop");
const sandbox = path.resolve(process.argv[2] ?? "");
const appData = path.resolve(process.argv[3] ?? "");
const project = path.resolve(process.argv[4] ?? "");
const projectId = process.argv[5];
const model = process.argv[6];
const evidence = path.resolve(process.argv[7] ?? "");
const mode = process.argv[8] ?? "readiness";
const TERMINAL_TASK_STATUSES = new Set(["completed", "failed", "blocked", "cancelled", "interrupted"]);
const promptPath = process.argv[9] ? path.resolve(process.argv[9]) : path.resolve(__dirname, "../.tmp/skai-ui-loop/qwen4-vibe-benchmark-20261211/blocked.md");
for (const required of [sandbox, appData, project, projectId, model, evidence]) assert.ok(required, "supply sandbox, app-data, project, ID, model, and evidence paths");

const electron = require(require.resolve("electron", { paths: [desktopRoot] }));
const WebSocket = require(require.resolve("ws", { paths: [desktopRoot] }));
const userData = path.join(appData, "chromium-profile");
fs.mkdirSync(sandbox, { recursive: true });
fs.mkdirSync(appData, { recursive: true });
fs.mkdirSync(project, { recursive: true });
fs.mkdirSync(userData, { recursive: true });
fs.mkdirSync(evidence, { recursive: true });
const existingProjectFiles = fs.readdirSync(project);
if (["resume-task", "retry-task", "start-task", "preview-ready", "preview-retention-check"].includes(mode))
  assert.ok(existingProjectFiles.every((name) => name === "index.html"), "a resumed benchmark may retain only its requested game file");
else
  assert.equal(existingProjectFiles.length, 0, "the one authorized benchmark project starts empty");

const env = { ...process.env };
for (const name of ["SKAI_ELECTRON_SMOKE", "SKAI_DESKTOP_RENDERER_URL", "SKAI_RIG_PET", "SKAI_BENCHMARK_PREVIEW_URL"]) delete env[name];
Object.assign(env, {
  SKAI_BENCHMARK_MODE: "true",
  SKAI_BENCHMARK_SANDBOX_ROOT: sandbox,
  SKAI_BENCHMARK_APP_DATA: appData,
  SKAI_BENCHMARK_PROJECT_ROOT: project,
  SKAI_BENCHMARK_PROJECT_ID: projectId,
  SKAI_BENCHMARK_MODEL: model,
  SKAI_BENCHMARK_OLLAMA_ENDPOINT: "http://127.0.0.1:11434/v1",
  SKAI_SKIP_LEGACY_DATA_MIGRATION: "true",
});

let stdout = "";
let stderr = "";
const child = spawn(electron, [".", "--remote-debugging-port=0", `--user-data-dir=${userData}`], { cwd: desktopRoot, env, stdio: ["ignore", "pipe", "pipe"] });
child.stdout.on("data", (chunk) => { stdout += chunk.toString(); });
child.stderr.on("data", (chunk) => { stderr += chunk.toString(); });

async function getJson(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(2_000) });
  if (!response.ok) throw new Error(`CDP returned HTTP ${response.status}`);
  return response.json();
}

async function waitForDevTools() {
  const activePort = path.join(userData, "DevToolsActivePort");
  const started = Date.now();
  while (Date.now() - started < 45_000) {
    if (child.exitCode !== null) throw new Error(`Skai Electron exited early (${child.exitCode}).\n${stderr.slice(-8_000)}\n${stdout.slice(-8_000)}`);
    try {
      const [portLine] = fs.readFileSync(activePort, "utf8").split(/\r?\n/);
      const port = Number(portLine);
      if (port > 0) return { port, targets: await getJson(`http://127.0.0.1:${port}/json/list`) };
    } catch { /* wait for hidden BrowserWindow and DevTools endpoint */ }
    await delay(250);
  }
  throw new Error(`Timed out waiting for the isolated hidden renderer.\n${stderr.slice(-8_000)}\n${stdout.slice(-8_000)}`);
}

function connectTarget(url) {
  return new Promise((resolve, reject) => {
    const socket = new WebSocket(url);
    const timeout = setTimeout(() => reject(new Error("CDP socket connect timeout")), 5_000);
    socket.once("open", () => { clearTimeout(timeout); resolve(socket); });
    socket.once("error", (error) => { clearTimeout(timeout); reject(error); });
  });
}

function pinnedBenchmarkPrompt() {
  const source = fs.readFileSync(promptPath, "utf8");
  const section = source.split("## Benchmark prompt held for the approved Skai route")[1]?.split(/\r?\n## /, 1)[0] ?? "";
  const prompt = section.split(/\r?\n/).filter((line) => line.startsWith("> ")).map((line) => line.slice(2)).join("\n").trim();
  assert.ok(prompt.startsWith("Create an original single-player side-view wilderness adventure"), "the pinned benchmark prompt is present in the existing evidence note");
  return prompt;
}

async function cdp(socket, method, params = {}) {
  const id = cdp.nextId++;
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => { socket.off("message", onMessage); reject(new Error(`CDP ${method} timed out`)); }, 10_000);
    const onMessage = (data) => {
      let message;
      try { message = JSON.parse(data.toString()); } catch { return; }
      if (message.id !== id) return;
      clearTimeout(timeout);
      socket.off("message", onMessage);
      if (message.error) reject(new Error(message.error.message)); else resolve(message.result);
    };
    socket.on("message", onMessage);
    socket.send(JSON.stringify({ id, method, params }));
  });
}
cdp.nextId = 1;

async function evaluate(socket, expression) {
  const result = await cdp(socket, "Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true, userGesture: true });
  if (result.exceptionDetails) throw new Error(result.exceptionDetails.text || result.exceptionDetails.exception?.description || "Renderer evaluation failed");
  return result.result?.value;
}

async function run() {
async function evaluateFunction(socket, callback, args = []) {
  return invokeFunction((method, params) => cdp(socket, method, params), callback, args);
}
  let socket;
  let shutdownRequested = false;
  try {
    const { port, targets } = await waitForDevTools();
    const page = targets.find((target) => target.type === "page");
    assert.ok(page, "Skai created a renderer target");
    socket = await connectTarget(page.webSocketDebuggerUrl);
    await cdp(socket, "Runtime.enable");
    await cdp(socket, "Page.enable");
    const began = Date.now();
    let bridgeReady = false;
    while (Date.now() - began < 30_000) {
      bridgeReady = await evaluate(socket, "Boolean(window.skaiAgent?.benchmark?.mode && window.skaiAgent?.request)").catch(() => false);
      if (bridgeReady) break;
      await delay(200);
    }
    assert.ok(bridgeReady, "the actual preloaded Skai renderer exposes the benchmark bridge");
    const health = await evaluate(socket, "window.skaiAgent.request('runtime.health', {})");
    assert.equal(health?.ok, true, `Agent Host did not report healthy: ${JSON.stringify(health)}`);
    const projects = await evaluate(socket, "window.skaiAgent.request('projects.list', {})");
    assert.equal(projects?.ok, true, `project inventory failed: ${JSON.stringify(projects)}`);
    assert.equal(Array.isArray(projects.result) ? projects.result.length : projects.result?.projects?.length, 1, "Host exposes exactly one benchmark project");
    const models = await evaluate(socket, "window.skaiAgent.request('models.list', { provider: 'Ollama', endpoint: 'http://127.0.0.1:11434/v1' })");
    assert.equal(models?.ok, true, `local model inventory failed: ${JSON.stringify(models)}`);
    const availableModels = Array.isArray(models.result) ? models.result : models.result?.models ?? [];
    const exactModel = availableModels.find((entry) => [entry.model, entry.id, entry.name].includes(model));
    assert.ok(exactModel, `The pinned model is not available through Skai's local Ollama route: ${JSON.stringify(availableModels.map((entry) => entry.model ?? entry.id ?? entry.name))}`);
    const settings = await evaluate(socket, "window.skaiAgent.request('settings.get', {})");
    assert.equal(settings?.ok, true, `sandbox settings could not be read: ${JSON.stringify(settings)}`);
    assert.equal(settings.result?.provider, "Ollama", "the isolated workspace is pinned to the local provider");
    assert.equal(settings.result?.model, model, "the isolated workspace is pinned to the exact Qwen 4 tag");
    assert.equal(settings.result?.endpoint, "http://127.0.0.1:11434/v1", "the isolated workspace uses only the local Ollama endpoint");
    const capacity = await evaluate(socket, "window.skaiAgent.request('system.capacity', {})");
    const forbidden = await evaluate(socket, "window.skaiAgent.request('project.files', { id: 'not-the-benchmark-project' })");
    assert.equal(forbidden?.ok, false, "Host rejects a file request for any other project ID");
    let codingReady = false;
    if (mode !== "resume-task" && mode !== "retry-task" && mode !== "start-task" && mode !== "preview-retention-check") {
      const codingEntry = await evaluate(socket, "(() => { const button = [...document.querySelectorAll('button')].find((node) => node.getAttribute('aria-label') === 'New coding thread in Qwen4 benchmark'); if (!button) return false; button.click(); return true; })()");
      assert.equal(codingEntry, true, "the ordinary project sidebar exposes its New coding thread action");
      const codingStarted = Date.now();
      while (Date.now() - codingStarted < 12_000) {
        codingReady = await evaluate(socket, "Boolean(document.querySelector('.coding-session-grid')?.dataset.conversationId && [...document.querySelectorAll('textarea,[contenteditable=true]')].some((node) => node.getClientRects().length && /coding agent/i.test(node.getAttribute('placeholder') ?? node.getAttribute('aria-label') ?? node.innerText ?? '')))").catch(() => false);
        if (codingReady) break;
        await delay(150);
      }
      assert.ok(codingReady, "the real renderer opens a Coding composer from the granted project's sidebar action");
    }
    let plannerSnapshot = null;
    if (mode === "open-plan" || mode === "prepare-task") {
      const plannerOpened = await evaluate(socket, "(() => { const button = [...document.querySelectorAll('button')].find((node) => node.innerText.trim() === 'Plan task'); if (!button) return false; button.click(); return true; })()");
      assert.equal(plannerOpened, true, "the real project thread exposes its task planning action");
      const plannerStarted = Date.now();
      while (Date.now() - plannerStarted < 8_000) {
        plannerSnapshot = await evaluate(socket, "(() => { const form = document.querySelector('#chat-task-composer-fields'); return form ? { text: form.innerText, fields: [...form.querySelectorAll('input,textarea,select')].map((node) => ({ tag: node.tagName, type: node.type, name: node.name, value: node.value, checked: node.checked, placeholder: node.placeholder, label: node.closest('label')?.innerText.trim(), options: node.tagName === 'SELECT' ? [...node.options].map((option) => ({value:option.value,text:option.text})) : undefined })) } : null; })()").catch(() => null);
        if (plannerSnapshot) break;
        await delay(150);
      }
      assert.ok(plannerSnapshot, "the actual task planner form becomes available");
      if (mode === "prepare-task") {
        const prompt = pinnedBenchmarkPrompt();
        const plan = await evaluateFunction(socket, function (prompt) {
          const form = document.querySelector("#chat-task-composer-fields");
          if (!form) return null;
          const options = form.querySelector(".coding-plan-options");
          if (!(options instanceof HTMLDetailsElement)) return null;
          options.open = true;
          const setReactValue = (node, value, prototype) => {
            Object.getOwnPropertyDescriptor(prototype, "value").set.call(node, value);
            node._valueTracker?.setValue("");
            node.dispatchEvent(new Event("input", { bubbles: true }));
          };
          const titleField = [...form.querySelectorAll("input")].find((node) => node.closest("label")?.innerText.trim() === "Task title");
          const briefField = [...form.querySelectorAll("textarea")].find((node) => node.closest("label")?.innerText.trim() === "Task brief");
          if (!titleField || !briefField) return null;
          setReactValue(titleField, "Create a self-contained browser wilderness adventure", HTMLInputElement.prototype);
          setReactValue(briefField, prompt, HTMLTextAreaElement.prototype);
          return true;
        }, [prompt]);
        assert.equal(plan, true, "the Coding planner fields can be filled");
        const planState = await evaluate(socket, "(() => { const form = document.querySelector('#chat-task-composer-fields'); const title = [...form.querySelectorAll('input')].find((node) => node.closest('label')?.querySelector('.coding-plan-label')?.textContent === 'Task title'); const brief = [...form.querySelectorAll('textarea')].find((node) => node.closest('label')?.querySelector('.coding-plan-label')?.textContent === 'Task brief'); const review = [...form.querySelectorAll('button')].find((node) => node.innerText.trim() === 'Review plan'); return { title: title?.value, brief: brief?.value, scope: [...form.querySelectorAll('.task-scope-options input[type=checkbox]')].filter((node) => node.checked).map((node) => node.closest('label')?.innerText.trim()), environment: [...form.querySelectorAll('input[type=radio]')].find((node) => node.checked)?.value, reviewDisabled: review?.disabled }; })()");
        assert.equal(planState?.title, "Create a self-contained browser wilderness adventure", `the UI contains the exact task title (${JSON.stringify(planState)})`);
        assert.equal(planState?.brief, prompt, "the UI contains the pinned prompt without edits");
        assert.deepEqual(planState.scope, ["Workspace files\nRead or edit files in the selected project"], "only the granted project workspace scope is selected");
        assert.equal(planState.environment, "local", "the task uses local execution");
        assert.equal(planState.reviewDisabled, false, "the pinned brief can be reviewed");
        const reviewed = await evaluate(socket, "(() => { const button = [...document.querySelectorAll('.coding-plan-footer button')].find(node => node.innerText.trim() === 'Review plan'); if (!button || button.disabled) return false; button.click(); return true; })()");
        assert.equal(reviewed, true, "the review step is explicit");
        const confirmation = await evaluate(socket, "(() => { const form = document.querySelector('#chat-task-composer-fields'); const save = [...form.querySelectorAll('button')].find(node => node.innerText.trim() === 'Save plan in thread'); return { approval: form.innerText.includes('Approval required before run'), brief: form.querySelector('.coding-plan-preview p')?.textContent, saveDisabled: save?.disabled }; })()");
        assert.equal(confirmation.approval, true, "the task keeps its explicit approval gate");
        assert.equal(confirmation.brief, prompt, "the reviewed brief matches the pinned prompt");
        assert.equal(confirmation.saveDisabled, false, "the reviewed proposal can be saved");
        await evaluate(socket, "[...document.querySelectorAll('.coding-plan-footer button')].find(node => node.innerText.trim() === 'Save plan in thread').click()");
        const plannedAt = Date.now();
        let tasks = null;
        while (Date.now() - plannedAt < 10_000) {
          const response = await evaluate(socket, "window.skaiAgent.request('tasks.list', {})").catch(() => null);
          tasks = response?.ok ? (Array.isArray(response.result) ? response.result : response.result?.tasks ?? []) : null;
          if (tasks?.some((task) => task.projectId === projectId && task.title === "Create a self-contained browser wilderness adventure")) break;
          await delay(250);
        }
        const task = tasks?.find((entry) => entry.projectId === projectId && entry.title === "Create a self-contained browser wilderness adventure");
        if (!task) {
          const failureEvidence = { planState, tasksResponse: await evaluate(socket, "window.skaiAgent.request('tasks.list', {})").catch((error) => ({ error: String(error) })), visibleText: await evaluate(socket, "document.body.innerText.slice(-5000)") };
          fs.writeFileSync(path.join(evidence, "plan-submit-diagnostic.json"), JSON.stringify(failureEvidence, null, 2));
        }
        assert.ok(task, "the project task created from the UI is persisted by Agent Host");
        assert.equal(task.model, model);
        assert.equal(task.modelProvider, "Ollama");
        assert.equal(task.environment, "local");
        assert.equal(task.requiresApproval, true);
        assert.equal(task.status, "proposed", "saving a plan does not queue or start it before explicit approval");
        plannerSnapshot = { ...plannerSnapshot, submission: plan, task: { id: task.id, title: task.title, status: task.status, model: task.model, modelProvider: task.modelProvider, environment: task.environment, projectId: task.projectId, conversationId: task.conversationId, requiresApproval: task.requiresApproval } };
      }
    }
    let resumeSnapshot = null;
    if (mode === "resume-task" || mode === "retry-task" || mode === "start-task" || mode === "preview-ready" || mode === "preview-retention-check") {
      const tasksResponse = await evaluate(socket, "window.skaiAgent.request('tasks.list', {})");
      const tasks = tasksResponse?.ok && Array.isArray(tasksResponse.result) ? tasksResponse.result : [];
      let task = tasks.filter((entry) => entry.projectId === projectId && entry.instruction?.includes(pinnedBenchmarkPrompt()))
        .sort((left, right) => String(right.updatedAt ?? "").localeCompare(String(left.updatedAt ?? "")))[0];
      assert.ok(task, "the previously saved approved benchmark plan is visible after an isolated restart");
      assert.equal(task.model, model);
      assert.equal(task.modelProvider, "Ollama");
      assert.equal(task.environment, "local");
      assert.equal(task.requiresApproval, true);
      const openThread = await evaluateFunction(socket, function (conversationId) {
        const button = [...document.querySelectorAll(".sidebar-project-thread")]
          .find((node) => node.dataset.conversationId === conversationId);
        if (!button) return { found: false, text: document.body.innerText.slice(0, 6000) };
        button.click();
        return { found: true };
      }, [task.conversationId]);
      assert.equal(openThread?.found, true, `the saved benchmark Coding thread is reachable in its project sidebar: ${JSON.stringify(openThread)}`);
      await delay(500);
      const activeThread = await evaluateFunction(socket, function (conversationId) {
        return Boolean([...document.querySelectorAll(".sidebar-project-thread")]
          .some((node) => node.dataset.conversationId === conversationId && node.classList.contains("is-active")));
      }, [task.conversationId]);
      assert.equal(activeThread, true, "the exact saved task conversation is active before the right-side pane opens");
      const splitTab = mode === "start-task" || mode === "preview-ready" || mode === "preview-retention-check" ? "Preview" : "Activity";
      const openActivity = await evaluate(socket, "(() => { const button = [...document.querySelectorAll('button')].find((node) => node.getAttribute('aria-label') === 'Add to split'); if (!button) return { found: false, text: document.body.innerText.slice(0, 6000) }; button.click(); return { found: true }; })()");
      assert.equal(openActivity?.found, true, `the Coding workspace Add to split action is reachable: ${JSON.stringify(openActivity)}`);
      const activityItem = await evaluateFunction(socket, function (splitTab) {
        const item = [...document.querySelectorAll("[role=menuitem],button")]
          .find((node) => node.innerText.trim() === splitTab && node.getClientRects().length);
        if (!item) return {
          found: false,
          buttons: [...document.querySelectorAll("button,[role=menuitem]")]
            .filter((node) => node.getClientRects().length)
            .map((node) => node.innerText.trim())
            .slice(-30),
        };
        item.click();
        return { found: true };
      }, [splitTab]);
      assert.equal(activityItem?.found, true, `the task ${splitTab} pane is available from Add to split: ${JSON.stringify(activityItem)}`);
      if (splitTab === "Preview") {
        const previewUrl = await evaluate(socket, "window.skaiAgent.benchmark.previewUrl");
        assert.equal(typeof previewUrl, "string", "the disposable preview URL is provided by isolated Skai startup");
        const readyAt = Date.now();
        let previewState = null;
        while (Date.now() - readyAt < 20_000) {
          previewState = await evaluate(socket, "(() => { const guest = document.querySelector('webview.skai-browser-guest'); if (!guest) return null; try { return { url: guest.getURL(), loading: guest.isLoading() }; } catch { return null; } })()");
          if (previewState?.url === previewUrl && previewState.loading === false) break;
          await delay(200);
        }
        assert.equal(previewState?.url, previewUrl, `the visible Skai preview loaded only the granted local page: ${JSON.stringify(previewState)}`);
        assert.equal(previewState?.loading, false, "the sandboxed webview finished loading before Coding starts");
        const gameProbeScript = "({ title: document.title, text: document.body.innerText, buttons: [...document.querySelectorAll('button')].map((node) => ({ text: node.innerText.trim(), disabled: node.disabled })), inputs: [...document.querySelectorAll('input,textarea,select')].map((node) => ({ tag: node.tagName, type: node.type, placeholder: node.placeholder, value: node.value })), canvases: [...document.querySelectorAll('canvas')].map((node) => ({ width: node.width, height: node.height })), scripts: document.scripts.length, interactiveElements: document.querySelectorAll('button,a,input,textarea,select,[tabindex],[onclick]').length, visibleBlocks: [...document.body.children].map((node) => ({ tag: node.tagName, text: node.innerText.trim(), width: Math.round(node.getBoundingClientRect().width), height: Math.round(node.getBoundingClientRect().height) })), localStorageKeys: Object.keys(localStorage) })";
        const gameDom = await evaluateFunction(socket, function (probeScript) {
          const guest = document.querySelector("webview.skai-browser-guest");
          return guest ? guest.executeJavaScript(probeScript) : null;
        }, [gameProbeScript]);
        const guestMethods = await evaluate(socket, "(() => { const guest = document.querySelector('webview.skai-browser-guest'); return guest ? Object.getOwnPropertyNames(Object.getPrototypeOf(guest)).filter((name) => typeof guest[name] === 'function') : []; })()");
        let gameScreenshot = null;
        if (guestMethods.includes("capturePage")) {
          const imageDataUrl = await evaluate(socket, "Promise.race([document.querySelector('webview.skai-browser-guest').capturePage().then((image) => image.toDataURL()), new Promise((resolve) => setTimeout(() => resolve(null), 5000))])").catch(() => null);
          const match = typeof imageDataUrl === "string" ? imageDataUrl.match(/^data:image\/png;base64,([A-Za-z0-9+/=]+)$/) : null;
          if (match) { gameScreenshot = path.join(evidence, "sandbox-game-preview.png"); fs.writeFileSync(gameScreenshot, Buffer.from(match[1], "base64")); }
        }
        const browserTargets = await getJson(`http://127.0.0.1:${port}/json/list`);
        const guestTarget = browserTargets.find((target) => target.type === "page" && target.url === previewUrl);
        let guestScreenshot = null;
        if (guestTarget) {
          const guestSocket = await connectTarget(guestTarget.webSocketDebuggerUrl);
          try {
            await cdp(guestSocket, "Page.enable");
            const screenshot = await cdp(guestSocket, "Page.captureScreenshot", { format: "png", captureBeyondViewport: false });
            guestScreenshot = path.join(evidence, "sandbox-game-preview.png");
            fs.writeFileSync(guestScreenshot, Buffer.from(screenshot.data, "base64"));
          } catch { guestScreenshot = null; }
          finally { guestSocket.close(); }
        }
        fs.writeFileSync(path.join(evidence, "preview-ready.json"), JSON.stringify({ previewUrl, previewState, gameDom, guestMethods, gameScreenshot, browserTargets: browserTargets.map((target) => ({ type: target.type, url: target.url, title: target.title })), guestTarget: guestTarget ? { type: guestTarget.type, url: guestTarget.url } : null, guestScreenshot, note: "Captured from the actual Skai sandbox webview; no generated file was modified." }, null, 2));
      }
      const taskPane = mode === "start-task" || mode === "preview-retention-check" ? "Activity" : splitTab;
      if (mode === "start-task" || mode === "preview-retention-check") {
        const selectActivity = await evaluate(socket, "(() => { const tab = [...document.querySelectorAll('.coding-pane-tab-strip .workspace-tab-select')].find((node) => node.innerText.trim() === 'Activity'); if (!tab) return { found: false, tabs: [...document.querySelectorAll('.coding-pane-tab-strip .workspace-tab-select')].map((node) => node.innerText.trim()) }; tab.click(); return { found: true }; })()");
        assert.equal(selectActivity?.found, true, `the isolated Coding workspace exposes its normal Activity tab: ${JSON.stringify(selectActivity)}`);
        await delay(350);
        const retainedPreview = await evaluate(socket, `(() => { const section = document.querySelector('#coding-local-preview'); const guest = section?.querySelector('webview.skai-browser-guest'); let url = null; let loading = null; try { url = guest?.getURL() ?? null; loading = guest?.isLoading() ?? null; } catch {} return { sectionExists: Boolean(section), hidden: section?.hidden ?? null, display: section ? getComputedStyle(section).display : null, guestExists: Boolean(guest), url, loading }; })()`);
        assert.equal(retainedPreview?.sectionExists, true, "the opened Preview stays mounted while Activity is active");
        assert.equal(retainedPreview?.hidden, true, "the inactive Preview is hidden from layout and interaction");
        assert.equal(retainedPreview?.display, "none", "the retained Preview does not disturb Activity layout");
        assert.equal(retainedPreview?.guestExists, true, "the preview webview and its Host request listener remain alive");
        assert.equal(retainedPreview?.url, await evaluate(socket, "window.skaiAgent.benchmark.previewUrl"), "the retained webview stays pinned to the exact disposable project URL");
        assert.equal(retainedPreview?.loading, false, "switching to Activity does not reload the preview");
        fs.writeFileSync(path.join(evidence, "preview-retained.json"), JSON.stringify(retainedPreview, null, 2));
      }
      const taskPageStarted = Date.now();
      let taskPageText = "";
      if (taskPane === "Activity") {
        while (Date.now() - taskPageStarted < 10_000) {
          taskPageText = await evaluate(socket, "document.body.innerText.slice(0, 10000)");
          if (taskPageText.includes(task.title)) break;
          await delay(150);
        }
        if (!taskPageText.includes(task.title)) fs.writeFileSync(path.join(evidence, "task-review-diagnostic.json"), JSON.stringify({ task, text: taskPageText, buttons: await evaluate(socket, "[...document.querySelectorAll('button')].filter((node) => node.getClientRects().length).map((node) => ({ text: node.innerText.trim(), aria: node.getAttribute('aria-label'), title: node.title }))") }, null, 2));
        assert.ok(taskPageText.includes(task.title), `the task review page renders the saved plan: ${taskPageText}`);
      }
      if (taskPane === "Activity") {
        const hasPreviewGuest = await evaluate(socket, "Boolean(document.querySelector('webview.skai-browser-guest'))");
        if (!hasPreviewGuest) {
          const screenshot = await cdp(socket, "Page.captureScreenshot", { format: "png", captureBeyondViewport: false });
          fs.writeFileSync(path.join(evidence, "task-review.png"), Buffer.from(screenshot.data, "base64"));
        }
      }
      if ((mode === "start-task" || mode === "retry-task") && task.status === "failed") {
        const retryButton = await evaluateFunction(socket, function (taskTitle) {
          const item = [...document.querySelectorAll(".coding-task-item")]
            .find((node) => node.innerText.includes(taskTitle));
          const button = [...(item?.querySelectorAll("button") ?? [])]
            .find((node) => node.innerText.trim() === "Create new approval-gated plan");
          if (!button) return { found: false, text: item?.innerText ?? "" };
          const rect = button.getBoundingClientRect();
          return { found: true, x: rect.x + rect.width / 2, y: rect.y + rect.height / 2, disabled: button.disabled };
        }, [task.title]);
        assert.equal(retryButton?.found, true, `the failed first run offers the normal approval-gated retry control: ${JSON.stringify(retryButton)}`);
        await cdp(socket, "Input.dispatchMouseEvent", { type: "mouseMoved", x: retryButton.x, y: retryButton.y });
        await cdp(socket, "Input.dispatchMouseEvent", { type: "mousePressed", x: retryButton.x, y: retryButton.y, button: "left", clickCount: 1 });
        await cdp(socket, "Input.dispatchMouseEvent", { type: "mouseReleased", x: retryButton.x, y: retryButton.y, button: "left", clickCount: 1 });
        const retryStarted = Date.now();
        let retryPlan = null;
        while (Date.now() - retryStarted < 12_000) {
          const response = await evaluate(socket, "window.skaiAgent.request('tasks.list', {})");
          retryPlan = response?.ok && Array.isArray(response.result) ? response.result.find((entry) => entry.projectId === projectId && entry.title === `Retry: ${task.title}`) : null;
          if (retryPlan) break;
          await delay(200);
        }
        assert.ok(retryPlan, "the standard recovery action created exactly one fresh approval-gated plan from the saved instruction");
        assert.equal(retryPlan.instruction, task.instruction, "the recovery plan preserves the original task request byte-for-byte");
        assert.equal(retryPlan.model, model);
        assert.equal(retryPlan.modelProvider, "Ollama");
        assert.equal(retryPlan.environment, "local");
        assert.equal(retryPlan.requiresApproval, true);
        task = retryPlan;
        const retryCardStarted = Date.now();
        while (Date.now() - retryCardStarted < 5_000) {
          const visible = await evaluateFunction(socket, function (taskTitle) {
            return [...document.querySelectorAll(".coding-task-item")]
              .some((node) => node.innerText.includes(taskTitle));
          }, [task.title]);
          if (visible) break;
          await delay(150);
        }
      }
      let queueAction = null;
      const replayRunId = mode === "start-task" ? crypto.randomUUID() : null;
      const clickTaskAction = async (buttonLabel, acceptableStatuses) => {
        const action = await evaluateFunction(socket, function (taskTitle, buttonLabel) {
          const task = [...document.querySelectorAll(".coding-task-item")]
            .find((node) => node.innerText.includes(taskTitle));
          const button = [...(task?.querySelectorAll("button") ?? [])]
            .find((node) => node.innerText.trim() === buttonLabel);
          if (!button) return { found: false, text: task?.innerText ?? "" };
          const rect = button.getBoundingClientRect();
          return {
            found: true,
            action: buttonLabel,
            x: rect.x + rect.width / 2,
            y: rect.y + rect.height / 2,
            disabled: button.disabled,
            target: document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2)?.outerHTML.slice(0, 500),
          };
        }, [task.title, buttonLabel]);
        assert.equal(action?.found, true, `the saved plan exposes its standard ${buttonLabel} control: ${JSON.stringify(action)}`);
        assert.equal(action.disabled, false, `${buttonLabel} is enabled before the user action`);
        await cdp(socket, "Input.dispatchMouseEvent", { type: "mouseMoved", x: action.x, y: action.y });
        await cdp(socket, "Input.dispatchMouseEvent", { type: "mousePressed", x: action.x, y: action.y, button: "left", clickCount: 1 });
        await cdp(socket, "Input.dispatchMouseEvent", { type: "mouseReleased", x: action.x, y: action.y, button: "left", clickCount: 1 });
        const clickedAt = Date.now();
        let latest = null;
        const transitionLimitMs = buttonLabel === "Start task" ? 120_000 : 8_000;
        const transitionPollMs = buttonLabel === "Start task" ? 2_000 : 150;
        while (Date.now() - clickedAt < transitionLimitMs) {
          const response = await evaluate(socket, "window.skaiAgent.request('tasks.list', {})");
          latest = response?.ok && Array.isArray(response.result) ? response.result.find((entry) => entry.id === task.id) : null;
          if (acceptableStatuses.includes(latest?.status)) break;
          await delay(transitionPollMs);
        }
        if (!acceptableStatuses.includes(latest?.status)) {
          fs.writeFileSync(path.join(evidence, "task-transition-diagnostic.json"), JSON.stringify({ action, latest, acceptableStatuses, bridge: await evaluate(socket, "window.__benchmarkBridgeLog"), visible: await evaluate(socket, "[...document.querySelectorAll('.coding-task-item')].map((node) => node.innerText)"), buttonAfter: await evaluate(socket, "[...document.querySelectorAll('.coding-task-item button')].map((node) => ({ text: node.innerText.trim(), disabled: node.disabled }))"), bodyTail: await evaluate(socket, "document.body.innerText.slice(-2500)") }, null, 2));
          assert.fail(`${buttonLabel} did not reach ${acceptableStatuses.join(" or ")} through the UI: ${JSON.stringify(latest)}; action=${JSON.stringify(action)}`);
        }
        return { ...action, resultingStatus: latest.status };
      };
      if ((mode === "resume-task" && (task.status === "proposed" || task.status === "awaiting_approval")) || (mode === "start-task" && task.status === "queued")) {
        await evaluate(socket, "(() => { if (window.__benchmarkBridgeLog) return; window.__benchmarkBridgeLog = []; const original = window.skaiAgent.request.bind(window.skaiAgent); window.skaiAgent.request = async (method, params) => { const entry = { method, phase: 'request', taskId: method === 'tasks.execute' ? params?.id : undefined }; window.__benchmarkBridgeLog.push(entry); try { const response = await original(method, params); Object.assign(entry, { phase: 'response', ok: response?.ok, error: response?.error, result: method === 'tasks.list' ? (Array.isArray(response?.result) ? response.result.map((item) => ({ id: item.id, status: item.status })) : response?.result) : method === 'tasks.execute' ? response?.result : undefined }); return response; } catch (error) { Object.assign(entry, { phase: 'error', error: String(error) }); throw error; } }; })()");
        if (mode === "start-task") {
          assert.equal(task.status, "queued", "the task must complete separate visible queue and approval steps before starting");
          queueAction = await clickTaskAction("Start task", ["running", "completed", "failed", "blocked", "cancelled", "interrupted"]);
        } else {
          const buttonLabel = task.status === "proposed" ? "Queue plan" : "Approve";
          const expectedNextStatus = task.status === "proposed" ? "awaiting_approval" : "queued";
          queueAction = await clickTaskAction(buttonLabel, [expectedNextStatus]);
        }
      }
      let executionSnapshot = null;
      if (mode === "start-task") {
        assert.equal(task.status, "queued", "the task must be explicitly approved before its single benchmark run");
        assert.equal(queueAction?.action, "Start task", "the model run must be initiated through Coding's visible Start task control");
        let hostExecuteCalls = [];
        const hostResponseStartedAt = Date.now();
        while (Date.now() - hostResponseStartedAt < 5_000) {
          hostExecuteCalls = await evaluate(socket, "(window.__benchmarkBridgeLog ?? []).filter((entry) => entry.method === 'tasks.execute').map((entry) => ({ phase: entry.phase, ok: entry.ok, taskId: entry.taskId }))");
          if (hostExecuteCalls.length > 0 && hostExecuteCalls.every((entry) => entry.phase !== "request")) break;
          await delay(50);
        }
        assert.equal(hostExecuteCalls.length, 1, `the visible Start task action produced exactly one Agent Host execution request: ${JSON.stringify(hostExecuteCalls)}`);
        assert.deepEqual(hostExecuteCalls[0], { phase: "response", ok: true, taskId: task.id }, "the successful Host execution request targets the exact selected task");
        const runStartedAt = Date.now();
        const replayEvents = [];
        let replaySequence = 0;
        const recordReplayEvent = (type, fields = {}) => replayEvents.push({ sequence: ++replaySequence, type, runId: replayRunId, taskId: task.id, projectId, ...fields });
        recordReplayEvent("task.status", { status: "queued" });
        recordReplayEvent("submission", { submissionId: replayRunId, action: "Start task", hostMethod: "tasks.execute", hostResponseOk: true });
        let replayLastStatus = "queued";
        if (queueAction.resultingStatus !== replayLastStatus) {
          recordReplayEvent("task.status", { status: queueAction.resultingStatus });
          replayLastStatus = queueAction.resultingStatus;
        }
        let replayActivityIndex = Array.isArray(task.activity) ? task.activity.length : 0;
        let finalTask = null;
        while (Date.now() - runStartedAt < 20 * 60_000) {
          const response = await evaluate(socket, "window.skaiAgent.request('tasks.list', {})");
          finalTask = response?.ok && Array.isArray(response.result) ? response.result.find((entry) => entry.id === task.id) : null;
          if (!TERMINAL_TASK_STATUSES.has(replayLastStatus)) {
            const activity = Array.isArray(finalTask?.activity) ? finalTask.activity : [];
            while (replayActivityIndex < activity.length) {
              recordReplayEvent("task.progress", { activityIndex: replayActivityIndex });
              replayActivityIndex++;
            }
            if (finalTask?.status && finalTask.status !== replayLastStatus) {
              recordReplayEvent("task.status", { status: finalTask.status });
              replayLastStatus = finalTask.status;
            }
          }
          if (finalTask && ["completed", "failed", "blocked", "cancelled", "interrupted"].includes(finalTask.status)) break;
          if (!finalTask) throw new Error("The approved benchmark task disappeared from the local Host task list.");
          await delay(2_000);
        }
        assert.ok(finalTask && ["completed", "failed", "blocked", "cancelled", "interrupted"].includes(finalTask.status), "the single Qwen run ended within the 20-minute cap");
         const fileResponse = await evaluateFunction(socket, function (projectId) {
           return window.skaiAgent.request("project.files", { id: projectId });
         }, [projectId]);
        assert.equal(fileResponse?.ok, true, `the granted project files remain inspectable after the task: ${JSON.stringify(fileResponse)}`);
        executionSnapshot = { task: { id: finalTask.id, status: finalTask.status, model: finalTask.model, modelProvider: finalTask.modelProvider, projectId: finalTask.projectId, conversationId: finalTask.conversationId, changedFiles: finalTask.changedFiles, resultSummary: finalTask.resultSummary, activity: finalTask.activity }, files: fileResponse.result, elapsedMs: Date.now() - runStartedAt };
        fs.writeFileSync(path.join(evidence, "qwen-task-result.json"), JSON.stringify(executionSnapshot, null, 2));
        const replayTrace = {
          schemaVersion: 1,
          runId: replayRunId,
          projectId,
          task: { id: finalTask.id, projectId: finalTask.projectId, status: finalTask.status, changedFiles: finalTask.changedFiles },
          events: replayEvents,
          projectFiles: fileResponse.result,
          previewChecks: [],
        };
        fs.writeFileSync(path.join(evidence, "qwen-task-replay.json"), JSON.stringify(replayTrace, null, 2));
        const { replayCodingRun } = require("./coding-run-output-replay.cjs");
        const replayScore = replayCodingRun(replayTrace, project);
        fs.writeFileSync(path.join(evidence, "qwen-task-replay-score.json"), JSON.stringify(replayScore, null, 2));
      }
      resumeSnapshot = { task: { id: task.id, title: task.title, status: task.status, requiresApproval: task.requiresApproval, model: task.model, modelProvider: task.modelProvider, environment: task.environment, projectId: task.projectId, conversationId: task.conversationId }, text: taskPageText, buttons: await evaluate(socket, "[...document.querySelectorAll('button')].filter((node) => node.getClientRects().length).map((node) => ({ text: node.innerText.trim(), aria: node.getAttribute('aria-label'), title: node.title }))") };
      resumeSnapshot.queueAction = queueAction;
      resumeSnapshot.execution = executionSnapshot;
    }
    if (mode !== "resume-task" && mode !== "retry-task" && mode !== "start-task" && mode !== "preview-ready" && mode !== "preview-retention-check") {
      const screenshot = await cdp(socket, "Page.captureScreenshot", { format: "png", captureBeyondViewport: false });
      fs.writeFileSync(path.join(evidence, "coding-ready.png"), Buffer.from(screenshot.data, "base64"));
    }
    const result = {
      outcome: "isolated-hidden-renderer-and-host-ready",
      rendererUrl: page.url,
      benchmarkMode: true,
      hostHealth: health.result,
      projects: projects.result,
      exactModel: { model: exactModel.model ?? exactModel.id ?? exactModel.name, provider: exactModel.provider ?? "Ollama" },
      settings: { provider: settings.result.provider, model: settings.result.model, endpoint: settings.result.endpoint, localOnly: settings.result.localOnly },
      capacity,
      deniedOtherProject: forbidden.error ?? forbidden,
      codingEntryOpened: true,
      plannerSnapshot,
      resumeSnapshot,
      visibleUi: await evaluate(socket, "({ text: document.body.innerText.slice(0, 12000), buttons: [...document.querySelectorAll('button')].filter((node) => node.getClientRects().length).map((node) => ({ text: node.innerText.trim(), aria: node.getAttribute('aria-label'), title: node.title })).slice(0, 120), inputs: [...document.querySelectorAll('textarea,input')].filter((node) => node.getClientRects().length).map((node) => ({ placeholder: node.getAttribute('placeholder'), aria: node.getAttribute('aria-label'), role: node.getAttribute('role') })) })"),
      modelInference: resumeSnapshot?.execution
        ? resumeSnapshot.execution.task.status === "completed" ? "one approved local Ollama task run completed" : `one approved local Ollama task run ended ${resumeSnapshot.execution.task.status}`
        : "not started",
      noCloudFallback: true,
      noShellTools: true,
      previewOrigin: await evaluate(socket, "window.skaiAgent.benchmark.previewUrl"),
    };
    fs.writeFileSync(path.join(evidence, "startup-check.json"), JSON.stringify(result, null, 2));
    console.log(JSON.stringify(result, null, 2));
    const shutdown = await evaluate(socket, "(() => { window.skaiAgent.benchmark.shutdown().catch(() => {}); return true; })()");
    shutdownRequested = shutdown === true;
    assert.equal(shutdownRequested, true, "the isolated process accepts its app-owned shutdown request");
  } finally {
    socket?.close();
    const exited = await Promise.race([new Promise((resolve) => child.once("exit", () => resolve(true))), delay(10_000).then(() => false)]);
    if (!exited && child.exitCode === null) {
      child.kill();
      await Promise.race([new Promise((resolve) => child.once("exit", resolve)), delay(5_000)]);
    }
    fs.writeFileSync(path.join(evidence, "process-exit.json"), JSON.stringify({ shutdownRequested, exitCode: child.exitCode, signalCode: child.signalCode, stderr: stderr.slice(-8_000), stdout: stdout.slice(-8_000) }, null, 2));
    if (child.exitCode !== null && child.exitCode !== 0) throw new Error(`Isolated Skai process exited with code ${child.exitCode}; details saved under ${evidence}`);
  }
}

run().catch((error) => { console.error(error); process.exitCode = 1; });
