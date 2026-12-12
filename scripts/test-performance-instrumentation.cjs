const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const source = fs.readFileSync(path.join(__dirname, '..', 'apps', 'desktop', 'src', 'features', 'usage', 'performanceInstrumentation.ts'), 'utf8');
const workspace = fs.readFileSync(path.join(__dirname, '..', 'apps', 'desktop', 'src', 'app', 'useDesktopWorkspace.ts'), 'utf8');
const smoke = fs.readFileSync(path.join(__dirname, 'smoke-electron-ui-matrix.cjs'), 'utf8');
assert.match(source, /performance\.measure/);
assert.match(source, /duration > 10 \* 60 \* 1000/);
assert.match(source, /catch/);
assert.match(workspace, /beginLocalTransition/);
assert.match(workspace, /skai\.route\.transition/);
assert.match(workspace, /measureLocalTransition/);
assert.match(smoke, /route-transition-timings/);
assert.match(smoke, /startsWith\('skai\.route\.transition:'\)/);
assert.match(smoke, /durationMs: Math\.round\(entry\.duration \* 100\) \/ 100/);
console.log(JSON.stringify({ passed: true, routeTransitions: true, bounded: true, failOpen: true, packagedHarness: true }));
