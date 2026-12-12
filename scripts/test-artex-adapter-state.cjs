const assert = require('node:assert/strict');

function adapterState(input) {
  if (!input.installed) return { status: 'not-installed', actions: ['View details'] };
  if (!input.loopback) return { status: 'blocked-non-loopback', actions: ['Edit endpoint'] };
  if (!input.healthy) return { status: 'unhealthy', actions: ['View diagnostics', 'Disconnect'] };
  if (!input.authenticated) return { status: 'detected-not-connected', actions: ['Connect'] };
  return { status: 'connected', actions: ['Open', 'Disconnect'] };
}

function mutationDecision(operation, approved) {
  if (operation === 'read') return { allowed: true, reason: 'read-only operation' };
  return approved ? { allowed: true, reason: 'explicit approval recorded' } : { allowed: false, reason: 'explicit approval required' };
}

assert.deepEqual(adapterState({ installed: false }), { status: 'not-installed', actions: ['View details'] });
assert.deepEqual(adapterState({ installed: true, loopback: false, healthy: true, authenticated: true }), { status: 'blocked-non-loopback', actions: ['Edit endpoint'] });
assert.deepEqual(adapterState({ installed: true, loopback: true, healthy: false, authenticated: false }), { status: 'unhealthy', actions: ['View diagnostics', 'Disconnect'] });
assert.deepEqual(adapterState({ installed: true, loopback: true, healthy: true, authenticated: false }), { status: 'detected-not-connected', actions: ['Connect'] });
assert.deepEqual(adapterState({ installed: true, loopback: true, healthy: true, authenticated: true }), { status: 'connected', actions: ['Open', 'Disconnect'] });
assert.deepEqual(mutationDecision('read', false), { allowed: true, reason: 'read-only operation' });
assert.deepEqual(mutationDecision('write', false), { allowed: false, reason: 'explicit approval required' });
assert.deepEqual(mutationDecision('write', true), { allowed: true, reason: 'explicit approval recorded' });
console.log('ARTEX adapter state contract passed: truthful availability states and approval-gated mutations');
