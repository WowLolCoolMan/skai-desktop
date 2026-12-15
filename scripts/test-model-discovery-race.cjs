const assert = require("node:assert/strict");
const path = require("node:path");
const { pathToFileURL } = require("node:url");

const root = path.resolve(__dirname, "..");
const sourcePath = path.join(root, "apps/desktop/src/app/modelDiscoveryRequest.ts");

function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}

const model = (name) => ({ model: name, provider: "Ollama", endpoint: "http://127.0.0.1:11434", vision: "unsupported", capabilities: [] });
const ok = (result) => ({ v: 1, id: "models.list", ok: true, result });

async function main() {
  const { runModelDiscoveryRequest } = await import(pathToFileURL(sourcePath).href);
  let current = { generation: 1, provider: "Ollama", endpoint: "http://127.0.0.1:11434" };
  let inventory = [];
  const errors = [];
  const apply = (request, captured) => runModelDiscoveryRequest({
    request,
    isCurrent: () => current.generation === captured.generation && current.provider === captured.provider && current.endpoint === captured.endpoint,
    onModels: (models) => { inventory = models; },
    onError: (message) => errors.push(message),
  });

  const oldSuccess = deferred();
  const oldSuccessTask = apply(() => oldSuccess.promise, { ...current });
  current = { generation: 2, provider: "LM Studio", endpoint: "http://127.0.0.1:1234" };
  const currentSuccessTask = apply(async () => ok([model("lm-studio-current")]), { ...current });
  assert.equal(await currentSuccessTask, true);
  oldSuccess.resolve(ok([model("ollama-stale")]));
  assert.equal(await oldSuccessTask, true, "a stale success is an ignored, non-error completion");
  assert.deepEqual(inventory.map((entry) => entry.model), ["lm-studio-current"]);
  assert.deepEqual(errors, []);

  const oldError = deferred();
  const oldErrorTask = apply(() => oldError.promise, { ...current });
  current = { generation: 3, provider: "Ollama", endpoint: "http://127.0.0.1:11435" };
  assert.equal(await apply(async () => ok([model("newer-ollama")]), { ...current }), true);
  oldError.reject(new Error("stale offline route"));
  assert.equal(await oldErrorTask, true, "a stale rejection does not surface as the current discovery error");
  assert.deepEqual(inventory.map((entry) => entry.model), ["newer-ollama"]);
  assert.deepEqual(errors, []);

  assert.equal(await apply(async () => ok([]), { ...current }), true, "empty inventory is a successful discovery");
  assert.deepEqual(inventory, []);
  const failed = await apply(async () => { throw new Error("current runtime unavailable"); }, { ...current });
  assert.equal(failed, false);
  assert.deepEqual(errors, ["current runtime unavailable"]);
  console.log("Model discovery race contract passed: stale success/error ignored; current success, empty and failure preserved.");
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
