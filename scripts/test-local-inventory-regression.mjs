import assert from "node:assert/strict";
import { test } from "node:test";
import {
  countExactInventory,
  createLocalRouteReadFence,
  inventoryRouteKey,
} from "../apps/desktop/src/services/localRouteEvidence.ts";

test("an obsolete A completion or finally cannot change newer B loading", () => {
  const f = createLocalRouteReadFence();
  const a = f.begin(false);
  f.invalidate();
  const b = f.begin(false);
  assert.ok(b?.isCurrent());
  assert.equal(a?.isCurrent(), false);
  a?.finish();
  assert.equal(f.begin(false), null);
  b.finish();
  assert.ok(f.begin(false));
});

test("same-route reads accept only the newest success, failure, and finally", () => {
  const f = createLocalRouteReadFence();
  const a = f.begin();
  const b = f.begin();
  a?.finish();
  assert.equal(a?.isCurrent(), false);
  assert.equal(b?.isCurrent(), true);
  assert.equal(f.begin(false), null);
  b.finish();
  assert.ok(f.begin(false)?.isCurrent());
});

test("A to B to A never makes the earlier A generation current", () => {
  const f = createLocalRouteReadFence();
  const a = f.begin();
  f.invalidate();
  const b = f.begin();
  f.invalidate();
  const latest = f.begin();
  assert.equal(a?.isCurrent(), false);
  assert.equal(b?.isCurrent(), false);
  assert.ok(latest?.isCurrent());
});

test("a stale error cannot clear verified newer rows", async () => {
  const f = createLocalRouteReadFence();
  const old = f.begin();
  const current = f.begin();
  let rows = ["current"];
  let reject;
  const response = new Promise((_, fail) => { reject = fail; });
  const oldError = response.catch(() => { if(old.isCurrent()) rows = []; }).finally(old.finish);
  reject(new Error("synthetic A rejected"));
  await oldError;
  assert.ok(current.isCurrent());
  assert.deepEqual(rows, ["current"]);
});

test("header counts unique active models only; mixed aggregate unchanged", () => {
  const endpoint = "http://localhost:11456/v1";
  const rows = [
    {model:"other-endpoint", provider:"Ollama", endpoint:"http://localhost:11434/v1"},
    {model:"other-provider", provider:"Local API", endpoint},
    {model:"active", provider:"Ollama", endpoint},
    {model:"active", provider:"ollama", endpoint:endpoint+"/"},
    null, {model:"missing-endpoint", provider:"Ollama"}, {model:1, provider:"Ollama", endpoint}
  ];
  assert.equal(countExactInventory(rows,"Ollama",endpoint),1);
  assert.equal(rows.length,7);
  assert.equal(inventoryRouteKey("Ollama",endpoint),inventoryRouteKey("ollama",endpoint+"/"));
});
