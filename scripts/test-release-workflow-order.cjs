'use strict';
const {test}=require('node:test'), assert=require('node:assert/strict');
const fs=require('node:fs'), path=require('node:path'), vm=require('node:vm');
const source=fs.readFileSync(path.join(__dirname,'audit-release-workflow.cjs'),'utf8');
const workflow=path.resolve(__dirname,'../.github/workflows/release.yml');
const baseline=fs.readFileSync(workflow,'utf8').replace(/\r\n/g,'\n');
const checkout='      - uses: actions/checkout@v4\n        with:\n          persist-credentials: false\n';
function audit(text){
 const errors=[];
 vm.runInNewContext(source,{
  require:id=>id==='node:fs'?{...fs,readFileSync:(file,...args)=>file===workflow?text:fs.readFileSync(file,...args)}:require(id),
  __dirname,console:{log:()=>{},error:(msg)=>errors.push(msg)},
  process:{exit:(code)=>{assert.equal(code,1);}},
 });
 return errors.join('\n');
}
test('checkout before candidate downloads passes',()=>assert.equal(audit(baseline),''));
test('late checkout before seal rejected',()=>{
 const candidate=baseline.indexOf('\n  candidate:\n');
 const remainder=baseline.slice(candidate).replace(checkout,'').replace('      - name: Seal unpublished candidate inventory',checkout+'      - name: Seal unpublished candidate inventory');
 assert.match(audit(baseline.slice(0,candidate)+remainder),/must check out first/);
});
test('release publication is refused by audit',()=>assert.match(audit(baseline+'      - uses: softprops/action-gh-release@v3\n'),/must not publish/));
