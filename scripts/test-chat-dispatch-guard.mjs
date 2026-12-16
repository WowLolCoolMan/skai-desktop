import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { stripTypeScriptTypes } from "node:module";
import vm from "node:vm";
const source = readFileSync(new URL("../apps/desktop/src/features/chat/useChatWorkspace.ts", import.meta.url), "utf8");
const start = source.indexOf("const sendMessage = ");
const middle = source.indexOf("    if (localImageIntent) {", start);
const coding = source.indexOf('    if (mode === "Coding Agent") {', middle);
const end = source.indexOf("    const hasImageAttachment =", coding);
assert.ok(start >= 0 && middle > start && coding > middle && end > coding);
const code = stripTypeScriptTypes(source.slice(start, middle) + source.slice(coding, end) + "\nreturn false; }; sendMessage");
async function scenario(change) {
  let release;
  const save = new Promise(resolve => { release = resolve; });
  const calls = [];
  const modeRef = {current:"Coding Agent"};
  const generation = {current:0};
  const context = {
    mode:"Coding Agent", modeRef, chatGenerationRef:generation, conversationId:"a",
    classifyLocalImageIntent:()=>null, classifyLocalArtifactIntent:()=>null,
    isLocalEndpoint:()=>true, endpoint:"local", stopNativeSpeech:()=>{},
    messages:[], setMessages:()=>{}, setAttachments:()=>{}, setBusy:()=>{}, onError:()=>{},
    saveConversation:()=>save, project:{id:"project-a"}, modelMetadata:undefined, model:"fixture", provider:"Ollama",
    readPreferredModel:()=> "fixture", responseMode:"coding",
    request:async method=>{calls.push(method);return {ok:true,result:{id:"fixture-task"}};},
    formatModelConnectionError:()=> "failed"
  };
  const send = vm.runInNewContext(code, context);
  const pending = send("ordinary message", [], false, false, false, [], false, "tab-a", ()=>calls.push("saved-callback"));
  if (change === "mode") modeRef.current = "ChatBot";
  if (change === "thread") generation.current++;
  release("a");
  await pending;
  return calls;
}
assert.deepEqual(await scenario("mode"), [], "mode switch during save must not dispatch");
assert.deepEqual(await scenario("thread"), [], "thread switch during save must not dispatch");
assert.deepEqual(await scenario("none"), ["saved-callback","tasks.plan","tasks.queue","tasks.execute"]);
console.log("PASS delayed save dispatch ownership, normal Coding and mode/thread switches");

const cancelStart = source.indexOf("const cancelMessage = ");
const cancelEnd = source.indexOf("  const retryLocalArtifactRun =", cancelStart);
const cancelCode = stripTypeScriptTypes(source.slice(cancelStart, cancelEnd) + "\n;cancelMessage");
{
  const calls = [];
  const generation = {current:2};
  const active = {current:{id:"old",generation:1,kind:"chat",activityScope:"a"}};
  const cancel = vm.runInNewContext(cancelCode, {
    activeChatOperationId:active, chatGenerationRef:generation,
    request:async method=>{calls.push(method);return {ok:true,result:{cancelled:true}};},
    stoppedChatOperations:{current:new Set()}, setBusy:()=>calls.push("busy"),
    updateRunActivity:()=>calls.push("activity"), stopNativeSpeech:()=>calls.push("speech"),
    onError:()=>calls.push("error")
  });
  assert.equal(await cancel(), false);
  assert.deepEqual(calls, []);
  assert.equal(active.current.id, "old");
}
console.log("PASS stale Stop ignored before any cancellation or UI mutation");
