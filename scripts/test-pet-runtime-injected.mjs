import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  applyPetVisibilityPreference,
  readPetCharacterPreference,
  readPetVisibilityPreference,
  shouldPausePetAnimation,
  subscribeToPageVisibility,
  subscribeToSystemReducedMotion,
  syncPetCharacterPreference,
} from '../apps/desktop/src/features/pets/petPreferences.ts';
import { PetSpritePlayer } from '../apps/desktop/src/features/pets/engine/PetSpritePlayer.ts';
import { PetMotionPlayer } from '../apps/desktop/src/features/pets/engine/PetMotionPlayer.ts';
import { isCurrentPetAssetGeneration } from '../apps/desktop/src/features/pets/petAssetLifecycle.ts';
import { createRequire } from 'node:module';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
const { createPetVisibilityController } = require('../apps/desktop/electron/pet-visibility.cjs');
const { shouldShowPetOnStartup } = require('../apps/desktop/electron/pet-state-store.cjs');
const workspaceSource = fs.readFileSync(path.join(root, 'apps/desktop/src/app/useDesktopWorkspace.ts'), 'utf8');
const workshopSource = fs.readFileSync(path.join(root, 'apps/desktop/src/features/pets/PetWorkshopPage.tsx'), 'utf8');
const petWindowSource = fs.readFileSync(path.join(root, 'apps/desktop/src/components/overlays/PetWindow.tsx'), 'utf8');

assert.match(workspaceSource, /applyPetVisibilityPreference\(Boolean\(value\), localStorage, setPetVisible, window\.skaiAgent\?\.pet\)/, 'Settings routes visibility through the injected preference/IPC boundary');
assert.match(workshopSource, /applyPetVisibilityPreference\(visible, localStorage, setPetVisible, window\.skaiAgent\?\.pet\)/, 'Pet Workshop uses the same visibility preference/IPC boundary');
assert.match(petWindowSource, /subscribeToSystemReducedMotion\(preference, setOsReduceMotion\)/, 'pet renderer uses the tested system preference subscription');
assert.match(petWindowSource, /subscribeToPageVisibility\(document, setPageVisible\)/, 'pet renderer uses the tested document visibility subscription');
assert.match(petWindowSource, /shouldPausePetAnimation\(motion\.reduceMotion, osReduceMotion, pageVisible\)/, 'pet renderer uses the tested visibility and reduced-motion pause policy');

class FakeStorage {
  constructor(values = new Map()) { this.values = values; }
  getItem(key) { return this.values.get(key) ?? null; }
  setItem(key, value) { this.values.set(key, String(value)); }
}
class FakeMediaQuery {
  matches = false;
  listeners = new Set();
  addEventListener(type, listener) { if (type === 'change') this.listeners.add(listener); }
  removeEventListener(type, listener) { if (type === 'change') this.listeners.delete(listener); }
  set(value) { this.matches = value; for (const listener of this.listeners) listener({ matches: value }); }
}
class FakeDocumentVisibility {
  hidden = false;
  listeners = new Set();
  addEventListener(type, listener) { if (type === 'visibilitychange') this.listeners.add(listener); }
  removeEventListener(type, listener) { if (type === 'visibilitychange') this.listeners.delete(listener); }
  setHidden(hidden) { this.hidden = hidden; for (const listener of this.listeners) listener(); }
}

const storage = new FakeStorage();
assert.equal(readPetVisibilityPreference(storage), false, 'clean renderer profile starts hidden');
const legacyStorage = new FakeStorage(new Map([['skai.pet.visible', 'true']]));
assert.equal(readPetVisibilityPreference(legacyStorage), false, 'legacy renderer profiles migrate the old visible-by-default value to hidden');
assert.equal(legacyStorage.getItem('skai.pet.visible'), 'false');
assert.equal(legacyStorage.getItem('skai.pet.visible.version'), '2');
let settingsToggle = readPetVisibilityPreference(storage);
let workshopToggle = readPetVisibilityPreference(storage);
const ipcCalls = [];
const injectedPetBridge = { setVisible(value) { ipcCalls.push(value); } };
applyPetVisibilityPreference(true, storage, (value) => { settingsToggle = value; }, injectedPetBridge);
assert.equal(storage.getItem('skai.pet.visible'), 'true');
assert.equal(settingsToggle, true);
assert.deepEqual(ipcCalls, [true], 'Settings sends one visible IPC message');
applyPetVisibilityPreference(false, storage, (value) => { workshopToggle = value; }, injectedPetBridge);
assert.equal(storage.getItem('skai.pet.visible'), 'false');
assert.equal(workshopToggle, false);
assert.deepEqual(ipcCalls, [true, false], 'Workshop sends the synchronized hide IPC message');

storage.setItem('skai.pet.character', 'sprout');
assert.equal(readPetCharacterPreference(storage), 'sprout');
let selectedCharacter = 'percy';
syncPetCharacterPreference({ key: 'skai.pet.character', newValue: 'nova' }, (value) => { selectedCharacter = value; });
assert.equal(selectedCharacter, 'nova', 'a Workshop storage event updates renderer state');
syncPetCharacterPreference({ key: 'unrelated', newValue: 'blaze' }, (value) => { selectedCharacter = value; });
assert.equal(selectedCharacter, 'nova', 'unrelated storage events do not mutate selection');

const media = new FakeMediaQuery();
let systemReduced = false;
const unsubscribe = subscribeToSystemReducedMotion(media, (value) => { systemReduced = value; });
const fakeDocument = new FakeDocumentVisibility();
let pageVisible = true;
const unsubscribeVisibility = subscribeToPageVisibility(fakeDocument, (value) => { pageVisible = value; });
assert.equal(shouldPausePetAnimation(false, systemReduced, pageVisible), false);
fakeDocument.setHidden(true);
assert.equal(shouldPausePetAnimation(false, systemReduced, pageVisible), true, 'hiding the Pet window pauses animation playback');
media.set(true);
assert.equal(shouldPausePetAnimation(false, systemReduced, pageVisible), true, 'system preference pauses sprite frames while hidden');
fakeDocument.setHidden(false);
assert.equal(shouldPausePetAnimation(false, systemReduced, pageVisible), true, 'returning to a visible page does not bypass system reduced motion');
media.set(false);
assert.equal(shouldPausePetAnimation(false, systemReduced, pageVisible), false, 'returning while allowed resumes playback');
assert.equal(shouldPausePetAnimation(true, systemReduced, pageVisible), true, 'the app preference still pauses independently');
unsubscribe();
assert.equal(media.listeners.size, 0, 'unmount removes the media query listener');
// Chromium can change the preference without delivering a change event.
let silentPreference = false;
const silentValues = [];
const unsubscribeSilent = subscribeToSystemReducedMotion(new FakeMediaQuery(), value => silentValues.push(value), () => silentPreference);
silentPreference = true;
await new Promise(resolve => setTimeout(resolve, 180));
silentPreference = false;
await new Promise(resolve => setTimeout(resolve, 180));
unsubscribeSilent();
assert.deepEqual(silentValues, [false, true, false], 'silent system changes pause and resume animation');
unsubscribeVisibility();
assert.equal(fakeDocument.listeners.size, 0, 'unmount removes the document visibility listener');

// Exercise the durable preference choreography across disposable renderer
// instances and the production native visibility controller.
const durablePreferenceValues = new Map();
let nativePetVisible = false;
let nativePetState = { visible: false, visibilityVersion: 2 };
const nativePetWindow = {
  isDestroyed: () => false,
  isVisible: () => nativePetVisible,
  showInactive: () => { nativePetVisible = true; },
  hide: () => { nativePetVisible = false; },
};
const nativeVisibility = createPetVisibilityController({
  getPetWindow: () => nativePetWindow,
  getPetReady: () => false,
  startEntrance: () => false,
  stopEntrance: () => {}, stopBehavior: () => {}, stopWander: () => {},
  scheduleWander: () => {}, scheduleBehaviorAttack: () => {}, flushMessages: () => {},
  persistState: () => { nativePetState = { ...nativePetState, visible: nativePetVisible, visibilityVersion: 2 }; },
  sendVisibility: () => {}, refreshTrayMenu: async () => {},
});
function openPreferenceInstance() {
  const storage = new FakeStorage(durablePreferenceValues);
  let visible = readPetVisibilityPreference(storage);
  return {
    storage,
    get visible() { return visible; },
    setVisible(next) { applyPetVisibilityPreference(next, storage, (value) => { visible = value; }, { setVisible: nativeVisibility.setVisible }); },
  };
}
const firstPreferences = openPreferenceInstance();
assert.equal(firstPreferences.visible, false, 'new preference instances default to hidden');
assert.equal(nativePetVisible, false, 'new native window stays hidden before opt-in');
firstPreferences.setVisible(true);
assert.equal(nativePetVisible, true, 'explicit opt-in shows the native window immediately');
assert.deepEqual(nativePetState, { visible: true, visibilityVersion: 2 }, 'explicit opt-in persists the versioned native startup preference');
const afterOptInRestart = openPreferenceInstance();
assert.equal(afterOptInRestart.visible, true, 'explicit opt-in restores in a fresh renderer preference instance');
assert.equal(shouldShowPetOnStartup(nativePetState), true, 'explicit opt-in also restores native startup visibility');
afterOptInRestart.setVisible(false);
assert.equal(nativePetVisible, false, 'user Hide hides the native window');
assert.equal(nativePetState.visible, false, 'user Hide persists the native startup preference');
const afterHideRestart = openPreferenceInstance();
assert.equal(afterHideRestart.visible, false, 'user Hide restores in a fresh renderer preference instance');
assert.equal(shouldShowPetOnStartup(nativePetState), false, 'user Hide keeps the native window hidden after restart');
afterHideRestart.storage.setItem('skai.pet.character', 'sprout');
assert.equal(readPetCharacterPreference(openPreferenceInstance().storage), 'sprout', 'pet selection persists independently of visibility');
assert.equal(readPetVisibilityPreference(openPreferenceInstance().storage), false, 'switching pets does not opt the companion back in');
afterHideRestart.setVisible(true);
assert.equal(nativePetVisible, true, 'a later explicit opt-in remains possible after changing pets');
// Reset represents an explicit user reset to defaults in this fixture. It
// clears the companion selection and uses the same persisted Hide action.
afterHideRestart.storage.values.delete('skai.pet.character');
afterHideRestart.setVisible(false);
const afterReset = openPreferenceInstance();
assert.equal(afterReset.visible, false, 'explicit reset restores the hidden default in renderer preferences');
assert.equal(readPetCharacterPreference(afterReset.storage), 'percy', 'explicit reset restores the default companion');
assert.equal(shouldShowPetOnStartup(nativePetState), false, 'explicit reset leaves native startup visibility hidden');
assert.equal(nativePetVisible, false, 'explicit reset and renderer state agree on native visibility');

const pendingFrames = new Map();
let nextFrameId = 0;
globalThis.requestAnimationFrame = (callback) => { const id = ++nextFrameId; pendingFrames.set(id, callback); return id; };
globalThis.cancelAnimationFrame = (id) => { pendingFrames.delete(id); };
const decodedImages = [];
globalThis.Image = class FakeImage extends EventTarget {
  naturalWidth = 400;
  naturalHeight = 100;
  set src(value) { this.url = value; }
  constructor() { super(); decodedImages.push(this); }
};
const drawnFrames = [];
const fakeCanvas = {
  width: 100,
  height: 25,
  dataset: {},
  getContext: () => ({ clearRect() {}, drawImage: (_image, sx) => drawnFrames.push(sx), set imageSmoothingEnabled(_value) {} }),
};
const spritePlayer = new PetSpritePlayer(fakeCanvas);
spritePlayer.play({ imageUrl: 'fixture://pet-strip', frameCount: 4, columns: 4, rows: 1, fps: 10, loop: true }, 'walk:fixture');
decodedImages[0].dispatchEvent(new Event('load'));
const runNextFrame = (timestamp) => {
  const entry = pendingFrames.entries().next().value;
  assert.ok(entry, 'playback has a queued animation frame');
  pendingFrames.delete(entry[0]);
  entry[1](timestamp);
};
runNextFrame(0);
runNextFrame(100);
runNextFrame(200);
const frameBeforeHide = fakeCanvas.dataset.frame;
assert.ok(Number(frameBeforeHide) > 0, 'the fixture animates before hide');
const staleFrameCallback = pendingFrames.values().next().value;
spritePlayer.setPaused(shouldPausePetAnimation(false, false, false));
assert.equal(pendingFrames.size, 0, 'hiding cancels scheduled sprite playback');
staleFrameCallback?.(300);
assert.equal(fakeCanvas.dataset.frame, frameBeforeHide, 'a stale hidden callback cannot advance the sprite');
spritePlayer.setPaused(shouldPausePetAnimation(false, true, true));
assert.equal(pendingFrames.size, 0, 'returning while reduced motion is enabled stays paused');
spritePlayer.setPaused(shouldPausePetAnimation(false, false, true));
assert.equal(pendingFrames.size, 1, 'returning while motion is allowed resumes the same playback');
runNextFrame(400);
assert.equal(fakeCanvas.dataset.frame, frameBeforeHide, 'resume does not restart the sprite at frame zero');
runNextFrame(500);
assert.ok(Number(fakeCanvas.dataset.frame) > Number(frameBeforeHide), 'resumed playback advances from its saved playhead');
spritePlayer.dispose();
assert.equal(pendingFrames.size, 0, 'disposing the renderer leaves no queued animation callback');

let fetchCount = 0;
let decodeCount = 0;
let decoderCloseCount = 0;
let motionErrors = 0;
globalThis.fetch = async () => { fetchCount += 1; return { arrayBuffer: async () => new ArrayBuffer(8) }; };
globalThis.ImageDecoder = class FakeImageDecoder {
  constructor() {}
  decode() { decodeCount += 1; return Promise.reject(new Error('fixture decode rejection')); }
  close() { decoderCloseCount += 1; }
};
const motionCanvas = {
  width: 1, height: 1, dataset: {},
  getContext: () => ({ clearRect() {}, drawImage() {}, set imageSmoothingEnabled(_value) {} }),
};
const motionPlayer = new PetMotionPlayer(motionCanvas, () => { motionErrors += 1; });
motionPlayer.play({ url: 'fixture://broken-motion.webp', frames: 4, playbackRate: 1, loop: true }, 'idle', 32, 32);
const flushAsync = async () => { for (let index = 0; index < 8; index += 1) await Promise.resolve(); };
await flushAsync();
runNextFrame(0);
await flushAsync();
assert.equal(fetchCount, 1, 'the broken WebP asset is fetched exactly once');
assert.equal(decodeCount, 1, 'the rejected video frame is decoded exactly once with no retry loop');
assert.equal(motionErrors, 1, 'decode rejection signals one renderer fallback');
assert.equal(decoderCloseCount, 1, 'decode rejection closes the decoder');
assert.equal(pendingFrames.size, 0, 'decode rejection leaves no animation frame queued');
motionPlayer.dispose();
await flushAsync();
assert.equal(fetchCount, 1, 'dispose after a failed asset does not refetch it');
assert.equal(motionErrors, 1, 'dispose does not signal a duplicate failure');

assert.equal(isCurrentPetAssetGeneration(4, 5), false, 'an asset error from the old companion generation is stale');
assert.equal(isCurrentPetAssetGeneration(5, 5), true, 'the active companion generation accepts its own asset result');
let deferredFetches = [];
let staleDecoderConstructed = 0;
let activeDecoderConstructed = 0;
let staleMotionErrors = 0;
let activeMotionErrors = 0;
globalThis.fetch = (url) => new Promise((resolve) => deferredFetches.push({ url, resolve }));
globalThis.ImageDecoder = class DelayedImageDecoder {
  constructor({ data }) { if (data.byteLength === 1) staleDecoderConstructed += 1; else activeDecoderConstructed += 1; }
  decode() { return Promise.resolve({ image: { duration: 100000, close() {} }, complete: true }); }
  close() {}
};
const staleMotion = new PetMotionPlayer(motionCanvas, () => { staleMotionErrors += 1; });
staleMotion.play({ url: 'fixture://pet-a.webp', frames: 2, playbackRate: 1, loop: true }, 'pet-a:idle', 32, 32);
staleMotion.dispose();
const activeMotion = new PetMotionPlayer(motionCanvas, () => { activeMotionErrors += 1; });
activeMotion.play({ url: 'fixture://pet-b.webp', frames: 2, playbackRate: 1, loop: true }, 'pet-b:idle', 32, 32);
deferredFetches.find((entry) => entry.url === 'fixture://pet-a.webp').resolve({ arrayBuffer: async () => new ArrayBuffer(1) });
deferredFetches.find((entry) => entry.url === 'fixture://pet-b.webp').resolve({ arrayBuffer: async () => new ArrayBuffer(2) });
await flushAsync();
assert.equal(staleDecoderConstructed, 0, 'late pet A bytes do not construct a decoder after its player is disposed');
assert.equal(activeDecoderConstructed, 1, 'pet B owns the only active decoder');
runNextFrame(0);
await flushAsync();
assert.equal(motionCanvas.dataset.playbackKey, 'pet-b:idle', 'the active canvas still belongs to pet B');
assert.equal(staleMotionErrors, 0, 'late pet A completion cannot report an error into pet B');
assert.equal(activeMotionErrors, 0, 'the successful pet B frame does not trigger fallback');
activeMotion.dispose();

const staleSpriteErrors = [];
const oldSpriteIndex = decodedImages.length;
const oldSprite = new PetSpritePlayer(fakeCanvas, () => staleSpriteErrors.push('A'));
oldSprite.play({ imageUrl: 'fixture://pet-a.png', frameCount: 1, columns: 1, rows: 1, fps: 1, loop: false }, 'pet-a:idle');
const activeSpriteIndex = decodedImages.length;
const activeSprite = new PetSpritePlayer(fakeCanvas, () => staleSpriteErrors.push('B'));
activeSprite.play({ imageUrl: 'fixture://pet-b.png', frameCount: 1, columns: 1, rows: 1, fps: 1, loop: false }, 'pet-b:idle');
oldSprite.dispose();
decodedImages[oldSpriteIndex].dispatchEvent(new Event('error'));
decodedImages[activeSpriteIndex].dispatchEvent(new Event('load'));
assert.deepEqual(staleSpriteErrors, [], 'a late pet A image error cannot quarantine pet B');
assert.equal(fakeCanvas.dataset.playbackKey, 'pet-b:idle');
activeSprite.dispose();

// The renderer switches from failed motion to a PNG sheet. If that also fails,
// its permanent failed-URL set chooses the accessible generic fallback.
let spriteErrors = 0;
const failedPng = decodedImages.length;
const fallbackPlayer = new PetSpritePlayer(fakeCanvas, () => { spriteErrors += 1; });
fallbackPlayer.play({ imageUrl: 'fixture://broken-fallback.png', frameCount: 1, columns: 1, rows: 1, fps: 1, loop: false }, 'idle:fallback');
decodedImages[failedPng].dispatchEvent(new Event('error'));
assert.equal(spriteErrors, 1, 'failed fallback sprite reports once so the view can render its generic pet');
assert.equal(fakeCanvas.dataset.playbackKey, 'idle:fallback');
assert.match(petWindowSource, /failedSpriteAssets\.includes\(spriteAssetKey\)/, 'the view records failed fallback URLs and does not remount a failed sprite player');
assert.match(petWindowSource, /aria-label=\{`\$\{companionName\} sprite unavailable`\}/, 'the final fallback has an accessible description');
fallbackPlayer.dispose();
console.log('Injected Pets renderer/IPC preference checks passed; no native Electron window was launched.');
