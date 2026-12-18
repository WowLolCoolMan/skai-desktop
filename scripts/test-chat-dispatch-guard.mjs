import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { stripTypeScriptTypes } from "node:module";
import vm from "node:vm";
const source = readFileSync(new URL("../apps/desktop/src/features/chat/useChatWorkspace.ts", import.meta.url), "utf8");
const start = source.indexOf("const sendMessage = ");
const middle = source.indexOf("    if (localImageIntent) {", start);
const coding = source.indexOf('    if (mode === "Coding Agent") {', middle);
const end = source.indexOf("    const responseModel =", coding);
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
    retiredSelection:null,modelRoutePending:false,hostCodingPreference:null,localModelRouteError:()=>null,readPreferredLocalModel:()=>null,resolvePreferredLocalRoute:(_,route)=>route,
    isLocalEndpoint:()=>true, endpoint:"local", stopNativeSpeech:()=>{},
    messages:[], setMessages:()=>{}, setAttachments:()=>{}, setBusy:()=>{}, onError:()=>{},
    pendingConversationSendRef:{current:null}, pendingCodingHandoffRef:{current:null}, saveConversation:async (_messages, _id, _model, _overrides, shouldActivate, beforeActivate)=>{const id=await save;if(id&&shouldActivate())beforeActivate?.(id);return id;}, project:{id:"project-a"}, modelMetadata:undefined, model:"fixture", provider:"Ollama",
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
    activeChatOperationId:active, pendingConversationSendRef:{current:null}, pendingCodingHandoffRef:{current:null}, chatGenerationRef:generation,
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

const attachmentStart = source.indexOf("const attachmentRequestIsCurrent = ");
const pickStart = source.indexOf("const pickAttachments = ");
const pickEnd = source.indexOf("  const queueMessage = ", pickStart);
assert.ok(pickStart >= 0 && pickEnd > pickStart);
const attachmentCode = stripTypeScriptTypes(source.slice(attachmentStart < 0 ? pickStart : attachmentStart, pickEnd) + "\n;({pickAttachments, importDroppedFiles})");
const sampleAttachment = {fileName:"a-only.txt", mediaType:"text/plain", content:"Zml4dHVyZQ==", sizeBytes:7};
async function attachmentScenario({kind, delayAt, switchAt, fail = false}) {
  const generation = {current:1};
  const conversation = {current:"thread-a"};
  const mode = {current:"ChatBot"};
  const errors = [];
  let attachments = [{...sampleAttachment, fileName:"existing.txt"}];
  let started, resolve;
  const waiting = new Promise(done => { started = done; });
  const pending = new Promise(done => { resolve = done; });
  const imported = delayAt === "workspace.attachment.extract" ? {...sampleAttachment, fileName:"a-only.pdf"} : sampleAttachment;
  const standard = {
    "workspace.pickFiles": {ok:true,result:{attachments:[imported]}},
    "workspace.importDroppedFiles": {ok:true,result:{attachments:[imported]}},
    "workspace.attachment.extract": {ok:true,result:sampleAttachment}
  };
  const calls = [];
  const harness = vm.runInNewContext(attachmentCode, {
    chatGenerationRef:generation, conversationIdRef:conversation, modeRef:mode,
    request: (method) => { calls.push(method); if (method === delayAt) { started(); return pending; } return Promise.resolve(standard[method]); },
    videoMediaType: () => null, isVideoAttachment: () => false,
    readFileAsBase64: () => { if (delayAt === "browser-read") { started(); return pending; } return Promise.resolve(sampleAttachment.content); },
    setAttachments: (update) => { attachments = update(attachments); },
    onError: (error) => { errors.push(error); }
  });
  const operation = kind === "pick" ? harness.pickAttachments() : harness.importDroppedFiles([{name:sampleAttachment.fileName, type:sampleAttachment.mediaType, size:sampleAttachment.sizeBytes}]);
  await Promise.race([waiting, operation.then(() => assert.fail("fixture did not reach expected async boundary"))]);
  if (switchAt) {
    generation.current++;
    if (switchAt === "b") conversation.current = "thread-b";
    if (switchAt === "mode") { mode.current = "Coding Agent"; generation.current--; }
    if (switchAt === "empty-tab") conversation.current = null;
    attachments = [{...sampleAttachment, fileName:"b-existing.txt"}];
  }
  if (delayAt === "browser-read") resolve(sampleAttachment.content);
  else resolve(fail ? {ok:false, error:{message:"A-only error"}} : standard[delayAt]);
  await operation;
  return {fileNames:Array.from(attachments, value => value.fileName), calls, errors};
}
assert.deepEqual((await attachmentScenario({kind:"pick", delayAt:"workspace.pickFiles", switchAt:"b"})).fileNames, ["b-existing.txt"], "late file picker must not attach A's file to B");
assert.deepEqual((await attachmentScenario({kind:"pick", delayAt:"workspace.attachment.extract", switchAt:"roundtrip"})).fileNames, ["b-existing.txt"], "returning to same conversation id must not reuse an earlier picker");
assert.deepEqual((await attachmentScenario({kind:"drop", delayAt:"workspace.importDroppedFiles", switchAt:"mode"})).fileNames, ["b-existing.txt"], "mode switches must not reuse earlier drops");
assert.deepEqual((await attachmentScenario({kind:"drop", delayAt:"browser-read", switchAt:"empty-tab"})).calls, [], "stale browser read must not start import");
const staleError = await attachmentScenario({kind:"drop", delayAt:"workspace.attachment.extract", switchAt:"b", fail:true});
assert.deepEqual(staleError.errors, [], "an earlier drop's extraction error must not surface in new draft");
assert.deepEqual(staleError.fileNames, ["b-existing.txt"]);
for (const [kind, delayAt] of [["pick","workspace.pickFiles"], ["drop","workspace.importDroppedFiles"]]) {
  const current = await attachmentScenario({kind, delayAt});
  assert.deepEqual(current.fileNames, ["existing.txt", "a-only.txt"], "current draft still accepts attachments");
}
console.log("PASS pending attachment isolation across thread, mode, same-thread roundtrip and new draft; normal picker/drop preserved");
