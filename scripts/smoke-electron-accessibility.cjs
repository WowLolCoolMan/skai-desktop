const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { resolveDisplayBackend } = require("../apps/desktop/electron/linux-windowing.cjs");

const defaultName = process.platform === "win32" ? "Skai Desktop.exe" : "Skai Desktop";
const defaultRoot = path.join(__dirname, "..", "dist", "electron", `${process.platform === "win32" ? "win" : "linux"}-x64`);
const executable = path.resolve(process.argv[2] || path.join(defaultRoot, defaultName));
const axePath = path.join(__dirname, "..", "apps", "desktop", "node_modules", "axe-core", "axe.min.js");
const defaultRoutes = ["chat", "settings", "marketplace", "plugins", "projects", "coding", "models", "compare", "images", "video", "terminal", "memory", "usage", "pet-workshop", "voice-workbench", "workbench"];
const requestedRoutes = process.env.ACCESSIBILITY_ROUTES?.split(",").map((route) => route.trim()).filter(Boolean);
const routes = requestedRoutes?.length ? requestedRoutes : defaultRoutes;
const unknownRoutes = routes.filter((route) => !defaultRoutes.includes(route));
if (unknownRoutes.length) throw new Error(`Unknown accessibility route(s): ${unknownRoutes.join(", ")}`);
const port = 0;
const temp = fs.mkdtempSync(path.join(os.tmpdir(), "skai-accessibility-smoke-"));
const userData = path.join(temp, "electron-profile");
const appData = path.join(temp, "appdata");
const env = { ...process.env, SKAI_ELECTRON_SMOKE: "true", SKAI_SKIP_LEGACY_DATA_MIGRATION: "true", APPDATA: appData, LOCALAPPDATA: path.join(temp, "localappdata"), XDG_CONFIG_HOME: path.join(temp, "config"), XDG_DATA_HOME: path.join(temp, "data"), XDG_CACHE_HOME: path.join(temp, "cache") };
const display = resolveDisplayBackend({ argv: [] });
const displayArgs = display.switchValue ? [`--ozone-platform=${display.switchValue}`] : [];
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

if (!fs.existsSync(executable)) throw new Error(`Packaged Electron executable not found: ${executable}`);
if (!fs.existsSync(axePath)) throw new Error(`axe-core is missing: ${axePath}`);

let child;
let output = "";
let socket;
let sequence = 1;
let currentPhase = "launch";
const pending = new Map();

async function fetchJson(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`HTTP ${response.status} from ${url}`);
  return response.json();
}

async function command(method, params = {}) {
  const id = sequence++;
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => { pending.delete(id); reject(new Error(`Accessibility CDP command timed out during ${currentPhase}: ${method}`)); }, 120_000);
    pending.set(id, { resolve, reject, timer });
    socket.send(JSON.stringify({ id, method, params }));
  });
}

async function evaluate(expression) {
  const result = await command("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
  if (result.exceptionDetails) throw new Error(`Accessibility evaluation failed: ${result.exceptionDetails.text}`);
  return result.result?.value;
}

function parseEvaluatedJson(value) {
  return typeof value === "string" ? JSON.parse(value) : value;
}

async function callFunction(functionDeclaration, args = []) {
  // Keep inspected values in CDP's structured arguments; never splice them into JavaScript source.
  const windowResult = await command("Runtime.evaluate", { expression: "window", returnByValue: false });
  const objectId = windowResult.result?.objectId;
  if (!objectId) throw new Error("DevTools did not return a page object for the accessibility probe.");
  try {
    const result = await command("Runtime.callFunctionOn", {
      objectId,
      functionDeclaration: functionDeclaration.toString(),
      arguments: args.map((value) => ({ value })),
      returnByValue: true,
      awaitPromise: true,
    });
    if (result.exceptionDetails) throw new Error(`Accessibility function call failed: ${result.exceptionDetails.text}`);
    return result.result?.value;
  } finally {
    await command("Runtime.releaseObject", { objectId }).catch(() => {});
  }
}

async function main() {
  console.log(`Accessibility smoke: launching ${executable}`);
  child = spawn(executable, [`--remote-debugging-port=${port}`, "--disable-gpu", ...displayArgs, `--user-data-dir=${userData}`, `--skai-isolated-smoke-app-data=${appData}`], { cwd: path.dirname(executable), env, windowsHide: true, stdio: ["ignore", "pipe", "pipe"] });
  child.stdout.on("data", (chunk) => { output += chunk.toString(); });
  child.stderr.on("data", (chunk) => { output += chunk.toString(); });
  let target;
  let debugPort;
  const deadline = Date.now() + 30_000;
  while (Date.now() < deadline) {
    const endpoint = output.match(/DevTools listening on ws:\/\/127\.0\.0\.1:(\d+)\//);
    if (endpoint) debugPort = Number(endpoint[1]);
    if (debugPort) {
      try {
        const pages = (await fetchJson(`http://127.0.0.1:${debugPort}/json/list`)).filter((item) => item.type === "page");
        target = pages.find((item) => item.title?.includes("Skai Desktop") && !item.url?.includes("?pet=1"));
        if (target) break;
      } catch { /* The Electron main window is still starting. */ }
    }
    if (child.exitCode !== null) throw new Error(`Packaged Electron exited before the accessibility connection was ready. ${output.slice(-2000)}`);
    await sleep(200);
  }
  if (!target) throw new Error(`Packaged Electron did not expose its main page for accessibility inspection. ${output.slice(-2000)}`);

  socket = new WebSocket(target.webSocketDebuggerUrl);
  socket.addEventListener("message", (event) => {
    const message = JSON.parse(typeof event.data === "string" ? event.data : String(event.data));
    const waiter = pending.get(message.id);
    if (!waiter) return;
    pending.delete(message.id); clearTimeout(waiter.timer);
    if (message.error) waiter.reject(new Error(`${message.error.message} (${message.error.code})`));
    else waiter.resolve(message.result ?? {});
  });
  await new Promise((resolve, reject) => {
    socket.addEventListener("open", resolve, { once: true });
    socket.addEventListener("error", reject, { once: true });
  });
  currentPhase = "enabling Chrome DevTools Runtime";
  console.log(`Accessibility smoke: ${currentPhase}`);
  await command("Runtime.enable");
  const axeSource = fs.readFileSync(axePath, "utf8");
  currentPhase = "loading axe-core into the renderer";
  console.log(`Accessibility smoke: ${currentPhase}`);
  console.log(`Injecting Axe into packaged renderer (${routes.length} route${routes.length === 1 ? "" : "s"})...`);
  await evaluate(`${axeSource}\n; typeof axe === 'object' ? 'axe-ready' : 'axe-missing'`);

  const results = [];
  for (const route of routes) {
    currentPhase = `running WCAG checks on #/${route}`;
    console.log(`Accessibility smoke: ${currentPhase}`);
    const routeResult = await callFunction(async function (route) { location.hash = `#/${route}`; window.dispatchEvent(new PopStateEvent("popstate")); await new Promise((resolve) => setTimeout(resolve, 350)); const result = await axe.run(document, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"] } }); const css = getComputedStyle(document.documentElement); const button = document.querySelector(".new-chat-button"); const buttonCss = button ? getComputedStyle(button) : null; const toolbar = document.querySelector(".app-toolbar"); const routeLabel = toolbar?.querySelector(".toolbar-route-context-copy strong"); const status = toolbar?.querySelector(".status-badge"); const newChatLabel = button?.querySelector(":scope > span"); return JSON.stringify({ route: location.hash, theme: { scheme: document.documentElement.dataset.scheme, id: document.documentElement.dataset.themeId, accent: css.getPropertyValue("--skai-color-accent").trim(), onAccent: css.getPropertyValue("--skai-color-on-accent").trim(), text: css.getPropertyValue("--skai-color-text").trim(), raised: css.getPropertyValue("--skai-color-surface-raised").trim(), buttonBg: buttonCss?.backgroundColor, buttonText: buttonCss?.color, buttonVars: button ? [getComputedStyle(button).getPropertyValue("--skai-color-accent").trim(), getComputedStyle(button).getPropertyValue("--skai-color-on-accent").trim()] : [], forcedColors: matchMedia("(forced-colors: active)").matches, colorScheme: css.colorScheme, nativeTitlebarSyncing: document.documentElement.dataset.nativeTitlebarSyncing ?? null, routeLabelColor: routeLabel ? getComputedStyle(routeLabel).color : null, toolbarColor: toolbar ? getComputedStyle(toolbar).color : null, toolbarBackground: toolbar ? getComputedStyle(toolbar).backgroundColor : null, statusColor: status ? getComputedStyle(status).color : null, statusBackground: status ? getComputedStyle(status).backgroundColor : null, newChatLabelColor: newChatLabel ? getComputedStyle(newChatLabel).color : null }, violations: result.violations.map((item) => ({ id: item.id, impact: item.impact, help: item.help, nodes: item.nodes.slice(0, 8).map((node) => ({ target: node.target, summary: node.failureSummary?.slice(0, 500) })) })), incomplete: result.incomplete.map((item) => ({ id: item.id, impact: item.impact, help: item.help, nodes: item.nodes.slice(0, 5).map((node) => { const element = document.querySelector(node.target[0]); const backgrounds = []; for (let current = element; current; current = current.parentElement) { const style = getComputedStyle(current); if (style.backgroundImage !== "none" || style.backgroundColor !== "rgba(0, 0, 0, 0)") backgrounds.push({ element: String(current.className || current.tagName).slice(0, 70), color: style.backgroundColor, image: style.backgroundImage }); } return { target: node.target, summary: node.failureSummary?.slice(0, 300), backgrounds: backgrounds.slice(0, 6) }; }) })) }); }, [route]);
    results.push(JSON.parse(routeResult));
    console.log(`Finished #/${route}: ${results.at(-1).violations.length} violations, ${results.at(-1).incomplete.length} incomplete checks.`);
  }
  currentPhase = "checking repeated Settings-to-Workbench theme transitions";
  const themeTransitions = JSON.parse(await callFunction(async function () {
    const waitFrame = () => new Promise((resolve) => requestAnimationFrame(resolve));
    const waitFor = async (get, description) => {
      const deadline = performance.now() + 3000;
      while (performance.now() < deadline) {
        const value = get();
        if (value) return value;
        await waitFrame();
      }
      throw new Error(description);
    };
    const skaiMenuTrigger = () => [...document.querySelectorAll(".app-menu-trigger")].find((button) => button.textContent.trim() === "Skai");
    const openSettings = async () => {
      const trigger = skaiMenuTrigger();
      if (!trigger) throw new Error("The Skai menu was not available in the opening workspace.");
      trigger.focus({ preventScroll: true });
      if (document.activeElement !== trigger) throw new Error("The Skai menu could not take keyboard focus.");
      trigger.click();
      await waitFrame();
      const settingsItem = [...document.querySelectorAll('[role="menuitem"]')].find((item) => item.textContent.includes("Settings"));
      if (!settingsItem) throw new Error("The Settings menu item was not available.");
      settingsItem.click();
      const appearance = await waitFor(() => [...document.querySelectorAll(".settings-overlay .settings-nav button")].find((button) => button.textContent.trim() === "Appearance"), "The Appearance section did not load in Settings.");
      const sectionsToggle = document.querySelector(".settings-overlay .settings-workspace-toggle");
      if (sectionsToggle?.getClientRects().length && sectionsToggle.getAttribute("aria-expanded") === "false") sectionsToggle.click();
      appearance.click();
      await waitFor(themeSelect, "The Color theme control was not available in Settings.");
      return trigger;
    };
    const themeSelect = () => [...document.querySelectorAll(".settings-field select")].find((select) => select.closest("label")?.textContent.includes("Color theme"));
    const setTheme = async (theme) => {
      const select = themeSelect();
      if (!select) throw new Error("The Color theme control was not available in Settings.");
      select.value = theme;
      select.dispatchEvent(new Event("change", { bubbles: true }));
      await waitFrame();
      if (document.documentElement.dataset.scheme !== theme) throw new Error(`The ${theme} theme did not apply before returning to Workbench.`);
    };
    const contrast = (foreground, background) => {
      const parse = (value) => {
        const rgb = value.match(/rgba?\(([^)]+)\)/i);
        if (rgb) return rgb[1].split(/[\s,\/]+/).filter(Boolean).slice(0, 3).map(Number);
        const srgb = value.match(/color\(srgb\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)/i);
        return srgb ? srgb.slice(1, 4).map((channel) => Number(channel) * 255) : null;
      };
      const linear = (channel) => { const value = channel / 255; return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4; };
      const luminance = (value) => { const rgb = parse(value); if (!rgb) return null; return 0.2126 * linear(rgb[0]) + 0.7152 * linear(rgb[1]) + 0.0722 * linear(rgb[2]); };
      const foregroundLuminance = luminance(foreground);
      const backgroundLuminance = luminance(background);
      if (foregroundLuminance === null || backgroundLuminance === null) return null;
      return (Math.max(foregroundLuminance, backgroundLuminance) + 0.05) / (Math.min(foregroundLuminance, backgroundLuminance) + 0.05);
    };
    const normalizeColor = (value) => {
      const hex = value.trim().match(/^#([0-9a-f]{6})$/i);
      if (!hex) return value.toLowerCase().replace(/\s+/g, "");
      const color = hex[1];
      return `rgb(${parseInt(color.slice(0, 2), 16)},${parseInt(color.slice(2, 4), 16)},${parseInt(color.slice(4, 6), 16)})`;
    };
    // A custom route list can end in Settings itself. Establish a real opening
    // workspace for that case rather than testing dismissal of a direct link.
    const shellRoute = () => document.querySelector(".app-shell")?.dataset.route;
    if (shellRoute() === "settings") {
      location.hash = "#/workbench";
      window.dispatchEvent(new PopStateEvent("popstate"));
      await waitFrame();
      await waitFrame();
    }
    const samples = [];
    for (let iteration = 0; iteration < 8; iteration += 1) {
      const openingUrl = location.href;
      const openingLocation = location.hash || location.pathname;
      const openingRoute = shellRoute();
      if (!openingRoute || openingRoute === "settings") throw new Error("There is no opening workspace to restore after Settings.");
      const opener = await openSettings();
      const nextTheme = document.documentElement.dataset.scheme === "light" ? "dark" : "light";
      await setTheme(nextTheme);
      const close = document.querySelector(".settings-overlay-header button[aria-label='Close settings']");
      if (!close) throw new Error("Settings close control was not found.");
      close.click();
      for (let frame = 0; frame < 12; frame += 1) {
        await waitFrame();
        const trigger = skaiMenuTrigger();
        const foreground = trigger && getComputedStyle(trigger).color;
        const toolbar = trigger?.closest(".app-toolbar");
        const background = toolbar && getComputedStyle(toolbar).backgroundColor;
        const ratio = foreground && background ? contrast(foreground, background) : null;
        const rootStyle = getComputedStyle(document.documentElement);
        const syncing = document.documentElement.dataset.nativeTitlebarSyncing === "true";
        const nativeBackground = rootStyle.getPropertyValue("--skai-native-titlebar-background").trim();
        const nativeForeground = rootStyle.getPropertyValue("--skai-native-titlebar-foreground").trim();
        const backgroundSynchronized = Boolean(background && nativeBackground && normalizeColor(background) === normalizeColor(nativeBackground));
        const foregroundSynchronized = Boolean(foreground && nativeForeground && normalizeColor(foreground) === normalizeColor(nativeForeground));
        const synchronized = !syncing || Boolean(toolbar && trigger && backgroundSynchronized && foregroundSynchronized);
        samples.push({ iteration, frame, theme: document.documentElement.dataset.scheme, foreground, background, nativeForeground, nativeBackground, backgroundSynchronized, foregroundSynchronized, ratio, syncing, synchronized, gradientToolbar: document.documentElement.hasAttribute("data-skai-gradient-toolbar"), transition: trigger ? getComputedStyle(trigger).transitionProperty : null });
      }
      // Workbench is a legacy Chat alias. Closing the in-app Settings modal
      // must restore the exact history entry, not a canonical or whitelisted route.
      if (document.querySelector(".settings-overlay") || location.href !== openingUrl || shellRoute() !== openingRoute) {
        throw new Error(`Closing Settings did not restore the workspace: expected ${openingLocation} (${openingRoute}), received ${location.hash || location.pathname} (${shellRoute()}).`);
      }
      if (document.activeElement !== opener) throw new Error("Closing Settings did not restore focus to the Skai menu.");
    }
    const requiresNativeSync = window.skaiAgent?.window?.platform === "win32";
    const invalid = samples.filter((sample) => sample.ratio === null || sample.ratio < 4.5 || !sample.synchronized || sample.transition?.split(",").map((value) => value.trim()).includes("color"));
    const ratios = samples.map((sample) => sample.ratio).filter((ratio) => ratio !== null);
    const themesCovered = [...new Set(samples.map((sample) => sample.theme))];
    const synchronizedTransitionSamples = samples.filter((sample) => sample.syncing).length;
    return JSON.stringify({ repetitions: 8, sampleCount: samples.length, synchronizedTransitionSamples, invalidCount: invalid.length + (requiresNativeSync && synchronizedTransitionSamples === 0 ? 1 : 0), minimumContrast: ratios.length ? Math.min(...ratios) : null, themesCovered, invalid: invalid.slice(0, 8), examples: [samples[0], samples[11], samples[12], samples.at(-1)] });
  }, []));
  console.log(`Settings-to-Workbench theme transitions: ${themeTransitions.repetitions} repetitions, ${themeTransitions.sampleCount} frame samples, ${themeTransitions.synchronizedTransitionSamples} coordinated native-toolbar samples, minimum ${themeTransitions.minimumContrast?.toFixed(2)}:1, themes ${themeTransitions.themesCovered.join("/")}, ${themeTransitions.invalidCount} contrast/transition failures.`);
  if (themeTransitions.invalidCount || themeTransitions.themesCovered.length !== 2) throw new Error(`Theme transition contrast fell below 4.5:1, animates foreground text, or did not exercise both themes: ${JSON.stringify(themeTransitions.invalid)}`);
  currentPhase = "checking keyboard landmarks";
  console.log(`Accessibility smoke: ${currentPhase}`);
  const navigationResult = JSON.parse(await evaluate(`(() => { const skip = document.querySelector('.skip-link'); const main = document.querySelector('#main-content'); const controls = [...document.querySelectorAll('button,a,input,select,textarea,[tabindex]')].filter((el) => !el.disabled && el.tabIndex >= 0); skip?.focus(); const skipFocusWorks = document.activeElement === skip; const fixture = document.createElement('div'); fixture.tabIndex = 0; fixture.style.cssText = 'position:fixed;z-index:99999;left:4px;top:4px;width:180px;height:48px;overflow:hidden;border-radius:12px;background:var(--skai-color-surface-raised)'; const clippedButton = document.createElement('button'); clippedButton.type = 'button'; clippedButton.textContent = 'Focus ring fixture'; clippedButton.style.cssText = 'display:block;box-sizing:border-box;width:180px;height:48px;margin:0;padding:0;border-radius:12px'; fixture.append(clippedButton); document.body.append(fixture); fixture.focus(); window.__skaiFocusFixture = fixture; window.__skaiFocusButton = clippedButton; return JSON.stringify({ skipLink: Boolean(skip && skip.getAttribute('href') === '#main-content'), skipFocusWorks, mainLandmark: Boolean(main?.closest('main')), focusableCount: controls.length }); })()`));
  await command("Input.dispatchKeyEvent", { type: "keyDown", key: "Tab", code: "Tab", windowsVirtualKeyCode: 9, nativeVirtualKeyCode: 9 });
  await command("Input.dispatchKeyEvent", { type: "keyUp", key: "Tab", code: "Tab", windowsVirtualKeyCode: 9, nativeVirtualKeyCode: 9 });
  const focusResult = JSON.parse(await evaluate(`(() => { const fixture = window.__skaiFocusFixture; const clippedButton = window.__skaiFocusButton; const focusStyle = getComputedStyle(clippedButton); const focusOutline = focusStyle.outline; const insetFocusRing = focusStyle.boxShadow; const clippedFocusRingWorks = document.activeElement === clippedButton && focusStyle.outlineStyle !== 'none' && insetFocusRing.includes('inset') && fixture.scrollWidth === fixture.clientWidth && fixture.scrollHeight === fixture.clientHeight; fixture.remove(); delete window.__skaiFocusFixture; delete window.__skaiFocusButton; return JSON.stringify({ clippedFocusRingWorks, focusOutline, insetFocusRing }); })()`));
  const keyboard = { ...navigationResult, ...focusResult };
  console.log("Checking skip link, main landmark, and keyboard focus...");
  currentPhase = "checking reduced-motion preference propagation";
  console.log(`Accessibility smoke: ${currentPhase}`);
  await command("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
  const motion = JSON.parse(await evaluate(`(() => { const main = document.querySelector('.app-main'); const duration = main ? getComputedStyle(main).transitionDuration : ''; return JSON.stringify({ preference: matchMedia('(prefers-reduced-motion: reduce)').matches, explicitFullMotion: document.documentElement.dataset.motion === 'full', duration }); })()`));
  await command("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "no-preference" }] });
  currentPhase = "checking actions at 200% text scale";
  console.log(`Accessibility smoke: ${currentPhase}`);
  const largeTextSetup = JSON.parse(await callFunction(async function () { location.hash = "#/settings"; window.dispatchEvent(new PopStateEvent("popstate")); await new Promise((resolve) => setTimeout(resolve, 350)); const appearance = [...document.querySelectorAll(".settings-nav button")].find((button) => button.textContent.trim() === "Appearance"); appearance?.click(); await new Promise((resolve) => setTimeout(resolve, 100)); const slider = document.querySelector('.appearance-options input[aria-label="Text size"]'); if (!slider) return JSON.stringify({ supported: false }); slider.focus(); return JSON.stringify({ supported: true, min: slider.min, max: slider.max, before: slider.value }); }, []));
  if (largeTextSetup.supported) {
    await command("Input.dispatchKeyEvent", { type: "keyDown", key: "End", code: "End", windowsVirtualKeyCode: 35, nativeVirtualKeyCode: 35 });
    await command("Input.dispatchKeyEvent", { type: "keyUp", key: "End", code: "End", windowsVirtualKeyCode: 35, nativeVirtualKeyCode: 35 });
  }
  const largeTextPreference = JSON.parse(await callFunction(async function (textSizeSetup) {
    const slider = document.querySelector(".appearance-options input[aria-label=\"Text size\"]");
    return JSON.stringify({
      ...textSizeSetup,
      value: slider?.value,
      output: slider?.parentElement?.querySelector("output")?.textContent,
      rootScale: document.documentElement.dataset.textScale,
      computedScale: getComputedStyle(document.documentElement).getPropertyValue("--skai-text-scale").trim(),
    });
  }, [largeTextSetup]));
  const settingsModalSetupValue = await evaluate(`(() => { const panel = document.querySelector('.settings-overlay-panel'); if (!panel) return JSON.stringify({ available: false }); const focusable = [...panel.querySelectorAll('button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])')].filter((element) => element.offsetParent !== null); if (focusable.length < 2) return JSON.stringify({ available: false, focusableCount: focusable.length }); focusable.at(-1).focus(); return JSON.stringify({ available: true, focusableCount: focusable.length }); })()`);
  const settingsModalSetup = typeof settingsModalSetupValue === "string" ? JSON.parse(settingsModalSetupValue) : settingsModalSetupValue;
  let settingsModal = { ...settingsModalSetup, forwardWrap: false, reverseWrap: false, escapeCloses: false };
  if (settingsModalSetup.available) {
    await command("Input.dispatchKeyEvent", { type: "keyDown", key: "Tab", code: "Tab", windowsVirtualKeyCode: 9, nativeVirtualKeyCode: 9 });
    await command("Input.dispatchKeyEvent", { type: "keyUp", key: "Tab", code: "Tab", windowsVirtualKeyCode: 9, nativeVirtualKeyCode: 9 });
    const forwardWrap = parseEvaluatedJson(await evaluate(`(() => { const panel = document.querySelector('.settings-overlay-panel'); const focusable = [...(panel?.querySelectorAll('button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])') ?? [])].filter((element) => element.offsetParent !== null); return JSON.stringify(Boolean(focusable.length && document.activeElement === focusable[0])); })()`));
    await evaluate(`(() => { const panel = document.querySelector('.settings-overlay-panel'); const focusable = [...(panel?.querySelectorAll('button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])') ?? [])].filter((element) => element.offsetParent !== null); focusable[0]?.focus(); })()`);
    await command("Input.dispatchKeyEvent", { type: "keyDown", key: "Tab", code: "Tab", modifiers: 8, windowsVirtualKeyCode: 9, nativeVirtualKeyCode: 9 });
    await command("Input.dispatchKeyEvent", { type: "keyUp", key: "Tab", code: "Tab", modifiers: 8, windowsVirtualKeyCode: 9, nativeVirtualKeyCode: 9 });
    const reverseWrap = parseEvaluatedJson(await evaluate(`(() => { const panel = document.querySelector('.settings-overlay-panel'); const focusable = [...(panel?.querySelectorAll('button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])') ?? [])].filter((element) => element.offsetParent !== null); return JSON.stringify(Boolean(focusable.length && document.activeElement === focusable.at(-1))); })()`));
    // Send Escape through the focused dialog, as a keyboard user would.
    const focusInsideSettings = await evaluate(`Boolean(document.querySelector('.settings-overlay-panel')?.contains(document.activeElement))`);
    if (focusInsideSettings !== true) throw new Error("Settings lost keyboard focus before Escape.");
    await command("Input.dispatchKeyEvent", { type: "keyDown", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27, nativeVirtualKeyCode: 27 });
    await command("Input.dispatchKeyEvent", { type: "keyUp", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27, nativeVirtualKeyCode: 27 });
    await new Promise((resolve) => setTimeout(resolve, 120));
    const escapeClosesValue = await evaluate(`!document.querySelector('.settings-overlay-panel')`);
    const escapeCloses = escapeClosesValue === true || escapeClosesValue === "true";
    settingsModal = { ...settingsModalSetup, forwardWrap, reverseWrap, escapeCloses };
  }
  const largeTextActions = JSON.parse(await evaluate(`(() => { const root = document.documentElement; const previousScale = root.dataset.textScale; const previousTextSize = root.style.getPropertyValue('--skai-text-scale'); root.dataset.textScale = 'large'; root.style.setProperty('--skai-text-scale', '2'); const fixture = document.createElement('div'); fixture.style.cssText = 'position:fixed;left:-10000px;top:0'; fixture.innerHTML = '<div class="sidebar-history-row"><button class="sidebar-history-menu-trigger" aria-label="History actions"></button></div><div class="sidebar-project-tree-row"><button class="sidebar-project-menu-trigger" aria-label="Project actions"></button><button class="sidebar-project-new-thread" aria-label="New project thread"></button></div><div class="workspace-tab"><button class="workspace-tab-select">Project</button><button class="workspace-tab-close" aria-label="Close tab"></button></div>'; document.body.append(fixture); const actions = [...fixture.querySelectorAll('.sidebar-history-menu-trigger,.sidebar-project-menu-trigger,.sidebar-project-new-thread,.workspace-tab-close')].map((button) => { const style = getComputedStyle(button); const bounds = button.getBoundingClientRect(); return { className: button.className, opacity: Number(style.opacity), pointerEvents: style.pointerEvents, width: bounds.width, height: bounds.height }; }); const largeTextActionsAvailable = actions.length === 4 && actions.every((action) => action.opacity >= 0.99 && action.pointerEvents === 'auto' && action.width >= 32 && action.height >= 32); fixture.remove(); if (previousScale === undefined) delete root.dataset.textScale; else root.dataset.textScale = previousScale; if (previousTextSize) root.style.setProperty('--skai-text-scale', previousTextSize); else root.style.removeProperty('--skai-text-scale'); return JSON.stringify({ largeTextActionsAvailable, actions }); })()`));
  currentPhase = "checking platform shortcut labels and menu alignment";
  console.log(`Accessibility smoke: ${currentPhase}`);
  const menuShortcuts = JSON.parse(await evaluate(`(async () => { location.hash = '#/chat'; window.dispatchEvent(new PopStateEvent('popstate')); await new Promise((resolve) => setTimeout(resolve, 350)); const ordinaryChatTabsAbsent = !document.querySelector('.workspace-tab-strip'); const hostPlatform = navigator.platform; const trigger = (label) => [...document.querySelectorAll('.app-menu-trigger')].find((button) => button.textContent.trim() === label); const pause = () => new Promise((resolve) => setTimeout(resolve, 40)); const readMenu = async (label) => { const menuTrigger = trigger(label); if (menuTrigger?.getAttribute('aria-expanded') === 'true') { menuTrigger.click(); await pause(); } menuTrigger?.click(); await pause(); const menu = menuTrigger?.closest('.app-menu')?.querySelector('.app-menu-popover'); if (!menu) return null; const hints = [...menu.querySelectorAll('.app-menu-item kbd')]; const edges = hints.map((hint) => hint.getBoundingClientRect().right); return { labels: hints.map((hint) => hint.textContent), shortcuts: [...menu.querySelectorAll('.app-menu-item[aria-keyshortcuts]')].map((item) => item.getAttribute('aria-keyshortcuts')), grid: [...menu.querySelectorAll('.app-menu-item')].every((item) => getComputedStyle(item).display === 'grid'), aligned: edges.length > 1 && Math.max(...edges) - Math.min(...edges) < 1.5 }; }; const triggerLabels = [...document.querySelectorAll('.app-menu-trigger')].map((button) => button.textContent.trim()); const hostSkai = await readMenu('Skai'); const hostSkaiExpected = hostPlatform.toLowerCase().includes('mac') ? '⌘+K' : 'Ctrl+K'; trigger('Skai')?.click(); await pause(); Object.defineProperty(navigator, 'platform', { configurable: true, value: 'MacIntel' }); const macSkai = await readMenu('Skai'); trigger('Skai')?.click(); await pause(); const macEdit = await readMenu('Edit'); trigger('Edit')?.click(); await pause(); location.hash = '#/coding'; window.dispatchEvent(new PopStateEvent('popstate')); await pause(); const tab = document.querySelector('.workspace-tab-strip .workspace-tab'); tab?.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 40, clientY: 40 })); await pause(); const tabMenu = document.querySelector('.workspace-tab-context-menu'); const tabHints = [...(tabMenu?.querySelectorAll('kbd') ?? [])]; const tabEdges = tabHints.map((hint) => hint.getBoundingClientRect().right); const tabActions = [...(tabMenu?.querySelectorAll('[role="menuitem"]') ?? [])]; const tabShortcuts = { labels: tabHints.map((hint) => hint.textContent), accessible: tabActions.map((item) => item.getAttribute('aria-keyshortcuts')).filter(Boolean), aligned: tabEdges.length > 1 && Math.max(...tabEdges) - Math.min(...tabEdges) < 1.5 }; Object.defineProperty(navigator, 'platform', { configurable: true, value: hostPlatform }); return JSON.stringify({ hostPlatform, triggerLabels, hostSkai, hostPlatformLabelWorks: hostSkai?.labels.includes(hostSkaiExpected), macSkai, macEdit, macModifierLabelsWork: macSkai?.labels.includes('⌘+K') && macEdit?.labels.includes('⌘+Z'), macAccessibleLabelsWork: macEdit?.shortcuts.includes('Meta+Z'), rightAligned: Boolean(macEdit?.grid && macEdit?.aligned), tabMenu: tabShortcuts, ordinaryChatTabsAbsent, tabPlatformLabelsWork: tabShortcuts.labels.includes('⌘+W') && tabShortcuts.labels.includes('⌘+T'), tabAccessibleLabelsWork: tabShortcuts.accessible.includes('Meta+W') && tabShortcuts.accessible.includes('Meta+T') }); })()`));
  let popups = { skipped: true };
  if (process.env.ACCESSIBILITY_SKIP_INTERACTION_CHECKS !== "1") {
    const inspectPopup = async (selector, expectedRole) => {
      currentPhase = `checking ${selector} accessibility relationship`;
      console.log(`Accessibility smoke: ${currentPhase}`);
      const result = await callFunction(async function (popupSelector, role) { location.hash = "#/chat"; window.dispatchEvent(new PopStateEvent("popstate")); await new Promise((resolve) => setTimeout(resolve, 300)); const trigger = document.querySelector(popupSelector); if (!trigger) return JSON.stringify({ selector: popupSelector, exists: false, controlsValid: false }); trigger.click(); await new Promise((resolve) => setTimeout(resolve, 50)); const id = trigger.getAttribute("aria-controls"); const controlled = id ? document.getElementById(id) : null; const inspection = { selector: popupSelector, exists: true, expanded: trigger.getAttribute("aria-expanded") === "true", popupType: trigger.getAttribute("aria-haspopup"), controlsValid: Boolean(controlled && controlled.getAttribute("role") === role) }; trigger.click(); return JSON.stringify(inspection); }, [selector, expectedRole]);
      return JSON.parse(result);
    };
    popups = {
      modelPicker: await inspectPopup(".model-picker-trigger", "dialog"),
      overflowMenu: await inspectPopup(".overflow-menu-trigger", "menu"),
    };
  }
  const violations = results.flatMap((result) => result.violations.map((violation) => ({ route: result.route, theme: result.theme, ...violation })));
  const incompleteByNode = new Map();
  for (const result of results) for (const check of result.incomplete) for (const node of check.nodes) {
    const key = JSON.stringify([check.id, node.target, node.summary]);
    const existing = incompleteByNode.get(key);
    if (existing) existing.routes.push(result.route);
    else incompleteByNode.set(key, { id: check.id, impact: check.impact, help: check.help, routes: [result.route], target: node.target, summary: node.summary, backgrounds: node.backgrounds ?? [] });
  }
  const incomplete = [...incompleteByNode.values()].map((item) => {
    const targetText = item.target.join(" ");
    const decorativeContrast = item.id === "color-contrast"
      && (/aria-hidden/i.test(targetText) || /marketplace-reference-check|pet-workshop-(optional-callout|action-icon)/i.test(targetText)
        || /only non-text characters/i.test(item.summary ?? ""));
    return { ...item, classification: decorativeContrast ? "decorative-heuristic" : "actionable-review" };
  });
  const decorativeIncomplete = incomplete.filter((item) => item.classification === "decorative-heuristic");
  const actionableIncomplete = incomplete.filter((item) => item.classification === "actionable-review");
  const critical = violations.filter((item) => item.impact === "critical");
  const serious = violations.filter((item) => item.impact === "serious");
  console.log(JSON.stringify({ routesInspected: results.length, wcagViolations: violations.length, serious: serious.length, critical: critical.length, keyboard, motion, largeTextPreference, settingsModal, largeTextActions, menuShortcuts, popups, violations, incompleteChecks: results.reduce((sum, result) => sum + result.incomplete.length, 0), uniqueIncompletePatterns: incomplete.length, incompleteSummary: { decorativeHeuristics: decorativeIncomplete.length, actionableReview: actionableIncomplete.length }, incomplete }, null, 2));
  if (keyboard.skipLink !== true || keyboard.skipFocusWorks !== true || keyboard.mainLandmark !== true || keyboard.focusableCount < 1 || keyboard.clippedFocusRingWorks !== true) throw new Error(`Keyboard navigation landmarks or clipped focus ring failed: ${JSON.stringify(keyboard)}`);
  if (!motion.preference || !motion.explicitFullMotion && !motion.duration.split(",").some((duration) => Number.parseFloat(duration) <= 0.01)) throw new Error(`Reduced-motion preference was not applied: ${JSON.stringify(motion)}`);
  if (!largeTextActions.largeTextActionsAvailable) throw new Error(`Hover-only actions became hidden or too small at 200% text scale: ${JSON.stringify(largeTextActions)}`);
  if (settingsModal.available && (!settingsModal.forwardWrap || !settingsModal.reverseWrap || !settingsModal.escapeCloses)) throw new Error(`Settings modal focus boundary failed: ${JSON.stringify(settingsModal)}`);
  if (!largeTextPreference.supported || largeTextPreference.min !== "80" || largeTextPreference.max !== "200" || largeTextPreference.value !== "200" || largeTextPreference.output !== "200%" || largeTextPreference.rootScale !== "large" || Number(largeTextPreference.computedScale) < 2) throw new Error(`The appearance setting did not apply 200% text scale: ${JSON.stringify(largeTextPreference)}`);
  if (!menuShortcuts.hostPlatformLabelWorks || !menuShortcuts.macModifierLabelsWork || !menuShortcuts.macAccessibleLabelsWork || !menuShortcuts.rightAligned || !menuShortcuts.tabPlatformLabelsWork || !menuShortcuts.tabAccessibleLabelsWork || !menuShortcuts.ordinaryChatTabsAbsent || !menuShortcuts.tabMenu.aligned) throw new Error(`Platform shortcut labels or menu alignment failed: ${JSON.stringify(menuShortcuts)}`);
  if (!popups.skipped && (!popups.modelPicker.controlsValid || popups.modelPicker.popupType !== "dialog" || !popups.overflowMenu.controlsValid || popups.overflowMenu.popupType !== "menu")) throw new Error(`Expanded popover accessibility relationships failed: ${JSON.stringify(popups)}`);
  if (violations.length) throw new Error(`axe-core found ${violations.length} WCAG A/AA violation(s) across the packaged routes.`);
}

async function cleanup() {
  if (socket?.readyState === WebSocket.OPEN) socket.close();
  if (child && child.exitCode === null && child.signalCode === null) {
    if (process.platform === "win32") {
      await new Promise((resolve) => {
        const killer = spawn("taskkill.exe", ["/PID", String(child.pid), "/T", "/F"], { windowsHide: true, stdio: "ignore" });
        killer.once("close", resolve); killer.once("error", resolve);
      });
    } else {
      child.kill("SIGTERM");
      await new Promise((resolve) => child.once("close", resolve));
    }
  }
  for (let attempt = 0; attempt < 10; attempt += 1) {
    try { fs.rmSync(temp, { recursive: true, force: true }); return; }
    catch { await sleep(100); }
  }
  console.warn(`Windows kept an isolated accessibility test profile open: ${temp}`);
}

main().catch((error) => {
  console.error(error.message);
  if (output.trim()) console.error(`Packaged Electron output:\n${output.slice(-2000)}`);
  process.exitCode = 1;
}).finally(cleanup);
