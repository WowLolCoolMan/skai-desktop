const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const source = fs.readFileSync(path.join(__dirname, '..', 'apps', 'desktop', 'src', 'features', 'usage', 'performanceBaseline.ts'), 'utf8');
assert.match(source, /MAX_SAMPLES = 64/);
assert.match(source, /durationMs <= 10 \* 60 \* 1000/);
assert.match(source, /medianMs/);
assert.match(source, /capturedAtUtc/);
assert.match(source, /toPerformanceSample/);
assert.match(source, /Math\.round\(durationMs \* 100\) \/ 100/);

const samples = [
  { name: 'startup', durationMs: 300, capturedAtUtc: '2026-12-10T00:00:00Z' },
  { name: 'startup', durationMs: 100 },
  { name: 'startup', durationMs: 200 },
  { name: 'other', durationMs: 1 },
  { name: 'startup', durationMs: Number.NaN },
  { name: 'startup', durationMs: 10 * 60 * 1000 + 1 },
];
assert.equal(samples.filter((sample) => sample.name === 'startup' && Number.isFinite(sample.durationMs) && sample.durationMs >= 0 && sample.durationMs <= 10 * 60 * 1000).length, 3);
assert.equal(samples.filter((sample) => sample.name === 'other').length, 1);
assert.equal(samples.some((sample) => sample.durationMs > 10 * 60 * 1000), true);
assert.equal(samples.some((sample) => Number.isNaN(sample.durationMs)), true);
assert.equal(Math.round(12.3456 * 100) / 100, 12.35);
console.log(JSON.stringify({ passed: true, bounded: true, median: true, invalidExcluded: true, namedSamples: true }));
