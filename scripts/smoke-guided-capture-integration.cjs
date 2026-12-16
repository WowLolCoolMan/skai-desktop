// Isolated rendering test. Never connects to a real Host or media input.
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { spawn } = require('node:child_process');

const root = path.resolve(__dirname, "..");
const dist = path.resolve(process.env.SKAI_AUDIT_DIST || path.join(root, "apps/desktop/dist"));
const edge = process.env.SKAI_EDGE_PATH || "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";
const profile = fs.mkdtempSync(path.join(os.tmpdir(), "skai-voice-fixture-"));
const mime = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://127.0.0.1');
  if (url.pathname === "/" || url.pathname === "/marketplace" || url.pathname === "/personas" || url.pathname === "/persona-workshop") {
    let html = fs.readFileSync(path.join(dist, 'index.html'), 'utf8');
    const entry = html.match(/<script[^>]+src="([^"]+\.js)"[^>]*><\/script>/)?.[1];
    if (!entry) { res.writeHead(500); res.end('Could not find renderer entry'); return; }
    const bootstrap = `<script type="module">
      const models=[{model:'model-a',displayName:'Model A',provider:'Ollama',endpoint:location.origin+'/ollama',vision:'unsupported',capabilities:['Text generation']},{model:'model-b',displayName:'Model B',provider:'Ollama',endpoint:location.origin+'/ollama',vision:'unsupported',capabilities:['Text generation']}];
      localStorage.setItem("skai.onboarding.completed.v1", "true");
      localStorage.setItem("skai.companion.preferences.v1",JSON.stringify({ready:true,callReady:true,localStreamingSpeech:true,exactModelLeasing:true,micPermission:"granted"}));
      localStorage.setItem("skai.navigation.route", sessionStorage.getItem("qa.firstMount") ? "marketplace" : "personas"); sessionStorage.setItem("qa.firstMount","1");
      localStorage.setItem("skai.preferredModels.v1", JSON.stringify({chat:{model:"model-a",provider:"Ollama",endpoint:location.origin+"/ollama"}}));
      window.__fixture={requests:JSON.parse(localStorage.getItem("qa.requests")||"[]")};
      window.__voice=JSON.parse(localStorage.getItem("qa.voice")||"null")||{whisper:"not-installed",kokoro:"not-installed",micCalls:0};
      navigator.permissions.query=async()=>({state:"denied"});
      Object.defineProperty(navigator.mediaDevices,"getUserMedia",{value:async()=>{window.__voice.micCalls++;throw new DOMException("Fixture capture unavailable","NotAllowedError")}});
      window.skaiAgent={request:async(method,params={})=>{window.__fixture.requests.push({method,params});localStorage.setItem("qa.requests",JSON.stringify(window.__fixture.requests));let result={};if(method==='runtime.health')result={status:'ready',version:'fixture',capabilities:[]};else if(method==='settings.get')result={endpoint:location.origin+'/ollama',provider:'Ollama',model:'model-a',comfyEndpoint:location.origin+'/fixture-comfy',themeMode:'dark'};else if(method==='models.list')result=localStorage.getItem('qa.modelsVisible') ? models : [];
else if(method==='models.runtime.status')result={available:true};
else if(method==='airllm.status')result={dependenciesAvailable:false};
else if(method==='marketplace.catalog')result={catalogEntries:[{id:"whisper-large-v3",adapter:"local-voice-whisper",localOnly:true,installable:!window.__voice.hideWhisperInstaller},{id:"kokoro-82m",adapter:"local-voice-kokoro",localOnly:true,installable:true}],skills:[],tools:[],voices:[],runtimes:[],providers:[]};
else if(method==='voice.models')result={models:window.__voice.kokoro==="installed"?[{id:"kokoro-82m-onnx",name:"Fixture Kokoro",adapterAvailable:true,installed:true,lowResource:false}]:[]};
else if(method==="voice.speak")result={engine:"other-engine",audioDataUrl:"data:audio/wav;base64,AA=="};
else if(/^voice[.](whisper|kokoro)[.]install[.](start|status)$/.test(method)){const [,pkg,,op]=method.split(".");if(op==="start")window.__voice[pkg]="installing";localStorage.setItem("qa.voice",JSON.stringify(window.__voice));const state=window.__voice[pkg];result={installed:state==="installed",status:state,step:state==="installing"?"Downloading fixture weights":null,error:state==="failed"?"Fixture checksum error":null};}
else if(method==="marketplace.models.search")result={models:[],providers:{}};
else if(method==="conversations.list"||method==="chat.queue.list"||method==="projects.list"||method==="tasks.list"||method==="scheduled.list"||method==="persona.list"||method==="harness.adapters.list"||method==="memory.list")result=[];
else if(method==="appearance.getThemes")result={families:[],problems:[],picks:{lightTheme:"builtin:Skai/Skai Light",darkTheme:"builtin:Skai/Skai Dark"},fonts:{},customFonts:[],themesDir:"",fontsDir:""};
return {v:1,id:"fixture-"+method,ok:true,result};},onProgress:()=>()=>{},window:{platform:"win32",onCloseRequested:()=>()=>{},setTitleBarTheme:async()=>true},pet:{setState:()=>{},setVisible:()=>{},setMotion:()=>{},onVisibilityChange:()=>()=>{}}};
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
  const child = spawn(edge, ['--headless=new', '--disable-gpu','--disable-background-networking','--disable-component-update','--disable-sync','--proxy-server=http://127.0.0.1:1', '--no-first-run', '--no-default-browser-check', `--user-data-dir=${profile}`, `--remote-debugging-port=${debugPort}`, `http://127.0.0.1:${port}/personas`], { stdio: 'ignore', windowsHide: true });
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
    const assert=require("node:assert/strict");
    const [width,height]=(process.env.SKAI_AUDIT_SIZE||'1024x768').split('x').map(Number);
    await cdp('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false});
    const btn=(label)=>evaluate('(()=>{const b=[...document.querySelectorAll("button")].find(x=>x.getClientRects().length&&(x.innerText.trim()==='+JSON.stringify(label)+'||x.getAttribute("aria-label")==='+JSON.stringify(label)+'));if(!b||b.disabled||b.getAttribute("aria-disabled")==="true")return false;b.click();return true})()');
    const see=async(label)=>poll(label,'document.body.innerText.includes('+JSON.stringify(label)+')',9000);
    const click=async(label)=>{const start=Date.now(); while(Date.now()-start<9000){if(await btn(label))return;await wait(100)} throw Error("Disabled or missing: "+label+" | "+await evaluate('document.body.innerText.slice(0,1100)'))};
    const starts=(pkg)=>evaluate('window.__fixture.requests.filter(x=>x.method==='+JSON.stringify('voice.'+pkg+'.install.start')+').length');
    const set=(k,v)=>evaluate('window.__voice['+JSON.stringify(k)+']='+JSON.stringify(v)+';localStorage.setItem("qa.voice",JSON.stringify(window.__voice))');
    await click('Skai Companion');
    await poll('real Companion component','!!document.querySelector(".companion-page")');
    await poll('call disabled and real adapter blocker','document.querySelector(".companion-call-unavailable")?.textContent.includes("Unavailable")&&[...document.querySelectorAll(".companion-call-card button")].some(b=>b.disabled&&b.title.includes("streaming recognition"))');
    assert.equal(await evaluate('window.__voice.micCalls'),0);
    assert.equal(await evaluate('window.__fixture.requests.filter(x=>["voice.speak","chat.complete","chat.stream"].includes(x.method)).length'),0);
    await click('Open Voice Setup');await see('Installing models here will not enable calls.');
    await click('Home');
    await poll('chat composer','!!document.querySelector("textarea")');
    await evaluate('(()=>{const t=document.querySelector("textarea");Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,"value").set.call(t,"Synthetic integration draft");t.dispatchEvent(new Event("input",{bubbles:true}));})()');
    await click('Marketplace');await click('Home');
    await poll('chat draft retained','document.querySelector("textarea")?.value==="Synthetic integration draft"');
    await click('Marketplace');
    await click('Voice setup');await see('Installing models here will not enable calls.');await see('No installed local model is listed.');await click('Browse local models in Marketplace');await click('Return to Voice setup');await see('No installed local model is listed.');
    await evaluate('localStorage.setItem("qa.modelsVisible","1");sessionStorage.removeItem("skai.voice.setup-marketplace.v1")');await click('Marketplace');await cdp('Page.reload');
    await click('Voice setup');await see('No local conversation model selected.');await see('Exact package is not installed.');await see('permission not granted');
    assert.equal(await evaluate('window.__voice.micCalls'),0);
    const focus=label=>evaluate('(()=>{const b=[...document.querySelectorAll("button")].find(x=>x.innerText.trim()==='+JSON.stringify(label)+');b?.focus();return document.activeElement===b})()');
    const key=async(name,code)=>{const v=name==="Enter"?13:27;await cdp('Input.dispatchKeyEvent',{type:name==="Enter"?'keyDown':'rawKeyDown',key:name,code,windowsVirtualKeyCode:v,nativeVirtualKeyCode:v,...(name==="Enter"?{text:'\r',unmodifiedText:'\r'}:{})});await cdp('Input.dispatchKeyEvent',{type:'keyUp',key:name,code,windowsVirtualKeyCode:v,nativeVirtualKeyCode:v});};
    await see('Step 2 of 5');await click('Choose a Companion model');await poll('focus model picker','document.activeElement.tagName === "SELECT"');await evaluate('(()=>{const s=document.activeElement;s.selectedIndex=1;s.dispatchEvent(new Event("change",{bubbles:true}));})()');await see('Step 3 of 5');await click('Open Whisper setup');
    await poll('review trigger enabled','[...document.querySelectorAll("button")].some(b=>b.innerText==="Review installation"&&b.getAttribute("aria-disabled")==="false")');
    assert.equal(await focus("Review installation"),true);await key("Enter","Enter");
    await poll('review heading focused','document.activeElement.textContent==="Review Whisper large-v3 installation" && document.activeElement.tagName==="H3"');
    await key("Escape","Escape");await poll('Escape restored trigger','!document.querySelector("dialog[open]")&&document.activeElement.innerText==="Review installation"');
    await click('Review installation');await click('Cancel review');await poll('Cancel restored trigger','!document.querySelector("dialog[open]")&&document.activeElement.innerText==="Review installation"');
    assert.equal(await starts('whisper'),0);
    await click('Review installation');await set('hideWhisperInstaller',true);
    await poll('stale catalog blocks confirm','document.querySelector("dialog[open] [role=status]")?.textContent.includes("did not verify")&&[...document.querySelectorAll("dialog[open] button")].find(b=>b.innerText==="Install Whisper large-v3")?.getAttribute("aria-disabled")==="true"');
    assert.equal(await focus("Install Whisper large-v3"),true);await key("Enter","Enter");
    assert.equal(await starts('whisper'),0);
    await set('hideWhisperInstaller',false);await set('whisper','installed');
    await poll('fresh installed status blocks confirm','document.querySelector("dialog[open] [role=status]")?.textContent.includes("already installed")');
    await click('Cancel review');await poll('disabled review trigger keeps focus','document.activeElement.innerText==="Review installation"&&document.activeElement.getAttribute("aria-disabled")==="true"');
    await set('whisper','not-installed');await click('Pause status checks');await click('Resume status checks');
    await click('Review installation');assert.equal(await focus("Install Whisper large-v3"),true);await key("Enter","Enter");
    await see('Downloading fixture weights');assert.equal(await starts('whisper'),1);
    await cdp('Page.reload');await click('Voice setup');await click('Review Whisper in Marketplace');await see('Downloading fixture weights');
    assert.equal(await starts('whisper'),1,'Reload resumed the existing Host install without starting a duplicate');
    assert.equal(await focus('Stop checking status'),true);await key("Enter","Enter");await see('Any running install continues on the Host.');
    await poll('pause keeps focused position','document.activeElement.innerText==="Resume status checks"');
    console.log('Keyboard: review heading focus, Escape + Cancel restore, stale catalog/status prevents dispatch, focus survives disabled Review and renamed Pause/Resume');
    const count=await evaluate('window.__fixture.requests.filter(x=>x.method==="voice.whisper.install.status").length');await wait(1350);
    assert.equal(await evaluate('window.__fixture.requests.filter(x=>x.method==="voice.whisper.install.status").length'),count);
    await click('Return to Voice setup');await see('Downloading fixture weights');await click('Review Whisper in Marketplace');await see('Downloading fixture weights');
    assert.equal(await starts('whisper'),1);await set('whisper','installed');await see('Host reports exact package installed. Live behavior is not verified.');
    await click('Return to Voice setup');await see('Host reports exact package installed. Live behavior is not verified.');
    await evaluate('(()=>{const s=[...document.querySelectorAll("label")].find(l=>l.firstChild?.textContent.trim()==="Companion model").querySelector("select");s.selectedIndex=1;s.dispatchEvent(new Event("change",{bubbles:true}));})()');
    await see('is listed. Inference not tested.');
    await click('Review Kokoro in Marketplace');await click('Review installation');await click('Install Kokoro 82M ONNX');await see('Downloading fixture weights');
    await set('kokoro','failed');await see('Fixture checksum error');await click('Review retry');await click('Install Kokoro 82M ONNX');assert.equal(await starts('kokoro'),2);
    await set('kokoro','installed');await see('Host reports exact package installed. Live behavior is not verified.');
    await click('Return to Voice setup');await click('Use Kokoro for local speech');await click('Play exact Kokoro sample');await see('No alternate voice was used.');
    const voice=await evaluate('window.__fixture.requests.filter(x=>x.method==="voice.speak")');assert.equal(voice.length,1);
    assert.deepEqual(voice[0].params,{modelId:'kokoro-82m-onnx',text:'Skai local playback check.',rate:1});
    assert.equal(await evaluate('window.__voice.micCalls'),0);await click('Check access now');await see('If access was denied');
    assert.equal(await evaluate('window.__voice.micCalls'),1);
    console.log('Mounted fake bridge passed: no passive mic prompt, cancel before start, progress, pause, return/resume no duplicate, mocked install/failure/retry, exact playback fail-closed, explicit simulated device check');
    await cdp('Browser.close').catch(()=>{});
    ws.close();
  } finally {
    child.kill();
    await new Promise((resolve)=>{const timer=setTimeout(resolve,1000);child.once('exit',()=>{clearTimeout(timer);resolve();});});

    server.close();

  }
}
main().catch((error)=>{console.error(error.stack||error);process.exitCode=1;});
