const assert = require("node:assert/strict");
const { hostBenchmarkKey, parseBenchmarkReceipt } = require("../apps/desktop/src/features/catalog/modelBenchmarkReceipt.ts");

const key = hostBenchmarkKey(" HTTP://LOCALHOST:11434/v1/// ", "Qwen:Q4");
assert.equal(key, "http://localhost:11434/v1\nQwen:Q4");
assert.notEqual(key, hostBenchmarkKey("http://localhost:11434/v1", "qwen:q4"));
assert.notEqual(key, hostBenchmarkKey("http://localhost:11435/v1", "Qwen:Q4"));
const result = { key, samples: 3, timeToFirstTokenMilliseconds: 410, averageGenerationMilliseconds: 230, estimatedTokensPerSecond: 29.5, lastMeasuredAt: "2026-12-10T12:00:00.000Z" };
const { key: _, ...expected } = result;
assert.deepEqual(parseBenchmarkReceipt(result, key), expected);
assert.equal(parseBenchmarkReceipt({ ...result, averageGenerationMilliseconds: undefined }, key)?.averageGenerationMilliseconds, null);
for (const bad of [null, { ...result, key: "unexpected" }, { ...result, samples: 0 }, { ...result, samples: 1.1 }, { ...result, samples: Infinity }, { ...result, timeToFirstTokenMilliseconds: -1 }, { ...result, averageGenerationMilliseconds: NaN }, { ...result, estimatedTokensPerSecond: 0 }, { ...result, lastMeasuredAt: "not-a-date" }]) {
  assert.equal(parseBenchmarkReceipt(bad, key), null);
}
console.log("Benchmark receipt identity, measurements and timestamps passed.");
