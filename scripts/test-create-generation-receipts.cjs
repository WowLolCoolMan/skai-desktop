const assert = require("node:assert/strict");
const fs = require("node:fs");
const { stripTypeScriptTypes } = require("node:module");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

// Exercise the renderer's own request/receipt boundary with an inert host and storage.
const source = fs.readFileSync(path.join(__dirname, "../apps/desktop/src/app/useDesktopWorkspace.ts"), "utf8");
const begin = source.indexOf("  const activeVisualRun = ");
const end = source.indexOf("  const retryGeneratedMediaSave = async", begin + 1);
assert.ok(begin >= 0 && end > begin, "could not locate Create's request handler");
const rendererCode = stripTypeScriptTypes(source.slice(begin, end)) + "\nthis.generate = generateImage;";
const imageEndpoint = "http://127.0.0.1:8518";
const imageWorkflow = JSON.stringify({ "1": { class_type: "FixtureImage", inputs: { text: "{{prompt}}" } } });
const videoWorkflow = JSON.stringify({ "1": { class_type: "FixtureVideo", inputs: { text: "{{prompt}}", seed: "{{seed}}" } } });
const videoJob = { provider: "comfyui", prompt: "Invented video prompt", workflow: videoWorkflow, seed: 88 };
const output = { url: "fixture:clip", fileName: "demo.mp4", mediaType: "video" };
const ref = (current) => ({ current });

async function fixture(completion, options, currentProvider = "diffusers", savedProvider = currentProvider) {
  const stored = new Map([
    ["skai.imageProvider", savedProvider],
    ["skai.imageWorkflow", imageWorkflow],
  ]);
  const writes = [];
  const requests = [];
  const gallery = [];
  const saved = [];
  const busy = [];
  let error;
  const sandbox = vm.createContext({
    imageProvider: currentProvider,
    imageEndpoint,
    imageWorkflow,
    imagePrompt: "Invented image prompt",
    imageProviderRef: ref(currentProvider),
    imageEndpointRef: ref(imageEndpoint),
    imageWorkflowRef: ref(imageWorkflow),
    useRef: ref,
    useEffect: () => {},
    threeDWorkflow: "",
    isLocalEndpoint: (value) => value === imageEndpoint,
    localStorage: { setItem: (key, value) => { writes.push(key); stored.set(key, value); } },
    window: { setTimeout: (callback) => callback() },
    setImageBusy: (value) => busy.push(value),
    setImageCancelRequested: () => {},
    setImageProgress: () => {},
    setError: (value) => { error = value; },
    setGeneratedImages: (update) => { gallery.push(...structuredClone(update([]))); },
    setImageHistorySaveErrors: () => {},
    saveImageHistory: async (rows) => { saved.push(structuredClone(rows)); },
    request: async (method, args) => {
      requests.push([method, structuredClone(args)]);
      if (method === "image.generate.start") return { ok: true, result: { id: "fixture-run" } };
      if (method === "image.generate.status") return { ok: true, result: completion };
      throw new Error("Unexpected Host request in fixture: " + method);
    },
  });
  vm.runInContext(rendererCode, sandbox);
  const result = await sandbox.generate(undefined, options);
  return { result, requests, stored, writes, gallery, saved, busy, error };
}

test("forced Video uses its own ComfyUI graph and does not modify Image preferences", async () => {
  const f = await fixture({ status: "completed", images: [output] }, videoJob);
  assert.equal(f.result.status, "completed");
  assert.deepEqual(f.requests, [
    ["image.generate.start", { provider: "comfyui", endpoint: imageEndpoint, workflow: videoWorkflow.replace("{{seed}}", "88"), prompt: videoJob.prompt }],
    ["image.generate.status", { id: "fixture-run" }],
  ]);
  assert.equal(f.stored.get("skai.imageProvider"), "diffusers", "persisted Image engine is what startup reads");
  assert.equal(f.stored.get("skai.imageWorkflow"), imageWorkflow, "persisted Image graph is not the job graph");
  assert.ok(!f.writes.includes("skai.imageProvider") && !f.writes.includes("skai.imageWorkflow"));
});

test("same-provider job still does not overwrite Image graph, and receipts record the actual output", async () => {
  const f = await fixture({ status: "completed", images: [output] }, videoJob, "comfyui");
  assert.equal(f.result.status, "completed");
  assert.equal(f.stored.get("skai.imageWorkflow"), imageWorkflow);
  assert.equal(f.gallery.length, 1);
  assert.deepEqual(f.saved, [f.gallery]);
  const [receipt] = f.gallery;
  assert.equal(receipt.operationId, "fixture-run");
  assert.equal(receipt.provider, "comfyui");
  assert.equal(receipt.mediaType, "video");
  assert.equal(receipt.workflow, videoWorkflow.replace("{{seed}}", "88"));
  assert.equal(receipt.prompt, videoJob.prompt);
  assert.equal(receipt.seed, 88);
  assert.deepEqual(f.busy, [true, false]);
});

for (const [label, completion] of [
  ["empty outputs", { status: "completed", images: [] }],
  ["absent outputs", { status: "completed" }],
  ["non-array outputs", { status: "completed", images: {} }],
]) {
  test("completed without a usable output array fails cleanly: " + label, async () => {
    const f = await fixture(completion, videoJob);
    assert.equal(f.result.status, "failed");
    assert.match(f.result.error, /without returning any media/i);
    assert.equal(f.error, f.result.error);
    assert.deepEqual(f.gallery, []);
    assert.deepEqual(f.saved, []);
    assert.deepEqual(f.busy, [true, false]);
  });
}

test("direct submission still uses and persists explicit renderer preferences", async () => {
  const f = await fixture({ status: "completed", images: [{ url: "fixture:image", fileName: "image.png" }] }, undefined, "comfyui", "diffusers");
  assert.equal(f.result.status, "completed");
  assert.equal(f.stored.get("skai.imageProvider"), "comfyui");
  assert.ok(f.writes.includes("skai.imageWorkflow"));
  assert.equal(f.requests[0][1].workflow, imageWorkflow);
  assert.equal(f.gallery[0].mediaType, "image");
});

test("cancel and explicit host failure still do not persist output", async () => {
  const cancelled = await fixture({ status: "cancelled" }, videoJob);
  assert.equal(cancelled.result.status, "cancelled");
  assert.deepEqual(cancelled.saved, []);
  const failed = await fixture({ status: "failed", error: "Invented runtime failure" }, videoJob);
  assert.equal(failed.result.status, "failed");
  assert.equal(failed.error, "Invented runtime failure");
  assert.deepEqual(failed.saved, []);
});
