const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const root = path.resolve(__dirname, "..");
const workspace = fs.readFileSync(path.join(root, "apps/desktop/src/app/useDesktopWorkspace.ts"), "utf8");
const settings = fs.readFileSync(path.join(root, "apps/desktop/src/features/settings/SettingsPage.tsx"), "utf8");

assert.match(workspace, /const \[petCharacter, setPetCharacter\] = useState/, "the workspace owns an updateable companion preference");
assert.match(workspace, /key === "petCharacter"\) setPetCharacter\(String\(value\)\)/, "Settings selection updates the workspace preference");
assert.match(workspace, /addEventListener\("storage",\s*syncPetCharacter\)/, "Pet Workshop selection events synchronize into the workspace");
assert.match(settings, /setCharacter\(props\.petCharacter\)[\s\S]{0,80}props\.petCharacter/, "the Pet tab reflects an updated workspace preference when reopened");
console.log("Pet selection synchronization checks passed.");

