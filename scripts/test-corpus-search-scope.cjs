const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const source = fs.readFileSync(path.join(root, "apps/desktop/src/app/useDesktopWorkspace.ts"), "utf8");

assert.match(source, /const corpusRequestRef = useRef\(0\)/);
const loadStart = source.indexOf("const loadCorpus = async");
const saveStart = source.indexOf("const saveCorpus = async", loadStart);
const removeStart = source.indexOf("const removeCorpus = async", saveStart);
assert.ok(loadStart >= 0 && saveStart > loadStart && removeStart > saveStart, "corpus operations are present");
const loadBlock = source.slice(loadStart, saveStart);
const saveBlock = source.slice(saveStart, removeStart);
const removeBlock = source.slice(removeStart, source.indexOf("const importCorpus = async", removeStart));

assert.match(loadBlock, /const requestId = \+\+corpusRequestRef\.current/);
assert.match(loadBlock, /const isCurrentRequest = \(\) => corpusRequestRef\.current === requestId/);
assert.match(loadBlock, /if \(!isCurrentRequest\(\)\) return;/, "late search results cannot replace a newer query");
assert.match(loadBlock, /if \(isCurrentRequest\(\)\) setCorpusError/);
assert.match(loadBlock, /if \(isCurrentRequest\(\)\) setCorpusLoading\(false\)/);
assert.match(loadBlock, /corpus\.search/);
assert.match(saveBlock, /const requestId = \+\+corpusRequestRef\.current/);
assert.match(saveBlock, /await loadCorpus\(undefined, scope\)/);
assert.match(saveBlock, /if \(isCurrentRequest\(\)\) setCorpusError/);
assert.match(removeBlock, /const requestId = \+\+corpusRequestRef\.current/);
assert.match(removeBlock, /await loadCorpus\(\)/);

console.log("Corpus search scope contract passed.");
