'use strict';
const {test}=require('node:test'), assert=require('node:assert/strict');
const fs=require('node:fs'), os=require('node:os'), path=require('node:path');
const {seal,verify,names}=require('./release-candidate.cjs');
function fixture(t,signed=true){
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'skai-candidate-'));
 t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
 const id={schema:1,repository:'WowLolCoolMan/skai-desktop',run:'123456',attempt:'2',commit:'a'.repeat(40),tree:'c'.repeat(40),version:'0.1.6',tag:'v0.1.6',signed};
 for(const name of names(id.version,signed)) fs.writeFileSync(path.join(root,name),'fixture '+name);
 const approval={...id,manifestSha256:seal(root,id)};
 return {root,id,approval};
}
test('matching exact bytes produce write-free promotion inventory',t=>{const {root,approval}=fixture(t);const p=verify(root,approval,approval.commit);assert.equal(p.published,false);assert.equal(p.files.length,15);});
for(const key of ['tree','run','attempt','manifestSha256','tag']){
 test('reject approval substitution: '+key,t=>{const {root,approval}=fixture(t);approval[key]={tree:'e'.repeat(40),run:'323',attempt:'3',manifestSha256:'f'.repeat(64),tag:'v8.9.9'}[key]; assert.throws(()=>verify(root,approval,approval.commit));});
}
test('wrong peeled tag',t=>{const {root,approval}=fixture(t);assert.throws(()=>verify(root,approval,'b'.repeat(40)),/tag/);});
test('unsigned cannot promote',t=>{const {root,approval}=fixture(t,false);assert.throws(()=>verify(root,approval,approval.commit),/signed independent/);});
test('swapped file rejected even with unchanged seal',t=>{const {root,approval}=fixture(t);fs.writeFileSync(path.join(root,'latest.yml'),'tampered');assert.throws(()=>verify(root,approval,approval.commit),/asset bytes/);});
test('unexpected and missing assets refused',t=>{const {root,approval}=fixture(t);fs.unlinkSync(path.join(root,'latest.yml'));fs.writeFileSync(path.join(root,'extra.txt'),'fixture');assert.throws(()=>verify(root,approval,approval.commit),/payload/);});
