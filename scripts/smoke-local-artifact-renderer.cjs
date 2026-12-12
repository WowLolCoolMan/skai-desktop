const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { pathToFileURL } = require('node:url');

async function main() {
  const root = path.resolve(__dirname, '..');
  const desktop = path.join(root, 'apps/desktop');
  const html = path.join(desktop, `pawn-artifact-smoke-${process.pid}.html`);
  const evidence = path.resolve(process.env.SKAI_ARTIFACT_EVIDENCE || path.join(root, '.tmp/skai-ui-loop/artifact-renderer-captures'));
  const profile = path.join(root, '.tmp', `artifact-pawn-edge-${process.pid}`);
  fs.mkdirSync(evidence, { recursive: true });
  fs.mkdirSync(profile, { recursive: true });
  fs.writeFileSync(html, `<!doctype html><meta charset="utf-8"><div id="root"></div><script type="module">
    import React from 'react'; import {createRoot} from 'react-dom/client'; import '/src/design-system/tokens.css'; import '/src/styles.css'; import '/src/design-system/essential-text.css';
    import {flushSync} from 'react-dom';
    import {ChatMessage} from '/src/features/chat/ChatMessage.tsx';
    import {useChatWorkspace} from '/src/features/chat/useChatWorkspace.ts';
    import {classifyLocalArtifactIntent} from '/src/features/chat/localPawnArtifact.ts';
    const root=createRoot(document.querySelector('#root'));window.__calls=[];window.__saved=[];window.__errors=[];window.__artifactRuns=new Map();window.__artifactSequence=0;
    async function request(method,params={}){window.__calls.push({method,params});if(method==='conversations.list')return{ok:true,result:window.__saved};if(method==='chat.queue.list')return{ok:true,result:[]};if(method==='conversation.save'){const id=params.id||'fixture-'+window.__saved.length+1;const value={...params,id,updatedAt:new Date().toISOString(),pinned:false,archived:false,tags:[]};window.__saved=[value,...window.__saved.filter(x=>x.id!==id)];return{ok:true,result:{id}};}if(method==='artifact.local.start'){const runId='artifact-fixture-'+(++window.__artifactSequence);const run={runId,conversationId:params.conversationId,artifactType:params.artifactType,format:params.format,status:'running'};window.__artifactRuns.set(runId,run);return{ok:true,result:run};}if(method==='artifact.local.complete'){const run=window.__artifactRuns.get(params.runId);if(!run||run.conversationId!==params.conversationId)return{ok:false,error:{message:'run scope mismatch'}};if(window.__interruptNextArtifact){window.__interruptNextArtifact=false;run.status='interrupted';return{ok:false,error:{message:'Synthetic process interruption'}};}run.status='completed';run.artifact=params.artifact;return{ok:true,result:run};}if(method==='artifact.local.status'){return{ok:true,result:window.__artifactRuns.get(params.runId)||{runId:params.runId,conversationId:params.conversationId,format:'obj',status:'interrupted'}};}if(method==='artifact.local.fail'){const run=window.__artifactRuns.get(params.runId);if(run&&run.status!=='interrupted')run.status='failed';return{ok:true,result:run};}if(method==='artifact.local.retry'){const parent=window.__artifactRuns.get(params.runId);if(!parent||parent.conversationId!==params.conversationId)return{ok:false,error:{message:'run scope mismatch'}};const runId='artifact-fixture-'+(++window.__artifactSequence);const run={runId,conversationId:params.conversationId,artifactType:parent.artifactType,format:parent.format,status:'running',parentRunId:parent.runId,rootRunId:parent.rootRunId||parent.runId};window.__artifactRuns.set(runId,run);return{ok:true,result:run};}if(method==='conversations.export')return{ok:true,result:{fileName:'skai-conversations.md',markdown:'# Disposable fixture\\n\\nThis local export test contains no user data.\\n'}};if(method==='chat.complete')return{ok:true,result:{content:'Text request reached the model route.'}};if(method==='tasks.plan')return{ok:true,result:{id:'task-fixture'}};if(method==='tasks.queue'||method==='tasks.execute')return{ok:true,result:{}};return{ok:true,result:{}};}
    const onError=value=>{if(value)window.__errors.push(value);};
    function Workspace({mode,route}){const chat=useChatWorkspace({request,connection:'ready',provider:'Ollama',endpoint:'http://127.0.0.1:11434',model:'fixture-local',mode,onError});window.__workspace=chat;window.__route=route;return React.createElement('main',{'data-route':route},route==='chat'?chat.messages.map((message,index)=>React.createElement(ChatMessage,{...{index,models:[],busy:chat.busy,conversationId:chat.conversationId,copied:false,onCopy:()=>{},onRetry:()=>{},onArtifactRetry:index=>void window.__workspace.retryLocalArtifactRun(index),onFork:()=>{},onEdit:async()=>true},message,key:index})):React.createElement('section',{'data-testid':'coding-route'},'Coding route · same app shell'));}
    window.__classify=classifyLocalArtifactIntent;window.__switchMode=(mode,route)=>flushSync(()=>root.render(React.createElement(Workspace,{mode,route})));window.__resetThread=()=>flushSync(()=>window.__workspace.startNewChat('fixture-tab'));window.__ready=true;
    window.__blobStore=new Map();window.__revoked=[];const originalCreateObjectURL=URL.createObjectURL.bind(URL);URL.createObjectURL=blob=>{const url=originalCreateObjectURL(blob);window.__blobStore.set(url,blob);return url;};URL.revokeObjectURL=url=>{window.__revoked.push(url);};
    HTMLAnchorElement.prototype.click=function(){window.__download={href:this.href,fileName:this.download};};
    window.__switchMode('ChatBot','chat');
  </script>`);
  const vitePath = pathToFileURL(path.join(desktop, 'node_modules/vite/dist/node/index.js')).href;
  const { createServer } = await import(vitePath);
  const server = await createServer({ root: desktop, configFile: path.join(desktop, 'vite.config.ts'), logLevel: 'error', server: { host: '127.0.0.1', port: 41772, strictPort: true, watch: { ignored: [path.join(root, '.tmp', '**')] } } });
  await server.listen();
  const port = 23000 + Math.floor(Math.random() * 30000);
  const browser = spawn(process.env.SKAI_EDGE_PATH || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', ['--headless=new','--disable-gpu','--no-first-run','--no-default-browser-check',`--user-data-dir=${profile}`,`--remote-debugging-port=${port}`,`http://127.0.0.1:41772/${path.basename(html)}`], { windowsHide:true,stdio:'ignore' });
  let socket;
  try {
    let target;
    for(let i=0;i<100&&!target;i++){await new Promise(r=>setTimeout(r,100));try{target=(await(await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find(x=>x.type==='page');}catch{}}
    if(!target)throw Error('Hidden Edge did not open the production ChatMessage fixture');
    socket=new WebSocket(target.webSocketDebuggerUrl);await new Promise((resolve,reject)=>{socket.onopen=resolve;socket.onerror=reject;});
    let id=0;const pending=new Map();socket.onmessage=e=>{const m=JSON.parse(e.data);if(m.id&&pending.has(m.id)){pending.get(m.id)(m);pending.delete(m.id);}};
    const cdp=(method,params={})=>new Promise((resolve,reject)=>{const n=++id;pending.set(n,resolve);socket.send(JSON.stringify({id:n,method,params}));setTimeout(()=>{if(pending.has(n)){pending.delete(n);reject(Error(`Timed out ${method}`));}},10000);});
    const evaluate=async expression=>{const x=await cdp('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});if(x.error)throw Error(x.error.message);const r=x.result?.result;if(r?.subtype==='error')throw Error(r.description);return r?.value;};
    for(let i=0;i<100&&!await evaluate('Boolean(window.__ready)').catch(()=>false);i++)await new Promise(r=>setTimeout(r,100));
    const intents=await evaluate(`(()=>({accepted:window.__classify('make a 3D model of a chess piece as OBJ or FBX'),fbx:window.__classify('make a chess pawn as FBX'),explain:window.__classify('how do I model a chess piece?'),code:window.__classify('write an OBJ exporter')}))()`);
    if(intents.accepted?.format!=='obj'||intents.fbx?.kind!=='unsupported'||intents.explain!==null||intents.code!==null)throw Error(`Incorrect intent route: ${JSON.stringify(intents)}`);
    await evaluate("(async()=>{window.__download=null;window.__calls=[];await window.__workspace.exportConversations()})()");
    const markdownExport=await evaluate("(async()=>({fileName:window.__download?.fileName,content:await window.__blobStore.get(window.__download?.href)?.text(),calls:window.__calls.map(x=>x.method),revoked:window.__revoked.length}))()");
    if(markdownExport.fileName!=='skai-conversations.md'||!markdownExport.content?.includes('Disposable fixture')||markdownExport.calls.join(',')!=='conversations.export'||markdownExport.revoked!==1)throw Error(`Existing Markdown export regressed: ${JSON.stringify(markdownExport)}`);
    const sizes=[[1024,768],[1440,900]], screenshots=[];
    for(const [width,height] of sizes){
      await cdp('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false});
      await evaluate("(async()=>{window.__switchMode('ChatBot','chat');window.__resetThread();window.__calls=[];window.__saved=[];return await window.__workspace.sendMessage('make a 3D model of a chess pawn as FBX',[],false,false,false,[],false,'fixture-tab')})()");
      const unsupported=await evaluate("(()=>({cards:document.querySelectorAll('.chat-artifact-card').length,content:document.body.innerText,providerCalls:window.__calls.filter(x=>x.method==='chat.complete').length}))()");
      if(unsupported.cards!==0||unsupported.providerCalls!==0||!unsupported.content.includes('did not create or convert'))throw Error(`Unsupported FBX was silently substituted: ${JSON.stringify(unsupported)}`);
      await evaluate("(async()=>{window.__resetThread();window.__calls=[];window.__saved=[];return await window.__workspace.sendMessage('make a 3D model of a chess piece',[],false,false,false,[],false,'fixture-tab')})()");
      const clarification=await evaluate("(()=>({cards:document.querySelectorAll('.chat-artifact-card').length,content:document.body.innerText,providerCalls:window.__calls.filter(x=>x.method==='chat.complete').length}))()");
      if(clarification.cards!==0||clarification.providerCalls!==0||!clarification.content.includes('Which file format'))throw Error(`Unspecified format did not request clarification: ${JSON.stringify(clarification)}`);
      await evaluate("(async()=>{window.__switchMode('ChatBot','chat');window.__resetThread();window.__calls=[];window.__saved=[];return await window.__workspace.sendMessage('make a 3D model of a chess piece as GLB',[],false,false,false,[],false,'fixture-tab')})()");
      const viewA=await evaluate(`(()=>{const a=document.querySelector('.chat-message.assistant');const b=a?.querySelector('.chat-artifact-card button');return{file:a?.innerText.includes('chess-pawn.glb'),download:b?.innerText,attachmentCount:a?.querySelectorAll('.chat-attachment').length??0,bodyWidth:document.documentElement.scrollWidth,viewport:${width}}})()`);
      if(!viewA.file||!viewA.download?.includes('GLB')||viewA.attachmentCount!==0||viewA.bodyWidth>width)throw Error(`Artifact card invalid at ${width}: ${JSON.stringify(viewA)}`);
      if(width===1024){const image=await cdp('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});fs.writeFileSync(path.join(evidence,'chat-artifact-1024x768.png'),Buffer.from(image.result.data,'base64'));}
      const chatThread=await evaluate("window.__workspace.conversationId");
      await evaluate("window.__resetThread()");
      const viewB=await evaluate(`(()=>({hasCard:Boolean(document.querySelector('.chat-artifact-card')),hasFile:document.body.innerText.includes('chess-pawn.obj')}))()`);
      if(viewB.hasCard||viewB.hasFile)throw Error(`Artifact leaked into new Chat: ${JSON.stringify(viewB)}`);
      await evaluate("(async()=>{window.__switchMode('Coding Agent','coding');window.__resetThread();window.__calls=[];return await window.__workspace.sendMessage('Make a 3D model of a chess pawn as GLB',[],false,false,false,[],false,'fixture-tab')})()");
      const coding=await evaluate("(()=>{const c=window.__saved.find(x=>x.mode==='Coding Agent');const m=c?.messages?.at(-1);return{hasCard:Boolean(document.querySelector('.chat-artifact-card')),mode:c?.mode,methods:window.__calls.map(x=>x.method),artifactCount:m?.artifacts?.length,attachmentCount:m?.attachments?.length??0}})()");
      if(coding.mode!=='Coding Agent'||coding.artifactCount!==1||coding.attachmentCount!==0||coding.methods.includes('tasks.plan')||coding.methods.includes('chat.complete')||coding.methods.some(x=>x.startsWith('project.')))throw Error(`Coding artifact flow regressed or attempted a project write: ${JSON.stringify(coding)}`);
      await evaluate(`window.__switchMode('ChatBot','chat');window.__workspace.selectConversation('${chatThread}')`);
      const appShellReturn=await evaluate("(()=>({mode:window.__saved.find(x=>x.id===window.__workspace.conversationId)?.mode,hasCard:Boolean(document.querySelector('.chat-artifact-card')),file:document.querySelector('.chat-artifact-card')?.innerText.includes('chess-pawn.glb'),conversationId:window.__workspace.conversationId,route:window.__route}))()");
      if(appShellReturn.mode!=='ChatBot'||!appShellReturn.hasCard||!appShellReturn.file)throw Error(`Chat artifact did not survive Coding route roundtrip: ${JSON.stringify(appShellReturn)}`);
      await evaluate("document.querySelector('.chat-artifact-card button')?.click()");
      const restored=await evaluate("Boolean(document.querySelector('.chat-artifact-card'))");
      if(!restored)throw Error(`Artifact failed to return with thread A at ${width}`);
      if(width===1440){const image=await cdp('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});fs.writeFileSync(path.join(evidence,'chat-artifact-1440x900.png'),Buffer.from(image.result.data,'base64'));}
      await evaluate("document.querySelector('.chat-artifact-card button')?.click()");
      const downloaded=await evaluate(`(async()=>{const d=window.__download;const bytes=new Uint8Array(await(await fetch(d.href)).arrayBuffer());const digest=await crypto.subtle.digest('SHA-256',bytes);return{fileName:d.fileName,size:bytes.length,sha256:Array.from(new Uint8Array(digest),x=>x.toString(16).padStart(2,'0')).join('')}})()`);
      if(downloaded.fileName!=='chess-pawn.glb'||downloaded.size!==25248||downloaded.sha256!=='1143a03e8305f7fbaa8bd20949d45540257c6938d7270d82fce2935ab92ca418')throw Error(`Download bytes differ from verified GLB: ${JSON.stringify(downloaded)}`);
      await evaluate("(async()=>{window.__switchMode('ChatBot','chat');window.__resetThread();window.__interruptNextArtifact=true;window.__calls=[];await window.__workspace.sendMessage('make a 3D model of a chess pawn as OBJ',[],false,false,false,[],false,'fixture-tab')})()");
      let recovery=await evaluate('window.__workspace.conversationId');
      if(!recovery)throw Error('Interrupted artifact fixture did not save a conversation');
      await evaluate("(async()=>{await new Promise(r=>setTimeout(r,0));const id=window.__workspace.conversationId;window.__workspace.startNewChat('fixture-tab');window.__workspace.selectConversation(id)})()");
      for(let wait=0;wait<30&&!await evaluate("Boolean([...document.querySelectorAll('button')].find(b=>b.textContent.includes('Retry local file')))").catch(()=>false);wait++)await new Promise(r=>setTimeout(r,20));
      const interruptedUi=await evaluate("(()=>({status:document.body.innerText.includes('Interrupted; choose Retry'),button:[...document.querySelectorAll('button')].some(b=>b.textContent.includes('Retry local file')),run:window.__saved.find(c=>c.id===window.__workspace.conversationId)?.messages?.find(m=>m.role==='user'&&m.artifactRunId)?.artifactRunStatus}))()");
      if(!interruptedUi.status||!interruptedUi.button||interruptedUi.run!=='interrupted')throw Error("Interrupted run did not reopen with explicit Retry: "+JSON.stringify({...interruptedUi,state:await evaluate("(()=>({id:window.__workspace.conversationId,conversations:window.__workspace.conversations.map(c=>c.id),calls:window.__calls.map(x=>x.method),body:document.body.innerText.slice(-500)}))()") }));
      await evaluate("[...document.querySelectorAll('button')].find(b=>b.textContent.includes('Retry local file'))?.click()");
      for(let wait=0;wait<50&&!await evaluate("Boolean(document.querySelector('.chat-artifact-card'))").catch(()=>false);wait++)await new Promise(r=>setTimeout(r,20));
      const retryUi=await evaluate("(()=>({card:document.querySelector('.chat-artifact-card')?.innerText,child:window.__saved.find(c=>c.id===window.__workspace.conversationId)?.messages?.find(m=>m.role==='assistant'&&m.artifactRunId)?.artifactRunId,methods:window.__calls.map(x=>x.method),cloud:window.__calls.some(x=>x.method==='chat.complete')}))()");
      if(!retryUi.card?.includes('chess-pawn.obj')||!retryUi.child||retryUi.cloud||!retryUi.methods.includes('artifact.local.retry'))throw Error("Explicit local retry failed or reached a provider: "+JSON.stringify(retryUi));
      screenshots.push({width,height,unsupported,clarification,viewA,viewB,coding,appShellReturn,restored,downloaded,interruptedUi,retryUi});
    }
    console.log(JSON.stringify({ok:true,mountedProductionChatMessage:true,intents,markdownExport:{fileName:markdownExport.fileName,verifiedFixtureContent:true},screenshots,artifactSeparateFromAttachments:true,artifactStateThreadBound:true},null,2));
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
