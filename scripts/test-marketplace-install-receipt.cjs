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
  tags: [], installRoute: "Ollama", installable: true
};
const initialEndpoint = "http://127.0.0.1:19211/v1";
const otherEndpoint = "http://127.0.0.1:19212/v1";
const good = { id: "fixture-download", source: "ollama", repository: model.repository };
const ok = result => ({ ok: true, result });

function fixture({ start = ok({ ...good, status: "running" }), statuses, inventory, delayStart } = {}) {
  const storage = new Map([["skai.endpoint", initialEndpoint], ["skai.provider", "Ollama"]]);
  const calls = [];
  const changed = [];
  const state = [];
  let cursor = 0, polls = 0, current = "Models";
  const react = {
    useState(init) {
      const i = cursor++;
      if (!(i in state)) state[i] = typeof init === "function" ? init() : init;
      return [state[i], value => { state[i] = typeof value === "function" ? value(state[i]) : value; }];
    },
    useRef(init) {
      const i = cursor++;
      if (!(i in state)) state[i] = { current: init };
      return state[i];
    },
    useMemo: calc => calc(),
    useEffect: () => {}
  };
  function load(file) {
    const content = fs.readFileSync(path.join(feature, file), "utf8");
    const exports = {};
    const names = [];
    const code = stripTypeScriptTypes(content, { mode: "transform" })
      .replace(/^import (.+) from ("[^"]+");$/gm, (_, bindings, id) => "const " + bindings + " = require(" + id + ");")
      .replace(/^export function ([A-Za-z_$][A-Za-z0-9_$]*)/gm, (_, name) => { names.push(name); return "function " + name; })
      + "\nObject.assign(exports, {" + names.join(",") + "});";
    vm.runInNewContext(code, {
      require(id) {
        if (id === "react") return react;
        if (id === "./marketplaceModelFilters") return load("marketplaceModelFilters.ts");
        throw new Error("Unexpected import: " + id);
      },
      exports,
      URL,
      window: { setTimeout(fn) { queueMicrotask(fn); return 1; }, clearTimeout() {} },
      localStorage: { getItem(name) { return storage.get(name) ?? null; } }
    });
    return exports;
  }
  const { useMarketplaceModelSearch } = load("useMarketplaceModelSearch.ts");
  const render = () => {
    cursor = 0;
    return useMarketplaceModelSearch({
      section: current, query: "", setSection(next) { current = next; changed.push(next); },
      setQuery() {}, request: async (method, params) => {
        calls.push({ method, params });
        if (method.endsWith(".start")) { if (delayStart) await delayStart; return start; }
        if (method.endsWith(".status")) {
          const next = statuses?.[polls++] ?? ok({ ...good, status: "completed" });
          if (next instanceof Error) throw next;
          if (inventory) storage.set("skai.endpoint", otherEndpoint);
          return next;
        }
        if (method.endsWith(".cancel")) return ok({ ...good, status: "running" });
        throw new Error("Unexpected method: " + method);
      },
      onSectionChange() {}, formatSize: () => "fixture", normalizeSource: v => v.toLowerCase(),
      normalizeModelSearchQuery: v => v, marketplacePreference: (_key, fallback) => fallback
    });
  };
  return { render, changed, storage, calls };
}

async function run() {
  // The same visible model on another endpoint is NOT an install receipt.
  const mismatch = fixture({ inventory: [{ model: model.repository, provider: "Ollama", endpoint: otherEndpoint }] });
  await mismatch.render().installModel(model);
  const finished = mismatch.render();
  assert.equal(mismatch.calls[0].params.endpoint, initialEndpoint);
  assert.equal(mismatch.storage.get("skai.endpoint"), otherEndpoint);
  assert.match(finished.installStatus, /reported.*complete.*not verified/i, "Must not claim Installed just because a download reports completion");
  assert.deepEqual(mismatch.changed, [], "Do not switch to an inventory that may already target a different endpoint");
  assert.equal(finished.installNeedsInventoryReview, true);
  finished.reviewInstalledModels();
  assert.deepEqual(mismatch.changed, ["Installed"], "Inventory is a separate explicit action");
  assert.equal(mismatch.calls.some(({ method }) => method === "models.list"), false, "Hook must not start another probe or infer a digest");

  for (const wrong of [{ id: "other-job" }, { source: "modelscope" }, { repository: "other-variant" }]) {
    const bad = fixture({ statuses: [ok({ ...good, ...wrong, status: "completed" })] });
    await bad.render().installModel(model);
    assert.match(bad.render().installStatus, /did not match/i);
    assert.deepEqual(bad.changed, []);
    assert.equal(bad.render().installNeedsInventoryReview, false);
    assert.equal(bad.render().installing, null);
    assert.equal(bad.render().installOperationId, null);
  }

  const wrongStart = fixture({ start: ok({ ...good, repository: "wrong-start", status: "running" }) });
  await wrongStart.render().installModel(model);
  assert.match(wrongStart.render().installStatus, /did not match/i);
  assert.equal(wrongStart.calls.length, 1);
  const failed = fixture({ statuses: [ok({ ...good, status: "failed", error: "Fixture failure" })] });
  await failed.render().installModel(model);
  assert.equal(failed.render().installStatus, "Fixture failure");
  const cancelled = fixture({ statuses: [ok({ ...good, status: "cancelled" })] });
  await cancelled.render().installModel(model);
  assert.match(cancelled.render().installStatus, /cancelled/i);
  assert.equal(cancelled.render().installNeedsInventoryReview, false);
  const interrupted = fixture({ statuses: [new Error("Fixture transport unavailable")] });
  await interrupted.render().installModel(model);
  assert.match(interrupted.render().installStatus, /could not check/i);
  assert.equal(interrupted.render().installOperationId, null);
  assert.equal(interrupted.render().installing, null);

  let release;
  const inFlight = fixture({ delayStart: new Promise(resolve => { release = resolve; }) });
  const first = inFlight.render().installModel(model);
  const duplicate = inFlight.render().installModel(model);
  release();
  await Promise.all([first, duplicate]);
  assert.equal(inFlight.calls.filter(({ method }) => method.endsWith(".start")).length, 1);
  console.log("Marketplace install receipt: 31 assertions passed (exact renderer hook, synthetic HTTP/route/storage only).");
}
run().catch(error => { console.error(error); process.exitCode = 1; });
