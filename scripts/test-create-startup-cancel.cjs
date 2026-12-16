const assert = require("node:assert/strict");
const fs = require("node:fs");
const { stripTypeScriptTypes } = require("node:module");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

const root = path.resolve(__dirname, "..");
const source = fs.readFileSync(path.join(root, "apps/desktop/src/app/useDesktopWorkspace.ts"), "utf8");
const from = source.indexOf(source.includes("  const activeVisualRun = ") ? "  const activeVisualRun = " : "  const activeImageGenerationId = ");
const to = source.indexOf("  const retryGeneratedMediaSave = async", from);
assert.ok(from >= 0 && to > from, "could not locate the Create action boundary");
const code = stripTypeScriptTypes(source.slice(from, to)) + "\nthis.run = generateImage; this.run3D = generate3DAsset; this.stop = cancelImageGeneration;";

const a = "operation-a";
const endpoint = "http://127.0.0.1:8188";
const output = { url: "fixture:output", fileName: "generated.png", mediaType: "image" };
const reply = (result) => ({ ok: true, result });
const reject = (message) => ({ ok: false, error: { message } });
const deferred = () => {
  let resolve;
  const promise = new Promise((finish) => { resolve = finish; });
  return { promise, resolve };
};
const tick = () => new Promise(setImmediate);
async function until(callback) {
  for (let attempt = 0; attempt < 20; attempt++) {
    if (callback()) return;
    await tick();
  }
  assert.fail("the expected renderer state was never reached");
}

function setup({ cancelResponses = [reply({ id: a, status: "running" })] } = {}) {
  const start = deferred();
  const status = deferred();
  const calls = [];
  const errors = [];
  const history = [];
  const gallery = [];
  const progress = [];
  const updates = [];
  const effects = [];
  const ref = (current) => ({ current });
  const state = {
    imageEndpoint: endpoint, imageProvider: "comfyui", imageWorkflow: "fixture graph", threeDWorkflow: "fixture 3D graph",
    imagePrompt: "fixture prompt", imageBusy: false, stopping: false, coding: { selectedProject: null },
    imageProviderRef: ref("comfyui"),
    imageEndpointRef: ref(endpoint),
    imageWorkflowRef: ref("fixture graph"),
    imageGenerationRequestRef: ref(0), imageGenerationContextRef: ref(null), threeDWorkflowRef: ref("fixture 3D graph"),
    activeVisualRunRef: ref(null), useRef: ref, useEffect: (effect) => effects.push(effect),
    localStorage: { setItem() {} },
    isLocalEndpoint: (value) => value === endpoint,
    window: { setTimeout: setImmediate },
    setImageBusy: (value) => { state.imageBusy = value; updates.push(["busy", value]); },
    setImageCancelRequested: (value) => { state.stopping = value; updates.push(["stopping", value]); },
    setImageProgress: (value) => progress.push(...value),
    setGeneratedImages: (update) => gallery.push(...update([])),
    setError: (value) => errors.push(typeof value === "function" ? value(errors.at(-1)) : value),
    setImageHistorySaveErrors() {},
    saveImageHistory: async (items) => history.push(...items),
    request: async (method, params) => {
      calls.push([method, structuredClone(params)]);
      if (method.endsWith(".start")) return start.promise;
      if (method.endsWith(".status")) return status.promise;
      if (method.endsWith(".cancel")) return cancelResponses.shift() ?? reject("Unexpected repeated cancel");
      return reject("Unexpected host call: " + method);
    },
  };
  const context = vm.createContext(state);
  vm.runInContext(code, context);
  return {
    context,
    start,
    status,
    progress,
    calls,
    errors,
    gallery,
    history,
    updates,
    run: (...args) => context.run(...args),
    run3D: () => context.run3D(undefined, "fixture prompt", "fixture 3D graph"),
    stop: () => context.stop(),
    reroute() {
      state.imageEndpointRef.current = "http://127.0.0.1:8189";
      context.imageEndpoint = "http://127.0.0.1:8189";
      effects.forEach((effect) => effect());
    },
    get busy() { return state.imageBusy; },
    get stopping() { return state.stopping; },
    get stops() { return calls.filter(([method]) => method.endsWith(".cancel")).map(([, params]) => params.id); },
    get starts() { return calls.filter(([method]) => method.endsWith(".start")).length; },
    get polling() { return calls.some(([method]) => method.endsWith(".status")); },
  };
}

test("Stop before acknowledgement is latched; it stops exactly that late ID", async () => {
  const f = setup();
  const pending = f.run();
  assert.equal(f.starts, 1);
  assert.equal(await f.stop(), true, "pending Stop was not recorded");
  assert.equal(await f.stop(), true);
  assert.equal(f.stopping, true);
  assert.deepEqual(f.stops, [], "no guessed ID may be cancelled");
  f.start.resolve(reply({ id: a }));
  await until(() => f.stops.length === 1);
  assert.deepEqual(f.stops, [a]);
  assert.equal(f.busy, true, "cancel acknowledgement is not terminal");
  f.status.resolve(reply({ id: a, status: "cancelled", progress: ["late user-facing progress"] }));
  assert.equal((await pending).status, "cancelled");
  assert.equal(f.busy, false);
  assert.deepEqual(f.progress, []);
  assert.deepEqual(f.gallery, []);
});

test("runtime switch cancels exact late acknowledgement without starting an overlapping job", async () => {
  const f = setup();
  const pending = f.run();
  f.reroute();
  assert.equal(f.busy, true);
  const concurrent = await f.run3D();
  assert.equal(concurrent, false);
  assert.equal(f.starts, 1);
  f.start.resolve(reply({ id: a }));
  await until(() => f.stops.length === 1);
  f.status.resolve(reply({ id: a, status: "completed", images: [output], progress: ["late progress"] }));
  const outcome = await pending;
  assert.equal(outcome.status, "failed");
  assert.match(outcome.error, /finished before.*stop/i);
  assert.deepEqual(f.stops, [a]);
  assert.deepEqual(f.progress, []);
  assert.deepEqual(f.gallery, []);
  assert.deepEqual(f.history, []);
});

test("active Stop failure is shown, retryable, and cannot revive a completed result", async () => {
  const f = setup({ cancelResponses: [reject("Host rejected stopping"), reply({ id: a, status: "running" })] });
  const pending = f.run();
  f.start.resolve(reply({ id: a }));
  await until(() => f.polling);
  assert.equal(await f.stop(), false);
  assert.equal(f.stopping, false);
  assert.match(f.errors.at(-1), /Host rejected stopping/);
  assert.equal(f.busy, true);
  assert.equal(await f.stop(), true);
  assert.equal(f.stopping, true);
  assert.equal(await f.stop(), true);
  assert.deepEqual(f.stops, [a, a], "only the intentional retry sends a second attempt");
  assert.equal(f.errors.at(-1), null, "accepted retry clears its own earlier failure");
  f.status.resolve(reply({ id: a, status: "completed", images: [output] }));
  assert.equal((await pending).status, "failed");
  assert.deepEqual(f.history, []);
  assert.deepEqual(f.gallery, []);
});

test("3D shares the pending Stop lease; it never cancels a different image job", async () => {
  const f = setup();
  const pending = f.run3D();
  assert.equal(f.calls[0][0], "asset.generate3d.start");
  assert.equal(await f.stop(), true);
  assert.equal((await f.run()).status, "failed", "another renderer request must not replace a pending operation");
  assert.equal(f.starts, 1);
  f.start.resolve(reply({ id: a }));
  await until(() => f.stops.length === 1);
  f.status.resolve(reply({ id: a, status: "cancelled" }));
  assert.equal(await pending, false);
  assert.deepEqual(f.stops, [a]);
  assert.deepEqual(f.history, []);
});

test("ordinary active job polls and records media without cancellation", async () => {
  const f = setup();
  const pending = f.run();
  f.start.resolve(reply({ id: a }));
  await until(() => f.polling);
  f.status.resolve(reply({ id: a, status: "completed", images: [output], progress: ["ready"] }));
  assert.equal((await pending).status, "completed");
  assert.equal(f.busy, false);
  assert.deepEqual(f.stops, []);
  assert.equal(f.gallery[0].operationId, a);
  assert.equal(f.history[0].fileName, output.fileName);
});

test("a route invalidated in a render before its effect still stops on late acknowledgement", async () => {
  const f = setup();
  const pending = f.run();
  f.context.imageEndpointRef.current = "http://127.0.0.1:8189";
  f.start.resolve(reply({ id: a }));
  await until(() => f.stops.length === 1);
  f.status.resolve(reply({ id: a, status: "cancelled" }));
  assert.equal((await pending).status, "cancelled");
  assert.deepEqual(f.stops, [a]);
});

test("a rejected pending stop remains visible and keeps ownership while the operation is active", async () => {
  const f = setup({ cancelResponses: [reject("Invented stop rejection")] });
  const pending = f.run();
  assert.equal(await f.stop(), true);
  f.start.resolve(reply({ id: a }));
  await until(() => f.polling);
  assert.match(f.errors.at(-1), /Invented stop rejection/);
  assert.equal(f.stopping, false);
  assert.equal(f.busy, true);
  f.status.resolve(reply({ id: a, status: "completed", images: [output] }));
  const outcome = await pending;
  assert.equal(outcome.status, "failed");
  assert.match(outcome.error, /Invented stop rejection/);
  assert.deepEqual(f.gallery, []);
});

test("a second Stop while the exact cancellation request is in flight does not send a duplicate", async () => {
  const cancel = deferred();
  const f = setup({ cancelResponses: [cancel.promise] });
  const pending = f.run();
  f.start.resolve(reply({ id: a }));
  await until(() => f.polling);
  const stop1 = f.stop();
  const stop2 = f.stop();
  assert.equal(f.stopping, true);
  assert.deepEqual(f.stops, [a]);
  cancel.resolve(reply({ id: a, status: "running" }));
  assert.equal(await stop1, true);
  assert.equal(await stop2, true);
  f.status.resolve(reply({ id: a, status: "cancelled" }));
  assert.equal((await pending).status, "cancelled");
});

test("an unacknowledged stop never guesses a missing operation ID", async () => {
  const f = setup();
  const pending = f.run();
  assert.equal(await f.stop(), true);
  f.start.resolve(reply({ status: "running" }));
  const outcome = await pending;
  assert.equal(outcome.status, "failed");
  assert.match(outcome.error, /could not confirm the stop request.*operation ID/i);
  assert.deepEqual(f.stops, []);
  assert.equal(f.busy, false);
});
