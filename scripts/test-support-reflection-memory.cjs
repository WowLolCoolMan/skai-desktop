#!/usr/bin/env node

const assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");
const { createHash, randomUUID } = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");

function snapshotProfile(profile) {
  const files = fs.readdirSync(profile, { recursive: true, withFileTypes: true }).filter(entry => entry.isFile());
  return new Map(files.map(entry => {
    const file = path.join(entry.parentPath, entry.name);
    return [path.relative(profile, file), createHash("sha256").update(fs.readFileSync(file)).digest("hex")];
  }));
}

async function checkUnavailableNotesLifecycle({ request, profile, restartHost, readStderr }) {
  const personaId = "skai-local-support";
  const marker = `SYNTHETIC_NOTE_${randomUUID()}`;
  const id = `synthetic-note-${randomUUID()}`;
  const payload = { personaId, id, kind: "tentative-inference", content: marker };
  const protectedMethods = ["list", "save", "update", "remove", "clear"];
  const assertPrivate = (value, surface) => {
    const bytes = Buffer.isBuffer(value) ? value : Buffer.from(JSON.stringify(value));
    for (const encoding of ["utf8", "utf16le"]) {
      assert.equal(bytes.includes(Buffer.from(marker, encoding)), false, `Refused note content appeared in ${surface}.`);
      assert.equal(bytes.includes(Buffer.from(id, encoding)), false, `Refused note ID appeared in ${surface}.`);
    }
  };
  const checkPhase = async () => {
    const before = snapshotProfile(profile);
    const status = await request("support.notes.status", {});
    assert.equal(status.ok, true);
    assert.deepEqual(
      [status.result.available, status.result.encrypted, status.result.hasOsManagedKey, status.result.localOnly, status.result.backend],
      [false, false, false, true, "none"],
    );
    for (const method of protectedMethods) {
      const rejected = await request(`support.notes.${method}`, payload);
      assert.equal(rejected.ok, false, `Unavailable store unexpectedly permitted ${method}.`);
      assert.match(rejected.error?.message, /encrypted notes store and a device-protected key/i);
      assertPrivate(rejected, `the ${method} response`);
    }
    const wrongPersona = await request("support.notes.save", { ...payload, personaId: "synthetic-ordinary-persona" });
    assert.equal(wrongPersona.ok, false);
    assert.match(wrongPersona.error?.message, /scoped only to Skai Support/i);
    assertPrivate(wrongPersona, "the scope rejection");
    assert.deepEqual(snapshotProfile(profile), before, "Refused operations must leave every profile file byte-for-byte unchanged.");
    for (const [method, params] of [
      ["conversations.search", { scope: "persona", query: marker }],
      ["conversations.export", { includeArchived: true }],
      ["persona.memory.list", { id: "synthetic-memory-control" }],
      ["memory.list", {}],
      ["memory.export", {}],
      ["corpus.list", {}],
      ["support.bundle.export", { sections: ["runtime", "activity", "storage"] }],
      ["workspace.backup.export", { categories: ["conversations", "personas", "settings"] }],
    ]) {
      const response = await request(method, params);
      assert.equal(response.ok, true, `${method} must still work when Support saving is off.`);
      if (method === "conversations.search") assert.deepEqual(response.result, []);
      const artifact = method === "workspace.backup.export"
        ? Buffer.from(JSON.parse(response.result.content).data, "base64") : response.result;
      assertPrivate(artifact, method);
    }
    for (const file of snapshotProfile(profile).keys()) {
      assertPrivate(fs.readFileSync(path.join(profile, file)), "a disposable profile file");
    }
    assertPrivate(readStderr(), "Agent Host stderr");
    return before.size;
  };

  const initial = await request("support.persona.status", {});
  assert.equal(initial.result?.installed, true, initial.error?.message);
  const ordinary = await request("persona.save", { persona: {
    id: "synthetic-memory-control", name: "Synthetic Memory Control", sourceMode: "own-material",
    subjectType: "character", instructions: "Synthetic ordinary persona.",
  } });
  assert.equal(ordinary.ok, true, ordinary.error?.message);
  const beforeRestart = await checkPhase();
  await restartHost();
  const restarted = await request("support.persona.status", {});
  assert.equal(restarted.result?.installed, true, restarted.error?.message);
  const afterRestart = await checkPhase();
  const removed = await request("support.persona.remove", {});
  assert.equal(removed.result?.removed, true, removed.error?.message);
  await restartHost();
  const afterRemoval = await request("support.persona.status", {});
  assert.equal(afterRemoval.result?.installed, false, afterRemoval.error?.message);
  const afterRemovalRestart = await checkPhase();
  console.log(`Support notes fail-closed lifecycle passed: list/save/update/remove/clear refused before restart, after restart, and after removal/restart; wrong-persona writes excluded; profile file checks ${beforeRestart}/${afterRestart}/${afterRemovalRestart}. No refused content or IDs in profile, history, exports, diagnostics, memory, or corpus.`);
}

if (require.main === module) {
  const smoke = path.join(__dirname, "smoke-support-persona.cjs");
  const result = spawnSync(process.execPath, [smoke, "--notes-lifecycle-only"], { stdio: "inherit", windowsHide: true, timeout: 110_000 });
  if (result.error) throw result.error;
  process.exitCode = result.status ?? 1;
}

module.exports = { checkUnavailableNotesLifecycle };
