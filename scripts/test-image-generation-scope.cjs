const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const source = fs.readFileSync(path.join(root, "apps/desktop/src/app/useDesktopWorkspace.ts"), "utf8");

assert.match(source, /const activeVisualRun = useRef<VisualRun \| null>\(null\)/);
assert.match(source, /const imageProviderRef = useRef\(imageProvider\)/);
assert.match(source, /const imageEndpointRef = useRef\(imageEndpoint\)/);
assert.match(source, /const imageWorkflowRef = useRef\(imageWorkflow\)/);
assert.match(source, /if \(activeVisualRun\.current\) return null;/, "one renderer run owns the shared slot");
assert.match(source, /if \(!run\.id\) return true;/, "early Stop records intent without targeting a guessed ID");
assert.match(source, /const id = run\.id;[\s\S]*?request\("image\.generate\.cancel", \{ id \}\)/);
assert.match(source, /run\.id = id;[^\n]*\n\s+if \(run\.stopRequested \|\| visualRouteChanged\(run\.context\)\) await cancelVisualRun\(run\);/);
assert.match(source, /if \(visualRouteChanged\(run\.context\)\) void cancelVisualRun\(run\);/, "configuration changes reconcile the same run");
assert.match(source, /activeVisualRun\.current !== run \|\| run\.stopRequested/, "late generation results must not repaint newer state");
assert.match(source, /request\("image\.generate\.status", \{ id \}\)/);
assert.match(source, /if \(!run\.stopRequested\) setImageProgress\(result\.progress \?\? \[\]\)/);

const start = source.indexOf("const generateImage = async");
const cancel = source.indexOf("const cancelImageGeneration = async", start);
assert.ok(start >= 0 && cancel > start, "image generation and cancellation are present");
const block = source.slice(start, cancel);
assert.match(block, /waitForVisualResult\(run, "image\.generate\.start"/);
assert.match(block, /waitForVisualResult\(run, "asset\.generate3d\.start"/);
assert.match(block, /setGeneratedImages/);
assert.match(block, /await saveImageHistory\(images\)/, "completed output is saved before generation resolves");
assert.match(block, /operationId, mediaType: image\.mediaType \?\? "image"/, "every saved result is bound to its host operation");

const retry = source.slice(source.indexOf("const retryGeneratedMediaSave = async"), source.indexOf("const pickImageSource", source.indexOf("const retryGeneratedMediaSave = async")));
assert.match(retry, /generatedImages\.filter\(\(image\) => image\.operationId === operationId\)/);
assert.match(retry, /await saveImageHistory\(pending\)/, "retry persists the same completed output");
assert.doesNotMatch(retry, /image\.generate\.(?:start|status)/, "retry must never regenerate media");
assert.match(source, /onRetryGeneratedMediaSave: retryGeneratedMediaSave/);

const history = fs.readFileSync(path.join(root, "apps/desktop/src/features/catalog/imageHistory.ts"), "utf8");
assert.match(history, /crypto\.subtle\.digest\("SHA-256"/);
assert.match(history, /entry\.operationId \? `\$\{entry\.operationId\}:\$\{entry\.fileName\}`/);
assert.match(history, /The saved \$\{entry\.fileName\} content failed its SHA-256 check/);
assert.match(history, /transaction\.onabort = \(\) => reject/);
const imagesPage = fs.readFileSync(path.join(root, "apps/desktop/src/features/catalog/ImagesPage.tsx"), "utf8");
assert.match(imagesPage, /Could not save this generated file to local history/);
assert.match(imagesPage, /Retry save/);

console.log("Image generation scope contract passed.");
