// Loads the exact renderer hook through a tiny fake React state runner. No
// Electron, network, real timers, model runner, or browser storage is used.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const app = path.resolve(__dirname, "../apps/desktop");
const { stripTypeScriptTypes } = require("node:module");
const feature = path.join(app, "src/features/catalog");

const model = {
  id: "fixture-id", repository: "fixture-model:tag", name: "fixture display name",
  source: "Ollama", kind: "GGUF", downloads: 0, likes: 0, uncensored: false,
  tags: [], installRoute: "ollama-pull", installable: true
};
const initialEndpoint = "http://127.0.0.1:19211/v1";
const otherEndpoint = "http://127.0.0.1:19212/v1";
const good = { id: "fixture-download", source: "ollama", repository: model.repository };
const ok = result => ({ ok: true, result });

function fixture({ start = ok({ ...good, status: "running" }), statuses, inventory, delayStart, runtimeStatus } = {}) {
  const storage = new Map();
  const calls = [];
  const installCalls = [];
  const changed = [];
  const state = [];
  const listeners = new Map();
  let cursor = 0, polls = 0, current = "Models", dirty = false;
  let runtimeProvider = "Ollama", runtimeEndpoint = initialEndpoint, installedModels = [];
  let layout = [], passive = [];
  const same = (previous, next) => previous && next &&
    previous.length === next.length && previous.every((value, index) => Object.is(value, next[index]));
  const effect = (pending, run, deps) => {
    const slot = state[cursor++] ??= {};
    if (same(slot.deps, deps)) return;
    pending.push(() => {
      slot.cleanup?.();
      slot.deps = deps;
      slot.cleanup = run();
    });
  };
  const react = {
    useState(init) {
      const i = cursor++;
      if (!(i in state)) state[i] = typeof init === "function" ? init() : init;
      return [state[i], value => {
        const next = typeof value === "function" ? value(state[i]) : value;
        if (!Object.is(state[i], next)) { state[i] = next; dirty = true; }
      }];
    },
    useRef(init) {
      const i = cursor++;
      if (!(i in state)) state[i] = { current: init };
      return state[i];
    },
    useMemo(calc, deps) {
      const slot = state[cursor++] ??= {};
      if (!same(slot.deps, deps)) { slot.deps = deps; slot.value = calc(); }
      return slot.value;
    },
    useLayoutEffect(run, deps) { effect(layout, run, deps); },
    useEffect(run, deps) { effect(passive, run, deps); }
  };
  function load(file) {
    const content = fs.readFileSync(path.join(feature, file), "utf8");
    const exports = {};
    const names = [];
    const code = stripTypeScriptTypes(content, { mode: "transform" })
      .replace(/^import (.+) from ("[^"]+");$/gm, (_, bindings, id) => "const " + bindings + " = require(" + id + ");")
      .replace(/^export function ([A-Za-z_$][A-Za-z0-9_$]*)/gm, (_, name) => { names.push(name); return "function " + name; })
      .replace(/^export const ([A-Za-z_$][A-Za-z0-9_$]*)/gm, (_, name) => { names.push(name); return "const " + name; })
      + "\nObject.assign(exports, {" + names.join(",") + "});";
    vm.runInNewContext(code, {
      require(id) {
        if (id === "react") return react;
        const modules = {
          "./marketplaceModelFilters": "marketplaceModelFilters.ts",
          "../../services/localRouteEvidence": "../../services/localRouteEvidence.ts",
          "../../services/localOnly": "../../services/localOnly.ts"
        };
        if (Object.hasOwn(modules, id)) return load(modules[id]);
        throw new Error("Unexpected import: " + id);
      },
      exports,
      Error,
      URL,
      window: {
        setTimeout(fn, ms) {
          // Only the download poll is driven. A synthetic search resolves
          // immediately; its 30 s timeout must not race the synthetic result.
          if (ms === 750) queueMicrotask(fn);
          else if (ms !== 30_000) throw new Error("Unexpected timer: " + ms);
          return 1;
        },
        clearTimeout() {},
        addEventListener(name, listener) { listeners.set(name, listener); },
        removeEventListener(name, listener) { if (listeners.get(name) === listener) listeners.delete(name); }
      },
      localStorage: { setItem(name, value) { storage.set(name, value); } }
    }, { filename: file });
    return exports;
  }
  const { useMarketplaceModelSearch } = load("useMarketplaceModelSearch.ts");
  const request = async (method, params) => {
    calls.push({ method, params });
    switch (method) {
      case "system.capacity": return ok({});
      case "models.runtime.status": return runtimeStatus ? runtimeStatus(params) : ok({ available: true, provider: params.provider, status: "ready" });
      case "marketplace.models.search": return ok({ models: [model] });
      case "airllm.status": return ok({ dependenciesAvailable: false });
    }
    installCalls.push({ method, params });
    if (method.endsWith(".start")) { if (delayStart) await delayStart; return start; }
    if (method.endsWith(".status")) {
      const next = statuses?.[polls++] ?? ok({ ...good, status: "completed" });
      if (next instanceof Error) throw next;
      if (inventory) route(otherEndpoint, "Ollama", inventory);
      return next;
    }
    if (method.endsWith(".cancel")) return ok({ ...good, status: "running" });
    throw new Error("Unexpected method: " + method);
  };
  const render = () => {
    // Keep dependency identity and commit layout/normal effects in order;
    // synchronous layout changes must be visible by the time render returns.
    for (let commit = 0; commit < 16; commit++) {
      cursor = 0; layout = []; passive = []; dirty = false;
      const value = useMarketplaceModelSearch({
        section: current, runtimeProvider, runtimeEndpoint, installedModels,
        query: "", setSection(next) { current = next; changed.push(next); },
        setQuery() {}, request,
        onSectionChange() {}, formatSize: () => "fixture", normalizeSource: v => v.toLowerCase(),
        normalizeModelSearchQuery: v => v, marketplacePreference: (_key, fallback) => fallback
      });
      for (const run of layout) run();
      for (const run of passive) run();
      if (!dirty) return value;
    }
    throw new Error("Fixture effects failed to settle");
  };
  function route(endpoint, provider = "Ollama", models = []) {
    runtimeEndpoint = endpoint;
    runtimeProvider = provider;
    installedModels = models;
    return render();
  }
  async function flush() {
    render();
    await new Promise(resolve => setImmediate(resolve));
    return render();
  }
  async function startReceipt() {
    const ready = await flush();
    assert.equal(ready.installRouteAvailable(model), true, "Install only after the target route passes its probe");
    return ready;
  }
  return { render, changed, calls, installCalls, flush, route, startReceipt };
}
async function run() {
  // The same visible model on another endpoint is NOT an install receipt.
  const mismatch = fixture({ inventory: [{ model: model.repository, provider: "Ollama", endpoint: otherEndpoint }] });
  await (await mismatch.startReceipt()).installModel(model);
  const finished = mismatch.render();
  assert.equal(mismatch.installCalls[0].params.endpoint, initialEndpoint);
  assert.equal(finished.installedModels[0].endpoint, otherEndpoint);
  assert.match(finished.installStatus, /reported.*complete.*not verified/i, "Must not claim Installed just because a download reports completion");
  assert.deepEqual(mismatch.changed, [], "Do not switch to an inventory that may already target a different endpoint");
  assert.equal(finished.installNeedsInventoryReview, true);
  finished.reviewInstalledModels();
  assert.deepEqual(mismatch.changed, ["Installed"], "Inventory is a separate explicit action");
  assert.equal(mismatch.calls.some(({ method }) => method === "models.list"), false, "Hook must not start another probe or infer a digest");

  for (const wrong of [{ id: "other-job" }, { source: "modelscope" }, { repository: "other-variant" }]) {
    const bad = fixture({ statuses: [ok({ ...good, ...wrong, status: "completed" })] });
    await (await bad.startReceipt()).installModel(model);
    assert.match(bad.render().installStatus, /did not match/i);
    assert.deepEqual(bad.changed, []);
    assert.equal(bad.render().installNeedsInventoryReview, false);
    assert.equal(bad.render().installing, null);
    assert.equal(bad.render().installOperationId, null);
  }

  const wrongStart = fixture({ start: ok({ ...good, repository: "wrong-start", status: "running" }) });
  await (await wrongStart.startReceipt()).installModel(model);
  assert.match(wrongStart.render().installStatus, /did not match/i);
  assert.equal(wrongStart.installCalls.length, 1);
  const failed = fixture({ statuses: [ok({ ...good, status: "failed", error: "Fixture failure" })] });
  await (await failed.startReceipt()).installModel(model);
  assert.equal(failed.render().installStatus, "Fixture failure");
  const cancelled = fixture({ statuses: [ok({ ...good, status: "cancelled" })] });
  await (await cancelled.startReceipt()).installModel(model);
  assert.match(cancelled.render().installStatus, /cancelled/i);
  assert.equal(cancelled.render().installNeedsInventoryReview, false);
  const interrupted = fixture({ statuses: [new Error("Fixture transport unavailable")] });
  await (await interrupted.startReceipt()).installModel(model);
  assert.match(interrupted.render().installStatus, /could not check/i);
  assert.equal(interrupted.render().installOperationId, null);
  assert.equal(interrupted.render().installing, null);

  let release;
  const inFlight = fixture({ delayStart: new Promise(resolve => { release = resolve; }) });
  const first = (await inFlight.startReceipt()).installModel(model);
  const duplicate = inFlight.render().installModel(model);
  release();
  await Promise.all([first, duplicate]);
  assert.equal(inFlight.installCalls.filter(({ method }) => method.endsWith(".start")).length, 1);
  // A new route must not use the preceding route's readiness or selected card.
  let allowStale;
  const routes = fixture({ runtimeStatus: ({ endpoint, provider }) => endpoint === initialEndpoint
    ? new Promise(resolve => { allowStale = () => resolve(ok({ provider, available: true, status: "ready" })); })
    : ok({ provider, available: false, status: "unavailable" }) });
  routes.render().setReviewModel(model);
  assert.equal(routes.render().reviewModel, model);
  const switched = routes.route(otherEndpoint);
  assert.equal(switched.activeRuntimeAvailable, null);
  assert.equal(switched.reviewModel, null);
  await switched.installModel(model);
  allowStale();
  const unavailable = await routes.flush();
  assert.equal(unavailable.activeRuntimeAvailable, false, "Late ready response from the previous route must be ignored");
  assert.equal(unavailable.installRouteAvailable(model), false);
  await unavailable.installModel(model);
  const nonlocal = routes.route("https://fixture.invalid/v1");
  await nonlocal.installModel(model);
  assert.equal(routes.installCalls.length, 0);
  assert.equal(routes.calls.some(({ params }) => params?.endpoint === "https://fixture.invalid/v1"), false);

  assert.equal(failed.render().installNeedsInventoryReview, false);
  assert.equal(failed.render().installing, null);
  assert.equal(failed.render().installOperationId, null);
  assert.deepEqual(failed.changed, []);
  assert.equal(mismatch.installCalls.filter(({ method }) => method.endsWith(".status"))[0].params.id, good.id);
  console.log("Marketplace install receipt and route ownership assertions passed (exact renderer hook; synthetic bridge, routes and storage only).");
}
run().catch(error => { console.error(error); process.exitCode = 1; });
