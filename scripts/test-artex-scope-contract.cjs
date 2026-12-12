const assert = require('node:assert/strict');
const fs = require('node:fs');
const scope = fs.readFileSync('docs/planning/implementation-plans/artix-external-app-scope.md', 'utf8');

for (const phrase of ['loopback-only', 'reject redirects', 'OS-protected credential', 'arbitrary SQL', 'AGPL-3.0', 'No-install state', 'Disconnect preserves external data']) assert.match(scope, new RegExp(phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i'));
assert.match(scope, /No install or update action should appear/);
assert.match(scope, /Mutating operation pauses for approval/);
assert.match(scope, /blocked-non-loopback/);
assert.match(scope, /detected-not-connected/);
assert.match(scope, /Bound request size, timeout, response size, retries, and concurrent operations/);
assert.match(scope, /Redact tokens, connection strings, SQL values, and user content/);
assert.match(scope, /package SHA-256/);
assert.match(scope, /user-local-isolated/);
assert.doesNotMatch(scope, /docker socket enabled|auto-install|download and run/i);
console.log(JSON.stringify({ passed: true, scope: 'discovery-only', loopbackRequired: true, credentialsProtected: true, arbitraryOperations: false, installInvoked: false }, null, 2));
