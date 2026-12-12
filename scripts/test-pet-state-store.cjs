const assert = require("node:assert/strict");
const { mkdtemp, rm } = require("node:fs/promises");
const fsSync = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const { createPetStateStore, shouldShowPetOnStartup } = require("../apps/desktop/electron/pet-state-store.cjs");
const root = path.resolve(__dirname, "..");
const mainSource = fsSync.readFileSync(path.join(root, "apps/desktop/electron/main.cjs"), "utf8");
const workspaceSource = fsSync.readFileSync(path.join(root, "apps/desktop/src/app/useDesktopWorkspace.ts"), "utf8");
const workshopSource = fsSync.readFileSync(path.join(root, "apps/desktop/src/features/pets/PetWorkshopPage.tsx"), "utf8");
const preferencesSource = fsSync.readFileSync(path.join(root, "apps/desktop/src/features/pets/petPreferences.ts"), "utf8");

assert.match(mainSource, /if \(shouldShowPetOnStartup\(savedState\)\)/, "Electron startup applies the explicit opt-in decision");
assert.match(workspaceSource, /readPetVisibilityPreference\(localStorage\)/, "Settings defaults through the shared pet visibility preference");
assert.match(workshopSource, /readPetVisibilityPreference\(localStorage\)/, "Pet Workshop agrees with the Settings visibility default");
assert.match(preferencesSource, /PET_VISIBLE_VERSION_KEY/, "renderer visibility preferences are versioned during migration");
assert.match(mainSource, /state\.visibilityVersion = 2/, "native visibility changes persist the current preference version");

async function main() {
  assert.equal(shouldShowPetOnStartup({}), false, "a first launch should not display a pet before the user opts in");
  assert.equal(shouldShowPetOnStartup({ visible: false }), false, "a hidden pet remains hidden after restart");
  assert.equal(shouldShowPetOnStartup({ visible: true }), false, "legacy default-visible profiles do not become an implicit opt-in");
  assert.equal(shouldShowPetOnStartup({ visible: true, visibilityVersion: 2 }), true, "a current explicit opt-in remains enabled after restart");
  assert.equal(shouldShowPetOnStartup(null), false, "invalid or missing state defaults to opt-out");

  const directory = await mkdtemp(path.join(os.tmpdir(), "skai-pet-state-"));
  try {
    const store = createPetStateStore({ app: { getPath: () => directory }, fs: require("node:fs/promises"), fsSync, path });
    assert.equal(shouldShowPetOnStartup(store.read()), false, "a clean profile starts with pets hidden");
    await store.write({ visible: true, bounds: { x: 100, y: 120 } });
    assert.equal(shouldShowPetOnStartup(store.read()), false, "legacy visible state remains hidden until explicit opt-in");
    await store.write({ ...store.read(), visible: true, visibilityVersion: 2 });
    assert.equal(shouldShowPetOnStartup(store.read()), true, "enabling the pet survives restart");
    await store.write({ ...store.read(), visible: false, visibilityVersion: 2 });
    assert.equal(shouldShowPetOnStartup(store.read()), false, "disabling the pet survives restart");
    assert.deepEqual(store.read().bounds, { x: 100, y: 120 }, "visibility changes preserve the pet position");
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
  console.log("Pet opt-in and restart visibility checks passed.");
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
