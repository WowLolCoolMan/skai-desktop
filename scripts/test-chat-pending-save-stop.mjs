import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {stripTypeScriptTypes} from "node:module";
import vm from "node:vm";

const source = readFileSync(new URL("../apps/desktop/src/features/chat/useChatWorkspace.ts", import.meta.url), "utf8");
const sendStart = source.indexOf("const sendMessage = ");
const sendPrefaceEnd = source.indexOf("    if (localImageIntent) {", sendStart);
const codingStart = source.indexOf('    if (mode === "Coding Agent") {', sendPrefaceEnd);
const codingEnd = source.indexOf("    const responseModel = ", codingStart);
const cancelStart = source.indexOf("const cancelMessage = ");
const cancelEnd = source.indexOf("  const retryLocalArtifactRun = ", cancelStart);
assert.ok(sendStart >= 0 && sendPrefaceEnd > sendStart && codingStart > sendPrefaceEnd && codingEnd > codingStart && cancelStart > codingEnd && cancelEnd > cancelStart);
const code = stripTypeScriptTypes(
  source.slice(sendStart, sendPrefaceEnd) +
  source.slice(codingStart, codingEnd) +
  '    await request("chat.complete"); setBusy(false); return true;\n};\n' +
  source.slice(cancelStart, cancelEnd) + "\n({sendMessage, cancelMessage})");
const attachment = { fileName:"notes.txt", mediaType:"text/plain", content:"bm90ZXM=" };
async function scenario({mode, stop=false, switchThread=false, saveFailed=false, rejectSave=false, id="original"}) {
  let settleSave, failSave;
  const holdSave = new Promise((resolve, reject) => { settleSave = resolve; failSave = reject; });
  const calls = [];
  let busy; let committed;
  const generation = {current:0};
  const activeOperation = {current:null};
  const context = {
    mode, modeRef:{current:mode}, chatGenerationRef:generation, conversationId:id,
    pendingConversationSendRef:{current:null}, pendingCodingHandoffRef:{current:null}, activeChatOperationId:activeOperation,
    retiredSelection:null,modelRoutePending:false,hostCodingPreference:null,localModelRouteError:()=>null,readPreferredLocalModel:()=>null,resolvePreferredLocalRoute:(_,route)=>route,
    classifyLocalImageIntent:()=>null, classifyLocalArtifactIntent:()=>null, isLocalEndpoint:()=>true,
    endpoint:"local", stopNativeSpeech:()=>{}, stoppedChatOperations:{current:new Set()},
    updateRunActivity:()=>{}, messages:[], setMessages:()=>{}, setAttachments:()=>{},
    setBusy:(now)=>{busy=now;}, onError:()=>{}, project:{id:"project-a"},
    modelMetadata:undefined, model:"fixture", provider:"Ollama", readPreferredModel:()=> "fixture",
    responseMode:"coding", formatModelConnectionError:()=>"fixture error",
    saveConversation:async (messages, _id, _model, _overrides, shouldActivate, beforeActivate)=>{ calls.push("conversation.save"); const saved = await holdSave; if(saved) { committed=messages[0]; if(shouldActivate()) beforeActivate?.(saved); } return saved; },
    request:async (method)=>{calls.push(method);return {ok:true,result:{id:"fixture-task",cancelled:true}};}
  };
  const {sendMessage,cancelMessage}=vm.runInNewContext(code,context);
  const sending = sendMessage("Keep this prompt", [attachment], false, false, false, [], false, "tab-a", (saved) => calls.push("saved:"+saved));
  assert.equal(busy,true);
  const stopping = stop ? cancelMessage() : null;
  if(switchThread){generation.current++;busy="new thread";}
  const expectedId=id??"created";
  if (rejectSave) failSave(new Error("Fixture save rejected"));
  else settleSave(saveFailed?null:expectedId);
  const sent=await sending;
  const stopped=stopping?await stopping:null;
  return {calls,busy,stopped,sent,committed,expectedId};
}
const cases = [
  { mode:"Coding Agent", stop:true },
  { mode:"ChatBot", stop:true, id:null },
  { mode:"ChatBot", stop:true, switchThread:true },
  { mode:"ChatBot", stop:true, saveFailed:true },
  { mode:"ChatBot", stop:true, rejectSave:true },
  { mode:"Coding Agent", stop:false },
  { mode:"ChatBot", stop:false }
];
for (const config of cases) {
  const receipt = await scenario(config);
  const {calls,busy,stopped,sent,committed,expectedId}=receipt;
  if(config.stop) {
    assert.deepEqual(calls, config.switchThread || config.saveFailed || config.rejectSave ? ["conversation.save"] : ["conversation.save","saved:"+expectedId], JSON.stringify({config,receipt}));
    assert.equal(stopped, !config.switchThread);
    assert.equal(sent, !config.switchThread && !config.saveFailed && !config.rejectSave);
  } else {
    assert.equal(sent,true);
    assert.deepEqual(calls, config.mode==="Coding Agent" ?
      ["conversation.save","saved:"+expectedId,"tasks.plan","tasks.queue","tasks.execute"] :
      ["conversation.save","saved:"+expectedId,"chat.complete"]);
  }
  if (!config.saveFailed && !config.rejectSave) {
    assert.equal(committed?.content,"Keep this prompt");
    assert.deepEqual(committed?.attachments,[attachment]);
  }
  assert.equal(busy,config.switchThread?"new thread":false);
}
console.log("PASS pending save Stop avoids all model/task dispatch and preserves the saved prompt/attachment; failed saves not acknowledged; stale Stop does not mutate another workspace; ordinary send still dispatches (7 cases).");
