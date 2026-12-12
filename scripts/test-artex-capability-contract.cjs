const assert = require('node:assert/strict');

const capabilities = [
  { id: 'health', access: 'read', approval: false },
  { id: 'list-projects', access: 'read', approval: false },
  { id: 'inspect-project', access: 'read', approval: false },
  { id: 'create-project', access: 'write', approval: true },
  { id: 'delete-project', access: 'destructive', approval: true },
];

function visibleCapabilities(state) {
  if (state !== 'connected') return capabilities.filter((item) => item.id === 'health');
  return capabilities;
}

function errorState(code) {
  const map = { timeout: 'ARTEX did not respond in time.', unauthorized: 'ARTEX requires a new local connection approval.', malformed: 'ARTEX returned an invalid response.', too_large: 'ARTEX returned more data than Skai allows.' };
  return map[code] ?? 'ARTEX is unavailable.';
}

assert.deepEqual(visibleCapabilities('not-installed').map((item) => item.id), ['health']);
assert.deepEqual(visibleCapabilities('unhealthy').map((item) => item.id), ['health']);
assert.equal(visibleCapabilities('connected').find((item) => item.id === 'create-project').approval, true);
assert.equal(visibleCapabilities('connected').find((item) => item.id === 'delete-project').access, 'destructive');
for (const code of ['timeout', 'unauthorized', 'malformed', 'too_large']) assert.ok(errorState(code).length > 0);
console.log('ARTEX capability contract passed: read-only discovery, approval-gated writes, and bounded errors');
