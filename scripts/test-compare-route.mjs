import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { stripTypeScriptTypes } from "node:module";
import vm from "node:vm";
import { isAirLlmProvider, isLocalProvider, isLocalEndpoint, LOCAL_ENDPOINT_ERROR } from "../apps/desktop/src/services/localOnly.ts";

const source = readFileSync(new URL("../apps/desktop/src/app/useDesktopWorkspace.ts", import.meta.url), "utf8");
const host = readFileSync(new URL("../services/agent-host/Protocol/AgentHostLoop.Chat.cs", import.meta.url), "utf8");
const compareStart = source.indexOf("  const compareModel = async");
const compareEnd = source.indexOf("  const saveSettings = async", compareStart + 1);
assert.ok(compareStart >= 0 && compareEnd > compareStart);
const compareCode = stripTypeScriptTypes(source.slice(compareStart, compareEnd) + "\n;compareModel");
const endpoint = "http://127.0.0.1:10888/v1";
const model = "fixture-model";
const provider = "Ollama";
const selected = { model, provider, endpoint, contextLength: 32768 };
const matching = { model, provider, endpoint, fallback: false, content: "a verified response" };

async function callCompare({ result, error, selection = selected } = {}) {
  const calls = [];
  const compare = vm.runInNewContext(compareCode, {
    isAirLlmProvider, isLocalProvider, isLocalEndpoint, LOCAL_ENDPOINT_ERROR, endpoint,
    airLlmAutoFallbackEnabled: true,
    request: async (method, params) => {
      calls.push({ method, params });
      return error ? { ok: false, error: { message: error } } : { ok: true, result };
    }
  });
  const returned = await compare(selection, "The same comparison prompt").catch(error => error);
  return { calls, returned };
}

const inappropriateFallback = await callCompare({ result: { ...matching, provider: "AirLLM", fallback: true, content: "wrong runtime" } });
assert.equal(typeof inappropriateFallback.returned, "object", "Reject a fallback even if the user's normal Chat allows fallback");
const exact = await callCompare({ result: matching });
assert.equal(exact.returned, matching.content);
assert.equal(exact.calls.length, 1);
assert.equal(exact.calls[0].method, "chat.complete");
assert.equal(exact.calls[0].params.requireExactRoute, true);
assert.equal(exact.calls[0].params.provider, provider);
assert.equal(exact.calls[0].params.model, model);
assert.equal(exact.calls[0].params.endpoint, endpoint);
assert.equal(exact.calls[0].params.messages[0].content, "The same comparison prompt");

for (const result of [
  null,
  { ...matching, provider: "LM Studio" },
  { ...matching, model: "fixture-other" },
  { ...matching, endpoint: "http://127.0.0.1:10889/v1" },
  { ...matching, endpoint: "https://fixture.invalid/v1" },
  { ...matching, provider: undefined },
  { ...matching, model: undefined },
  { ...matching, endpoint: undefined },
  { ...matching, fallback: undefined },
  { ...matching, fallback: "false" },
  { ...matching, fallback: true },
  { ...matching, content: "" },
  { ...matching, content: "   " },
  { ...matching, content: { text: "unverified" } }
]) {
  assert.equal(typeof (await callCompare({ result })).returned, "object", "Never accept a missing, mismatched, fallback or unusable receipt");
}

for (const selection of [
  { ...selected, endpoint: "https://fixture.invalid" },
  { ...selected, endpoint: null },
  { ...selected, provider: "Hosted provider" },
  { ...selected, provider: undefined },
  { ...selected, model: " " }
]) {
  const blocked = await callCompare({ selection, result: matching });
  assert.equal(blocked.calls.length, 0);
  assert.equal(typeof blocked.returned, "object");
}

const alternateProvider = "LocalAI / llama.cpp";
const alternate = await callCompare({
  selection: { ...selected, provider: alternateProvider },
  result: { ...matching, provider: alternateProvider }
});
assert.equal(alternate.calls[0].params.provider, alternateProvider, "Discovered local transport retains its own provider identity");
assert.equal(alternate.returned, matching.content);

const explicitlyLocalProcess = await callCompare({
  selection: { model, provider:"AirLLM", endpoint:null },
  result: { ...matching, provider:"AirLLM", endpoint:null }
});
assert.equal(explicitlyLocalProcess.returned, matching.content, "An explicitly selected AirLLM process is not a fallback; it has no HTTP result route");

const unavailable = await callCompare({ error:"Selected runtime unavailable" });
assert.equal(unavailable.returned.message, "Selected runtime unavailable");
assert.equal(unavailable.calls.length, 1);

assert.match(host, /!requireExactRoute && !BenchmarkExecutionPolicy\.Enabled && storedSettings\.AirLlmAutoFallbackEnabled/);
assert.match(host, /isLocalSupportPersona \|\| requireExactRoute \? SupportLoopbackHttp : null/);
assert.match(host, /requireReportedModel: requireExactRoute/);
assert.match(host, /endpoint = requireExactRoute && !explicitAirLlm && !usedFallback \? settings\.Endpoint : null/);
console.log("PASS strict Compare: exact receipt, explicit local process, no fallback, no wrong-route content, old or malformed receipt rejected");
