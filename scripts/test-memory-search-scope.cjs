const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const source = fs.readFileSync(path.join(root, "apps/desktop/src/app/useDesktopWorkspace.ts"), "utf8");

assert.match(source, /const memoryRequestRef = useRef\(0\)/);
const loadStart = source.indexOf("const loadMemory = async");
const saveStart = source.indexOf("const saveMemory = async", loadStart);
const toggleStart = source.indexOf("const toggleMemory = async", saveStart);
const removeStart = source.indexOf("const removeMemory = async", toggleStart);
assert.ok(loadStart >= 0 && saveStart > loadStart && toggleStart > saveStart && removeStart > toggleStart, "memory operations are present");
const loadBlock = source.slice(loadStart, saveStart);
const saveBlock = source.slice(saveStart, toggleStart);
const toggleBlock = source.slice(toggleStart, removeStart);
const removeBlock = source.slice(removeStart, source.indexOf("const loadCorpus = async", removeStart));

assert.match(loadBlock, /const requestId = \+\+memoryRequestRef\.current/);
assert.match(loadBlock, /const isCurrentRequest = \(\) => memoryRequestRef\.current === requestId/);
assert.match(loadBlock, /if \(!isCurrentRequest\(\)\) return;/);
assert.match(loadBlock, /memory\.search/);
assert.match(saveBlock, /const requestId = \+\+memoryRequestRef\.current/);
assert.match(saveBlock, /await loadMemory\(\)/);
assert.match(toggleBlock, /memory\.enabled/);
assert.match(toggleBlock, /if \(!isCurrentRequest\(\)\) return;/);
assert.match(removeBlock, /memory\.remove/);
assert.match(removeBlock, /if \(!isCurrentRequest\(\)\) return true;/);

console.log("Memory search scope contract passed.");
