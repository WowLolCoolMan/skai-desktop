const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { restorePetBounds } = require("../apps/desktop/electron/pet-bounds.cjs");
const mainSource = fs.readFileSync(path.join(__dirname, "..", "apps/desktop/electron/main.cjs"), "utf8");
assert.match(mainSource, /function petBounds\(savedBounds = petStateStore\.read\(\)\.bounds[\s\S]{0,240}return restorePetBounds\(\{[\s\S]{0,100}savedBounds,/, "Electron pet window creation and display recovery use the tested bounds resolver");

const primary = { id: 1, workArea: { x: 0, y: 0, width: 1920, height: 1080 }, scaleFactor: 1 };
const left = { id: 2, workArea: { x: -1280, y: 0, width: 1280, height: 1024 }, scaleFactor: 1.5 };
const base = { displays: [primary, left], primaryDisplay: primary, width: 220, height: 190, margin: 16, defaultInset: 28 };

assert.deepEqual(restorePetBounds({ ...base, savedBounds: null }), { x: 1672, y: 862, width: 220, height: 190 }, "new pets use the primary work area with the requested inset");
assert.deepEqual(restorePetBounds({ ...base, savedBounds: { x: -1000, y: 120 } }), { x: -1000, y: 120, width: 220, height: 190 }, "negative-origin work areas preserve valid saved coordinates in DIP");
assert.deepEqual(restorePetBounds({ ...base, savedBounds: { x: 5000, y: 5000 } }), { x: 1684, y: 874, width: 220, height: 190 }, "a disconnected monitor recovers to the primary work area");

const compact = { id: 3, workArea: { x: -50, y: 10, width: 180, height: 150 }, scaleFactor: 1 };
const compactDefault = restorePetBounds({ ...base, displays: [compact], primaryDisplay: compact, savedBounds: null });
assert.deepEqual(compactDefault, { x: -50, y: 10, width: 220, height: 190 }, "when a work area is smaller than the pet, the largest visible part stays anchored on-screen");
assert.deepEqual(restorePetBounds({ ...base, displays: [compact], primaryDisplay: compact, savedBounds: { x: 900, y: 500 } }), { x: -50, y: 10, width: 220, height: 190 }, "small-screen saved positions recover without an offscreen offset");
const legacySmallDefault = { x: compact.workArea.x + compact.workArea.width - 220 - 28, y: compact.workArea.y + compact.workArea.height - 190 - 28 };
assert.ok(legacySmallDefault.x < compact.workArea.x && legacySmallDefault.y < compact.workArea.y, "negative control reproduces the old small-work-area default placing the pet above/left of the usable surface");
console.log("Pet window bounds geometry checks passed (legacy small-work-area offset reproduced).");
