const assert = require("node:assert/strict");
const { EventEmitter } = require("node:events");
const fs = require("node:fs");
const path = require("node:path");
const { createPetDisplayRecovery, DISPLAY_EVENTS } = require("../apps/desktop/electron/pet-display-recovery.cjs");
const { restorePetBounds } = require("../apps/desktop/electron/pet-bounds.cjs");
const mainSource = fs.readFileSync(path.join(__dirname, "..", "apps/desktop/electron/main.cjs"), "utf8");
assert.match(mainSource, /const petDisplayRecovery = createPetDisplayRecovery\(/, "the Electron main process wires the tested display recovery controller");
assert.match(mainSource, /petDisplayRecovery\.start\(\)/, "display recovery starts in the Electron main process");
assert.match(mainSource, /petDisplayRecovery\.dispose\(\)/, "display listeners are disposed during quit");

const main = { id: "main", workArea: { x: 0, y: 0, width: 1200, height: 800 } };
const secondary = { id: "side", workArea: { x: -1000, y: 0, width: 1000, height: 700 } };
let displays = [main, secondary];
let primary = main;
const screen = new EventEmitter();
let visible = true;
let destroyed = false;
let bounds = { x: -850, y: 120, width: 220, height: 190 };
let setBoundsCalls = 0;
let persistCalls = 0;
let visibilityCalls = 0;
let beforeRecoveryCalls = 0;
let recoveredCalls = 0;
const window = {
  isDestroyed: () => destroyed,
  getBounds: () => ({ ...bounds }),
  setBounds: (next) => { bounds = { ...next }; setBoundsCalls += 1; },
  isVisible: () => visible,
  show: () => { visibilityCalls += 1; visible = true; },
  hide: () => { visibilityCalls += 1; visible = false; },
};
const resolveBounds = (current) => restorePetBounds({
  savedBounds: current,
  displays,
  primaryDisplay: primary,
  width: current.width,
  height: current.height,
});
const recovery = createPetDisplayRecovery({
  screen,
  getPetWindow: () => window,
  resolveBounds,
  persistBounds: () => { persistCalls += 1; },
  onBeforeRecovery: () => { beforeRecoveryCalls += 1; },
  onRecovered: () => { recoveredCalls += 1; },
});

assert.equal(recovery.start(), true);
assert.equal(recovery.start(), false, "starting repeatedly does not duplicate listeners");
for (const event of DISPLAY_EVENTS) assert.equal(screen.listenerCount(event), 1, `${event} listener installed once`);

displays = [main];
screen.emit("display-removed", {}, secondary);
assert.deepEqual(bounds, { x: 16, y: 120, width: 220, height: 190 }, "removing the monitor containing the pet clamps it to the nearest valid primary-work-area position");
assert.equal(setBoundsCalls, 1);
assert.equal(persistCalls, 1, "recovered bounds are persisted");
assert.equal(beforeRecoveryCalls, 1, "stale animation and drag paths are stopped before moving the window");
assert.equal(recoveredCalls, 1, "visible pet motion may resume after the corrected bounds are persisted");
assert.equal(visible, true, "monitor recovery preserves the pet's visible state");
assert.equal(visibilityCalls, 0, "recovery never shows or hides the pet");

const unchangedBounds = { ...bounds };
screen.emit("display-metrics-changed", {}, main, ["workArea"]);
assert.deepEqual(bounds, unchangedBounds, "unchanged work area is a no-op");
assert.equal(setBoundsCalls, 1);
assert.equal(beforeRecoveryCalls, 1, "no-op geometry changes do not reset pet motion");

bounds = { x: 700, y: 450, width: 220, height: 190 };
main.workArea = { x: 0, y: 0, width: 900, height: 600 };
screen.emit("display-metrics-changed", {}, main, ["workArea"]);
assert.deepEqual(bounds, { x: 664, y: 394, width: 220, height: 190 }, "work-area shrink reclamps the already-open pet");
assert.equal(visible, true);
assert.equal(visibilityCalls, 0);

displays = [main, secondary];
screen.emit("display-added", {}, secondary);
assert.equal(setBoundsCalls, 2, "a display addition revalidates and preserves already-valid bounds");

const beforeDispose = setBoundsCalls;
assert.equal(recovery.dispose(), true);
assert.equal(recovery.dispose(), false, "dispose is idempotent");
for (const event of DISPLAY_EVENTS) assert.equal(screen.listenerCount(event), 0, `${event} listener removed on dispose`);
main.workArea = { x: 0, y: 0, width: 500, height: 400 };
screen.emit("display-metrics-changed", {}, main, ["workArea"]);
assert.equal(setBoundsCalls, beforeDispose, "events after dispose do not move the pet");

destroyed = true;
const destroyedScreen = new EventEmitter();
const noPet = createPetDisplayRecovery({ screen: destroyedScreen, getPetWindow: () => window, resolveBounds, persistBounds: () => {} });
noPet.start();
destroyedScreen.emit("display-removed", {}, secondary);
assert.equal(setBoundsCalls, beforeDispose, "destroyed pet windows are ignored");
noPet.dispose();
console.log("Pet live display recovery checks passed (removal, work-area metrics, addition, visibility, listener lifecycle).");
