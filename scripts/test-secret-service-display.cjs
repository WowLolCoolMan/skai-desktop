const {test}=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const root=path.resolve(__dirname,"..");
const read=p=>fs.readFileSync(path.join(root,p),"utf8");
const electron=read(".github/workflows/electron-ci.yml");
const release=read(".github/workflows/release.yml");
const fixture=read("scripts/ci-with-disposable-secret-service.sh");
test("Linux CI core and protocol use a disposable display",()=>{
 for(const command of ["npm test","npm run smoke:agent-host"]) {
  assert(electron.includes("xvfb-run -a bash scripts/ci-with-disposable-secret-service.sh "+command));
 }
 assert.match(electron, /apt-get install --yes[^\n]*\bxvfb\b/);
});
test("release core uses a disposable display",()=>{
 assert(release.includes("xvfb-run -a bash scripts/ci-with-disposable-secret-service.sh npm test"));
 assert(release.includes("xvfb bubblewrap python3 dbus-daemon"));
});
test("fixture refuses missing display before starting a bus",()=>{
 assert.match(fixture,/if \[\[ -z "\$\{DISPLAY:-\}" \]\]; then[\s\S]*?exit 2/);
 assert(fixture.indexOf('DISPLAY:-')<fixture.indexOf('dbus-run-session -- bash'));
});
