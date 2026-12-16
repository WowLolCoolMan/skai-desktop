const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const source = fs.readFileSync(path.join(__dirname, '..', 'apps', 'desktop', 'src', 'features', 'catalog', 'benchmarkPresentation.ts'), 'utf8');
const executable = source.replace(/export type [\s\S]*?};\s*/g, '').replace(/export function presentBenchmark/, 'function presentBenchmark').replace(/: BenchmarkMeasurement \| null/g, '').replace(/: BenchmarkPresentation/g, '').replace(/function measuredAtLabel\(value: string\)/, 'function measuredAtLabel(value)').replace(/Intl\.DateTimeFormat\([^;]+\)/, 'Intl.DateTimeFormat(undefined)') + '\nmodule.exports = { presentBenchmark };';
const sandbox = { module: { exports: {} }, exports: {} };
vm.runInNewContext(executable, sandbox);
const present = sandbox.module.exports.presentBenchmark;
assert.equal(present(null).measuredAtLabel, 'No local measurement');
assert.equal(present({ samples: 1, timeToFirstTokenMilliseconds: 10, estimatedTokensPerSecond: 20, lastMeasuredAt: 'invalid' }).measuredAtLabel, 'Measurement date unavailable');
assert.match(present({ samples: 1, timeToFirstTokenMilliseconds: 10, estimatedTokensPerSecond: 20, lastMeasuredAt: '2026-12-10T00:00:00.000Z' }).measuredAtLabel, /^Measured /);
assert.equal(present(null).state, 'not-measured');
assert.equal(present(null).latencyLabel, 'Not measured on this PC');
assert.equal(present(null).generationLabel, 'Generation time not measured');
assert.equal(present({ samples: 3, timeToFirstTokenMilliseconds: 410, estimatedTokensPerSecond: 28.5, lastMeasuredAt: '2026-12-10T00:00:00Z' }).state, 'measured');
assert.equal(present({ samples: 3, timeToFirstTokenMilliseconds: 410, estimatedTokensPerSecond: 28.5, lastMeasuredAt: '2026-12-10T00:00:00Z' }).throughputLabel, '28.5 tok/s (est.)');
assert.equal(present({ samples: 3, timeToFirstTokenMilliseconds: 410, estimatedTokensPerSecond: 28.5, averageGenerationMilliseconds: 1250, lastMeasuredAt: '2026-12-10T00:00:00Z' }).generationLabel, '1250 ms after first output');
assert.equal(present({ samples: 0, timeToFirstTokenMilliseconds: 410, estimatedTokensPerSecond: 28.5, lastMeasuredAt: 'bad' }).state, 'invalid');
const known = { samples: 3, timeToFirstTokenMilliseconds: 410, estimatedTokensPerSecond: 28.5, lastMeasuredAt: '2026-12-10T00:00:00Z' };
assert.equal(present(known).latencyLabel, '410 ms to first output');
assert.equal(present(known).generationLabel, 'Generation time not reported');
for (const invalid of [
  { samples: 1.5 }, { lastMeasuredAt: 'invalid' },
  { averageGenerationMilliseconds: -1 }, { averageGenerationMilliseconds: Infinity },
]) {
  const result = present({ ...known, ...invalid });
  assert.equal(result.state, 'invalid');
  assert.equal(result.throughputLabel, 'Not reported');
}
console.log(JSON.stringify({ passed: true, measured: true, notMeasured: true, invalidRejected: true }));
