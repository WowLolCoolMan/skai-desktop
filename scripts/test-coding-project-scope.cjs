const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const source = fs.readFileSync(path.join(root, "apps/desktop/src/features/coding/useCodingWorkspace.ts"), "utf8");

assert.match(source, /const activeProjectIdRef = useRef<string \| null>\(null\)/);
assert.match(source, /const isCurrentProjectOperation = \(projectId: string, selectionRequestId: number\)/);
assert.match(source, /projectSelectionRequestId\.current === selectionRequestId && activeProjectIdRef\.current === projectId/);
assert.match(source, /activeProjectIdRef\.current = project\.id/);
assert.match(source, /activeProjectIdRef\.current = null/);

for (const name of ["loadProjectChecks", "runProjectCheck", "refreshGitStatus", "loadGitDiff", "commitGitChanges", "pushGitChanges", "createGitPullRequest"]) {
  const start = source.indexOf(`const ${name} =`);
  assert.ok(start >= 0, `${name} is present`);
  const next = source.indexOf("\n  const ", start + 1);
  const block = source.slice(start, next < 0 ? source.length : next);
  assert.match(block, /const selectionRequestId = projectSelectionRequestId\.current/, `${name} captures project scope`);
  assert.match(block, /if \(!isCurrentProjectOperation\(projectId, selectionRequestId\)\) return/, `${name} ignores stale project results`);
}

assert.match(source, /const projectId = selectedProject\.id/);
assert.match(source, /project\.git\.diff/, "Git diff uses the captured project id");
assert.match(source, /project\.git\.commit/, "Git commit uses the captured project id");
assert.match(source, /project\.git\.push/, "Git push uses the captured project id");
assert.match(source, /project\.git\.pullRequest/, "Pull request uses the captured project id");

console.log("Coding project scope contract passed.");
