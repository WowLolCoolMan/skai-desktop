const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const source = fs.readFileSync(path.join(__dirname, '..', 'apps', 'desktop', 'src', 'features', 'catalog', 'benchmarkMeasurement.ts'), 'utf8');
const executable = source
  .replace(/import[^;]+;\s*/g, '')
  .replace(/export type BenchmarkRun = \{[\s\S]*?\};\s*/g, '')
  .replace(/export type BenchmarkMeasurement = \{[\s\S]*?\};\s*/g, '')
  .replace(/: BenchmarkRun/g, '')
  .replace(/: BenchmarkMeasurement \| null/g, '')
  .replace(/export function summarizeBenchmarkRun/, 'function summarizeBenchmarkRun')
  + '\nmodule.exports = { summarizeBenchmarkRun };';
const sandbox = { module: { exports: {} } };
new Function('module', 'exports', executable)(sandbox.module, sandbox.module.exports);
const summarize = sandbox.module.exports.summarizeBenchmarkRun;

const measured = summarize({ startedAt: 1000, firstTokenAt: 1250, completedAt: 2250, responseCharacters: 400 }, '2026-12-10T00:00:00.000Z');
assert.equal(measured.samples, 1);
assert.equal(measured.timeToFirstTokenMilliseconds, 250);
assert.equal(measured.estimatedTokensPerSecond, 100);
assert.equal(measured.lastMeasuredAt, '2026-12-10T00:00:00.000Z');
assert.equal(summarize({ startedAt: 2, firstTokenAt: 1, completedAt: 3, responseCharacters: 20 }), null);
assert.equal(summarize({ startedAt: 1, firstTokenAt: 2, completedAt: 3, responseCharacters: 0 }), null);
console.log(JSON.stringify({ passed: true, firstTokenMilliseconds: measured.timeToFirstTokenMilliseconds, tokensPerSecond: measured.estimatedTokensPerSecond, invalidRejected: true }));
