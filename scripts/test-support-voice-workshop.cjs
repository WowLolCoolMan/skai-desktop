#!/usr/bin/env node

const assert = require("node:assert/strict");
const { createHash } = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { chromium } = require("playwright");

const root = path.resolve(__dirname, "..");
const desktop = path.join(root, "apps", "desktop");
const directory = fs.mkdtempSync(path.join(root, ".tmp", "support-voice-workshop-"));
const renderer = path.join(directory, "renderer");
const origin = "http://127.0.0.1:40173";

function wavDataUrl(tag, duration = 0.34) {
  const sampleRate = 48_000;
  const frames = Math.round(sampleRate * duration);
  const result = Buffer.alloc(44 + frames * 2);
  result.write("RIFF", 0);
  result.writeUInt32LE(result.length - 8, 4);
  result.write("WAVEfmt ", 8);
  result.writeUInt32LE(16, 16);
  result.writeUInt16LE(1, 20);
  result.writeUInt16LE(1, 22);
  result.writeUInt32LE(sampleRate, 24);
  result.writeUInt32LE(sampleRate * 2, 28);
  result.writeUInt16LE(2, 32);
  result.writeUInt16LE(16, 34);
  result.write("data", 36);
  result.writeUInt32LE(frames * 2, 40);
  result.writeInt16LE(tag, 44);
  for (let frame = 1; frame < frames; frame++) {
    result.writeInt16LE(Math.round(1800 * Math.sin(2 * Math.PI * (250 + tag * 23) * frame / sampleRate)), 44 + frame * 2);
  }
  return `data:audio/wav;base64,${result.toString("base64")}`;
}

async function buildWorkshop() {
  const { build } = await import(pathToFileURL(require.resolve("vite", { paths: [desktop] })).href);
  let replacedRuntime = false;
  await build({
    root: desktop,
    configFile: path.join(desktop, "vite.config.ts"),
    logLevel: "warn",
    build: { outDir: renderer, emptyOutDir: true },
    plugins: [{
      name: "support-workshop-synthetic-moonshine",
      enforce: "pre",
      transform(source, id) {
        if (!id.endsWith("/supportVoiceCallNativeAdapter.ts")) return;
        const stub = source.indexOf("export function createUnavailableMoonshineStreamingAdapter(");
        const bodyStart = source.indexOf("  return {", stub);
        const bodyEnd = source.indexOf("\n}", bodyStart);
        assert.ok(stub >= 0 && bodyStart > stub && bodyEnd > bodyStart, "The fixture must replace only the missing Moonshine runtime factory.");
        replacedRuntime = true;
        return { code: source.slice(0, bodyStart) + "  return globalThis.__supportVoiceFixture.moonshine;" + source.slice(bodyEnd), map: null };
      },
    }],
  });
  assert.equal(replacedRuntime, true);
}

function installAudioFixture() {
  const events = [];
  const record = (event, details = {}) => events.push({ event, ...details });
  const heldDecodes = new Set();
  const decodeReleases = new Map();
  const micReady = new Map();
  const bufferTags = new WeakMap();
  let holdMic = false;
  let contexts = 0;
  let tracks = 0;
  const NativeAudioContext = window.AudioContext;
  window.AudioContext = class extends NativeAudioContext {
    constructor() {
      super({ sampleRate: 48_000, sinkId: { type: "none" } });
      this.fixtureId = ++contexts;
      if (this.sinkId?.type !== "none") throw new Error("A silent Web Audio sink is required for this fixture.");
      record("audio.open", { context: this.fixtureId });
    }

    close() {
      record("audio.close", { context: this.fixtureId });
      return super.close();
    }

    async decodeAudioData(bytes) {
      const tag = bytes.byteLength >= 46 ? new DataView(bytes).getInt16(44, true) : -1;
      record("decode.begin", { tag, context: this.fixtureId });
      let decoded;
      try { decoded = await super.decodeAudioData(bytes); }
      catch (error) { record("decode.failed", { tag, context: this.fixtureId }); throw error; }
      if (decoded.duration <= 0 || Math.abs(decoded.getChannelData(0)[1]) <= 0) throw new Error("Fixture did not decode to playable PCM.");
      bufferTags.set(decoded, tag);
      record("decode.native", { tag, context: this.fixtureId, frames: decoded.length, duration: decoded.duration });
      if (heldDecodes.has(tag)) await new Promise(resolve => decodeReleases.set(tag, resolve));
      record("decode.ready", { tag, context: this.fixtureId });
      return decoded;
    }

    createOscillator() {
      const node = super.createOscillator();
      const start = node.start.bind(node);
      const stop = node.stop.bind(node);
      const context = this.fixtureId;
      const kind = () => node.frequency.value === 520 ? "ring" : "pickup";
      node.start = (...args) => { start(...args); record(`${kind()}.start`, { context }); };
      node.stop = (...args) => { stop(...args); if (kind() === "ring") record("ring.stop", { context }); };
      node.addEventListener("ended", () => record(`${kind()}.end`, { context }), { once: true });
      return node;
    }

    createBufferSource() {
      const node = super.createBufferSource();
      const start = node.start.bind(node);
      const stop = node.stop.bind(node);
      const context = this.fixtureId;
      let stopped = false;
      let tag;
      node.start = (...args) => { tag = bufferTags.get(node.buffer); start(...args); record("greeting.start", { tag, context }); };
      node.stop = (...args) => { stop(...args); stopped = true; record("greeting.stop", { tag, context }); };
      node.addEventListener("ended", () => record("greeting.end", { tag, context, stopped }), { once: true });
      return node;
    }
  };
  Object.defineProperty(navigator.permissions, "query", {
    value: async ({ name }) => {
      if (name !== "microphone") throw new Error("Unexpected permission probe.");
      return { state: "granted" };
    },
  });
  Object.defineProperty(navigator.mediaDevices, "getUserMedia", {
    value: async () => {
      const id = ++tracks;
      record("mic.request", { track: id });
      const track = Object.assign(new EventTarget(), {
        kind: "audio",
        readyState: "live",
        stop() {
          if (track.readyState === "live") record("mic.track.stop", { track: id });
          track.readyState = "ended";
        },
      });
      return Object.assign(new EventTarget(), {
        fixtureId: id,
        active: true,
        getTracks: () => [track],
      });
    },
  });
  window.__supportVoiceFixture = {
    events,
    holdDecode: tag => heldDecodes.add(tag),
    releaseDecode: tag => { heldDecodes.delete(tag); decodeReleases.get(tag)?.(); },
    holdMicrophone: () => { holdMic = true; },
    releaseMicrophone: track => { holdMic = false; micReady.get(track)?.(); },
    moonshine: {
      async status() {
        return { available: true, streaming: true, localOnly: true, reason: "Synthetic runtime only." };
      },
      async start(_token, stream) {
        record("moonshine.start", { track: stream.fixtureId });
        if (holdMic) await new Promise(resolve => micReady.set(stream.fixtureId, resolve));
        record("moonshine.ready", { track: stream.fixtureId });
      },
      stop() { record("moonshine.stop"); },
      dispose() { record("moonshine.dispose"); },
    },
  };
  window.skaiAgent = { request: window.requestSupportVoiceFixture };
  localStorage.setItem("skai.onboarding.completed.v1", "true");
}

async function runWorkshop() {
  const issues = [];
  const external = [];
  const pageErrors = [];
  const voicePrompts = [];
  let modelGate;
  let nextWav = wavDataUrl(1);
  const persona = {
    id: "skai-local-support", name: "Skai Support", roles: "Synthetic locally scripted Support",
    instructions: "Synthetic voice integration fixture.", sources: [], versions: [], verifiedQuotes: [],
  };
  const browser = await chromium.launch({ headless: true, args: ["--mute-audio"] });
  try {
    const context = await browser.newContext({ viewport: { width: 1024, height: 768 }, serviceWorkers: "block" });
    await context.route("**/*", route => {
      const url = new URL(route.request().url());
      if (url.origin !== origin) { external.push(url.origin); return route.abort(); }
      const asset = url.pathname.match(/\/assets\/([\w.-]+)$/)?.[1];
      if (asset) return route.fulfill({ path: path.join(renderer, "assets", asset) });
      if (url.pathname === "/chat" || url.pathname.startsWith("/skai-support")) return route.fulfill({ path: path.join(renderer, "index.html") });
      return route.fulfill({ status: 404 });
    });
    const page = await context.newPage();
    page.setDefaultTimeout(5_000);
    page.on("pageerror", error => pageErrors.push(error.message));
    const ok = (method, result) => ({ v: 1, id: method, ok: true, result });
    await page.exposeFunction("requestSupportVoiceFixture", async (method, params) => {
      if (method === "runtime.health") return ok(method, { status: "ready" });
      const endpoint = origin + "/v1";
      const model = "voice-workshop-fixture";
      if (method === "settings.get") return ok(method, { endpoint, model, provider: "Local API" });
      if (method === "persona.list") return ok(method, { personas: [persona] });
      if (method === "support.persona.status") return ok(method, { installed: true, localOnly: true });
      if (method === "conversations.list") return ok(method, []);
      if (method === "models.list") return ok(method, [{ model, endpoint, provider: "Local API", vision: "none", capabilities: [] }]);
      if (method === "voice.models") {
        await modelGate?.promise;
        return ok(method, { models: [{ id: "kokoro-82m-onnx", installed: true, adapterAvailable: true }] });
      }
      if (method === "voice.speak") {
        assert.equal(params.modelId, "kokoro-82m-onnx");
        assert.match(params.text, /^Hi,/);
        voicePrompts.push(params.text);
        return ok(method, { audioDataUrl: nextWav });
      }
      return { v: 1, id: method, ok: false, error: { code: "FIXTURE_UNSUPPORTED", message: "Unavailable in this isolated fixture." } };
    });
    await page.addInitScript(installAudioFixture);
    await page.goto(origin + "/chat");
    await page.getByRole("button", { name: "More", exact: true }).click();
    await page.getByRole("button", { name: "Skai Support", exact: true }).click();
    await page.getByRole("button", { name: "Enable Support" }).click();
    await page.getByRole("button", { name: "New session" }).waitFor();
    await page.getByRole("button", { name: "Support settings" }).click();
    await page.getByRole("button", { name: "Check local voice setup" }).click();
    const panel = page.getByRole("region", { name: "Local Support voice call" });
    const firstCall = panel.getByRole("button", { name: "Call Skai Support" });
    const cancel = panel.getByRole("button", { name: "Cancel", exact: true });
    const retry = panel.getByRole("button", { name: "Try again", exact: true });
    const end = panel.getByRole("button", { name: "End call", exact: true });
    const events = () => page.evaluate(() => window.__supportVoiceFixture.events);
    const waitEvent = (event, key, value) => page.waitForFunction(({ event, key, value }) =>
      window.__supportVoiceFixture.events.some(entry => entry.event === event && (key === null || entry[key] === value)),
    { event, key, value }, { timeout: 5_000 });
    const state = expected => page.waitForFunction(expected => document.querySelector("[data-call-state]")?.dataset.callState === expected, expected);
    const browserFixture = (method, argument) => page.evaluate(({ method, argument }) => window.__supportVoiceFixture[method](argument), { method, argument });
    const blockModels = () => {
      let release;
      modelGate = { promise: new Promise(resolve => { release = resolve; }), release };
    };
    const releaseModels = () => { modelGate?.release(); modelGate = undefined; };
    const namesFor = (all, id) => all.filter(event => event.context === id).map(event => event.event);
    const contextFor = (all, tag) => all.find(event => event.tag === tag && event.event === "decode.begin")?.context;
    const recordGap = (condition, title) => { if (!condition) issues.push(title); };
    const noPickup = (all, id) => assert.ok(!namesFor(all, id).some(name => name.startsWith("pickup") || name.startsWith("greeting")));
    const checkPlayback = async (tag, track) => {
      await state("listening");
      await waitEvent("moonshine.start", "track", track);
      const all = await events();
      const id = contextFor(all, tag);
      const index = (event, key, value) => all.findIndex(entry => entry.event === event && entry[key] === value);
      const order = [
        index("decode.ready", "tag", tag), index("ring.stop", "context", id), index("pickup.start", "context", id),
        index("pickup.end", "context", id), index("greeting.start", "tag", tag), index("greeting.end", "tag", tag),
        index("mic.request", "track", track),
      ];
      assert.ok(order.every((index, i) => index >= 0 && (i === 0 || index > order[i - 1])), `Unexpected ring/pickup/greeting/mic order for WAV ${tag}: ${order}`);
      assert.equal(all[order[5]].stopped, false, "Microphone gate requires natural greeting completion.");
      assert.equal(namesFor(all, id).filter(name => name === "pickup.start").length, 1);
    };

    // Slow first initialization. Releasing just one gate may not signal pickup.
    await panel.getByText("Local voice ready", { exact: true }).waitFor();
    await browserFixture("holdDecode", 1);
    blockModels();
    await firstCall.press("Enter");
    await waitEvent("decode.native", "tag", 1);
    const firstId = contextFor(await events(), 1);
    await browserFixture("releaseDecode", 1);
    await waitEvent("decode.ready", "tag", 1);
    await state("connecting");
    noPickup(await events(), firstId);
    assert.equal((await events()).filter(event => event.event === "mic.request").length, 0);
    releaseModels();
    await checkPlayback(1, 1);
    await end.press("Enter");
    await state("ended");
    recordGap(namesFor(await events(), firstId).includes("audio.close"), "End call left the old Web Audio context open.");

    // Force the real browser decoder to reject a syntactically valid data URL.
    nextWav = "data:audio/wav;base64,AQID";
    await retry.press("Enter");
    await waitEvent("decode.failed", "tag", -1);
    await state("failed");
    const invalidId = contextFor(await events(), -1);
    noPickup(await events(), invalidId);
    recordGap(namesFor(await events(), invalidId).includes("audio.close"), "Decode failure left an audio context open.");
    assert.equal((await events()).filter(event => event.event === "mic.request").length, 1);

    // Cancel with a decoded buffer still held, then redial before releasing it.
    nextWav = wavDataUrl(2);
    await browserFixture("holdDecode", 2);
    await retry.press("Enter");
    await waitEvent("decode.native", "tag", 2);
    const cancelledId = contextFor(await events(), 2);
    await cancel.press("Enter");
    await state("cancelled");
    recordGap(namesFor(await events(), cancelledId).includes("audio.close"), "Cancel left the old Web Audio context open.");
    nextWav = wavDataUrl(3);
    await browserFixture("holdDecode", 3);
    await browserFixture("holdMicrophone");
    await retry.press("Enter");
    await waitEvent("decode.native", "tag", 3);
    await browserFixture("releaseDecode", 2);
    await waitEvent("decode.ready", "tag", 2);
    await state("connecting");
    noPickup(await events(), cancelledId);
    noPickup(await events(), contextFor(await events(), 3));
    await browserFixture("releaseDecode", 3);
    await checkPlayback(3, 2);

    // End while the synthetic STT start is unresolved. The old track must
    // already be stopped when the next real Web Audio call starts.
    await end.press("Enter");
    recordGap((await events()).some(event => event.event === "mic.track.stop" && event.track === 2), "End call left the old microphone track active while STT startup was pending.");
    nextWav = wavDataUrl(4);
    await browserFixture("holdDecode", 4);
    await retry.press("Enter");
    await waitEvent("decode.native", "tag", 4);
    await browserFixture("releaseMicrophone", 2);
    await waitEvent("moonshine.ready", "track", 2);
    await state("connecting");
    const beforeNewestPlayback = await events();
    noPickup(beforeNewestPlayback, contextFor(beforeNewestPlayback, 4));
    assert.equal(beforeNewestPlayback.filter(event => event.event === "mic.request").length, 2);
    await browserFixture("releaseDecode", 4);
    await checkPlayback(4, 3);
    await end.press("Enter");

    // Ending a playing first line must stop that source before the redial.
    nextWav = wavDataUrl(5, 0.9);
    await retry.press("Enter");
    await waitEvent("greeting.start", "tag", 5);
    await state("greeting");
    assert.equal((await events()).filter(event => event.event === "mic.request").length, 3);
    await end.press("Enter");
    await waitEvent("greeting.stop", "tag", 5);
    nextWav = wavDataUrl(6);
    await retry.press("Enter");
    await checkPlayback(6, 4);
    await end.press("Enter");

    const all = await events();
    const eventIndex = (event, tag) => all.findIndex(entry => entry.event === event && entry.tag === tag);
    assert.ok(eventIndex("greeting.stop", 5) < eventIndex("greeting.start", 6), "Redial played before the earlier greeting was stopped.");
    assert.deepEqual(all.filter(event => event.event === "greeting.start").map(event => event.tag), [1, 3, 4, 5, 6]);
    assert.equal(all.filter(event => event.event === "mic.request").length, 4);
    assert.equal(voicePrompts.length, 7, "Each call attempt requests exactly one first line.");
    assert.deepEqual(pageErrors, []);
    assert.deepEqual(external, []);
    fs.writeFileSync(path.join(directory, "voice-events.json"), JSON.stringify({ events: all, issues, externalRequests: external.length }, null, 2) + "\n");
    assert.deepEqual(issues, [], "Voice resource lifecycle problems");
  } finally {
    await browser.close();
  }
}

async function main() {
  console.log(`Fixture evidence: ${directory}`);
  await buildWorkshop();
  const hashes = fs.readdirSync(renderer, { recursive: true, withFileTypes: true }).filter(entry => entry.isFile()).map(entry => {
    const file = path.join(entry.parentPath, entry.name);
    return [path.relative(renderer, file).replace(/\\/g, "/"), createHash("sha256").update(fs.readFileSync(file)).digest("hex")];
  }).sort(([left], [right]) => left.localeCompare(right));
  const manifest = hashes.map(([file, hash]) => `${hash}  ${file}`).join("\n") + "\n";
  fs.writeFileSync(path.join(directory, "renderer.sha256"), manifest);
  console.log(`Fixture renderer SHA-256 manifest (${hashes.length} files): ${createHash("sha256").update(manifest).digest("hex")}`);
  await runWorkshop();
  console.log("Built Workshop voice passed: native WAV decode, silent playback, pickup and greeting order, mic gating, failed decode, cancellation and redial.");
}

main().catch(error => { console.error(error); process.exitCode = 1; });
