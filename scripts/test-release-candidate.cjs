'use strict';
const {test}=require('node:test'), assert=require('node:assert/strict');
const fs=require('node:fs'), os=require('node:os'), path=require('node:path');
const {seal,verify,names}=require('./release-candidate.cjs');
const {spawnSync}=require('node:child_process');
const {createHash}=require('node:crypto');
const unsignedLabel='UNSIGNED TEST RELEASE: artifacts are not trusted publisher-signed.\n';
function pending(t,signed=true){
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'skai-candidate-'));
 t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
 const id={schema:1,repository:'WowLolCoolMan/skai-desktop',run:'123456',attempt:'2',commit:'a'.repeat(40),tree:'c'.repeat(40),version:'0.1.6',tag:'v0.1.6',signed};
 for(const name of names(id.version,signed)) fs.writeFileSync(path.join(root,name),'fixture '+name);
 const windows = ['Skai Desktop.exe','SkaiDesktop.AgentHost.exe','Skai-Desktop-0.1.6-Setup-x64.exe']
   .map(name=>'file='+name+'\nstatus='+(signed?'Valid':'NotSigned')+'\nsubject=fixture\nsha256='+'0'.repeat(64)+'\n\r\n').join('');
 const linux='keyid=fixture\nsignature=Skai-Desktop-electron-linux-x64.tar.gz.asc\nsignature=Skai-Desktop-0.1.6-x64.AppImage.asc\n';
 fs.writeFileSync(path.join(root,'SIGNATURES-electron-win-x64.txt'),windows);
 if(signed) fs.writeFileSync(path.join(root,'SIGNATURES-electron-linux-x64.txt'),linux);
 fs.writeFileSync(path.join(root,'SIGNATURES.txt'),signed?windows+linux:unsignedLabel);
 return {root,id,windows,linux};
}
function fixture(t,signed=true){
 const {root,id}=pending(t,signed);
 const approval={...id,manifestSha256:seal(root,id)};
 return {root,id,approval};
}

for (const [ready,testing,ok] of [
 ['true','false',true],['','true',true],['false','true',true],['true','',true],
 ['true','true',false],['false','false',false],['','',false],['TRUE','true',false],['true','yes',false],
]) {
 test('candidate preflight: signing='+ready+', unsigned='+testing,()=>{
   const result=spawnSync(process.execPath,[path.join(__dirname,'release-candidate.cjs'),'check-mode'],{
     env:{CANDIDATE_SIGNING_READY:ready,CANDIDATE_UNSIGNED_TEST:testing},encoding:'utf8'
   });
   assert.ifError(result.error);
   assert.equal(result.status,ok?0:2,result.stderr);
   if(!ok) assert.match(result.stderr,/signing mode/);
 });
}
test('signed inventory rejects unsigned label before writing a receipt',t=>{
 const {root,id}=pending(t);
 fs.writeFileSync(path.join(root,'SIGNATURES.txt'),unsignedLabel);
 assert.throws(()=>seal(root,id),/signing evidence/);
 assert(!fs.existsSync(path.join(root,'candidate-manifest.json')));
});
test('unsigned inventory must carry its explicit warning',t=>{
 const {root,id,windows}=pending(t,false);
 fs.writeFileSync(path.join(root,'SIGNATURES.txt'),windows);
 assert.throws(()=>seal(root,id),/signing evidence/);
});
test('signed inventory requires exact platform summaries in workflow order',t=>{
 const {root,id,windows,linux}=pending(t);
 fs.writeFileSync(path.join(root,'SIGNATURES.txt'),linux+windows);
 assert.throws(()=>seal(root,id),/signing evidence/);
});
test('matching aggregate does not excuse an unsigned Windows entry',t=>{
 const {root,id,windows,linux}=pending(t);
 const bad=windows.replace('status=Valid','status=NotSigned');
 fs.writeFileSync(path.join(root,'SIGNATURES-electron-win-x64.txt'),bad);
 fs.writeFileSync(path.join(root,'SIGNATURES.txt'),bad+linux);
 assert.throws(()=>seal(root,id),/signing evidence/);
});
test('verification independently rejects a legacy seal with a matching digest but the wrong mode label',t=>{
 const {root,approval}=fixture(t);
 const file=path.join(root,'candidate-manifest.json');
 const doc=JSON.parse(fs.readFileSync(file,'utf8'));
 const hash=value=>createHash('sha256').update(value).digest('hex');
 fs.writeFileSync(path.join(root,'SIGNATURES.txt'),unsignedLabel);
 Object.assign(doc.files.find(item=>item.name==='SIGNATURES.txt'),{size:Buffer.byteLength(unsignedLabel),sha256:hash(unsignedLabel)});
 fs.writeFileSync(file,JSON.stringify(doc,null,2)+'\n');
 approval.manifestSha256=hash(fs.readFileSync(file));
 assert.throws(()=>verify(root,approval,approval.commit),/signing evidence/);
});
test('matching exact bytes produce write-free promotion inventory',t=>{const {root,approval}=fixture(t);const p=verify(root,approval,approval.commit);assert.equal(p.published,false);assert.equal(p.files.length,15);});
for(const key of ['tree','run','attempt','manifestSha256','tag']){
 test('reject approval substitution: '+key,t=>{const {root,approval}=fixture(t);approval[key]={tree:'e'.repeat(40),run:'323',attempt:'3',manifestSha256:'f'.repeat(64),tag:'v8.9.9'}[key]; assert.throws(()=>verify(root,approval,approval.commit));});
}
test('wrong peeled tag',t=>{const {root,approval}=fixture(t);assert.throws(()=>verify(root,approval,'b'.repeat(40)),/tag/);});
test('unsigned cannot promote',t=>{const {root,approval}=fixture(t,false);assert.throws(()=>verify(root,approval,approval.commit),/signed independent/);});
test('swapped file rejected even with unchanged seal',t=>{const {root,approval}=fixture(t);fs.writeFileSync(path.join(root,'latest.yml'),'tampered');assert.throws(()=>verify(root,approval,approval.commit),/asset bytes/);});
test('unexpected and missing assets refused',t=>{const {root,approval}=fixture(t);fs.unlinkSync(path.join(root,'latest.yml'));fs.writeFileSync(path.join(root,'extra.txt'),'fixture');assert.throws(()=>verify(root,approval,approval.commit),/payload/);});
