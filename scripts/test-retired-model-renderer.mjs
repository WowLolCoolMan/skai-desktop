import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks, stripTypeScriptTypes } from "node:module";
import { test } from "node:test";
import vm from "node:vm";
import {
  exactLocalProvider, isLocalEndpoint, isLocalProvider, isRetiredLocalSelection, localModelRouteError,
  RETIRED_LOCAL_SELECTION_ERROR, withoutRetiredLocalModels,
} from "../apps/desktop/src/services/localOnly.ts";

const sourceRoot = new URL("../apps/desktop/src/", import.meta.url).href;
const hookUrl = new URL("features/chat/useChatWorkspace.ts", sourceRoot);
const shimKey = Symbol.for("skai.fixture.retiredRenderer");
let activeHooks;
globalThis[shimKey] = {
  useState: (...args) => activeHooks.useState(...args),
  useRef: (...args) => activeHooks.useRef(...args),
  useEffect: (...args) => activeHooks.useEffect(...args),
};
const hookShim = "data:text/javascript," + encodeURIComponent('export const { useState, useRef, useEffect } = globalThis[Symbol.for("skai.fixture.retiredRenderer")];');
const voiceShim = "data:text/javascript," + encodeURIComponent("export const currentSpeechGeneration = () => 0; export const selectedVoiceSettings = () => ({}); export const speakNativeResponse = async () => false; export const stopNativeSpeech = () => {};");
const loader = registerHooks({
  resolve(specifier, context, next) {
    if (context.parentURL === hookUrl.href && specifier === "react") return { url: hookShim, shortCircuit: true };
    if (context.parentURL === hookUrl.href && specifier.endsWith("/nativeTts")) return { url: voiceShim, shortCircuit: true };
    if (context.parentURL?.startsWith(sourceRoot) && /^\.\.?(\/[\w.-]+)+$/.test(specifier) && !/\.[mc]?[jt]sx?$/.test(specifier)) return next(specifier + ".ts", context);
    return next(specifier, context);
  },
});
const { useChatWorkspace } = await import(hookUrl.href);
delete globalThis[shimKey];

const endpoint = "http://127.0.0.1:11434/v1";
const text = "Summarize the current project requirements in one concise paragraph.";
const flush = async () => { await new Promise(resolve => setImmediate(resolve)); };

function withStorage(entries, run) {
  const previous = globalThis.localStorage;
  const storage = new Map(entries);
  globalThis.localStorage = {
    getItem: key => storage.get(key) ?? null,
    setItem: (key, value) => storage.set(key, String(value)),
    removeItem: key => storage.delete(key),
  };
  return Promise.resolve().then(() => run(storage)).finally(() => { globalThis.localStorage = previous; });
}

function chatHarness({ retiredSelection, modelRoutePending, provider = "Ollama", model = "local-default", mode = "ChatBot", preferred, hostCodingPreference, history } = {}) {
  const cells = [];
  const effectSlots = [];
  const requests = [];
  const errors = [];
  let cursor = 0;
  let pending = [];
  const callbacks = {
    useState(initial) {
      const index = cursor++;
      if (!Object.hasOwn(cells,index)) cells[index] = typeof initial === "function" ? initial() : initial;
      return [cells[index], value => { cells[index] = typeof value === "function" ? value(cells[index]) : value; }];
    },
    useRef(initial) { const index = cursor++; return cells[index] ??= { current: initial }; },
    useEffect(callback, deps) {
      const index = cursor++;
      if (effectSlots[index]?.every((item, i) => item === deps[i])) return;
      effectSlots[index] = deps;
      pending.push(callback);
    },
  };
  const render = () => {
    cursor = 0;
    activeHooks = callbacks;
    const result = useChatWorkspace({
      request: async (method, params) => {
        requests.push([method,params]);
        if (method === "conversations.list") return { ok: true, result: history ? [history] : [] };
        if (method === "chat.queue.list") return { ok: true, result: [] };
        if (method === "chat.complete") return { ok: true, result: { content: "Synthetic answer", model: params.model, provider: params.provider } };
        if (method === "conversation.save") return { ok: true, result: { id: params.id ?? "fixture-thread" } };
        throw new Error("Unexpected synthetic " + method);
      },
      connection: history ? "ready" : "checking",
      provider, endpoint, model, retiredSelection, modelRoutePending, hostCodingPreference, mode,
      project: null, imageProvider: "comfyui", imageEndpoint: "http://127.0.0.1:8188", imageWorkflow: "",
      onError: error => errors.push(error),
    });
    const queue = pending; pending = [];
    queue.forEach(callback => callback());
    return result;
  };
  return { render, requests, errors, storage: preferred ? [["skai.preferredModels.v1", JSON.stringify(preferred)]] : [] };
}

async function exercise(options, body) {
  const fixture = chatHarness(options);
  const previousWindow = globalThis.window, previousFetch = globalThis.fetch;
  globalThis.window = { skaiAgent: {}, dispatchEvent() {}, addEventListener() {}, removeEventListener() {} };
  globalThis.fetch = () => { throw new Error("No network in renderer fixtures"); };
  try { await withStorage(fixture.storage, () => body(fixture)); }
  finally { globalThis.window = previousWindow; globalThis.fetch = previousFetch; }
}

test("removed aliases and unqualified repo IDs are never selectable; explicit namespaced local IDs remain", () => {
  assert.equal(isLocalProvider("AirLLM"),false);
  assert.equal(exactLocalProvider("retired-local-selection"),null);
  assert.equal(isRetiredLocalSelection(" airLLm ", "fixture"),true);
  assert.equal(isRetiredLocalSelection("retired-local-selection","fixture"),true);
  assert.equal(isRetiredLocalSelection(null,"owner/repo"),true);
  assert.equal(isRetiredLocalSelection("LM Studio","owner/repo"),false);
  assert.equal(isRetiredLocalSelection("Ollama","namespace/model"),false);
  assert.equal(isRetiredLocalSelection("Ollama","hf.co/org/repo:Q4_K_M"),false);
  assert.deepEqual(withoutRetiredLocalModels([
    {model:"owner/repo"}, {provider:"AirLLM",model:"owner/repo"}, {provider:"retired-local-selection",model:"fixture"},
    {provider:"Ollama",model:"namespace/model"}, {provider:"LM Studio",model:"owner/repo"},
  ]),[{provider:"Ollama",model:"namespace/model"},{provider:"LM Studio",model:"owner/repo"}]);
});

test("persisted raw and Host tombstone preferences paint unselected without rewriting storage", async () => {
  for (const provider of ["AirLLM","retired-local-selection"]) {
    const legacy = JSON.stringify({chat:{model:"owner/repo",provider,endpoint:"http://127.0.0.1:9888"}});
    await withStorage([["skai.preferredModels.v1",legacy],["skai.provider","Ollama"],["skai.model","otherwise-valid"],["skai.endpoint",endpoint]],async storage => {
      const url = new URL("app/workspacePreferences.ts",sourceRoot);
      url.search = "fixture=" + provider;
      const {defaultSelectionRetired, defaultModel, defaultEndpoint} = await import(url.href);
      assert.deepEqual([defaultSelectionRetired,defaultModel,defaultEndpoint],[true,"",endpoint]);
      assert.equal(storage.get("skai.preferredModels.v1"),legacy);
    });
  }
});

test("real send hook prevents default-model and retired-provider RPCs before storing a turn", async () => {
  for (const options of [{modelRoutePending:true}, {model:""}, {provider:"AirLLM"}, {provider:"retired-local-selection"}, {retiredSelection:true}]) {
    await exercise(options,async ({render,requests,errors})=>{
      const result=await render().sendMessage(text,[]);
      assert.equal(result,false);
      assert.deepEqual(requests,[]);
      assert.match(errors.at(-1),/model|runtime/i);
    });
  }
});

test("retired Coding, Host coding, rewrite and vision choices do not fall through to the active runtime", async () => {
  const old = {provider:"AirLLM",model:"owner/repo"};
  for (const [options,send] of [
    [{mode:"Coding Agent",preferred:{coding:old}}, view=>view.sendMessage(text,[])],
    [{mode:"Coding Agent",hostCodingPreference:{provider:"retired-local-selection",model:"owner/repo"}}, view=>view.sendMessage(text,[])],
    [{preferred:{vision:old}}, view=>view.sendMessage(text,[{fileName:"fixture.png",mediaType:"image/png",content:"AA=="}])],
    [{preferred:{rewrite:old}}, view=>view.rewritePrompt(text)],
  ]) {
    await exercise(options,async ({render,requests,errors})=>{
      assert.ok([false,null].includes(await send(render())));
      assert.deepEqual(requests,[]);
      assert.match(errors.at(-1),/no longer supported/i);
    });
  }
});

test("a historical removed-model response is intact; retry with a deliberate supported model uses only that route", async () => {
  const history = {id:"fixture-thread",mode:"ChatBot",model:"local-default",modelProvider:"Ollama",messages:[
    {role:"user",content:text},
    {role:"assistant",content:"Old answer",model:"owner/repo",modelProvider:"AirLLM",requestedModel:"owner/repo",requestedModelProvider:"AirLLM"},
  ]};
  await exercise({history},async ({render,requests,errors})=>{
    render(); await flush();
    const view = render();
    assert.equal(view.messages[1].modelProvider,"AirLLM");
    const initialRequests = requests.length;
    await view.retryMessage(1);
    assert.equal(requests.length,initialRequests);
    assert.match(errors.at(-1),/no longer supported/);
    assert.equal(render().messages[1].content,"Old answer");
    await render().retryMessage(1,{model:"namespace/local-model",provider:"Ollama",endpoint});
    const calls = requests.filter(([method])=>method==="chat.complete");
    assert.equal(calls.length,1);
    assert.deepEqual([calls[0][1].provider,calls[0][1].model,calls[0][1].endpoint,calls[0][1].requireExactRoute],["Ollama","namespace/local-model",endpoint,true]);
  });
});

test("valid supported runtime keeps a namespaced model and exact endpoint", async () => {
  await exercise({provider:"LM Studio",model:"owner/repo"},async ({render,requests})=>{
    assert.equal(await render().sendMessage(text,[],false,false,true),true);
    assert.equal(requests.length,1);
    assert.deepEqual([requests[0][0],requests[0][1].provider,requests[0][1].model,requests[0][1].endpoint],["chat.complete","LM Studio","owner/repo",endpoint]);
  });
});

const workspace = readFileSync(new URL("app/useDesktopWorkspace.ts",sourceRoot),"utf8");
const hydrationStart = workspace.indexOf("  useEffect(() => {\n    if (connection !== \"ready\") return;\n    let active = true;\n    const routeRevision");
const hydrationEnd = workspace.indexOf("  }, [connection, markRetiredSelection, request]);",hydrationStart);
const hydrationCode = stripTypeScriptTypes(workspace.slice(hydrationStart,hydrationEnd + "  }, [connection, markRetiredSelection, request]);".length));
test("a deferred settings reply cannot change a newer selection, and a retired startup never borrows a different model", async () => {
  for (const situation of ["retired-response","newer-choice","retired-draft"]) {
    let respond;
    const pending = new Promise(resolve=>{respond=resolve;});
    const mutations=[];
    const revision = {current:0};
    const retired = {current:situation==="retired-draft"};
    const stubs = Object.fromEntries([...workspace.matchAll(/(set[A-Z]\w+)\(/g)].map(([,name])=>[name,value=>mutations.push([name,value])]));
    vm.runInNewContext(hydrationCode,{
      ...stubs, connection:"ready", modelRouteRevision:revision, retiredSelectionRef:retired,
      useEffect: callback=>callback(), request: method=>{assert.equal(method,"settings.get");return pending;},
      isLocalEndpoint,isRetiredLocalSelection,
      LOCAL_ENDPOINT_ERROR:"endpoint",localProviderOrFallback:x=>x,
      markRetiredSelection:()=>mutations.push(["retire"]),
    });
    if (situation==="newer-choice") revision.current++;
    respond({ok:true,result:{provider:situation==="retired-response" ? "retired-local-selection":"Ollama",model:"stored-model",endpoint,codingModelProvider:"retired-local-selection",codingModel:"owner/repo"}});
    await flush();
    assert.equal(mutations.some(([name])=>name==="retire"),situation==="retired-response");
    assert.equal(mutations.some(([name])=>name==="setModel" || name==="setProvider" || name==="setEndpoint"),false);
    assert.equal(mutations.find(([name])=>name==="setHostCodingPreference")[1]?.provider,"retired-local-selection");
  }
});

test.after(()=>loader.deregister());
