const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const source = fs.readFileSync(path.join(root, "apps/desktop/src/features/coding/useCodingWorkspace.ts"), "utf8");

assert.match(source, /const fileReadRequestId = useRef\(0\)/);
assert.match(source, /const fileWriteRequestId = useRef\(0\)/);
assert.match(source, /fileWriteRequestId\.current \+= 1;/, "opening or switching files invalidates pending writes");

const saveStart = source.indexOf("const saveProjectFile = async");
const undoStart = source.indexOf("const undoProjectFile = async", saveStart);
assert.ok(saveStart >= 0 && undoStart > saveStart, "save and undo operations are present");
const saveSource = source.slice(saveStart, undoStart);
assert.match(saveSource, /const projectId = selectedProject\.id/);
assert.match(saveSource, /const relativePath = selectedFile/);
assert.match(saveSource, /const readRequestId = fileReadRequestId\.current/);
assert.match(saveSource, /const writeRequestId = \+\+fileWriteRequestId\.current/);
assert.match(saveSource, /const isCurrentWrite = \(\) => fileReadRequestId\.current === readRequestId && fileWriteRequestId\.current === writeRequestId/);
assert.match(saveSource, /if \(!isCurrentWrite\(\)\) return false;/, "late save results cannot repaint another file");
assert.match(saveSource, /project\.file\.write/);

const undoSource = source.slice(undoStart, source.indexOf("\n  return {", undoStart));
assert.match(undoSource, /const undoId = fileUndoId/);
assert.match(undoSource, /const isCurrentWrite = \(\) => fileReadRequestId\.current === readRequestId && fileWriteRequestId\.current === writeRequestId/);
assert.match(undoSource, /if \(!isCurrentWrite\(\)\) return;/, "late undo results cannot clear another file's editor state");
assert.match(undoSource, /project\.file\.undo/);
assert.match(undoSource, /openProjectFile\(relativePath, false/);

console.log("Coding editor scope contract passed.");
