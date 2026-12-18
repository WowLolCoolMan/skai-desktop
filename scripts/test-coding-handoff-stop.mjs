import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {stripTypeScriptTypes} from "node:module";
import vm from "node:vm";
const source = readFileSync(new URL("../apps/desktop/src/features/chat/useChatWorkspace.ts", import.meta.url), "utf8");
const send = source.indexOf("const sendMessage = ");
const prefixEnd = source.indexOf("    if (localImageIntent) {",send);
const coding = source.indexOf('    if (mode === "Coding Agent") {',prefixEnd);
const codingEnd = source.indexOf("    const responseModel = ",coding);
const stop = source.indexOf("const cancelMessage = ");
const stopEnd = source.indexOf("  const retryLocalArtifactRun = ",stop);
assert.ok(send>=0 && prefixEnd>send && coding>prefixEnd && codingEnd>coding && stop>codingEnd && stopEnd>stop);
const implementation = stripTypeScriptTypes(source.slice(send,prefixEnd)+source.slice(coding,codingEnd)+"\nreturn false; };\n"+source.slice(stop,stopEnd)+"\n({sendMessage,cancelMessage})");
const taskId="a-task-created-for-this-send";
const attachment={fileName:"notes.txt",mediaType:"text/plain",content:"bm90ZXM="};
const norm=(v)=>JSON.parse(JSON.stringify(v));
async function test({holdMethod,action,planError=null,missingPlanId=false,rejectPlan=false,queueFailure=false,cancelFailure=false,cancelMode=null,repeatStop=false}) {
  let startBlocked, releaseBlocked;
  const entered=new Promise(resolve=>startBlocked=resolve);
  const blocked=new Promise(resolve=>releaseBlocked=resolve);
  let busy=false, savedPrompt;
  const calls=[], errors=[];
  const generation={current:10}, mode={current:"Coding Agent"};
  const context={
    mode:"Coding Agent",modeRef:mode,conversationId:"a",chatGenerationRef:generation,
    pendingConversationSendRef:{current:null},pendingCodingHandoffRef:{current:null},
    activeChatOperationId:{current:null},stoppedChatOperations:{current:new Set()},
    classifyLocalImageIntent:()=>null,classifyLocalArtifactIntent:()=>null,isLocalEndpoint:()=>true,
    retiredSelection:null,modelRoutePending:false,hostCodingPreference:null,localModelRouteError:()=>null,readPreferredLocalModel:()=>null,resolvePreferredLocalRoute:(_,route)=>route,
    endpoint:"local",stopNativeSpeech:()=>{},messages:[],
    setMessages:()=>{},setAttachments:()=>{},setBusy:v=>busy=v,onError:e=>{if(e)errors.push(e)},
    project:{id:"project-a"},modelMetadata:undefined,model:"fixture",provider:"Ollama",
    readPreferredModel:()=> "fixture",responseMode:"coding",formatModelConnectionError:(error)=>String(error.message??error),
    saveConversation:async(messages)=>{savedPrompt=norm(messages[0]); return "a";},
    request:async(method,data)=>{
      calls.push([method,norm(data)]);
      if(method===holdMethod){startBlocked();await blocked;}
      if(method==="tasks.plan"&&rejectPlan)throw new Error("fixture transport rejected Plan");
      if(method==="tasks.plan"&&planError)return {ok:false,error:{code:planError,message:"fixture plan failed"}};
      if(method==="tasks.plan"&&missingPlanId)return {ok:true,result:{status:"proposed"}};
      if(method==="tasks.queue"&&queueFailure)return {ok:false,error:{message:"fixture queue failed"}};
      if(method==="tasks.cancel"&&cancelFailure)return {ok:false,error:{message:"fixture could not cancel"}};
      if(method==="tasks.cancel"){
        const result=holdMethod==="tasks.execute"?{id:taskId,status:"running",cancellationRequested:true}:{id:taskId,status:"cancelled"};
        if(cancelMode==="wrong-id")result.id="not-the-task-created-for-this-send";
        if(cancelMode==="missing-ack")delete result.cancellationRequested;
        if(cancelMode==="terminal-not-cancelled")result.status="completed";
        if(cancelMode==="queued-ack")result.status="queued";
        return {ok:true,result};
      }
      return {ok:true,result:{id:taskId}};
    },
  };
  const {sendMessage,cancelMessage}=vm.runInNewContext(implementation,context);
  const submitting=sendMessage("keep this prompt",[attachment],false,false,false,[],false,"tab-a");
  if(holdMethod)await Promise.race([entered,submitting.then(()=>assert.fail("Did not reach "+holdMethod))]);
  const stoppedPromise=action==="stop"?cancelMessage():null;
  if (repeatStop) assert.equal(await cancelMessage(),false,"repeated Stop cannot issue a second cancellation for one send");
  if(action==="switch"){generation.current++;busy="other-thread";}
  if(action==="mode"){mode.current="ChatBot";}
  if(holdMethod==="tasks.execute"&&action==="stop") assert.deepEqual(calls.map(([method])=>method),["tasks.plan","tasks.queue","tasks.execute","tasks.cancel"],"a Stop issued during Execute requests cancellation before its reply");
  releaseBlocked();
  const result={sent:await submitting,stopped:stoppedPromise?await stoppedPromise:null,busy,calls,errors,savedPrompt};
  return result;
}
const cases=[
 [{holdMethod:"tasks.plan",action:"stop"},["tasks.plan","tasks.cancel"],true,true],
 [{holdMethod:"tasks.queue",action:"stop"},["tasks.plan","tasks.queue","tasks.cancel"],true,true],
 [{holdMethod:"tasks.plan",action:"switch"},["tasks.plan","tasks.cancel"],false,null],
 [{holdMethod:"tasks.queue",action:"mode"},["tasks.plan","tasks.queue","tasks.cancel"],false,null],
 ...["HOST_TIMEOUT","REQUEST_FAILED","HOST_WRITE_FAILED","HOST_EXITED","UNKNOWN_PLAN_FAILURE"].map(planError=>
    [{holdMethod:"tasks.plan",action:"stop",planError},["tasks.plan"],true,false]),
 [{holdMethod:"tasks.plan",action:"stop",missingPlanId:true},["tasks.plan"],true,false],
 [{holdMethod:"tasks.plan",action:"stop",rejectPlan:true},["tasks.plan"],true,false],
 ...["HOST_UNAVAILABLE","METHOD_NOT_ALLOWED","INVALID_PARAMS"].map(planError=>
    [{holdMethod:"tasks.plan",action:"stop",planError},["tasks.plan"],true,true]),
 [{holdMethod:"tasks.plan",action:"switch",planError:"HOST_TIMEOUT"},["tasks.plan"],false,null],
 [{holdMethod:"tasks.queue",action:"stop",queueFailure:true},["tasks.plan","tasks.queue","tasks.cancel"],true,true],
 [{holdMethod:"tasks.queue",action:"stop",cancelFailure:true},["tasks.plan","tasks.queue","tasks.cancel"],true,false],
 [{holdMethod:"tasks.execute",action:"stop",repeatStop:true},["tasks.plan","tasks.queue","tasks.execute","tasks.cancel"],true,true],
 [{holdMethod:"tasks.execute",action:"stop",cancelMode:"queued-ack"},["tasks.plan","tasks.queue","tasks.execute","tasks.cancel"],true,true],
 ...["wrong-id","missing-ack","terminal-not-cancelled"].map(cancelMode=>
    [{holdMethod:"tasks.execute",action:"stop",cancelMode},["tasks.plan","tasks.queue","tasks.execute","tasks.cancel"],true,false]),
 [{},["tasks.plan","tasks.queue","tasks.execute"],true,null],
];
for(const [config,methods,sent,stopped] of cases) {
 const receipt=await test(config);
 assert.deepEqual(receipt.calls.map(([method])=>method),methods,JSON.stringify({config,receipt}));
 assert.equal(receipt.sent,sent,JSON.stringify(config));
 assert.equal(receipt.stopped,stopped,JSON.stringify(config));
 assert.equal(receipt.savedPrompt?.content,"keep this prompt");assert.deepEqual(receipt.savedPrompt?.attachments,[attachment]);
 assert.equal(receipt.busy,config.action==="switch"?"other-thread":false);
 for(const [method,params] of receipt.calls) if(method==="tasks.cancel") assert.deepEqual(params,{id:taskId});
 if(config.cancelFailure || config.cancelMode && stopped===false) {
  assert.equal(receipt.errors.length,1);
  assert.match(receipt.errors[0],/Cancellation could not be confirmed.*Coding Activity/);
 }
 else if (config.action==="stop" && stopped===false) {
  assert.equal(receipt.errors.length,1);
  assert.match(receipt.errors[0],/plan was saved.*Coding Activity/);
 } else assert.deepEqual(receipt.errors,[]);
}

function deferred() {
  let resolve;
  const promise = new Promise(done=>{resolve=done});
  return {promise,resolve};
}

async function testOverlap({ olderReachedQueue, newFinishesFirst }) {
  const firstEntered=deferred(), firstGate=deferred(), otherEntered=deferred(), otherGate=deferred();
  const generation={current:20};
  const calls=[],saved=[];
  let busy=false;
  const context = {
    mode:"Coding Agent",modeRef:{current:"Coding Agent"},conversationId:"first",
    chatGenerationRef:generation,pendingConversationSendRef:{current:null},pendingCodingHandoffRef:{current:null},
    activeChatOperationId:{current:null},stoppedChatOperations:{current:new Set()},
    classifyLocalImageIntent:()=>null,classifyLocalArtifactIntent:()=>null,isLocalEndpoint:()=>true,
    retiredSelection:null,modelRoutePending:false,hostCodingPreference:null,localModelRouteError:()=>null,readPreferredLocalModel:()=>null,resolvePreferredLocalRoute:(_,route)=>route,
    endpoint:"local",stopNativeSpeech:()=>{},messages:[],setMessages:()=>{},setAttachments:()=>{},
    setBusy:v=>busy=v,onError:e=>{if(e)assert.fail(e)},project:{id:"project-a"},modelMetadata:undefined,
    model:"fixture",provider:"Ollama",readPreferredModel:()=>"fixture",responseMode:"coding",
    formatModelConnectionError:()=>"fixture error",
    saveConversation:async(messages,id)=>{saved.push([id,norm(messages[0])]);return id;},
    request:async(method,params)=>{
      const id=method==="tasks.plan"?params.conversationId:params.id;
      calls.push([method,id]);
      const olderStage=olderReachedQueue?"tasks.queue":"tasks.plan";
      if(id==="first"&&method===olderStage){firstEntered.resolve();await firstGate.promise;}
      if(id==="second"&&method==="tasks.queue"){otherEntered.resolve();await otherGate.promise;}
      return {ok:true,result:{id,status:method==="tasks.cancel"?"cancelled":"queued"}};
    }
  };
  const {sendMessage,cancelMessage}=vm.runInNewContext(implementation,context);
  const firstSending=sendMessage("first prompt",[attachment]);
  await Promise.race([firstEntered.promise,firstSending.then(()=>assert.fail("First task did not pause"))]);
  const firstStop=cancelMessage();
  generation.current++;
  context.conversationId="second";
  const newerAttachment={...attachment,fileName:"other.txt"};
  const otherSending=sendMessage("second prompt",[newerAttachment]);
  await Promise.race([otherEntered.promise,otherSending.then(()=>assert.fail("Second task did not pause"))]);
  if(newFinishesFirst) {
    otherGate.resolve();
    assert.equal(await otherSending,true);
    firstGate.resolve();
  } else {
    firstGate.resolve();
    assert.equal(await firstSending,false);
    assert.equal(busy,true,"older send finishing must not clear busy for the current send");
    otherGate.resolve();
  }
  assert.equal(await firstSending,false);
  assert.equal(await firstStop,false,"older Stop must not report UI ownership");
  assert.equal(await otherSending,true);
  assert.equal(busy,false);
  assert.deepEqual(calls.filter(([method])=>method==="tasks.cancel"),[["tasks.cancel","first"]]);
  assert.deepEqual(calls.filter(([method])=>method==="tasks.execute"),[["tasks.execute","second"]]);
  assert.deepEqual(saved.map(([id,msg])=>[id,msg.content,msg.attachments]),[
    ["first","first prompt",[attachment]],["second","second prompt",[newerAttachment]]
  ]);
}
for (const olderReachedQueue of [false,true]) {
  for (const newFinishesFirst of [false,true]) await testOverlap({olderReachedQueue,newFinishesFirst});
}

{
  const calls=[];
  const generation={current:3};
  const oldChat={id:"live-chat",generation:3,kind:"chat",activityScope:"active"};
  const {cancelMessage}=vm.runInNewContext(implementation,{
    pendingConversationSendRef:{current:null},pendingCodingHandoffRef:{current:null},
    activeChatOperationId:{current:oldChat},chatGenerationRef:generation,stoppedChatOperations:{current:new Set()},
    setBusy:()=>{},updateRunActivity:()=>{},stopNativeSpeech:()=>{},onError:()=>{},
    request:async (method,params)=>{calls.push([method,norm(params)]);return {ok:true,result:{cancelled:true}};}
  });
  assert.equal(await cancelMessage(),true);
  assert.deepEqual(calls,[["chat.cancel",{operationId:"live-chat"}]]);
}

console.log("PASS Coding handoff Stop (28 cases): no late Execute after plan/queue, exact active cancellation, out-of-order old/new ownership, prompt/attachments preserved, and existing Chat cancel routing.");