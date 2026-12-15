import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const sourceRoot = process.env.SKAI_HANDOFF_SOURCE_ROOT ?? process.cwd();
const helperUrl = pathToFileURL(resolve(sourceRoot, "apps/desktop/src/features/catalog/marketplaceCodingHandoff.ts"));
const { handoffLocalModelToCodingProject } = await import(helperUrl.href);

const project = { id: "project-17", name: "Sample project" };
const selectedModel = {
  model: "qwen2.5-coder:7b",
  provider: "Ollama",
  endpoint: "http://127.0.0.1:11434",
  vision: "unsupported",
  capabilities: ["Text generation"],
};
const airLlmModel = { ...selectedModel, model: "Qwen/Qwen2.5-Coder-7B", provider: "AirLLM", endpoint: null };

function makeEffects() {
  const profile = new Map();
  const calls = [];
  let activeModelRoute = "LM Studio:qwen2.5-coder:3b:http://127.0.0.1:1234";
  return {
    profile,
    calls,
    get activeModelRoute() { return activeModelRoute; },
    effects: {
      saveProjectModel: (forProject, model) => {
        profile.set(`skai.project.model-profile.${forProject.id}`, JSON.stringify({ model: model.model, provider: model.provider, endpoint: model.endpoint }));
        calls.push(`save:${forProject.id}`);
      },
      selectModel: (model) => { activeModelRoute = `${model.provider}:${model.model}:${model.endpoint}`; calls.push(`select:${model.provider}:${model.model}:${model.endpoint}`); },
      navigateToCoding: () => calls.push("navigate:coding"),
    },
  };
}

const ready = makeEffects();
const readyResult = handoffLocalModelToCodingProject({
  model: selectedModel,
  project,
  availableModels: [selectedModel],
  routeExplicit: true,
  runtimeReady: true,
  inventoryFresh: true,
}, ready.effects);
assert.deepEqual(readyResult, { status: "ready", projectId: project.id, route: "coding" });
assert.equal(ready.activeModelRoute, "Ollama:qwen2.5-coder:7b:http://127.0.0.1:11434");
assert.deepEqual(ready.calls, ["save:project-17", "select:Ollama:qwen2.5-coder:7b:http://127.0.0.1:11434", "navigate:coding"]);
assert.deepEqual(JSON.parse(ready.profile.get("skai.project.model-profile.project-17")), {
  model: selectedModel.model,
  provider: selectedModel.provider,
  endpoint: selectedModel.endpoint,
});

for (const [label, input, expectedRecovery, expectedReason] of [
  ["missing runtime", { model: airLlmModel, project, availableModels: [airLlmModel], routeExplicit: true, runtimeReady: false, inventoryFresh: true }, "marketplace", "runtime-unavailable"],
  ["missing model", { model: selectedModel, project, availableModels: [], routeExplicit: true, runtimeReady: true, inventoryFresh: true }, "discover", "model-unavailable"],
  ["unconfirmed inventory", { model: selectedModel, project, availableModels: [selectedModel], routeExplicit: true, runtimeReady: true, inventoryFresh: false }, "discover", "inventory-unconfirmed"],
  ["missing local endpoint", { model: { ...selectedModel, endpoint: null }, project, availableModels: [{ ...selectedModel, endpoint: null }], routeExplicit: false, runtimeReady: true, inventoryFresh: true }, "discover", "route-unconfirmed"],
]) {
  const blocked = makeEffects();
  const result = handoffLocalModelToCodingProject(input, blocked.effects);
  assert.equal(result.status, "blocked", `${label}: blocked`);
  assert.equal(result.reason, expectedReason, `${label}: reason`);
  assert.equal(result.recovery, expectedRecovery, `${label}: one recovery action`);
  assert.equal(result.projectId, project.id, `${label}: project retained`);
  assert.equal(result.route, "models", `${label}: route retained`);
  assert.equal(blocked.activeModelRoute, "LM Studio:qwen2.5-coder:3b:http://127.0.0.1:1234", `${label}: current local model route retained`);
  assert.deepEqual(blocked.calls, [], `${label}: no selection, navigation, send, download, or fallback`);
  assert.equal(blocked.profile.size, 0, `${label}: no project profile written`);
}

const appRoute = await readFile(resolve(sourceRoot, "apps/desktop/src/app/AppRouteView.tsx"), "utf8");
const modelsPage = await readFile(resolve(sourceRoot, "apps/desktop/src/features/catalog/ModelsPage.tsx"), "utf8");
const codingPage = await readFile(resolve(sourceRoot, "apps/desktop/src/features/coding/CodingPage.tsx"), "utf8");
assert.match(appRoute, /selectedProject=\{state\.selectedProject/);
assert.match(appRoute, /selectedProject=\{state\.selectedProject\}/);
assert.match(appRoute, /onModelChange=\{actions\.onModelChange\}/);
assert.match(modelsPage, /handoffLocalModelToCodingProject\(/);
assert.match(modelsPage, /navigateToCoding: \(\) => onNavigate\("coding"\)/);
assert.match(modelsPage, /runtimeReady: isAirLlmModel\(selected\) \? airLlmReady === true : true/);
assert.match(modelsPage, /routeExplicit: isAirLlmModel\(selected\) \|\| Boolean\(selected\.endpoint && isLocalEndpoint\(selected\.endpoint\)\)/);
assert.match(modelsPage, /inventoryFresh: discoveryState === "success"/);
assert.match(modelsPage, /saveProjectModel: \(project, model\) => localStorage\.setItem\(`skai\.project\.model-profile/);
assert.match(modelsPage, /selectModel: \(\) => onModelChange\(selected\)/);
assert.match(modelsPage, /onClick=\{useModelForSelectedProject\}/);
assert.match(modelsPage, /Selected local model is unavailable/);
assert.match(modelsPage, /Open Marketplace/);
assert.ok(codingPage.includes("localStorage.getItem(`skai.project.model-profile.${selectedProject.id}`)"));
assert.ok(codingPage.includes("localStorage.setItem(projectModelStorageKey, JSON.stringify({ model: match.model, provider: match.provider ?? \"Local API\", endpoint: match.endpoint ?? null }))"));

console.log("Marketplace → selected Coding project handoff: 51 assertions passed (synthetic fixtures; no runtime, send, download, or fallback invoked).");
