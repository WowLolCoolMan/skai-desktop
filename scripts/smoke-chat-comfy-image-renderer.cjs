const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { pathToFileURL } = require('node:url');
const { invokeFunctionFromRawCdp } = require("./lib/cdp-function-call.cjs");

async function main() {
  const root = path.resolve(__dirname, '..');
  const desktop = path.join(root, 'apps/desktop');
  const html = path.join(desktop, `chat-comfy-image-smoke-${process.pid}.html`);
  const profile = path.join(root, '.tmp', `chat-comfy-image-edge-${process.pid}`);
  const evidence = path.resolve(process.env.SKAI_CHAT_IMAGE_EVIDENCE || path.join(root, '.tmp/skai-ui-loop/chat-comfy-image-3bdde2d'));
  fs.mkdirSync(profile, { recursive: true });
  fs.mkdirSync(evidence, { recursive: true });
  const workflow = JSON.stringify({
    '1': { class_type: 'CheckpointLoaderSimple', inputs: { ckpt_name: 'fixture-sdxl.safetensors' } },
    '2': { class_type: 'CLIPTextEncode', inputs: { text: '{{prompt}}', clip: ['1', 1] } },
    '3': { class_type: 'CLIPTextEncode', inputs: { text: '', clip: ['1', 1] } },
    '4': { class_type: 'EmptyLatentImage', inputs: { width: 512, height: 512, batch_size: 1 } },
    '5': { class_type: 'KSampler', inputs: { model: ['1', 0], positive: ['2', 0], negative: ['3', 0], latent_image: ['4', 0], steps: 24, cfg: 6, denoise: 1 } },
    '6': { class_type: 'VAEDecode', inputs: { samples: ['5', 0], vae: ['1', 2] } },
    '7': { class_type: 'SaveImage', inputs: { filename_prefix: 'Skai', images: ['6', 0] } },
  });
  const png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/pXcAAAAASUVORK5CYII=';
  fs.writeFileSync(html, `<!doctype html><meta charset="utf-8"><style>html,body,#root{width:100%;height:100%;margin:0;overflow:hidden}#root{height:calc(100vh - 56px)}#root>.app-content-chat{height:100%}</style><div id="root"></div><script id="fixture-workflow" type="application/json">${workflow.replace(/</g, "\\u003c")}</script><script type="module">
    import React, {useState} from 'react'; import {createRoot} from 'react-dom/client'; import {flushSync} from 'react-dom';
    import '/src/design-system/tokens.css'; import '/src/styles.css'; import '/src/design-system/essential-text.css';
    import {ChatComposer} from '/src/features/chat/ChatComposer.tsx'; import {ChatMessageList} from '/src/features/chat/ChatMessageList.tsx'; import {useChatWorkspace} from '/src/features/chat/useChatWorkspace.ts'; import {chatRunActivityScopeKey} from '/src/features/chat/chatRunActivity.ts';
    const root=createRoot(document.querySelector('#root')); const imageRuns=new Map(); let sequence=0; window.__calls=[]; window.__errors=[]; window.__status='success'; window.__sentDraft=''; window.__mode='ChatBot'; window.__tab='fixture-tab'; window.__downloads=[]; window.__imageProvider='comfyui'; window.__imageEndpoint='http://127.0.0.1:8188'; window.__imageWorkflow=JSON.parse(document.querySelector("#fixture-workflow").textContent); const blobStore=new Map(); const originalCreateObjectURL=URL.createObjectURL.bind(URL); URL.createObjectURL=blob=>{const url=originalCreateObjectURL(blob);blobStore.set(url,blob);return url;}; HTMLAnchorElement.prototype.click=function(){window.__downloads.push({url:this.href,fileName:this.download});};
    window.skaiAgent={request:async(method,params={})=>method==='skills.list'?{ok:true,result:[]}:method==='runtime.health'?{ok:true,result:{}}:{ok:true,result:{}},onProgress:()=>()=>{}};
    const readSaved=()=>{try{return JSON.parse(localStorage.getItem('fixture.conversations')||'[]')}catch{return[]}};
    async function request(method,params={}){window.__calls.push({method,params}); if(method==='conversations.list')return{ok:true,result:readSaved()}; if(method==='chat.queue.list')return{ok:true,result:[]}; if(method==='conversation.save'){const id=params.id||'image-thread-'+crypto.randomUUID();const value={...params,id,updatedAt:new Date().toISOString(),pinned:false,archived:false,tags:[]};const saved=[value,...readSaved().filter(x=>x.id!==id)];localStorage.setItem('fixture.conversations',JSON.stringify(saved));return{ok:true,result:{id}};} if(method==='image.generate.start'){const id='image-fixture-'+(++sequence);imageRuns.set(id,{status:'running',polls:0,progress:['Queued on fixture ComfyUI']});if(window.__delayImageStart)await new Promise(resolve=>setTimeout(resolve,400));return{ok:true,result:{id,status:'running'}};} if(method==='image.generate.status'){const run=imageRuns.get(params.id);if(!run)return{ok:false,error:{message:'Unknown fixture run'}};run.polls++;if(window.__status==='cancel')return{ok:true,result:{status:'running',progress:['Loading fixture checkpoint','Sampling image']}};if(window.__status==='fail')return run.polls>1?{ok:true,result:{status:'failed',error:'Synthetic Comfy failure'}}:{ok:true,result:{status:'running',progress:['Loading fixture checkpoint']}};if(run.polls<4)return{ok:true,result:{status:'running',progress:['Loading fixture checkpoint','Sampling image']}};return{ok:true,result:{status:'completed',progress:['Saved PNG output'],images:[{url:'data:image/png;base64,${png}',fileName:'skai-fixture.png',mediaType:'image'}]}};} if(method==='image.generate.cancel'){const run=imageRuns.get(params.id);if(run)run.status='cancelled';return{ok:true,result:{id:params.id,status:'cancelled',cancelled:true}};} if(method==='chat.complete')return{ok:true,result:{content:'Ordinary local response'}}; if(method.startsWith('tasks.')||method.startsWith('project.'))return{ok:true,result:{id:'unexpected'}}; return{ok:true,result:{}};}
    const onError=value=>{if(value)window.__errors.push(value);};
    function Workspace(){const [draft,setDraft]=useState('');const [attachments,setAttachments]=useState([]);const mode=window.__mode;const chat=useChatWorkspace({request,connection:'ready',provider:'Ollama',endpoint:'http://127.0.0.1:11434',imageProvider:window.__imageProvider,imageEndpoint:window.__imageEndpoint,imageWorkflow:window.__imageWorkflow,model:'fixture-qwen',modelMetadata:{model:'fixture-qwen',provider:'Ollama',displayName:'Fixture Qwen'},mode,onError});window.__workspace=chat;
      const submit=()=>{window.__sentDraft=draft;window.__lastSendOk=null;window.__submitPromise=chat.sendMessage(draft,attachments,false,false,false,[],false,window.__tab).then(ok=>{if(ok)setDraft('');window.__lastSendOk=ok;return ok;});return window.__submitPromise;};
      const runActivities=chat.runActivitiesByThread[chatRunActivityScopeKey(window.__tab,chat.conversationId)]??[];
      return React.createElement('div',{className:'app-content-chat'},React.createElement('div',{className:'feature-page chat-page'},React.createElement('div',{className:'chat-layout'},React.createElement('main',{className:'chat-column','data-route':mode==='Coding Agent'?'coding':'chat'},React.createElement('section',{className:'conversation-surface','aria-label':'Conversation'},React.createElement(ChatMessageList,{conversationId:chat.conversationId,messages:chat.messages,busy:chat.busy,runActivities,models:[],copiedMessage:null,onCopy:()=>{},onRetry:()=>{},onArtifactRetry:()=>{},onFork:()=>{},onEdit:async()=>true})),React.createElement(ChatComposer,{draft,busy:chat.busy,rewriteBusy:false,documentsOnly:false,attachments,queuedMessages:[],onDraftChange:setDraft,onSubmit:()=>void submit(),onStop:chat.cancelMessage,stopFocusScope:chat.conversationId,stopFocusEpoch:0,onQueueRemove:()=>{},onUpdateQueued:async()=>true,onMoveQueued:async()=>true,onAttach:()=>{},onFilesDropped:()=>{},onRemoveAttachment:()=>{},onNavigate:()=>{},onToggleDocumentsOnly:()=>{},onVoiceTranscript:()=>false,onAudioTranscript:()=>{},onSetAttachments:setAttachments,provider:'Ollama',endpoint:'http://127.0.0.1:11434',model:'fixture-qwen',models:[],placeholder:mode==='Coding Agent'?'Message your coding agent…':undefined,modeLabel:mode,accessLabel:mode==='Coding Agent'?'Project access':'Local access'})))));
    }
    window.__render=(mode)=>{window.__mode=mode;flushSync(()=>root.render(React.createElement(Workspace)));};window.__render('ChatBot');window.__ready=true;
  </script>`);

  const vitePath = pathToFileURL(path.join(desktop, 'node_modules/vite/dist/node/index.js')).href;
  const { createServer } = await import(vitePath);
  const server = await createServer({ root: desktop, configFile: path.join(desktop, 'vite.config.ts'), logLevel: 'error', server: { host: '127.0.0.1', port: 41773, strictPort: true, watch: { ignored: [path.join(root, '.tmp', '**')] } } });
  await server.listen();
  const port = 23000 + Math.floor(Math.random() * 30000);
  const browser = spawn(process.env.SKAI_EDGE_PATH || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', ['--headless=new','--disable-gpu','--no-first-run','--no-default-browser-check',`--user-data-dir=${profile}`,`--remote-debugging-port=${port}`,`http://127.0.0.1:41773/${path.basename(html)}`], { windowsHide:true,stdio:'ignore' });
  let socket;
  try {
    let target;
    for(let i=0;i<100&&!target;i++){await new Promise(r=>setTimeout(r,100));try{target=(await(await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find(x=>x.type==='page');}catch{}}
    if(!target)throw Error('Hidden Edge did not open the production ChatComposer fixture');
    socket=new WebSocket(target.webSocketDebuggerUrl);await new Promise((resolve,reject)=>{socket.onopen=resolve;socket.onerror=reject;});
    let id=0;const pending=new Map();const runtimeErrors=[];socket.onmessage=e=>{const m=JSON.parse(e.data);if(m.method==='Runtime.exceptionThrown')runtimeErrors.push(m.params.exceptionDetails?.exception?.description||m.params.exceptionDetails?.text);if(m.id&&pending.has(m.id)){pending.get(m.id)(m);pending.delete(m.id);}};
    const cdp=(method,params={})=>new Promise((resolve,reject)=>{const n=++id;pending.set(n,resolve);socket.send(JSON.stringify({id:n,method,params}));setTimeout(()=>{if(pending.has(n)){pending.delete(n);reject(Error(`Timed out ${method}`));}},10000);});
    const evaluate=async expression=>{const x=await cdp('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});if(x.error)throw Error(x.error.message);if(x.result?.exceptionDetails)throw Error(x.result.exceptionDetails.exception?.description||x.result.exceptionDetails.text);const r=x.result?.result;if(r?.subtype==='error')throw Error(r.description);return r?.value;};
    const evaluateFunction = (callback, args = []) => invokeFunctionFromRawCdp(cdp, callback, args);
    for(let i=0;i<100&&!await evaluate('Boolean(window.__ready&&window.__workspace?.conversationsLoaded)').catch(()=>false);i++)await new Promise(r=>setTimeout(r,100));
    if(!await evaluate('Boolean(window.__render&&window.__workspace?.conversationsLoaded)').catch(()=>false)) throw Error(`Renderer mount failed; runtime errors: ${JSON.stringify(runtimeErrors)}`);
    await cdp('Emulation.setDeviceMetricsOverride',{width:1440,height:900,deviceScaleFactor:1,mobile:false});
    const submit = async (prompt, mode) => {
      await evaluateFunction(function (mode) { window.__render(mode); }, [mode]);
      const textarea = await evaluateFunction(function (modeLabel) {
        return [...document.querySelectorAll("textarea")]
          .find((node) => node.getAttribute("aria-label") === modeLabel)?.getAttribute("aria-label");
      }, [mode === "Coding Agent" ? "Message your coding agent" : "Message your model"]);
      if(!textarea) throw Error(`Composer did not mount for ${mode}`);
      await evaluateFunction(function (modeLabel, prompt) {
        const target = [...document.querySelectorAll("textarea")]
          .find((node) => node.getAttribute("aria-label") === modeLabel);
        if (!target) throw new Error("The expected composer was not found.");
        const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value").set;
        setter.call(target, prompt);
        target.dispatchEvent(new Event("input", { bubbles: true }));
        target.dispatchEvent(new Event("change", { bubbles: true }));
      }, [mode === "Coding Agent" ? "Message your coding agent" : "Message your model", prompt]);
      await evaluate(`document.querySelector('button[aria-label="Send message"]')?.click()`);
    };
    const waitFor = async expression => {for(let i=0;i<100;i++){const value=await evaluate(expression).catch(()=>false);if(value)return value;await new Promise(r=>setTimeout(r,50));}throw Error(`Timed out waiting for ${expression}; state=${JSON.stringify(await evaluate("(()=>({errors:window.__errors,calls:window.__calls.map(x=>x.method),body:document.body.innerText.slice(-1200),draft:document.querySelector('textarea')?.value,last:window.__lastSendOk,activities:window.__workspace?.runActivitiesByThread,conversation:window.__workspace?.conversationId,exceptions:"+JSON.stringify(runtimeErrors)+"}))()"))}`);};
    await submit('Generate an image of a red fox in a snowy pine forest','ChatBot');
    const sawProgress=await waitFor("document.body.innerText.includes('Sampling image')");
    await waitFor("window.__lastSendOk===true && Boolean(document.querySelector('.chat-artifact-card'))");
    const chatResult=await evaluate("(()=>({route:document.querySelector('main')?.dataset.route,artifact:document.querySelector('.chat-artifact-card')?.innerText,callNames:window.__calls.map(x=>x.method),start:window.__calls.find(x=>x.method==='image.generate.start')?.params,progress:"+JSON.stringify(sawProgress)+",conversationId:window.__workspace.conversationId,messages:window.__workspace.messages.length}))()");
    if(chatResult.route!=='chat'||!chatResult.artifact?.includes('skai-fixture.png')||chatResult.callNames.includes('chat.complete')||!chatResult.start?.embedPngOutputs||!chatResult.progress||chatResult.messages!==2)throw Error(`Chat image request failed: ${JSON.stringify(chatResult)}`);
    await evaluate("document.querySelector('.chat-artifact-card button')?.click()");
    const download=await evaluate("(async()=>{const item=window.__downloads.at(-1);const bytes=new Uint8Array(await(await fetch(item.url)).arrayBuffer());return{fileName:item.fileName,size:bytes.length,signature:Array.from(bytes.slice(0,8))}})()");
    if(download.fileName!=='skai-fixture.png'||download.size!==68||download.signature.join(',')!=='137,80,78,71,13,10,26,10')throw Error(`PNG download failed integrity checks: ${JSON.stringify(download)}`);
    const threadId=chatResult.conversationId;
    await evaluate('window.__calls=[]');
    await submit('How do I generate an image of a red fox?','ChatBot');
    await waitFor("window.__calls.some(x=>x.method==='chat.complete')");
    const modelContext=await evaluate("(()=>{const request=window.__calls.find(x=>x.method==='chat.complete');return{methods:window.__calls.map(x=>x.method),messages:request?.params.messages,artifactBase64Present:JSON.stringify(request?.params.messages||[]).includes('iVBORw0KGgo')}})()");
    if(modelContext.methods.some(x=>x==='image.generate.start')||modelContext.artifactBase64Present||modelContext.messages?.some(message=>message.artifacts))throw Error(`Question route received image bytes or invoked ComfyUI: ${JSON.stringify(modelContext)}`);
    await evaluate("window.__calls=[];window.__imageProvider='diffusers';window.__workspace.startNewChat('fixture-tab')");
    await submit('Generate an image of a red fox','ChatBot');
    await waitFor("window.__lastSendOk===false");
    const offline=await evaluate("({calls:window.__calls.map(x=>x.method),error:window.__errors.at(-1)})");
    if(offline.calls.some(x=>x==='image.generate.start'||x==='chat.complete')||!offline.error?.includes('Set the Visuals provider'))throw Error(`Offline image routing did not fail closed: ${JSON.stringify(offline)}`);
    await evaluate("window.__calls=[];window.__errors=[];window.__imageProvider='comfyui';window.__imageWorkflow=JSON.stringify({unsafe:{class_type:'CustomNode',inputs:{}}});window.__workspace.startNewChat('fixture-tab')");
    await submit('Generate an image of a red fox','ChatBot');
    await waitFor("window.__lastSendOk===false");
    const unsafe=await evaluate("({calls:window.__calls.map(x=>x.method),error:window.__errors.at(-1)})");
    if(unsafe.calls.some(x=>x==='image.generate.start'||x==='chat.complete')||!unsafe.error?.includes('supported built-in'))throw Error(`Unsupported workflow was sent to ComfyUI or fell back: ${JSON.stringify(unsafe)}`);
    await evaluateFunction(function (workflow, mode) {
      window.__calls = [];
      window.__errors = [];
      window.__imageWorkflow = workflow;
      window.__render(mode);
      window.__workspace.startNewChat("fixture-tab");
    }, [workflow, "Coding Agent"]);
    await submit('Write code to generate an image of a fox','Coding Agent');
    await waitFor("window.__calls.some(x=>x.method==='tasks.plan')");
    if(await evaluate("window.__calls.some(x=>x.method==='image.generate.start')"))throw Error('Coding request was incorrectly routed to image generation.');
    await evaluate("window.__calls=[];window.__workspace.startNewChat('fixture-tab')");
    await submit('Generate an image of a red fox in a snowy pine forest','Coding Agent');
    const codingProgress=await waitFor("document.body.innerText.includes('Sampling image')");
    await waitFor("window.__lastSendOk===true && Boolean(document.querySelector('.chat-artifact-card'))");
    const codingImage=await evaluate("(()=>({route:document.querySelector('main')?.dataset.route,mode:window.__saved?.[0]?.mode??JSON.parse(localStorage.getItem('fixture.conversations')||'[]')[0]?.mode,file:document.querySelector('.chat-artifact-card')?.innerText,methods:window.__calls.map(x=>x.method),progress:"+JSON.stringify(codingProgress)+"}))()");
    if(codingImage.route!=='coding'||codingImage.mode!=='Coding Agent'||!codingImage.file?.includes('skai-fixture.png')||!codingImage.progress||codingImage.methods.includes('chat.complete')||codingImage.methods.some(x=>x==='tasks.plan'||x.startsWith('project.')))throw Error(`Coding image request failed or wrote to project: ${JSON.stringify(codingImage)}`);
    await evaluate("window.__calls=[];window.__imageProvider='comfyui';window.__status='success';window.__delayImageStart=true;window.__workspace.startNewChat('fixture-tab')");
    await submit('Generate an image of a quiet blue lake','Coding Agent');
    await waitFor("window.__calls.some(x=>x.method==='image.generate.start') && Boolean(document.querySelector('button[aria-label=\"Stop local response\"]'))");
    await evaluate("document.querySelector('button[aria-label=\"Stop local response\"]')?.click()");
    await waitFor("window.__calls.some(x=>x.method==='image.generate.cancel') && window.__lastSendOk===false");
    const cancelledDuringStart=await evaluate("(()=>({status:Object.values(window.__workspace.runActivitiesByThread).flat().at(-1)?.status,cancelCalls:window.__calls.filter(x=>x.method==='image.generate.cancel').length,polls:window.__calls.filter(x=>x.method==='image.generate.status').length,artifacts:window.__workspace.messages.filter(m=>m.artifacts?.length).length}))()");
    if(cancelledDuringStart.status!=='stopped'||cancelledDuringStart.cancelCalls!==1||cancelledDuringStart.polls!==0||cancelledDuringStart.artifacts!==0)throw Error(`Pending Comfy start could not be stopped cleanly: ${JSON.stringify(cancelledDuringStart)}`);
    await evaluate("window.__calls=[];window.__delayImageStart=false;window.__status='cancel';window.__workspace.startNewChat('fixture-tab')");
    await submit('Generate an image of a blue glass flower','Coding Agent');
    await waitFor("window.__calls.some(x=>x.method==='image.generate.status') && Boolean(document.querySelector('button[aria-label=\"Stop local response\"]'))");
    await evaluate("document.querySelector('button[aria-label=\"Stop local response\"]')?.click()");
    await waitFor("window.__calls.some(x=>x.method==='image.generate.cancel') && window.__lastSendOk===false");
    const cancelled=await evaluate("(()=>({cancelCalls:window.__calls.filter(x=>x.method==='image.generate.cancel').length,artifacts:window.__workspace.messages.filter(m=>m.artifacts?.length).length,status:Object.values(window.__workspace.runActivitiesByThread).flat().at(-1)?.status,cloud:window.__calls.some(x=>x.method==='chat.complete')}))()");
    if(cancelled.cancelCalls!==1||cancelled.artifacts!==0||cancelled.status!=='stopped'||cancelled.cloud)throw Error(`Stop did not cancel exactly once cleanly: ${JSON.stringify(cancelled)}`);
    await evaluate("window.__calls=[];window.__status='fail';window.__workspace.startNewChat('fixture-tab')");
    const retryPrompt='Generate an image of a small stone lighthouse';
    await submit(retryPrompt,'Coding Agent');
    await waitFor("window.__lastSendOk===false && window.__errors.length>0");
    const failedBeforeRetry=await evaluate("window.__workspace.messages.filter(m=>m.role==='user').length");
    await evaluateFunction(function (prompt) {
      window.__calls = [];
      window.__status = "success";
      window.__lastRetryPromise = window.__workspace.sendMessage(prompt, [], false, false, false, [], true, "fixture-tab")
        .then((ok) => { window.__retryOk = ok; });
    }, [retryPrompt]);
    await waitFor("window.__retryOk===true && Boolean(document.querySelector('.chat-artifact-card'))");
    const retried=await evaluate("(()=>({users:window.__workspace.messages.filter(m=>m.role==='user').length,artifacts:window.__workspace.messages.filter(m=>m.artifacts?.length).length,starts:window.__calls.filter(x=>x.method==='image.generate.start').length,cloud:window.__calls.some(x=>x.method==='chat.complete')}))()");
    if(failedBeforeRetry!==1||retried.users!==1||retried.artifacts!==1||retried.starts!==1||retried.cloud)throw Error(`Explicit image retry duplicated the turn or routed to chat: ${JSON.stringify({failedBeforeRetry,retried})}`);
    await evaluateFunction(function (threadId) {
      window.__render("ChatBot");
      window.__workspace.selectConversation(threadId);
    }, [threadId]);
    const beforeReload=await evaluate("Boolean(document.querySelector('.chat-artifact-card'))");
    if(!beforeReload)throw Error('Saved image artifact disappeared after switching to and reopening its Chat thread.');
    await cdp('Page.reload');
    await waitFor("window.__workspace?.conversationsLoaded && Boolean(document.querySelector('.chat-artifact-card'))");
    const afterReload=await evaluate("(()=>({conversationId:window.__workspace.conversationId,artifact:document.querySelector('.chat-artifact-card')?.innerText,imageStarts:window.__calls.filter(x=>x.method==='image.generate.start').length,chatCalls:window.__calls.filter(x=>x.method==='chat.complete').length}))()");
    if(afterReload.conversationId!==threadId||!afterReload.artifact?.includes('skai-fixture.png')||afterReload.imageStarts!==0)throw Error(`Saved image did not reopen without regeneration: ${JSON.stringify(afterReload)}`);
    const gallery=await evaluate("import('/src/features/catalog/imageHistory.ts').then(m=>m.loadImageHistory())");
    if(!gallery.some(item=>item.fileName==='skai-fixture.png'&&item.availability==='available'&&item.sha256))throw Error('The generated PNG did not persist in verified local image history.');
    const decodedPng=await evaluate(`(async()=>{const image=new Image();image.src='data:image/png;base64,${png}';await image.decode();return{width:image.naturalWidth,height:image.naturalHeight}})()`);
    if(decodedPng.width!==1||decodedPng.height!==1)throw Error(`The output PNG fixture did not decode: ${JSON.stringify(decodedPng)}`);
    const layouts=[];
    for(const [width,height] of [[1440,900],[1024,768]]){
      await cdp('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false});
      await evaluate("(()=>{const t=document.querySelector('textarea[aria-label=\"Message your model\"]');const set=Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set;set.call(t,'Make an image of a blue paper crane');t.dispatchEvent(new Event('input',{bubbles:true}));t.dispatchEvent(new Event('change',{bubbles:true}));t.focus()})()");
      await new Promise(resolve=>setTimeout(resolve,100));
      const layout=await evaluate(`(()=>{const composer=document.querySelector('.composer-card');const send=document.querySelector('button[aria-label="Send message"]');const r=composer?.getBoundingClientRect();const s=send?.getBoundingClientRect();return{viewport:innerWidth,documentWidth:document.documentElement.scrollWidth,composerVisible:Boolean(r&&r.width&&r.height&&r.bottom<=innerHeight),sendVisible:Boolean(s&&s.width&&s.height&&s.right<=innerWidth&&s.bottom<=innerHeight),composerFocused:document.activeElement?.getAttribute('aria-label')==='Message your model',localOnly:document.body.innerText.includes('Local-only'),threadArtifact:Boolean(document.querySelector('.chat-artifact-card'))}})()`);
      const shot=await cdp('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});fs.writeFileSync(path.join(evidence,`chat-image-${width}x${height}.png`),Buffer.from(shot.result.data,'base64'));
      if(layout.viewport!==width||layout.documentWidth>width||!layout.composerVisible||!layout.sendVisible||!layout.composerFocused||!layout.localOnly)throw Error(`Local image thread failed compact layout at ${width}: ${JSON.stringify(layout)}`);
      layouts.push(layout);
    }
    const result={ok:true,chatResult,download,decodedPng,offline,unsafe,codingImage,cancelledDuringStart,cancelled,failedBeforeRetry,retried,modelContextContainsNoImageBytes:!modelContext.artifactBase64Present,ordinaryQuestionAndCodingRemainSeparate:true,beforeReload,afterReload,galleryEntryCount:gallery.length,layouts,fixtureOnly:true};
    fs.writeFileSync(path.join(evidence,'renderer-smoke.json'),JSON.stringify(result,null,2));
    console.log(JSON.stringify(result,null,2));
    await cdp('Browser.close').catch(()=>{});
  } finally {
    try{socket?.close();}catch{}
    try{browser.kill();}catch{}
    await server.close();
    try{fs.rmSync(profile,{recursive:true,force:true,maxRetries:4,retryDelay:200});}catch{}
    try{fs.rmSync(html,{force:true});}catch{}
  }
}
main().catch(error=>{console.error(error.stack||error);process.exitCode=1;});
