const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const source = fs.readFileSync(path.join(root, "apps/desktop/src/app/useDesktopWorkspace.ts"), "utf8");

assert.match(source, /const activeModelPullId = useRef<string \| null>\(null\)/);
assert.match(source, /const modelPullRequestRef = useRef\(0\)/);
assert.match(source, /const pullEndpoint = endpoint/);
assert.match(source, /const pullProvider = provider/);
assert.match(source, /const requestId = \+\+modelPullRequestRef\.current/);
assert.match(source, /modelPullRequestRef\.current === requestId/);
assert.match(source, /endpointRef\.current === pullEndpoint/);
assert.match(source, /providerRef\.current === pullProvider/);
assert.match(source, /if \(!isCurrentPull\(\)\) return false;/, "late pull results must not repaint newer runtime state");
assert.match(source, /isCurrentPull\(\)\) \{ await request\(/, "superseded pulls are cancelled");
assert.match(source, /modelPullRequestRef\.current \+= 1;/, "runtime changes invalidate the active pull");
assert.match(source, /request\("models\.pull\.cancel", \{ id: operationId \}\)/);
assert.match(source, /const requestId = modelPullRequestRef\.current;\s+const cancelEndpoint = endpointRef\.current;/s);
assert.match(source, /activeModelPullId\.current !== id \|\| modelPullRequestRef\.current !== requestId/);

const start = source.indexOf("const pullModel = async");
const cancel = source.indexOf("const cancelModelPull = async", start);
assert.ok(start >= 0 && cancel > start, "model pull and cancellation are present");
const block = source.slice(start, cancel);
assert.match(block, /models\.pull\.start/);
assert.match(block, /models\.pull\.status/);
assert.match(block, /onProgress\(message\)/);
assert.match(block, /result\.status === "completed"/);
assert.match(block, /result\.status === "failed" \|\| result\.status === "cancelled"/);

console.log("Model pull scope contract passed.");
