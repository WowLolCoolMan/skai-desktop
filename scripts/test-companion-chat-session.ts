import assert from "node:assert/strict";
import {
  COMPANION_CHAT_PERSONA_ID,
  createCompanionChatSession,
  type CompanionChatRequest,
  type CompanionChatResponse,
  type CompanionChatTransport,
} from "../apps/desktop/src/features/companion/companionChatSession.ts";

class Deferred<T> {
  promise: Promise<T>;
  resolve!: (value: T) => void;
  reject!: (error: unknown) => void;
  constructor() { this.promise = new Promise<T>((resolve, reject) => { this.resolve = resolve; this.reject = reject; }); }
}

const flush = async () => { for (let i = 0; i < 5; i += 1) await new Promise<void>((resolve) => setImmediate(resolve)); };
const user = (text: string) => ({ id: "u", role: "you" as const, text });
const result = (model = "qwen3:4b", provider = "Ollama", content = "A local reply."): CompanionChatResponse => ({
  ok: true, result: { model, provider, fallback: false, content },
});

function transport(options: {
  complete?: (request: CompanionChatRequest) => Promise<CompanionChatResponse>;
  cancel?: (operationId: string) => Promise<{ ok: boolean }>;
} = {}) {
  const requests: CompanionChatRequest[] = [];
  const cancels: string[] = [];
  const value: CompanionChatTransport = {
    async complete(request) { requests.push(request); return options.complete ? options.complete(request) : result(request.model, request.provider); },
    async cancel(operationId) { cancels.push(operationId); return options.cancel ? options.cancel(operationId) : { ok: true }; },
  };
  return { value, requests, cancels };
}

async function exactLocalRequestExcludesProjectJournalContext() {
  const t = transport();
  const session = createCompanionChatSession({ transport: t.value, createOperationId: () => "op-local-1" });
  const sent = await session.send({
    provider: "Ollama", endpoint: "http://127.0.0.1:11434/v1", model: "qwen3:4b",
    messages: [
      { id: "prior-companion", role: "you", text: "prior companion message marker" },
      { id: "journal", role: "skai", text: "project journal marker", sourceProjectId: "project-1", sourceRunId: "run-1" },
      user("What can you help me with?"),
    ],
  });
  assert.deepEqual(sent, { status: "completed", reply: "A local reply." });
  assert.equal(t.requests.length, 1);
  const request = t.requests[0];
  assert.deepEqual(Object.keys(request).sort(), ["endpoint", "maxTokens", "messages", "model", "operationId", "personaId", "provider", "responseMode"].sort());
  assert.equal(request.personaId, COMPANION_CHAT_PERSONA_ID);
  assert.equal(request.model, "qwen3:4b");
  assert.equal(request.provider, "Ollama");
  assert.equal(request.endpoint, "http://127.0.0.1:11434/v1");
  assert.deepEqual(request.messages, [
    { role: "user", content: "prior companion message marker" },
    { role: "user", content: "What can you help me with?" },
  ]);
  const payloadText = JSON.stringify(request);
  assert.equal(payloadText.includes("project journal marker"), false);
  assert.equal(payloadText.includes("project-1"), false);
  assert.equal(payloadText.includes("prior companion message marker"), true, "only Companion conversation history is retained as context");
  assert.equal("projectId" in request, false);
  assert.equal("skills" in request, false);
  assert.equal("apiKey" in request, false);
  assert.equal("streamResponse" in request, false);
}

async function cloudAndRemoteRoutesFailBeforeTransport() {
  const t = transport();
  const session = createCompanionChatSession({ transport: t.value, createOperationId: () => "op-invalid" });
  const remoteProvider = await session.send({ provider: "AirLLM", endpoint: "http://127.0.0.1:11434/v1", model: "qwen3:4b", messages: [user("hello")] });
  const remoteEndpoint = await session.send({ provider: "Ollama", endpoint: "https://models.example.test/v1", model: "qwen3:4b", messages: [user("hello")] });
  assert.equal(remoteProvider.status, "failed");
  assert.equal(remoteEndpoint.status, "failed");
  assert.equal(t.requests.length, 0, "invalid routes are rejected before transport is called");
}

async function cancelAndLateReplyCannotLeakIntoTheNextSend() {
  const first = new Deferred<CompanionChatResponse>();
  let completionCount = 0;
  const t = transport({ complete: (request) => completionCount++ === 0 ? first.promise : Promise.resolve(result(request.model, request.provider, "second reply")) });
  const session = createCompanionChatSession({ transport: t.value, createOperationId: () => `op-${t.requests.length + 1}` });
  const original = session.send({ provider: "Ollama", endpoint: "http://localhost:11434/v1", model: "qwen3:4b", messages: [user("first prompt")] });
  await flush();
  assert.equal(t.requests.length, 1);
  assert.deepEqual(await session.send({ provider: "Ollama", endpoint: "http://localhost:11434/v1", model: "qwen3:4b", messages: [user("overlap")] }), { status: "busy" });
  assert.equal(await session.cancel(), true);
  assert.deepEqual(t.cancels, ["op-1"]);
  assert.deepEqual(await original, { status: "cancelled" });
  first.resolve(result("qwen3:4b", "Ollama", "stale reply"));
  await flush();
  const next = await session.send({ provider: "Ollama", endpoint: "http://localhost:11434/v1", model: "qwen3:4b", messages: [user("second prompt")] });
  assert.deepEqual(next, { status: "completed", reply: "second reply" });
  assert.equal(t.requests.length, 2);
}

async function localFailureAndRouteMismatchNeverTriggerFallback() {
  let calls = 0;
  const t = transport({ complete: async () => { calls += 1; return { ok: false, error: { message: "Local endpoint refused the request." } }; } });
  const session = createCompanionChatSession({ transport: t.value, createOperationId: () => "op-failure" });
  const failure = await session.send({ provider: "Ollama", endpoint: "http://127.0.0.1:11434/v1", model: "qwen3:4b", messages: [user("hello")] });
  assert.deepEqual(failure, { status: "failed", message: "Local endpoint refused the request." });
  assert.equal(calls, 1);
  assert.equal(t.requests.length, 1, "a local failure is not retried against another provider");

  const mismatch = transport({ complete: async () => result("qwen3:14b", "Ollama") });
  const mismatchSession = createCompanionChatSession({ transport: mismatch.value, createOperationId: () => "op-mismatch" });
  const rejected = await mismatchSession.send({ provider: "Ollama", endpoint: "http://localhost:11434/v1", model: "qwen3:4b", messages: [user("hello")] });
  assert.equal(rejected.status, "failed", "a result for a different model is discarded");
  assert.equal(mismatch.requests.length, 1);

  const fallback = transport({ complete: async () => ({ ok: true, result: { model: "qwen3:4b", provider: "Ollama", fallback: true, content: "cloud reply" } }) });
  const fallbackSession = createCompanionChatSession({ transport: fallback.value, createOperationId: () => "op-fallback" });
  const fallbackRejected = await fallbackSession.send({ provider: "Ollama", endpoint: "http://localhost:11434/v1", model: "qwen3:4b", messages: [user("hello")] });
  assert.equal(fallbackRejected.status, "failed", "a route that reports fallback is rejected");
  assert.equal(fallback.requests.length, 1);
}

await exactLocalRequestExcludesProjectJournalContext();
await cloudAndRemoteRoutesFailBeforeTransport();
await cancelAndLateReplyCannotLeakIntoTheNextSend();
await localFailureAndRouteMismatchNeverTriggerFallback();
console.log("Companion chat session passed: exact local route, Support guard, isolated context, one reply, project-summary exclusion, cancel/stale suppression, local failure, and no fallback");
