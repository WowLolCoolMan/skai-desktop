import assert from 'node:assert/strict';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { EventEmitter } from 'node:events';
import { createRequire } from 'node:module';
import { applyPetVisibilityPreference, readPetVisibilityPreference } from '../apps/desktop/src/features/pets/petPreferences.ts';

const require = createRequire(import.meta.url);
const { createPetStateStore, shouldShowPetOnStartup } = require('../apps/desktop/electron/pet-state-store.cjs');
const { createPetVisibilityController } = require('../apps/desktop/electron/pet-visibility.cjs');
const { createTrayController } = require('../apps/desktop/electron/tray-controller.cjs');

class FakePetWindow {
  visible = false;
  isDestroyed() { return false; }
  isVisible() { return this.visible; }
  showInactive() { this.visible = true; }
  hide() { this.visible = false; }
}

class FakeStorage {
  values = new Map();
  getItem(key) { return this.values.get(key) ?? null; }
  setItem(key, value) { this.values.set(key, String(value)); }
}

function makeTray(petWindow, setPetVisible) {
  const tray = {
    menu: [], listeners: new EventEmitter(), destroyed: false,
    isDestroyed() { return this.destroyed; }, setToolTip() {}, setContextMenu(menu) { this.menu = menu; },
    on(event, listener) { this.listeners.on(event, listener); return this; }, popUpContextMenu() {},
  };
  const controller = createTrayController({
    app: { quit() {} }, Tray: class { constructor() { return tray; } }, Menu: { buildFromTemplate: (menu) => menu },
    nativeImage: { createEmpty: () => ({ resize: () => ({}) }), createFromPath: () => ({ resize: () => ({}) }) },
    process: { platform: 'win32' }, requestAgent: async () => ({ ok: true, result: [] }),
    getPetWindow: () => petWindow, setPetVisible, showMainWindow() {}, sendTrayEvent() {},
    resolveTrayIconPath: () => null, isQuitting: () => false,
  });
  controller.createTray();
  return { tray, controller };
}

const profile = await fsp.mkdtemp(path.join(os.tmpdir(), 'skai-pet-restart-'));
try {
  const app = { getPath: () => profile };
  let store = createPetStateStore({ app, fs: fsp, fsSync: fs, path });
  const storage = new FakeStorage();

  assert.equal(readPetVisibilityPreference(storage), false, 'first renderer launch defaults hidden');
  assert.equal(shouldShowPetOnStartup(store.read()), false, 'first native launch defaults hidden');

  // Older releases persisted true as the default. Treat that profile as an
  // upgrade, not as proof of an explicit opt-in.
  await store.write({ visible: true, bounds: { x: 80, y: 90 } });
  storage.values.delete('skai.pet.visible.version');
  storage.setItem('skai.pet.visible', 'true');
  assert.equal(readPetVisibilityPreference(storage), false, 'legacy renderer default migrates hidden');
  assert.equal(shouldShowPetOnStartup(store.read()), false, 'legacy native default migrates hidden');

  let petWindow = new FakePetWindow();
  let rendererVisible = false;
  const writes = [];
  const createVisibilityController = (window, currentStore) => createPetVisibilityController({
    getPetWindow: () => window, getPetReady: () => false,
    startEntrance: () => false, stopEntrance() {}, stopBehavior() {}, stopWander() {},
    scheduleWander() {}, scheduleBehaviorAttack() {}, flushMessages() {},
    persistState: () => writes.push(currentStore.write({ ...currentStore.read(), visible: window.isVisible(), visibilityVersion: 2 })),
    sendVisibility: (visible) => {
      rendererVisible = visible;
      storage.setItem('skai.pet.visible', String(visible));
      storage.setItem('skai.pet.visible.version', '2');
    },
    refreshTrayMenu: async () => {},
  });
  let visibility = createVisibilityController(petWindow, store);
  applyPetVisibilityPreference(true, storage, (visible) => { rendererVisible = visible; }, visibility);
  await Promise.all(writes.splice(0));
  assert.equal(petWindow.isVisible(), true, 'Settings opt-in shows the native visibility controller');
  assert.equal(rendererVisible, true, 'Settings state reflects opt-in');
  assert.equal(store.read().visibilityVersion, 2);

  // Model a process restart with a fresh store/window instance over the same
  // disposable userData directory.
  store = createPetStateStore({ app, fs: fsp, fsSync: fs, path });
  petWindow = new FakePetWindow();
  assert.equal(shouldShowPetOnStartup(store.read()), true, 'disk-backed explicit opt-in is restored after restart');
  petWindow.showInactive();
  assert.equal(petWindow.isVisible(), true);
  visibility = createVisibilityController(petWindow, store);

  applyPetVisibilityPreference(false, storage, (visible) => { rendererVisible = visible; }, visibility);
  await Promise.all(writes.splice(0));
  assert.equal(store.read().visible, false, 'Settings reset-to-default hides and persists the Pet');
  store = createPetStateStore({ app, fs: fsp, fsSync: fs, path });
  assert.equal(shouldShowPetOnStartup(store.read()), false, 'Settings reset remains hidden after restart');
  petWindow = new FakePetWindow();
  visibility = createVisibilityController(petWindow, store);

  const { tray, controller: trayController } = makeTray(petWindow, visibility.setVisible);
  await trayController.refreshTrayMenu();
  assert.ok(tray.menu.some((item) => item.label === 'Show all pets'), 'tray agrees with Settings reset state');
  tray.menu.find((item) => item.label === 'Show all pets')?.click();
  await Promise.all(writes.splice(0));
  assert.equal(petWindow.isVisible(), true, 'tray restore re-enables after Settings reset');
  await trayController.refreshTrayMenu();
  tray.menu.find((item) => item.label === 'Hide all pets')?.click();
  await Promise.all(writes.splice(0));
  assert.equal(petWindow.isVisible(), false, 'tray Hide uses the native visibility controller');
  assert.equal(rendererVisible, false, 'tray visibility notification updates renderer state');
  assert.equal(store.read().visible, false, 'tray Hide persists to the disposable profile');
  assert.equal(store.read().visibilityVersion, 2);
  await trayController.refreshTrayMenu();
  assert.ok(tray.menu.some((item) => item.label === 'Show all pets'), 'tray menu offers restore after Hide');

  // A second fresh store is the next app process.
  store = createPetStateStore({ app, fs: fsp, fsSync: fs, path });
  assert.equal(shouldShowPetOnStartup(store.read()), false, 'tray Hide remains hidden after another restart');
  assert.deepEqual(store.read().bounds, { x: 80, y: 90 }, 'preference migration preserves older saved bounds');
  console.log('Disk-backed Pet restart checks passed: first launch hidden, legacy migration, Settings opt-in/restart/reset/restart, tray restore/Hide/restart. Tray/window surfaces are injected; no Electron process was launched.');
} finally {
  await fsp.rm(profile, { recursive: true, force: true });
}
