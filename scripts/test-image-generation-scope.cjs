const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const source = fs.readFileSync(path.join(root, "apps/desktop/src/app/useDesktopWorkspace.ts"), "utf8");

assert.match(source, /const activeImageGenerationId = useRef<string \| null>\(null\)/);
assert.match(source, /const imageGenerationRequestRef = useRef\(0\)/);
assert.match(source, /const imageProviderRef = useRef\(imageProvider\)/);
assert.match(source, /const imageEndpointRef = useRef\(imageEndpoint\)/);
assert.match(source, /const imageWorkflowRef = useRef\(imageWorkflow\)/);
assert.match(source, /const imageGenerationContextRef = useRef/);
assert.match(source, /const requestId = \+\+imageGenerationRequestRef\.current/);
assert.match(source, /imageGenerationRequestRef\.current === requestId/);
assert.match(source, /imageProviderRef\.current === context\.provider/);
assert.match(source, /imageEndpointRef\.current === context\.endpoint/);
assert.match(source, /imageWorkflowRef\.current === context\.workflow/);
assert.match(source, /if \(!isCurrentGeneration\(\)\) return \{ status: "cancelled" \};/, "late generation results must not repaint newer state");
assert.match(source, /if \(!isCurrentGeneration\(\)\) \{ await request\("image\.generate\.cancel"/);
assert.match(source, /if \(isCurrentGeneration\(\)\) \{\s+activeImageGenerationId\.current = null;/s);
assert.match(source, /const requestId = imageGenerationRequestRef\.current;\s+const response = await request\("image\.generate\.cancel"/s);
assert.match(source, /activeImageGenerationId\.current !== id \|\| imageGenerationRequestRef\.current !== requestId/);
assert.match(source, /imageGenerationRequestRef\.current \+= 1;/, "provider/workflow changes invalidate the active generation");
assert.match(source, /request\("image\.generate\.cancel", \{ id: operationId \}\)/);

const start = source.indexOf("const generateImage = async");
const cancel = source.indexOf("const cancelImageGeneration = async", start);
assert.ok(start >= 0 && cancel > start, "image generation and cancellation are present");
const block = source.slice(start, cancel);
assert.match(block, /image\.generate\.start/);
assert.match(block, /image\.generate\.status/);
assert.match(block, /setImageProgress\(result\.progress \?\? \[\]\)/);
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
