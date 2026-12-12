const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const helper = fs.readFileSync(path.join(__dirname, '..', 'apps', 'desktop', 'src', 'features', 'catalog', 'marketplaceStarter.ts'), 'utf8');
const discover = fs.readFileSync(path.join(__dirname, '..', 'apps', 'desktop', 'src', 'features', 'catalog', 'MarketplaceDiscover.tsx'), 'utf8');
const page = fs.readFileSync(path.join(__dirname, '..', 'apps', 'desktop', 'src', 'features', 'catalog', 'MarketplacePage.tsx'), 'utf8');

const functionSource = helper.slice(helper.indexOf('function hasMeasuredMemory'), helper.length);
const executable = functionSource
  .replace(/export function buildMarketplaceStarterCards/, 'function buildMarketplaceStarterCards')
  .replace(/: LocalCapacitySnapshot \| null/g, '')
  .replace(/: MarketplaceStarterCard\[\]/g, '')
  .replace(/: boolean/g, '')
  .replace(/: "fits" \| "unknown"/g, '')
  .replace(/: "measured" \| "unknown"/g, '')
  .replace(/: string/g, '')
  .replace(/: Array<Omit<MarketplaceStarterCard, "fitLabel">>/g, '')
  .replace(/\nexport type[\s\S]*/g, '')
  + '\nmodule.exports = { buildMarketplaceStarterCards };';
const vm = require('node:vm');
const sandbox = { module: { exports: {} }, exports: {} };
vm.runInNewContext(executable, sandbox);
const buildCards = sandbox.module.exports.buildMarketplaceStarterCards;

for (const task of ['Chat', 'Image', 'Video', 'Audio']) assert.match(helper, new RegExp(`task: "${task}"`));
assert.match(helper, /fit: "fits" \| "unknown"/);
assert.match(helper, /Not enough local measurements/);
assert.match(helper, /confidence: "measured" \| "unknown"/);
assert.match(helper, /ramAvailableBytes/);
assert.match(helper, /gpu\?\.availableBytes/);
assert.match(discover, /RECOMMENDED FOR THIS PC/);
assert.match(discover, /Skai never treats an estimate as a benchmark/);
assert.match(discover, /Find \{card\.task\.toLowerCase\(\)\} models/);
assert.match(discover, /skai:marketplace-task-filter/);
assert.match(discover, /starterTaskFilter/);
assert.match(page, /skai:marketplace-task-filter/);
assert.match(discover, /Review setup/);
assert.match(discover, /Based on local telemetry/);
assert.match(page, /capacity=\{localCapacity\s*\?/);
assert.doesNotMatch(helper, /fetch\(|child_process|exec\(|install|download/i);
assert.doesNotMatch(discover, /fetch\(|child_process|exec\(/);
const empty = buildCards(null);
assert.equal(empty.length, 4);
assert.equal(empty.find((card) => card.task === 'Chat').fit, 'unknown');
assert.equal(empty.find((card) => card.task === 'Image').nextAction, 'Review local setup');
const ramOnly = buildCards({ ramAvailableBytes: 16 * 1024 ** 3, gpu: null });
assert.equal(ramOnly.find((card) => card.task === 'Chat').confidence, 'measured');
assert.equal(ramOnly.find((card) => card.task === 'Image').confidence, 'unknown');
const ramAndGpu = buildCards({ ramAvailableBytes: 16 * 1024 ** 3, gpu: { availableBytes: 8 * 1024 ** 3 } });
assert.equal(ramAndGpu.find((card) => card.task === 'Video').fit, 'fits');
console.log(JSON.stringify({ passed: true, tasks: 4, missingTelemetry: true, noAutoDownload: true, runtimeMeasured: false }));
