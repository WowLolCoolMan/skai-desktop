const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const rail = fs.readFileSync(path.join(__dirname,'../apps/desktop/src/components/layout/GlobalRail.tsx'),'utf8');
// A coding daily driver must offer direct, labeled workspace entry without a
// nested mode menu, even while another primary tool owns the current route.
assert.match(rail, /aria-label="Workspaces"/);
assert.match(rail, /aria-label="Chat workspace"/);
assert.match(rail, /aria-label="Coding workspace"/);
assert.match(rail, /onMode\("ChatBot"\)/);
assert.match(rail, /onMode\("Coding Agent"\)/);
console.log('Direct workspace navigation source contract passed.');
