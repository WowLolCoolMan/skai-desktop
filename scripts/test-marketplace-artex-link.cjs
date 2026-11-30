#!/usr/bin/env node
const assert = require("node:assert/strict");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { registerUpdateIpc } = require("../apps/desktop/electron/update-ipc.cjs");

const handlers = new Map();
const opened = [];
registerUpdateIpc({
  ipcMain: { handle: (name, handler) => handlers.set(name, handler) },
  BrowserWindow: { fromWebContents: (sender) => sender?.trusted === true },
  updateManager: {},
  shell: { openExternal: async (url) => opened.push(url) },
});

async function run() {
  const marketplacePath = path.join(__dirname, "../apps/desktop/src/features/catalog/marketplaceEntries.ts");
  const { createMarketplaceEntries, filterMarketplaceEntries } = await import(pathToFileURL(marketplacePath));
  const entries = createMarketplaceEntries([], [], [], "");
  const artex = entries.find((entry) => entry.id === "tool:artex");
  assert.ok(artex, "ARTEX is present in the marketplace catalog");
  assert.equal(artex.category, "External apps");
  assert.equal(artex.installed, false, "Skai does not claim the external application is installed");
  assert.equal(filterMarketplaceEntries(entries, "External apps").some((entry) => entry.id === "tool:artex"), true, "ARTEX is discoverable in its dedicated marketplace category");

  const open = handlers.get("updates:open");
  const event = { sender: { trusted: true } };
  assert.equal(typeof open, "function");

  assert.equal(await open(event, "http://127.0.0.1:8787/"), true, "the documented loopback ARTEX UI can be opened");
  assert.deepEqual(opened, ["http://127.0.0.1:8787/"]);
  for (const url of [
    "http://127.0.0.1:8788/",
    "http://localhost:8787/",
    "http://127.0.0.1.evil.test:8787/",
    "http://user@127.0.0.1:8787/",
    "https://example.com/",
  ]) {
    assert.equal(await open(event, url), false, `${url} must remain outside the allowlist`);
  }
  assert.equal(await open({ sender: {} }, "http://127.0.0.1:8787/"), false, "untrusted renderers cannot open external URLs");
  assert.equal(opened.length, 1, "rejected URLs are never passed to the system browser");
  console.log("ARTEX marketplace link allowlist passed.");
}

run().catch((error) => { console.error(error); process.exitCode = 1; });
