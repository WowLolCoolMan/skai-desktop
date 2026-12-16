'use strict';
const {test}=require('node:test'), assert=require('node:assert/strict');
const {metadata,read,assertFeedVersion,assertInstallerName}=require('./release-version.cjs');
const {names}=require('./release-candidate.cjs');
for (const [version,previous] of [['0.1.6','0.1.5'],['0.1.7','0.1.6']]) {
 test(`exact ${version} version survives filename, installer, updater and inventory boundaries`,()=>{
   const m=metadata(version,version);
   assert.deepEqual(m,{version,previousVersion:previous,windowsInstaller:`Skai-Desktop-${version}-Setup-x64.exe`,linuxAppImage:`Skai-Desktop-${version}-x64.AppImage`});
   assertInstallerName(m.windowsInstaller,version);
   assertFeedVersion({version,path:m.windowsInstaller,files:[{url:m.windowsInstaller}]},version);
   assert.throws(()=>assertFeedVersion({version:previous,path:m.windowsInstaller,files:[{url:m.windowsInstaller}]},version));
   assert.throws(()=>assertFeedVersion({version,path:'other.exe',files:[{url:m.windowsInstaller}]},version));
   assert.throws(()=>assertFeedVersion({version,path:m.windowsInstaller,files:[{url:m.windowsInstaller},{url:'other.exe'}]},version));
   assert.throws(()=>assertInstallerName(`Skai-Desktop-${previous}-Setup-x64.exe`,version));
   const expected=names(version,true);
   assert(expected.includes(m.windowsInstaller)&&expected.includes(m.linuxAppImage+'.asc'));
   assert(!names(version,false).includes(m.linuxAppImage+'.asc'));
 });
}
test('invalid, injected, ambiguous, and no-predecessor versions fail closed',()=>{
 for(const v of ['0.1.06','0.1.7\nINJECT=yes','0.1.7;exit','v0.1.7','0.1.7-beta.1','1.0.0',undefined])
   assert.throws(()=>metadata(v,v));
 assert.throws(()=>metadata('0.1.6','0.1.7'));
 assert.equal(read().version,require('../package.json').version);
});
