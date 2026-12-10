const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const source = fs.readFileSync(path.join(root, "apps/desktop/src/features/coding/useCodingWorkspace.ts"), "utf8");

assert.match(source, /const projectMutationRef = useRef\(0\)/);
assert.match(source, /const mergeProjectLists = \(current: DesktopProject\[\], loaded: DesktopProject\[\]\)/);

const loadStart = source.indexOf('const hydrationMutation = projectMutationRef.current');
const saveStart = source.indexOf("const saveProject = async");
assert.ok(loadStart >= 0 && saveStart > loadStart, "project list hydration and save are present");
const loadSource = source.slice(loadStart, saveStart);
assert.match(loadSource, /const hydrationMutation = projectMutationRef\.current/);
assert.match(loadSource, /projectMutationRef\.current === hydrationMutation \? loadedProjects : mergeProjectLists/);

const saveSource = source.slice(saveStart, source.indexOf("\n  const selectProject", saveStart));
assert.match(saveSource, /const mutationId = \+\+projectMutationRef\.current/);
assert.match(saveSource, /if \(mutationId !== projectMutationRef\.current\) return savedProject/);
assert.match(saveSource, /setProjects\(\(current\) => mergeProjectLists\(current, finalProjects\)\)/);
assert.match(saveSource, /setSelectedProject\(\(current\) => current\?\.id === createdId/);

console.log("Coding project save scope contract passed.");
