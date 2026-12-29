const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { spawn } = require('node:child_process');
const crypto = require('node:crypto');

const root = path.resolve(__dirname, '..');
const dist = path.join(root, 'apps/desktop/dist');
const edge = process.env.SKAI_EDGE_PATH || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const profile = fs.mkdtempSync(path.join(root, '.tmp-renderer-profile-'));
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/lYoAAAAASUVORK5CYII=', 'base64');
const requests = [];
let comfyAvailable = false;
let conversation = null;
let pendingReply = null;
const mime = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://127.0.0.1');
  if (url.pathname === '/__activate-comfy') { comfyAvailable = true; res.end('ok'); return; }
  if (url.pathname === '/fixture-comfy/view') { requests.push('comfy-view'); res.writeHead(comfyAvailable ? 200 : 503, { 'Content-Type': 'image/png' }); res.end(comfyAvailable ? png : 'offline'); return; }
  if (url.pathname === '/__state') { res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify({ requests, comfyAvailable })); return; }
  if (url.pathname === '/' || url.pathname === '/chat' || url.pathname === '/images') {
    let html = fs.readFileSync(path.join(dist, 'index.html'), 'utf8');
    const entry = html.match(/<script[^>]+src="([^"]+\.js)"[^>]*><\/script>/)?.[1];
    if (!entry) { res.writeHead(500); res.end('Could not find renderer entry'); return; }
    const bootstrap = `<script type="module">
      const models=[{model:'model-a',displayName:'Model A',provider:'Ollama',endpoint:location.origin+'/ollama',vision:'unsupported',capabilities:['Text generation']},{model:'model-b',displayName:'Model B',provider:'Ollama',endpoint:location.origin+'/ollama',vision:'unsupported',capabilities:['Text generation']}];
      localStorage.setItem('skai.onboarding.completed.v1','true');localStorage.setItem('skai.navigation.route',location.pathname.slice(1)||'chat');localStorage.setItem('skai.preferredModels.v1',JSON.stringify({chat:{model:'model-a',provider:'Ollama',endpoint:location.origin+'/ollama'}}));localStorage.setItem('skai.conversation.active','fixture-conversation');localStorage.setItem('skai.themeMode','dark');localStorage.setItem('skai.imageProvider','comfyui');localStorage.setItem('skai.imageEndpoint',location.origin+'/fixture-comfy');
      let db=await new Promise((resolve,reject)=>{const r=indexedDB.open('skai-image-history',1);r.onupgradeneeded=()=>r.result.createObjectStore('outputs',{keyPath:'id'});r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)});
      await new Promise((resolve,reject)=>{const tx=db.transaction('outputs','readwrite');tx.objectStore('outputs').put({id:'embedded-png',url:'data:image/png;base64,${png.toString('base64')}',fileName:'embedded-fixture.png',createdAt:'2026-12-06T12:00:00.000Z',provider:'comfyui',prompt:'offline embedded fixture',mediaType:'image',origin:'generated'});tx.objectStore('outputs').put({id:'loopback-output',url:location.origin+'/fixture-comfy/view?filename=offline.png',fileName:'offline.png',createdAt:'2026-12-06T11:00:00.000Z',provider:'comfyui',prompt:'offline output fixture',mediaType:'image',origin:'generated'});tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error)});
      try { const canvas=document.createElement('canvas');canvas.width=16;canvas.height=16;const ctx=canvas.getContext('2d');ctx.fillStyle='#fb8c24';ctx.fillRect(0,0,16,16);const recorder=new MediaRecorder(canvas.captureStream(10),{mimeType:'video/webm;codecs=vp8'});const chunks=[];recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)};const done=new Promise(resolve=>recorder.onstop=resolve);recorder.start();await new Promise(resolve=>setTimeout(resolve,600));recorder.stop();await done;const blob=new Blob(chunks,{type:recorder.mimeType});const dataUrl=await new Promise(resolve=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.readAsDataURL(blob)});db.transaction('outputs','readwrite').objectStore('outputs').put({id:'webm-fixture',url:dataUrl,fileName:'recorded-fixture.webm',createdAt:'2026-12-06T12:30:00.000Z',provider:'comfyui',prompt:'browser-recorded valid WebM fixture',mediaType:'video',origin:'generated'});await new Promise(resolve=>setTimeout(resolve,40));} catch(error) { window.__webmFixtureError=String(error); }
      db.close();
      window.__fixture={requests:[],resolvers:[],conversation:JSON.parse(localStorage.getItem('fixture-conversation')||'null')||{id:'fixture-conversation',title:'Renderer attribution fixture',mode:'ChatBot',responseMode:'think',model:'model-a',modelProvider:'Ollama',messages:[],updatedAt:new Date().toISOString(),pinned:false,archived:false,tags:[]}};
      window.skaiAgent={request:async(method,params={})=>{window.__fixture.requests.push({method,params});let result={};if(method==='runtime.health')result={status:'ready',version:'fixture',capabilities:[]};else if(method==='settings.get')result={endpoint:location.origin+'/ollama',provider:'Ollama',model:'model-a',comfyEndpoint:location.origin+'/fixture-comfy',themeMode:'dark'};else if(method==='models.list')result=models;else if(method==='conversations.list')result=window.__fixture.conversation?[window.__fixture.conversation]:[];else if(method==='chat.queue.list'||method==='projects.list'||method==='tasks.list'||method==='scheduled.list'||method==='persona.list'||method==='harness.adapters.list'||method==='memory.list')result=[];else if(method==='system.capacity')result={};else if(method==='appearance.getThemes')result={families:[],problems:[],picks:{lightTheme:'builtin:Skai/Skai Light',darkTheme:'builtin:GitHub/GitHub Dark'},fonts:{},customFonts:[],themesDir:'',fontsDir:''};else if(method==='appearance.setNativeTheme')result={ok:true};else if(method==='image.models.list'){await fetch('/__activate-comfy');result={checkpoints:['fixture-checkpoint']};}else if(method==='conversation.save'){window.__fixture.conversation={...params,id:params.id||'fixture-conversation'};localStorage.setItem('fixture-conversation',JSON.stringify(window.__fixture.conversation));result={id:window.__fixture.conversation.id};}else if(method==='chat.complete'){result=await new Promise(resolve=>window.__fixture.resolvers.push(()=>resolve({content:'Reply from '+params.model,model:params.model,modelDisplayName:params.model==='model-a'?'Model A':'Model B',provider:'Ollama'})));}else if(method==='chat.stream'||method==='chat.send'){result={content:'Reply from '+params.model,model:params.model,modelDisplayName:params.model==='model-a'?'Model A':'Model B',provider:'Ollama'};}else if(method==='conversation.list'||method==='conversation.get')result=window.__fixture.conversation;else if(method==='window.getState')result={};return {v:1,id:'fixture-'+method,ok:true,result};},onProgress:()=>()=>{},window:{platform:'linux',onCloseRequested:()=>()=>{},setTitleBarTheme:async()=>true},pet:{setState:()=>{},setVisible:()=>{},setMotion:()=>{},onVisibilityChange:()=>()=>{}}};
      window.__fixture.release=()=>window.__fixture.resolvers.splice(0).forEach(resolve=>resolve());
      await import('${entry}');
    </script>`;
    html = html.replace(/<meta http-equiv="Content-Security-Policy"[^>]*>/i, '<meta http-equiv="Content-Security-Policy" content="default-src \'self\'; script-src \'self\' \'unsafe-inline\'; style-src \'self\' \'unsafe-inline\'; img-src \'self\' data:; media-src \'self\' data: blob:; connect-src \'self\'">');
    html = html.replace(/<script[^>]+src="[^"]+\.js"[^>]*><\/script>/, bootstrap);
    res.setHeader('Content-Type', 'text/html; charset=utf-8'); res.end(html); return;
  }
  const file = path.resolve(dist, `.${decodeURIComponent(url.pathname)}`);
  if (!file.startsWith(dist + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) { res.writeHead(404); res.end('not found'); return; }
  res.setHeader('Content-Type', mime[path.extname(file)] || 'application/octet-stream'); fs.createReadStream(file).pipe(res);
});

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
async function main() {
  if (!fs.existsSync(edge) || !fs.existsSync(path.join(dist, 'index.html'))) throw new Error('Edge or built renderer is missing.');
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;
  const debugPort = 19000 + Math.floor(Math.random() * 30000);
  const child = spawn(edge, ['--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check', `--user-data-dir=${profile}`, `--remote-debugging-port=${debugPort}`, `http://127.0.0.1:${port}/chat`], { stdio: 'ignore', windowsHide: true });
  try {
    let page;
    for (let i = 0; i < 100 && !page; i++) { await wait(200); try { page = (await (await fetch(`http://127.0.0.1:${debugPort}/json/list`)).json()).find((x) => x.type === 'page'); } catch {} }
    if (!page) throw new Error('Headless Edge did not expose a page target.');
    const ws = new WebSocket(page.webSocketDebuggerUrl);
    await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
    let id = 0; const pending = new Map(); const browserErrors=[];
    ws.onmessage = (event) => { const msg = JSON.parse(event.data); if (msg.method==='Runtime.exceptionThrown') browserErrors.push(msg.params.exceptionDetails?.exception?.description||msg.params.exceptionDetails?.text||'renderer exception'); if(msg.method==='Runtime.consoleAPICalled') browserErrors.push(...(msg.params.args||[]).map(a=>a.value||a.description||'').filter(Boolean)); if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); } };
    const cdp = (method, params={}) => new Promise((resolve, reject) => { const callId=++id; pending.set(callId,resolve); ws.send(JSON.stringify({id:callId,method,params})); setTimeout(()=>{if(pending.has(callId)){pending.delete(callId);reject(new Error(`CDP timeout: ${method}`))}},10000); });
    const evaluate = async (expression) => { const response=await cdp('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true}); if(response.error) throw new Error(response.error.message); const value=response.result?.result; if(value?.subtype==='error') throw new Error(value.description); return value?.value; };
    await cdp('Runtime.enable'); await cdp('Page.enable');
    const poll = async (label, expression, timeout=15000) => { const start=Date.now(); while(Date.now()-start<timeout){ const val=await evaluate(expression); if(val) return val; await wait(150); } const debug=await evaluate(`({url:location.href,title:document.title,body:document.body?.innerText?.slice(0,1800),html:document.getElementById('root')?.innerHTML?.slice(0,500),requests:window.__fixture?.requests})`).catch(e=>String(e)); throw new Error(`Timed out waiting for ${label}; renderer=${JSON.stringify(debug)}; errors=${browserErrors.join(';')}`); };
    await poll('chat composer', `Boolean(document.querySelector('textarea[aria-label*="Message"]'))`);
    const composerLayouts = [];
    for (const [width, height] of [[1440, 900], [1024, 768]]) {
      await cdp('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
      await wait(120);
      const layout = await evaluate(`(() => { const selectors=['.composer-card','textarea[aria-label*="Message"]','.composer-add-button','.composer-access-button','.model-picker-trigger','.composer-send-button','.composer-locality-indicator']; const items=selectors.map(selector=>{const el=document.querySelector(selector);if(!el)return {selector,missing:true};const r=el.getBoundingClientRect();const s=getComputedStyle(el);return {selector,visible:s.display!=='none'&&s.visibility!=='hidden'&&r.width>0&&r.height>0,inside:r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight,rect:{left:Math.round(r.left),right:Math.round(r.right),top:Math.round(r.top),bottom:Math.round(r.bottom)}}});return {viewport:[innerWidth,innerHeight],items};})()`);
      const failed = layout.items.filter((item) => item.missing || !item.visible || !item.inside);
      if (failed.length) throw new Error(`Composer controls clipped or missing at ${width}x${height}: ${JSON.stringify(failed)}`);
      composerLayouts.push(layout);
    }
    await cdp('Emulation.clearDeviceMetricsOverride');
    await cdp('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
    await wait(150);
    await evaluate(`(()=>{const toggle=document.querySelector('.toolbar-sidebar-toggle');if(toggle?.getAttribute('aria-expanded')==='false')toggle.click()})()`);
    await poll('expanded workspace navigation', `Boolean(document.querySelector('.tray-workspace-switch[data-compact=\"false\"]'))`);
    // Direct Chat/Coding entries are real route actions in the mounted app.
    // Test focusable controls, direct activation, selected state and preserved Chat draft.
    const setDraft = (text) => evaluate(`(()=>{const t=document.querySelector('textarea[aria-label*="Message"]');const set=Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set;set.call(t,${JSON.stringify(text)});t.dispatchEvent(new Event('input',{bubbles:true}));return true})()`);
    await setDraft('unsent workspace switch draft');
    const activateWorkspace = async (name) => {
      const focused = await evaluate(`(()=>{const b=document.querySelector('.tray-workspace-choice[aria-label="${name} workspace"]');if(!b||!b.getClientRects().length)return false;b.focus();return document.activeElement===b})()`);
      if (!focused) throw new Error('Cannot focus direct workspace: '+name);
      await cdp('Input.dispatchKeyEvent',{type:'rawKeyDown',key:'Enter',code:'Enter',windowsVirtualKeyCode:13,nativeVirtualKeyCode:13});
      await cdp('Input.dispatchKeyEvent',{type:'char',key:'Enter',code:'Enter',text:'\r',unmodifiedText:'\r',windowsVirtualKeyCode:13});
      await cdp('Input.dispatchKeyEvent',{type:'keyUp',key:'Enter',code:'Enter',windowsVirtualKeyCode:13,nativeVirtualKeyCode:13});
    };
    await activateWorkspace('Coding');
    await poll('direct Coding route', `Boolean(document.querySelector('.app-shell[data-route="coding"] .tray-workspace-choice[aria-label="Coding workspace"][aria-current="page"]'))`);
    await poll('Coding landing rendered', `Boolean(document.querySelector('.app-shell[data-route=\"coding\"] .coding-page'))`);
    await poll('single useful coding kickoff', `(()=>{const page=document.querySelector('.coding-page');return !!page?.querySelector('.coding-start-actions') && !page.querySelector('.coding-empty-actions') && [...page.querySelectorAll('.coding-start-actions button')].some(b=>b.textContent.trim()==='Open a folder')})()`);
    await evaluate(`document.querySelector('.coding-start-actions button').click()`);
    await poll('native picker invoked', `window.__fixture.requests.some(x=>x.method==='workspace.pickFolder')`);
    if(await evaluate(`window.__fixture.requests.some(x=>x.method==='project.save')`)) throw new Error('Canceled picker must not save a project');
    if (process.env.SKAI_DIRECT_WORKSPACE_ONLY === '1') {
      const shot = await cdp('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});
      fs.mkdirSync(path.join(root,'.tmp'),{recursive:true});
      fs.writeFileSync(path.join(root,'.tmp','coding-workspace-review.png'),Buffer.from(shot.result.data,'base64'));
    }
    await activateWorkspace('Chat');
    await poll('direct Chat route and draft restored', `Boolean(document.querySelector('.app-shell[data-route="chat"] .tray-workspace-choice[aria-label="Chat workspace"][aria-current="page"]')) && document.querySelector('textarea[aria-label*="Message"]')?.value==='unsent workspace switch draft' && !document.querySelector('.workspace-tabs-hotkeys')`);
    if (process.env.SKAI_DIRECT_WORKSPACE_ONLY === '1') {
      console.log(JSON.stringify({ok:true,directWorkspaceNavigation:true,chatDraftRestored:true,composerLayouts}));
      await cdp('Browser.close').catch(()=>{}); ws.close(); return;
    }
    const setup = await evaluate(`(()=>({route:location.pathname,model:document.querySelector('.model-picker-trigger')?.innerText,errors:[...document.querySelectorAll('[role=alert]')].map(e=>e.innerText)}))()`);
    if (!setup.model?.includes('model-a')) throw new Error(`Model A was not selected: ${JSON.stringify(setup)}`);
    await evaluate(`(()=>{const t=document.querySelector('textarea[aria-label*="Message"]');const set=Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set;set.call(t,'fixture prompt');t.dispatchEvent(new Event('input',{bubbles:true}));t.dispatchEvent(new Event('change',{bubbles:true}));return true})()`);
    await evaluate(`(()=>{const add=document.querySelector('.composer-add-button');add?.focus();add?.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}));return !!add})()`);
    await poll('Add menu keyboard open', `Boolean(document.querySelector('.composer-add-menu[role="menu"]'))`);
    await evaluate(`document.querySelector('.composer-add-menu')?.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}))`);
    await poll('Add menu keyboard close and focus restore', `!document.querySelector('.composer-add-menu')&&document.activeElement===document.querySelector('.composer-add-button')`);
    await evaluate(`(()=>{const b=[...document.querySelectorAll('button')].find(b=>/send/i.test(b.getAttribute('aria-label')||b.title||'')); if(b){b.click();return 'button'} const t=document.querySelector('textarea[aria-label*="Message"]');t.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}));return 'enter'})()`);
    await poll('request dispatched', `window.__fixture?.requests?.some(x=>x.method==='chat.complete'||x.method==='chat.stream'||x.method==='chat.send')`);
    const sent = await evaluate(`window.__fixture.requests.find(x=>['chat.complete','chat.stream','chat.send'].includes(x.method))`);
    const reqModel = sent?.params?.model;
    if (!reqModel || !String(reqModel).includes('model-a')) throw new Error(`Fixture did not receive Model A request: ${JSON.stringify(sent)}`);
    await evaluate(`document.querySelector('.model-picker-trigger')?.click()`);
    await poll('model picker option', `document.querySelectorAll('.model-picker-option').length>0`);
    await evaluate(`(()=>{const b=[...document.querySelectorAll('.model-picker-option')].find(x=>x.innerText.includes('Model B'));b?.click();return !!b})()`);
    await poll('model B selected', `document.querySelector('.model-picker-trigger')?.innerText.includes('model-b')`);
    await evaluate(`window.__fixture.release()`);
    const reply = await poll('attributed Model A reply', `(()=>{const m=[...document.querySelectorAll('.chat-message')].find(x=>x.innerText.includes('Reply from model-a'));return m?.innerText.includes('Model A')?m.innerText:null})()`, 20000);
    await cdp('Page.reload');
    await poll('chat composer after reload', `Boolean(document.querySelector('textarea[aria-label*="Message"]'))`);
    const reload = await poll('persisted reply and model label', `(()=>{const m=[...document.querySelectorAll('.chat-message')].find(x=>x.innerText.includes('Reply from model-a'));return m?.innerText.includes('Model A')?m.innerText:null})()`, 20000);
    await evaluate(`(()=>{const c=window.__fixture.conversation;if(!c)return false;c.messages.push({role:'assistant',content:'Legacy fixture',createdAtUtc:new Date().toISOString()});localStorage.setItem('fixture-conversation',JSON.stringify(c));return true})()`);
    await cdp('Page.reload');
    await poll('legacy conversation reload', `Boolean(document.querySelector('textarea[aria-label*="Message"]'))`);
    const legacy = await poll('legacy unknown label', `(()=>{const m=[...document.querySelectorAll('.chat-message')].find(x=>x.innerText.includes('Legacy fixture'));return m?.innerText.includes('Model not recorded')?m.innerText:null})()`);
    await cdp('Page.navigate',{url:`http://127.0.0.1:${port}/images`});
    await poll('Images page', `Boolean(document.querySelector('.visuals-gallery'))`, 25000);
    const embedded = await poll('embedded PNG preview', `(()=>[...document.querySelectorAll('.visuals-gallery img')].some(i=>i.src.startsWith('data:image/png')&&i.complete&&i.naturalWidth>0))()`, 15000);
    await poll('WebM decoded frame', `(()=>{const v=document.querySelector('.visuals-gallery video');return v&&v.readyState>=2&&v.videoWidth===16?true:null})()`, 10000);
    await evaluate(`document.querySelector('.visuals-gallery video')?.play()`);
    const webm = await poll('WebM playback', `(()=>{const v=document.querySelector('.visuals-gallery video');return v&&v.currentTime>0?true:null})()`, 5000);
    await evaluate(`document.querySelector('.visuals-gallery video')?.pause()`);
    await poll('offline Comfy state', `Boolean(document.querySelector('.visuals-offline-preview'))`, 18000);
    await evaluate(`document.querySelector('button[aria-label="Open image offline.png"]')?.click()`);
    await poll('selected offline Comfy output', `Boolean(document.querySelector('.visuals-offline-preview:not(.is-gallery)'))`, 5000);
    await evaluate(`(()=>[...document.querySelectorAll('button')].find(b=>b.innerText.includes('Check ComfyUI'))?.click())()`);
    await poll('explicit Comfy probe', `window.__fixture.requests.some(x=>x.method==='image.models.list')`);
    await poll('Comfy detail preview recovers', `(()=>{const img=document.querySelector('.visuals-output-media');return img&&img.complete&&img.naturalWidth>0&&!document.querySelector('.visuals-offline-preview:not(.is-gallery)')})()`, 10000);
    const methods = await evaluate(`window.__fixture.requests.map(x=>x.method)`);
    if (methods.some((x)=>/install|start|generate/i.test(x))) throw new Error('A forbidden provider start/install/generation call occurred in the fixture.');
    console.log(JSON.stringify({ ok:true, setup, composerLayouts, addMenuKeyboardFocusRestored:true, requestMethod:sent.method, sentModel:reqModel, reply, reload, legacy, embeddedPng:embedded, webmPlayback:webm, webmFixtureError:await evaluate('window.__webmFixtureError||null'), explicitComfyProbe:methods.filter(x=>x==='image.models.list').length, noProviderStartInstallGenerate:true, fixtureRequests:methods },null,2));
    await cdp('Browser.close').catch(()=>{});
    ws.close();
  } finally {
    child.kill();
    await new Promise((resolve)=>{const timer=setTimeout(resolve,1000);child.once('exit',()=>{clearTimeout(timer);resolve();});});
    try { require('node:child_process').execFileSync('powershell.exe',['-NoProfile','-Command',`Get-CimInstance Win32_Process -Filter "name='msedge.exe'" | Where-Object { $_.CommandLine -like '*${profile}*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }`],{stdio:'ignore'}); } catch {}
    server.close();
    try { fs.rmSync(profile,{recursive:true,force:true,maxRetries:5,retryDelay:250}); } catch { console.error(`Disposable browser profile cleanup deferred: ${profile}`); }
  }
}
main().catch((error)=>{console.error(error.stack||error);process.exitCode=1;});
