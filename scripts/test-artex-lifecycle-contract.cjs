const assert = require('node:assert/strict');

function transition(state, event) {
  if (state === 'not-installed' && event === 'install-approved') return 'installed';
  if (state === 'installed' && event === 'health-ok') return 'ready';
  if (state === 'ready' && event === 'connect-approved') return 'connected';
  if (state === 'connected' && event === 'disconnect') return 'installed';
  if ((state === 'installed' || state === 'ready') && event === 'remove-approved') return 'not-installed';
  if (state === 'connected' && event === 'update-approved') return 'updating';
  if (state === 'updating' && event === 'update-ok') return 'connected';
  if (state === 'updating' && event === 'update-failed') return 'rollback-required';
  if (state === 'rollback-required' && event === 'rollback-approved') return 'connected';
  return 'blocked';
}

assert.equal(transition('not-installed', 'install-approved'), 'installed');
assert.equal(transition('installed', 'health-ok'), 'ready');
assert.equal(transition('ready', 'connect-approved'), 'connected');
assert.equal(transition('connected', 'disconnect'), 'installed');
assert.equal(transition('connected', 'update-approved'), 'updating');
assert.equal(transition('updating', 'update-failed'), 'rollback-required');
assert.equal(transition('rollback-required', 'rollback-approved'), 'connected');
assert.equal(transition('not-installed', 'connect-approved'), 'blocked');
assert.equal(transition('connected', 'remove-approved'), 'blocked');
console.log('ARTEX lifecycle contract passed: approval-gated install, connect, update, rollback, disconnect, and removal');
