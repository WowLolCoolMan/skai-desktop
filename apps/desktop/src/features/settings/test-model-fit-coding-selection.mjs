import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { planModelFit } from "./model-fit-planner.mjs";
import {
  modelFitCodingQueueMatches,
  modelFitCodingIdentityMatches,
  readModelFitCodingPreference,
  resolveModelFitCodingSelection,
} from "./model-fit-coding-selection.mjs";

const chat = { model: "chat-small", provider: "Ollama", endpoint: "http://localhost:11434" };

test("the saved Coding preference becomes the exact planner and queue identity", () => {
  const saved = readModelFitCodingPreference(JSON.stringify({
    chat: { model: "other-chat", provider: "Local API" },
    coding: { model: "code-large", provider: "LM Studio", endpoint: "http://127.0.0.1:1234/v1" },
  }));
  const selection = resolveModelFitCodingSelection(chat, saved);
  const roles = [{ role: "coding", runtime: selection.provider, modelId: selection.model }];
  const queued = { workType: "coding", route: "coding", endpoint: selection.endpoint, roles };

  assert.deepEqual(selection, {
    model: "code-large",
    provider: "LM Studio",
    endpoint: "http://127.0.0.1:1234/v1",
    source: "coding",
  });
  assert.equal(modelFitCodingIdentityMatches(roles, selection), true);
  assert.equal(modelFitCodingQueueMatches(queued, selection, selection.endpoint), true);
  assert.equal(modelFitCodingQueueMatches(queued, { ...selection, model: "other-model" }, selection.endpoint), false);
  assert.equal(modelFitCodingQueueMatches(queued, { ...selection, provider: "Ollama" }, selection.endpoint), false);
  assert.equal(modelFitCodingQueueMatches(queued, selection, "http://localhost:11434"), false);
  assert.equal(modelFitCodingQueueMatches({ ...queued, route: "chat" }, selection, selection.endpoint), false);
});

test("missing preferences follow Chat, while malformed explicit choices never inherit Chat routing", () => {
  assert.equal(readModelFitCodingPreference("not-json"), null);
  assert.deepEqual(resolveModelFitCodingSelection(chat, readModelFitCodingPreference("{}")), {
    model: "chat-small",
    provider: "Ollama",
    endpoint: "http://localhost:11434",
    source: "chat",
  });
  assert.deepEqual(resolveModelFitCodingSelection(chat, { model: "code-only" }), {
    model: "code-only",
    provider: "unknown",
    endpoint: null,
    source: "coding",
  });
});

test("the settings planner uses the saved Coding identity and leaves explicit release manual", () => {
  const ui = readFileSync(new URL("./ModelFitSettings.tsx", import.meta.url), "utf8");
  assert.match(ui, /currentRoles\(props, currentCodingSelection\)/);
  assert.match(ui, /base\("coding", codingSelection\.provider, codingSelection\.model, 1\)/);
  assert.match(ui, /const currentCodingSelection = codingSelectionFor\(props\)/);
  assert.match(ui, /modelFitCodingIdentityMatches\(plan\.roles, currentCodingSelection\)/);
  assert.match(ui, /modelFitCodingQueueMatches\(item, currentCodingSelection, endpoint\)/);
  assert.match(ui, /const latestCodingSelection = codingSelectionFor\(props\)/);
  assert.match(ui, /modelFitCodingQueueMatches\(item, latestCodingSelection, latestEndpoint\)/);
  assert.match(ui, /window\.skaiAgent\?\.request\("model\.fit\.queue\.release"/);
  assert.match(ui, /Ready to copy below for an explicit local start; no work was started\./);
  assert.doesNotMatch(ui, /tasks\.execute/);
});

test("Coding queue admission fails closed when provider or endpoint is not local", () => {
  const ui = readFileSync(new URL("./ModelFitSettings.tsx", import.meta.url), "utf8");
  assert.match(ui, /function codingRouteIsLocal\(selection: CodingSelection\)/);
  assert.match(ui, /isLocalProvider\(selection\.provider\)/);
  assert.match(ui, /isLocalEndpoint\(selection\.endpoint\)/);
  assert.match(ui, /selectedWorkType === "coding" && !codingRouteIsLocal\(codingSelection\)/);
});

test("selected Coding stays assigned under headroom pressure and remains queued for manual release", () => {
  const GiB = 1024 ** 3;
  const selection = resolveModelFitCodingSelection(chat, {
    model: "code-large",
    provider: "FixtureGPU",
    endpoint: "http://127.0.0.1:1234/v1",
  });
  const pressure = planModelFit({
    roles: {
      coding: {
        enabled: true,
        sessionsToAdmit: 1,
        model: {
          runtime: selection.provider,
          id: selection.model,
          placement: { mode: "gpu", weightRamBytes: 8 * GiB, weightVramBytes: 12 * GiB, weightEvidence: "estimated" },
          contextCachePerSession: { ramBytes: 2 * GiB, vramBytes: 2 * GiB },
          contextEvidence: "estimated",
          peakBuffersPerSession: { ramBytes: GiB, vramBytes: GiB },
          peakEvidence: "estimated",
        },
      },
    },
    hardware: {
      capturedAtUtc: "2026-12-11T20:00:00Z",
      ramAvailableBytes: 5 * GiB,
      gpu: { availableBytes: 8 * GiB, availabilityScope: "system-free" },
      runtime: { loadedModelsKnown: true, loadedModels: [] },
    },
    engineCapabilities: { FixtureGPU: { gpuExecution: true } },
    evaluatedAtUtc: "2026-12-11T20:00:10Z",
  });
  const coding = pressure.roles.find((role) => role.role === "coding");
  const ui = readFileSync(new URL("./ModelFitSettings.tsx", import.meta.url), "utf8");

  assert.equal(pressure.state, "pressure");
  assert.equal(pressure.suggestion, "queue");
  assert.equal(coding.runtime, selection.provider);
  assert.equal(coding.modelId, selection.model);
  assert.match(ui, /plan && plan.state !== "fits"/);
  assert.match(ui, /model\.fit\.queue\.enqueue/);
  assert.doesNotMatch(ui, /tasks\.execute/);
});
