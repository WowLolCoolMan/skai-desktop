const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const root = path.resolve(__dirname, "..");
const workspace = fs.readFileSync(path.join(root, "apps/desktop/src/app/useDesktopWorkspace.ts"), "utf8");
const settings = fs.readFileSync(path.join(root, "apps/desktop/src/features/settings/SettingsPage.tsx"), "utf8");

assert.match(workspace, /const \[petCharacter, setPetCharacter\] = useState/, "the workspace owns an updateable companion preference");
assert.match(workspace, /readPetCharacterPreference\(localStorage\)/, "the workspace initializes from the persisted companion preference");
assert.match(workspace, /addEventListener\("storage",\s*syncPetCharacter\)/, "Pet Workshop selection events synchronize into the workspace");
assert.match(workspace, /applyPetVisibilityPreference\(Boolean\(value\), localStorage, setPetVisible, window\.skaiAgent\?\.pet\)/, "Settings visibility changes persist and reach the native pet window");
assert.match(settings, /setCharacter\(props\.petCharacter\)[\s\S]{0,80}props\.petCharacter/, "the Pet tab reflects an updated workspace preference when reopened");
console.log("Pet selection synchronization checks passed.");
