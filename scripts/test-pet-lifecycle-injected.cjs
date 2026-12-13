const assert = require("node:assert/strict");
const { EventEmitter } = require("node:events");
const fs = require("node:fs");
const path = require("node:path");
const { createPetWindowController } = require("../apps/desktop/electron/pet-window.cjs");
const { createTrayController } = require("../apps/desktop/electron/tray-controller.cjs");
const { createPetVisibilityController } = require("../apps/desktop/electron/pet-visibility.cjs");
const { shouldShowPetOnStartup } = require("../apps/desktop/electron/pet-state-store.cjs");

const mainSource = fs.readFileSync(path.join(__dirname, "..", "apps/desktop/electron/main.cjs"), "utf8");
assert.match(mainSource, /onClose: \(\) => setPetVisible\(false\)/, "native close event routes to the actual Pet hide action");
assert.match(mainSource, /if \(shouldShowPetOnStartup\(savedState\)\)[\s\S]{0,180}showInactive\(\)/, "startup only shows the Pet after an explicit opt-in");
assert.match(mainSource, /app\.on\("before-quit", \(\) => \{[\s\S]{0,400}stopPetWander\(\);[\s\S]{0,160}stopPetBehavior\(false\);[\s\S]{0,180}petWindow\.destroy\(\)/, "quit stops Pet callbacks and destroys its window");
assert.match(mainSource, /petDisplayRecovery\.dispose\(\)/, "quit removes display-change listeners");

class FakeWindow extends EventEmitter {
  constructor(options) { super(); this.options = options; this.webContents = new EventEmitter(); this.visible = options.show !== false; this.destroyed = false; this.shows = 0; this.hides = 0; this.destroys = 0; }
  isDestroyed() { return this.destroyed; }
  isVisible() { return this.visible; }
  setAlwaysOnTop() {}
  setVisibleOnAllWorkspaces() {}
  loadFile() {}
  showInactive() { this.visible = true; this.shows += 1; }
  hide() { this.visible = false; this.hides += 1; }
  destroy() { this.destroys += 1; this.destroyed = true; this.emit("closed"); }
  requestClose() {
    let prevented = false;
    this.emit("close", { preventDefault() { prevented = true; } });
    if (!prevented) this.destroy();
    return prevented;
  }
}

function makeLifecycle(initialState = { visible: false, bounds: { x: 20, y: 30 } }) {
  const events = [];
  let petWindow;
  let petReady = false;
  let quitting = false;
  let savedState = { ...initialState };
  const controller = createPetVisibilityController({
    getPetWindow: () => petWindow,
    getPetReady: () => petReady,
    startEntrance: () => { events.push("entrance"); return false; },
    stopEntrance: (restore) => events.push(`stop-entrance:${restore}`),
    stopBehavior: (restore) => events.push(`stop-behavior:${restore}`),
    stopWander: () => events.push("stop-wander"),
    scheduleWander: () => events.push("schedule-wander"),
    scheduleBehaviorAttack: () => events.push("schedule-behavior"),
    flushMessages: () => events.push("flush"),
    persistState: () => { savedState.visible = petWindow.isVisible(); savedState.visibilityVersion = 2; events.push(`persist:${savedState.visible}`); },
    sendVisibility: (value) => events.push(`visibility:${value}`),
    refreshTrayMenu: async () => events.push("refresh-tray"),
  });
  const windowController = createPetWindowController({
    BrowserWindow: FakeWindow,
    process: { platform: "win32", env: {} },
    displayBackend: { backend: "native" },
    isWaylandSession: () => false,
    x11HasCompositor: async () => true,
    canPositionWindows: true,
    getPetWindow: () => petWindow,
    setPetWindow: (window) => { petWindow = window; },
    getSavedState: () => ({ ...savedState }),
    getPetBounds: () => ({ x: 20, y: 30, width: 220, height: 190 }),
    getIsQuitting: () => quitting,
    getPetOpaque: () => false,
    setPetOpaque: () => {},
    setPetReady: (ready) => { petReady = ready; },
    onMoved: () => events.push("moved"),
    onLoaded: () => { petReady = true; events.push("loaded"); },
    onClose: () => controller.setVisible(false),
    onClosed: () => { petReady = false; events.push("closed-cleanup"); petWindow = undefined; },
    onReadyToShow: (state) => { if (shouldShowPetOnStartup(state)) controller.setVisible(true); else { events.push("startup-hidden"); savedState.visible = false; savedState.visibilityVersion = 2; } },
    getRendererUrl: () => undefined,
    getRigPetEnabled: () => false,
    preloadPath: "fixture-preload.cjs",
    rendererIndexPath: "fixture-index.html",
  });
  return {
    events,
    controller,
    windowController,
    getPetWindow: () => petWindow,
    setQuitting: (value) => { quitting = value; },
    setReady: (value) => { petReady = value; },
    setSavedState: (value) => { savedState = value; },
    getSavedState: () => ({ ...savedState }),
  };
}

async function main() {
  const lifecycle = makeLifecycle();
  const { windowController, controller } = lifecycle;
  const pet = windowController.create();
  assert.equal(windowController.create(), pet, "repeated create reuses the existing Pet window");
  assert.equal(pet.listenerCount("close"), 1, "only one close handler is installed");
  assert.equal(pet.listenerCount("closed"), 1, "only one closed cleanup handler is installed");
  assert.equal(pet.visible, false, "new Pet BrowserWindow is constructed hidden");
  assert.equal(pet.options.show, false, "BrowserWindow constructor explicitly prevents eager visible startup");
  pet.emit("ready-to-show");
  assert.equal(pet.visible, false, "startup with disabled preference never shows the Pet");
  assert.ok(lifecycle.events.includes("startup-hidden"));
  assert.equal(pet.shows, 0);
  const legacyLifecycle = makeLifecycle({ visible: true, bounds: { x: 22, y: 33 } });
  const legacyPet = legacyLifecycle.windowController.create();
  legacyPet.emit("ready-to-show");
  assert.equal(legacyPet.visible, false, "an older profile's previously default-visible Pet remains hidden on upgrade launch");
  assert.equal(legacyLifecycle.getSavedState().visibilityVersion, 2, "startup stamps migrated native state");

  controller.setVisible(true);
  assert.equal(pet.visible, true, "explicit enable reveals the Pet");
  assert.equal(pet.shows, 1);
  assert.equal(lifecycle.events.includes("persist:true"), true);
  controller.setVisible(false);
  assert.equal(pet.visible, false, "explicit disable hides the Pet");
  assert.equal(pet.hides, 1);
  assert.equal(lifecycle.events.includes("persist:false"), true);
  controller.setVisible(true);
  assert.equal(pet.shows, 2, "re-enable restores the Pet after hide");

  const prevented = pet.requestClose();
  assert.equal(prevented, true, "close is intercepted so the app remains running");
  assert.equal(pet.destroyed, false, "close-to-hide does not destroy the window");
  assert.equal(pet.visible, false, "native close follows the production hide callback");
  assert.equal(pet.hides, 2);

  const tray = { created: 0, destroyed: false, listeners: new EventEmitter(), menu: null,
    isDestroyed() { return this.destroyed; }, setToolTip() {}, setContextMenu(menu) { this.menu = menu; },
    on(event, listener) { this.listeners.on(event, listener); return this; },
    popUpContextMenu() { this.popups = (this.popups || 0) + 1; } };
  const app = { quitCalls: 0, quit() { this.quitCalls += 1; } };
  const mainWindowCalls = { show: 0 };
  const trayController = createTrayController({
    app, Tray: class { constructor() { tray.created += 1; return tray; } },
    Menu: { buildFromTemplate: (template) => template },
    nativeImage: { createFromPath: () => ({ resize: (size) => ({ resize: () => size }) }), createEmpty: () => ({ resize: (size) => size }) },
    process: { platform: "win32" }, requestAgent: async () => ({ ok: true, result: [] }),
    getPetWindow: lifecycle.getPetWindow,
    setPetVisible: (value) => controller.setVisible(value),
    showMainWindow: () => { mainWindowCalls.show += 1; }, sendTrayEvent: () => {},
    resolveTrayIconPath: () => null, isQuitting: () => false,
  });
  const trayInstance = trayController.createTray();
  assert.equal(trayController.createTray(), trayInstance, "tray creation is idempotent");
  assert.equal(tray.created, 1);
  assert.equal(tray.listeners.listenerCount("click"), 1);
  assert.equal(tray.listeners.listenerCount("right-click"), 1);
  assert.equal(tray.listeners.listenerCount("double-click"), 1);
  tray.listeners.emit("click");
  assert.equal(mainWindowCalls.show, 1, "tray left click restores the main window");
  await trayController.refreshTrayMenu();
  const showItem = tray.menu.find((item) => item.label === "Show all pets");
  assert.ok(showItem, "tray menu exposes explicit Pet restore while hidden");
  showItem.click();
  assert.equal(lifecycle.getPetWindow().isVisible(), true, "tray restore calls the actual visibility controller");
  await trayController.refreshTrayMenu();
  const hideItem = tray.menu.find((item) => item.label === "Hide all pets");
  assert.ok(hideItem, "tray label tracks enabled visibility");
  hideItem.click();
  assert.equal(lifecycle.getPetWindow().isVisible(), false, "tray hide calls the actual visibility controller");
  assert.equal(lifecycle.getSavedState().visible, false, "tray hide persists the new preference");
  assert.equal(lifecycle.getSavedState().visibilityVersion, 2, "tray hide writes the migrated schema version");
  await trayController.refreshTrayMenu();
  assert.ok(tray.menu.some((item) => item.label === "Show all pets"), "tray offers restore after the persisted hide");
  const restarted = makeLifecycle(lifecycle.getSavedState());
  const restartedPet = restarted.windowController.create();
  restartedPet.emit("ready-to-show");
  assert.equal(restartedPet.visible, false, "tray hide remains in effect after a fresh native window startup");
  tray.menu.find((item) => item.label === "Quit Skai Desktop").click();
  assert.equal(app.quitCalls, 1, "tray quit selects the application quit disposition");

  controller.setVisible(true);
  lifecycle.setQuitting(true);
  assert.equal(pet.requestClose(), false, "during app quit native close is allowed to proceed");
  assert.equal(pet.destroyed, true);
  assert.equal(pet.destroys, 1);
  assert.equal(lifecycle.events.includes("closed-cleanup"), true, "closed handler clears Pet lifecycle state");
  assert.equal(lifecycle.getPetWindow(), undefined);

  console.log("Injected Pet window/tray lifecycle checks passed (opt-in, explicit toggle, close-to-hide, restore, quit and idempotent listeners).");
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
