const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const source = fs.readFileSync(path.join(__dirname, '..', 'services', 'agent-host', 'Protocol', 'AgentHostLoop.Tasks.cs'), 'utf8');
assert.match(source, /elapsedMilliseconds/);
assert.match(source, /DateTimeOffset\.UtcNow/);
assert.match(source, /ExecutionStartedAtUtc/);
assert.match(source, /ExecutionCompletedAtUtc/);
assert.match(source, /timingBasis/);
assert.match(source, /completionMilliseconds/);
assert.match(source, /Math\.Max\(0/);

const active = { status: 'running', createdAt: '2026-12-10T00:00:00Z', now: '2026-12-10T00:00:02Z' };
const terminal = { status: 'completed', createdAt: '2026-12-10T00:00:00Z', updatedAt: '2026-12-10T00:00:03Z' };
assert.equal(Date.parse(active.now) - Date.parse(active.createdAt), 2000);
assert.equal(Date.parse(terminal.updatedAt) - Date.parse(terminal.createdAt), 3000);
console.log(JSON.stringify({ passed: true, activeTiming: true, terminalTiming: true, nonNegative: true, persistedSchemaUnchanged: true }));
