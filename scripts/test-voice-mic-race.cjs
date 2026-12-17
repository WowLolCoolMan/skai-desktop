const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { test } = require('node:test');
const { stripTypeScriptTypes } = require('node:module');
const root = path.resolve(__dirname, '..');
const source = 'apps/desktop/src/features/catalog/VoiceSetupGuide.tsx';
const helper = 'apps/desktop/src/features/catalog/voiceMicCheck.ts';
const deferred = () => { let resolve, reject; const promise = new Promise((a,b) => {resolve=a;reject=b;}); return {promise,resolve,reject}; };
const flush = () => new Promise(resolve => setImmediate(resolve));

function mount(media, permissions) {
  const slots = []; let cursor=0, cleanup;
  const react = {
    useState(initial) { const i=cursor++; if (!(i in slots)) slots[i]=typeof initial==='function'?initial():initial; return [slots[i], value => { slots[i]=typeof value==='function'?value(slots[i]):value; }]; },
    useRef(initial) { const i=cursor++; return slots[i] ??= {current:initial}; },
    useLayoutEffect(fn) { const i=cursor++; if (!(i in slots)) {slots[i]=true;fn();} },
    useEffect(fn) { const i=cursor++; if (!(i in slots)) {slots[i]=true; cleanup=fn();} },
  };
  const jsx = (type, props) => ({type,props:props||{}});
  const navigator = {mediaDevices:media,permissions};
  const window = {addEventListener(){},removeEventListener(){}};
  const storage = {getItem(){return null;},setItem(){}};
  const load = file => {
    const text = process.env.SKAI_BASELINE && file===source ? execFileSync('git',['-C',root,'show',`HEAD:${source}`],{encoding:'utf8'}) : fs.readFileSync(path.join(root,file),'utf8');
    const js=stripTypeScriptTypes((file===source ? text.slice(0,text.indexOf('  return <Card'))+'  return {checkMicrophone,refresh};\n}' : text)
      .replace(/^import .*;\r?$/gm,'').replace(/export /g,''));
    const mod={exports:{}};
    const req = name => name==='react'?react:name==='react/jsx-runtime'?{jsx,jsxs:jsx}:name==='./voiceMicCheck'?load(helper):name==='./marketplaceRequest'?{request:async()=>({ok:false})}:name.includes('nativeTts')?{selectedVoiceSettings:()=>({}),refreshInstalledVoiceModels:async()=>{},installedVoiceModels:[],saveVoiceSetting(){}}:name==='./voiceSetup'?{uncheckedInstall:{state:'not-verified'},voiceInstallEvidence:()=>({state:'not-verified'})}:{};
    if (file!==source) { const out=stripTypeScriptTypes(text).replace(/export /g,''); return new Function(`${out}\nreturn {checkMic,refreshMic};`)(); }
    const bindings = {...react, ...load(helper), request:req('./marketplaceRequest').request, ...req('../../services/nativeTts'), ...req('./voiceSetup'), isLocalEndpoint:()=>false};
    mod.exports=new Function('bindings','navigator','window','localStorage','sessionStorage',`const {useState,useRef,useEffect,useLayoutEffect,checkMic,refreshMic,request,selectedVoiceSettings,refreshInstalledVoiceModels,installedVoiceModels,saveVoiceSetting,uncheckedInstall,voiceInstallEvidence,isLocalEndpoint}=bindings;\n${js}\nreturn typeof VoiceSetupGuide === 'function' ? {VoiceSetupGuide} : {checkMic,refreshMic};`)(bindings,navigator,window,storage,storage);
    return mod.exports;
  };
  const Component=load(source).VoiceSetupGuide;
  function render() {cursor=0;return Component({models:[],onNavigate(){}});}
  render();
  return { click(){render().checkMicrophone();}, refresh(){render().refresh();}, state(){return slots.find(x=>typeof x==='string' && ['not verified','permission not granted','permission granted, untested','device unavailable','capture started and stopped'].includes(x));}, unmount(){cleanup?.();} };
}
const stream = () => {let stops=0; const track={readyState:'live',stop(){stops++;}};return {getAudioTracks:()=>[track],getTracks:()=>[track],stops:()=>stops};};
for(const scenario of ['denied query','rejected query','empty devices','present devices','refresh during capture']) {
  test(scenario,async()=>{
    const query=deferred(), devices=deferred(), capture=deferred(); let calls=0;
    const media={getUserMedia(){calls++;return capture.promise;},enumerateDevices:()=>devices.promise};
    const app=mount(media,{query:()=>query.promise}); await flush();
    if(scenario.includes('devices')) {query.resolve({state:'granted'});await flush();}
    app.click(); app.click(); assert.equal(calls,1,'overlapping explicit checks');
    const s=stream();
    if(scenario==='refresh during capture') {app.refresh();await flush();query.resolve({state:'denied'});await flush();assert.notEqual(app.state(),'permission not granted');capture.resolve(s);await flush();assert.equal(s.stops(),1);assert.equal(app.state(),'capture started and stopped');app.unmount();return;}
    if(scenario==='present devices') capture.reject(Object.assign(new Error('fixture'),{name:'NotAllowedError'})); else capture.resolve(s);
    await flush();assert.equal(s.stops(),scenario==='present devices'?0:1);
    const expected=scenario==='present devices'?'permission not granted':'capture started and stopped'; assert.equal(app.state(),expected);
    if(scenario==='denied query')query.resolve({state:'denied'});
    if(scenario==='rejected query')query.reject(new Error('fixture'));
    if(scenario==='empty devices')devices.resolve([]);
    if(scenario==='present devices')devices.resolve([{kind:'audioinput'}]);
    await flush();assert.equal(app.state(),expected);app.unmount();
  });
}

test('unmount releases a late explicit stream without updating state',async()=>{
  const capture=deferred(), query=deferred(); const s=stream();
  const app=mount({getUserMedia:()=>capture.promise,enumerateDevices:async()=>[]},{query:()=>query.promise});
  await flush(); app.click(); app.unmount(); capture.resolve(s); query.resolve({state:'denied'}); await flush();
  assert.equal(s.stops(),1); assert.notEqual(app.state(),'capture started and stopped');
});
