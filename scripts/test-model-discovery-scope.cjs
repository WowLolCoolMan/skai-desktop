const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const source = fs.readFileSync(path.join(root, "apps/desktop/src/app/useDesktopWorkspace.ts"), "utf8");
const requestHelper = fs.readFileSync(path.join(root, "apps/desktop/src/app/modelDiscoveryRequest.ts"), "utf8");

assert.match(source, /const endpointRef = useRef\(endpoint\)/);
assert.match(source, /const providerRef = useRef\(provider\)/);
assert.match(source, /endpointRef\.current = endpoint/);
assert.match(source, /providerRef\.current = provider/);
assert.match(source, /const modelDiscoveryRequestRef = useRef\(0\)/);
assert.match(source, /const inventoryRequestId = \+\+modelDiscoveryRequestRef\.current/);
assert.match(source, /modelDiscoveryRequestRef\.current !== inventoryRequestId/);
assert.match(source, /providerRef\.current !== inventoryProvider/);
assert.match(source, /endpointRef\.current !== inventoryEndpoint/);

const start = source.indexOf("const discoverModels = async");
const next = source.indexOf("\n  const activeModelPullId", start);
assert.ok(start >= 0 && next > start, "model discovery function is present");
const block = source.slice(start, next);
assert.match(block, /const requestedProvider = provider/);
assert.match(block, /const requestedEndpoint = endpoint/);
assert.match(block, /const requestId = \+\+modelDiscoveryRequestRef\.current/);
assert.match(block, /modelDiscoveryRequestRef\.current === requestId/);
assert.match(block, /providerRef\.current === requestedProvider/);
assert.match(block, /endpointRef\.current === requestedEndpoint/);
assert.match(block, /if \(!isLocalEndpoint\(endpoint\)\)/);
assert.match(block, /request: \(\) => request\("models\.list", \{ provider: requestedProvider, endpoint: requestedEndpoint \}\)/);
assert.match(block, /isCurrent: isCurrentRequest/);
assert.match(block, /models\.list/);
assert.match(requestHelper, /if \(!isCurrent\(\)\) return true/);
assert.match(requestHelper, /catch \(error\)/);
assert.match(requestHelper, /if \(!isCurrent\(\)\) return true;[\s\S]*onError\(/);

console.log("Model discovery scope contract passed.");
