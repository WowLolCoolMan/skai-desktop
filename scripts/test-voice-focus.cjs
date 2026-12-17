const fs=require("fs"),assert=require("assert/strict");
const s=fs.readFileSync(require("path").join(__dirname,"../apps/desktop/src/features/catalog/VoiceSetupGuide.tsx"),"utf8");
const {stripTypeScriptTypes}=require("node:module");
const effect=s.slice(s.indexOf("  useLayoutEffect(() =>"),s.indexOf("  const [sampleBusy"));
const callback=s.slice(s.indexOf("  const checkMicrophone ="),s.indexOf("  const samplePlayback"));
function compiled(source){return stripTypeScriptTypes(source)}
for(const scenario of ["success","denied","already completed","tab away","section exit"]){
 const body={},button={isConnected:true},other={},doc={body,activeElement:button};
 let focused=0,announcements=[],states=[],layout;
 const nextSection={current:{querySelector:()=>button}},setupHeading={current:{focus:()=>focused++}},pendingFocus={current:null};
 const env={useLayoutEffect:f=>layout=f,nextSection,setupHeading,pendingFocus,document:doc,
   checkMic:(_r,_m,set)=>{set(scenario==="denied"?"permission not granted":"capture started and stopped")},
   micOperation:{current:{}},navigator:{mediaDevices:{}},setMic:v=>states.push(v),setMicAnnouncement:v=>announcements.push(v),setCheckingMic:()=>{}};
 const code=compiled(effect+callback)+"\nreturn checkMicrophone;";
 const run=new Function(...Object.keys(env),code)(...Object.values(env));
 if(scenario==="tab away")doc.activeElement=other;
 if(scenario==="section exit"){nextSection.current=null;setupHeading.current=null;doc.activeElement=body;}
 if(scenario==="already completed")nextSection.current=null;
 run();run();
 if(scenario==="success"){button.isConnected=false;doc.activeElement=body;}
 layout();
 assert.equal(focused,scenario==="success"?1:0,scenario);
 assert.equal(new Set(announcements).size,1,scenario+" stable announcement text");
 assert.equal(states.length,2);
 console.log("PASS",scenario);
}
