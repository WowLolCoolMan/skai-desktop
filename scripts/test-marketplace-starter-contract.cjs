const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const catalog = path.join(__dirname, "../apps/desktop/src/features/catalog");
const read = name => fs.readFileSync(path.join(catalog, name), "utf8");
const { marketplaceTasks, marketplaceMemory, formatMemory } = require(path.join(catalog, "marketplaceStarter.ts"));
const discover = read("MarketplaceDiscover.tsx");
const page = read("MarketplacePage.tsx");
const plugins = read("PluginsPage.tsx");

assert.deepEqual(marketplaceTasks.map(item => item.task), ["Chat", "Image", "Video", "Audio"]);
assert.equal(marketplaceTasks.some(item => "fit" in item), false, "Generic tasks cannot predict model fit");
assert.equal(discover.match(/id="marketplace-starter-title"/g)?.length, 1);
assert.match(discover, /Estimates are not benchmarks/);
assert.match(discover, /Review setup/);
assert.match(discover, /onTask\(task\); navigateToSection\("Models"\)/);
assert.match(page, /onTask=\{setTaskFilter\}/);
assert.doesNotMatch(plugins, /marketplace-reference-local-toggle|Local capacity measured/);
assert.match(plugins, /changeCatalogSection\("Internet", ""\)/);
assert.doesNotMatch(read("marketplaceStarter.ts"), /fetch\(|child_process|exec\(|install|download/i);
assert.doesNotMatch(discover, /fetch\(|child_process|exec\(|installModel\(/);

for (const data of [null, {}, {ramAvailableBytes: -1}, {ramAvailableBytes: NaN}, {gpu: {availableBytes: Infinity, availabilityScope: "system-free"}}]) {
  assert.equal(marketplaceMemory(data).label, "Free memory unknown");
}
const GiB = 1024 ** 3;
const totalOnly = marketplaceMemory({ gpu: {availableBytes: 12 * GiB, totalBytes: 24 * GiB, availabilityScope: "physical-total-only"} });
assert.equal(totalOnly.gpu, null);
assert.equal(totalOnly.gpuLabel, "GPU total only");
assert.equal(totalOnly.label, "Free memory unknown");
assert.equal(formatMemory(totalOnly.total), "24.0 GiB");
assert.equal(formatMemory(null), "Not reported");
assert.equal(formatMemory(0), "0 GiB");
assert.equal(formatMemory(1), "<0.1 GiB");
assert.equal(marketplaceMemory({ramAvailableBytes: 1}).label, "RAM reported");
assert.equal(marketplaceMemory({gpu: {availableBytes: 10}}).gpu, null);
assert.equal(marketplaceMemory({gpu: {availableBytes: 0, availabilityScope: "application-budget"}}).gpuLabel, "GPU app budget free");
const measured = marketplaceMemory({ramAvailableBytes: 0, gpu: {availableBytes: 4 * GiB, availabilityScope: "system-free"}});
assert.equal(measured.label, "RAM and GPU reported");
assert.equal(measured.gpuLabel, "GPU memory free");
assert.equal(measured.ram, 0);
console.log(JSON.stringify({ passed: true, tasks: 4, missingTelemetry: true, noAutoDownload: true, runtimeMeasured: false }));
