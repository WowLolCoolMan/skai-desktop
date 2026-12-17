const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=process.argv[2] || path.resolve(__dirname,'..');
const strip=require('node:module').stripTypeScriptTypes;
const s=fs.readFileSync(path.join(root,'apps/desktop/src/app/navigation.ts'),'utf8');
const code=strip(s).replace(/^import.+$/gm,"").replace(/^export (?=(?:function|const) )/gm,"");
const routes=['chat','projects','coding','settings','models','compare','images','video','marketplace','terminal','memory','usage','scheduled','onboarding','search','pet-workshop','voice-workbench','persona-workshop','skai-support'];
const counts={pass:0,fail:0};const failures=[];
function check(label,f){try{f();counts.pass++}catch(e){counts.fail++;failures.push({label,error:e.message})}}
function load(url,saved='') {
 let loc=new URL(url), storage=new Map([['skai.navigation.route',saved]]), visits=[];
 const history={state:null,pushState(data,_,next){this.state=data;loc=new URL(next,loc);visits.push(loc.href)},replaceState(data,_,next){this.state=data;loc=new URL(next,loc)}};
 const ctx={exports:{},window:{get location(){return loc},history,dispatchEvent(){}},localStorage:{getItem(k){return storage.get(k)},setItem(k,v){storage.set(k,v)}},PopStateEvent:class{}};
 vm.runInNewContext(code+";Object.assign(exports,{routeFromLocation,navigate,initializeNavigation,navigatePersonaWorkshop,personaWorkshopLocation})",ctx);return {...ctx.exports,visits,loc:()=>loc.href};
}
for(const protocol of ['file','http']){
 const u=(r)=>protocol==='file'?'file:///fixture/index.html#/'+r:'http://fixture.test/'+r;
 for (const x of routes) for(const y of routes) check(protocol+':'+x+'>'+y,()=>{const n=load(u(x),'usage');assert.equal(n.routeFromLocation(),x);n.initializeNavigation(x);n.navigate(y);assert.equal(n.routeFromLocation(),y);assert.equal(n.visits.length,x===y?0:1);});
 for (const [a,b] of [['workbench','chat'],['plugins','marketplace'],['personas','persona-workshop'],['persona-groups','persona-workshop']]) check(protocol+':legacy:'+a,()=>assert.equal(load(u(a)).routeFromLocation(),b));
 check(protocol+':encoded persona round trip',()=>{const n=load(u('chat'));n.navigatePersonaWorkshop('chat','person / # café','chat % 1');assert.equal(n.personaWorkshopLocation().personaId,'person / # café');assert.equal(n.personaWorkshopLocation().conversationId,'chat % 1')});
 check(protocol+':malformed persona fallback',()=>{const x=load(u('persona-workshop/chat/%E0%A4%A/valid')).personaWorkshopLocation();assert.equal(x.personaId,null);assert.equal(x.conversationId,'valid')});
 check(protocol+':malformed standalone route fallback',()=>assert.equal(load(u('%E0%A4%A'),'chat').routeFromLocation(),'chat'));
}
console.log(JSON.stringify({counts,failures},null,2));process.exitCode=counts.fail?1:0;
