const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawn } = require("node:child_process");

const root = path.resolve(__dirname, "..");
const app = path.join(root, "apps/desktop");
const edge = process.env.SKAI_EDGE_PATH || "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";
const mp4Path = path.join(root, "scripts/fixtures/video-frame-smoke.mp4");
const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/lYoAAAAASUVORK5CYII=", "base64");
const mp4 = fs.readFileSync(mp4Path);
assert.ok(fs.existsSync(edge), `Edge is required at ${edge}`);
assert.equal(mp4.toString("ascii", 4, 8), "ftyp", "the video fixture must be a real ISO-BMFF file");

const profile = fs.mkdtempSync(path.join(os.tmpdir(), "skai-image-history-profile-"));
const debugPort = 24000 + Math.floor(Math.random() * 20000);
const vitePort = 42000 + Math.floor(Math.random() * 18000);
const viteBin = path.join(app, "node_modules/vite/bin/vite.js");
let browser;
let vite;
let ws;
let commandId = 0;
const pending = new Map();

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
async function waitFor(check, label, timeout = 20000) {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    try { const value = await check(); if (value) return value; } catch {}
    await wait(150);
  }
  throw new Error(`${label} did not become ready`);
}
function cdp(method, params = {}) {
  return new Promise((resolve, reject) => {
    const id = ++commandId;
    const timeout = setTimeout(() => { pending.delete(id); reject(new Error(`CDP timeout: ${method}`)); }, 15000);
    pending.set(id, (message) => { clearTimeout(timeout); message.error ? reject(new Error(message.error.message)) : resolve(message.result); });
    ws.send(JSON.stringify({ id, method, params }));
  });
}
async function evaluate(expression) {
  const response = await cdp("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
  if (response.exceptionDetails) throw new Error(response.exceptionDetails.exception?.description || response.exceptionDetails.text);
  return response.result?.value;
}
async function startBrowser() {
  browser = spawn(edge, ["--headless=new", "--disable-gpu", "--disable-extensions", "--no-first-run", "--no-default-browser-check", `--user-data-dir=${profile}`, `--remote-debugging-port=${debugPort}`, `http://127.0.0.1:${vitePort}/`], { stdio: "ignore", windowsHide: true });
  await waitFor(async () => (await (await fetch(`http://127.0.0.1:${debugPort}/json/list`)).json()).find((tab) => tab.type === "page"), "Edge debug target");
  const tab = (await (await fetch(`http://127.0.0.1:${debugPort}/json/list`)).json()).find((item) => item.type === "page");
  ws = new WebSocket(tab.webSocketDebuggerUrl);
  ws.onmessage = (event) => {
    const message = JSON.parse(event.data);
    if (message.id && pending.has(message.id)) { const done = pending.get(message.id); pending.delete(message.id); done(message); }
  };
  await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
  await cdp("Runtime.enable");
  await waitFor(() => evaluate("Boolean(document.body)"), "renderer document");
  await evaluate("(async () => { window.__imageHistory = await import(new URL('/src/features/catalog/imageHistory.ts',location.origin).href); return true; })()");
}
async function stopBrowser() {
  if (!browser) return;
  try { await cdp("Browser.close"); } catch {}
  ws?.close(); ws = null;
  await Promise.race([new Promise((resolve) => browser.once("exit", resolve)), wait(5000)]);
  if (browser.exitCode === null) browser.kill();
  browser = null;
}

async function main() {
  vite = spawn(process.execPath, [viteBin, "--host", "127.0.0.1", "--port", String(vitePort), "--strictPort"], { cwd: app, stdio: "ignore", windowsHide: true });
  await waitFor(async () => { const response = await fetch(`http://127.0.0.1:${vitePort}/`); return response.ok; }, "Vite local renderer");
  await startBrowser();
  const fixtures = { png: `data:image/png;base64,${png.toString("base64")}`, mp4: `data:video/mp4;base64,${mp4.toString("base64")}` };
  const first = await evaluate(`(async () => {
    const fixtures = ${JSON.stringify(fixtures)};
    const now = new Date().toISOString();
    const entries = [
      { operationId: 'fixture-comfy-op-01', url: fixtures.png, fileName: 'durable.png', createdAt: now, provider: 'comfyui', prompt: 'offline PNG fixture', mediaType: 'image' },
      { operationId: 'fixture-comfy-op-02', url: fixtures.mp4, fileName: 'durable.mp4', createdAt: now, provider: 'comfyui', prompt: 'offline MP4 fixture', mediaType: 'video' }
    ];
    const original = IDBDatabase.prototype.transaction;
    let failOnce = true;
    IDBDatabase.prototype.transaction = function(...args) {
      const tx = original.apply(this, args);
      if (failOnce && args[1] === 'readwrite') { failOnce = false; queueMicrotask(() => tx.abort()); }
      return tx;
    };
    let firstSaveFailed = false;
    try { await window.__imageHistory.saveImageHistory(entries); } catch { firstSaveFailed = true; }
    IDBDatabase.prototype.transaction = original;
    const afterFailure = await window.__imageHistory.loadImageHistory();
    if (!firstSaveFailed || afterFailure.length !== 0) throw new Error('failed atomic save left partial history');
    await window.__imageHistory.saveImageHistory(entries); // same-operation retry; no provider/generation call exists in this harness
    await window.__imageHistory.saveImageHistory(entries); // idempotent replay
    let mismatchedDigestRejected = false;
    try { await window.__imageHistory.saveImageHistory([{ ...entries[0], operationId: 'fixture-comfy-op-bad', fileName: 'tampered.png', sha256: '0'.repeat(64) }]); }
    catch { mismatchedDigestRejected = true; }
    const saved = await window.__imageHistory.loadImageHistory();
    return { firstSaveFailed, afterFailure: afterFailure.length, mismatchedDigestRejected, saved: saved.map(({ id, operationId, fileName, sha256, url }) => ({ id, operationId, fileName, sha256, url })), callsProvider: false };
  })()`);
  assert.equal(first.firstSaveFailed, true);
  assert.equal(first.afterFailure, 0);
  assert.equal(first.mismatchedDigestRejected, true, "content mismatch must be rejected before it is stored");
  assert.equal(first.saved.length, 2, "duplicate save must not duplicate an operation output");
  assert.deepEqual(first.saved.map((entry) => entry.id).sort(), ["fixture-comfy-op-01:durable.png", "fixture-comfy-op-02:durable.mp4"]);
  const expectedDigests = [png, mp4].map((bytes) => require("node:crypto").createHash("sha256").update(bytes).digest("hex")).sort();
  assert.deepEqual(first.saved.map((entry) => entry.sha256).sort(), expectedDigests, "persisted content digests must match the fixture bytes");
  assert.ok(first.saved.every((entry) => entry.url.startsWith("data:")), "saved data must not depend on the provider output URL");
  await stopBrowser();

  await startBrowser(); // clean renderer process, same isolated browser profile, no Comfy endpoint running
  const reopened = await evaluate(`(async () => {
    const records = await window.__imageHistory.loadImageHistory();
    const pngRecord = records.find((item) => item.fileName === 'durable.png');
    const videoRecord = records.find((item) => item.fileName === 'durable.mp4');
    const image = new Image(); image.src = pngRecord?.url;
    await new Promise((resolve, reject) => { image.onload = resolve; image.onerror = () => reject(new Error('saved PNG did not decode offline')); });
    const video = document.createElement('video'); video.src = videoRecord?.url; video.preload = 'metadata';
    await new Promise((resolve, reject) => { video.onloadedmetadata = resolve; video.onerror = () => reject(new Error('saved MP4 metadata did not reopen offline')); setTimeout(() => reject(new Error('saved MP4 metadata timed out')), 10000); });
    return { records: records.map(({ id, operationId, fileName, sha256 }) => ({ id, operationId, fileName, sha256 })), imageWidth: image.naturalWidth, imageHeight: image.naturalHeight, videoWidth: video.videoWidth, videoHeight: video.videoHeight, videoDuration: video.duration };
  })()`);
  assert.equal(reopened.records.length, 2);
  assert.equal(reopened.imageWidth, 1);
  assert.equal(reopened.imageHeight, 1);
  assert.ok(reopened.videoWidth > 0 && reopened.videoHeight > 0 && reopened.videoDuration > 0, "saved MP4 must have playable media metadata");
  assert.deepEqual(reopened.records.map((entry) => entry.id).sort(), first.saved.map((entry) => entry.id).sort());
  assert.deepEqual(reopened.records.map((entry) => entry.sha256).sort(), expectedDigests);
  const corruptRecovery = await evaluate(`(async()=>{
    const db=await new Promise((resolve,reject)=>{const request=indexedDB.open('skai-image-history',1);request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error)});
    await new Promise((resolve,reject)=>{const tx=db.transaction('outputs','readwrite'),store=tx.objectStore('outputs'),request=store.get('fixture-comfy-op-01:durable.png');request.onsuccess=()=>{const row=request.result;row.url='data:image/png;base64,AAAA';store.put(row)};tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error)});
    const recovery=await window.__imageHistory.loadImageHistory();const broken=recovery.find(item=>item.fileName==='durable.png');
    if(!broken||broken.availability!=='unavailable'||broken.url!==''||!broken.unavailableReason)throw new Error('corrupt media was not retained as a safe unavailable record');
    await window.__imageHistory.saveImageHistory([{operationId:'fixture-comfy-op-03',url:${JSON.stringify(fixtures.png)},fileName:'after-corruption.png',createdAt:new Date().toISOString(),provider:'comfyui',prompt:'valid output after corruption',mediaType:'image'}]);
    const afterSave=await window.__imageHistory.loadImageHistory();const retained=afterSave.find(item=>item.fileName==='durable.png');
    if(!retained||retained.availability!=='unavailable'||retained.url!=='')throw new Error('a later history save discarded or exposed the corrupt record');
    db.close();return{entries:afterSave.map(item=>({fileName:item.fileName,availability:item.availability??'available',hasPreview:Boolean(item.url)})),corruptPreviewUrl:retained.url,keptAcrossNextSave:true};
  })()`);
  assert.equal(corruptRecovery.corruptPreviewUrl, "", "corrupt media must never retain a preview URL");
  assert.equal(corruptRecovery.keptAcrossNextSave, true, "subsequent saves must not silently delete corrupt history records");
  assert.equal(corruptRecovery.entries.filter((entry) => entry.availability === "unavailable").length, 1);
  console.log(JSON.stringify({ status: "PASS", fixtureOnly: true, retryRegenerated: false, providerRequests: 0, saved: first.saved.map(({ id, operationId, fileName, sha256 }) => ({ id, operationId, fileName, sha256 })), reopened, corruptRecovery }, null, 2));
  await stopBrowser();
}

main().catch(async (error) => { console.error(error); await stopBrowser(); process.exitCode = 1; }).finally(() => {
  if (vite && vite.exitCode === null) vite.kill();
  try { fs.rmSync(profile, { recursive: true, force: true }); } catch {}
});
