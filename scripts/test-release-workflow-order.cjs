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
test('candidate mode flags cannot be scoped to a single step',()=>{
 const line='  CANDIDATE_SIGNING_READY: ${{ vars.RELEASE_SIGNING_READY }}';
 const changed=baseline.replace(line+'\n','').replace('          CANDIDATE_SHA:', '        '+line+'\n          CANDIDATE_SHA:');
 assert.match(audit(changed),/shared signing mode/);
});
test('both packaging and candidate preparation must enforce signing mode',()=>{
 const changed=baseline.replace('run: node scripts/release-candidate.cjs check-mode','run: echo skipped');
 assert.match(audit(changed),/signing mode preflight/);
});
test('candidate evidence must use the same mode as the sealer',()=>{
 const changed=baseline.replace('"${CANDIDATE_UNSIGNED_TEST:-}"', '"${RELEASE_SIGNING_READY:-}"');
 assert.match(audit(changed),/evidence must use/);
});
test('late checkout before seal rejected',()=>{
 const candidate=baseline.indexOf('\n  candidate:\n');
 const remainder=baseline.slice(candidate).replace(checkout,'').replace('      - name: Seal unpublished candidate inventory',checkout+'      - name: Seal unpublished candidate inventory');
 assert.match(audit(baseline.slice(0,candidate)+remainder),/must check out first/);
});
test('release publication is refused by audit',()=>assert.match(audit(baseline+'      - uses: softprops/action-gh-release@v3\n'),/must not publish/));
