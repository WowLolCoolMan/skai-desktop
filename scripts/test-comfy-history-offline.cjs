const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const page = fs.readFileSync(path.join(root, "apps/desktop/src/features/catalog/ImagesPage.tsx"), "utf8");
const styles = fs.readFileSync(path.join(root, "apps/desktop/src/styles.css"), "utf8");
const historySource = page.slice(page.indexOf("async function imageHistorySource"), page.indexOf("function blobToBase64"));
const preview = page.slice(page.indexOf("function SavedMediaPreview"), page.indexOf("type ImageProvider"));

assert.match(historySource, /data:image\/png;base64/);
assert.match(historySource, /data:image\/jpeg;base64/);
assert.ok(historySource.indexOf("data:image/png;base64") < historySource.indexOf("fetch(parsed)"), "offline data URLs must reopen without fetching ComfyUI");
assert.match(preview, /image\.provider === "comfyui" && isLoopbackOutput\(image\.url\)/);
assert.match(preview, /setTimeout\(\(\) => \{ setUnavailable\(true\); onAvailabilityChange\?\.\(false\); \}, 15_000\)/, "a pending local media request must not stay busy indefinitely and must update edit availability");
assert.match(preview, /onError=\{failed\}/);
assert.match(preview, /Saved preview unavailable/);
assert.match(preview, /Start ComfyUI at/);
assert.match(preview, /onCheckComfy\(\)/, "retry is an explicit user action");
assert.match(page, /const checkComfyFromPreview = \(\) => \{ setWorkflowSettingsOpen\(true\); void discoverCheckpoints\(\); \}/);
assert.match(styles, /\.visuals-offline-preview/);
console.log("Comfy history offline recovery contract passed.");
