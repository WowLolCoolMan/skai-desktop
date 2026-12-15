const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const tokens = fs.readFileSync(path.join(root, "apps/desktop/src/design-system/tokens.css"), "utf8");
const styles = fs.readFileSync(path.join(root, "apps/desktop/src/styles.css"), "utf8");
const petWindow = fs.readFileSync(path.join(root, "apps/desktop/src/components/overlays/PetWindow.tsx"), "utf8");
const motionCanvas = fs.readFileSync(path.join(root, "apps/desktop/src/features/pets/engine/PetMotionCanvas.tsx"), "utf8");

function token(name) {
  const value = new RegExp(`${name}:\\s*([^;]+);`).exec(tokens)?.[1]?.trim();
  assert.ok(value, `theme tokens define ${name}`);
  return value;
}
function hexRgb(value) {
  const match = /^#([0-9a-f]{6})$/i.exec(value);
  assert.ok(match, `expected a six-digit color: ${value}`);
  return [0, 2, 4].map((offset) => parseInt(match[1].slice(offset, offset + 2), 16));
}
function rgba(value) {
  const match = /^rgba\((\d+),\s*(\d+),\s*(\d+),\s*([\d.]+)\)$/.exec(value);
  assert.ok(match, `expected an rgba color: ${value}`);
  return [Number(match[1]), Number(match[2]), Number(match[3]), Number(match[4])];
}
function composite(foreground, background, alpha) {
  return foreground.map((channel, index) => Math.round(channel * alpha + background[index] * (1 - alpha)));
}
function luminance(rgb) {
  const channels = rgb.map((channel) => channel / 255).map((value) => value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4);
  return channels[0] * .2126 + channels[1] * .7152 + channels[2] * .0722;
}
function contrast(left, right) {
  const values = [luminance(left), luminance(right)].sort((a, b) => b - a);
  return (values[0] + .05) / (values[1] + .05);
}

const bubbleText = hexRgb(token("--skai-art-pet-bubble-2"));
const [red, green, blue, alpha] = rgba(token("--skai-art-pet-bubble-3"));
const bubbleSurface = [red, green, blue];
for (const mode of [
  { name: "dark desktop", background: hexRgb("#0c1324") },
  { name: "light desktop", background: hexRgb("#f5f7fb") },
]) {
  const visibleSurface = composite(bubbleSurface, mode.background, alpha);
  assert.ok(contrast(bubbleText, visibleSurface) >= 4.5, `pet completion bubble text meets 4.5:1 over ${mode.name}`);
}
assert.equal(token("--skai-art-pet-root-2"), "#10141d", "opaque compositor fallback uses its deliberate dark surface in every app theme");
assert.match(styles, /\.pet-window-root\.is-paused[^\{]*\{[^}]*animation-play-state:\s*paused/, "renderer pause class freezes CSS pet effects");
assert.match(styles, /\.pet-window-root\.is-paused\.is-attacking[^\{]*\{[^}]*animation:\s*none/, "renderer pause class freezes attack transforms");
assert.match(petWindow, /shouldPausePetAnimation\(motion\.reduceMotion, osReduceMotion, pageVisible\)/, "page visibility and both reduced-motion preferences share the renderer pause state");
assert.match(petWindow, /is-paused/);
assert.match(motionCanvas, /playerRef\.current\?\.setPaused\(paused\)/, "WebCodecs playback pauses and resumes without tearing down its decoder");
assert.doesNotMatch(motionCanvas, /\}, \[clip\.url, clip\.frames, clip\.playbackRate, clip\.loop, playbackKey, pixelWidth, pixelHeight, paused\]\)/, "pause changes do not restart WebCodecs playback");
assert.match(motionCanvas, /new PetMotionPlayer\(canvas, \(\) => onError\?\.\(\)\)/, "decoder failures retain the callback associated with the active asset generation");
assert.match(petWindow, /onError=\{\(\) => \{ if \(isCurrentPetAssetGeneration\(assetGeneration, characterGenerationRef\.current\)\) setMotionManifest\(null\); \}\}/, "failed motion decode selects the PNG sprite fallback only for its active companion");
assert.match(petWindow, /spriteAssetFailed \? <div className="pet-window-asset-fallback"/, "failed fallback artwork renders an accessible generic pet instead of a blank canvas");
assert.match(petWindow, /failedSpriteAssets\.includes\(spriteAssetKey\)/, "a failed URL stays suppressed rather than retrying on every pose render");
assert.match(petWindow, /setFailedSpriteAssets\(\[\]\); \}, \[character\]\);/, "an explicit companion selection clears quarantined failures");
assert.match(petWindow, /isCurrentPetAssetGeneration\(assetGeneration, characterGenerationRef\.current\)/, "late failures are ignored after the active companion generation changes");
assert.match(styles, /\.pet-window-asset-fallback\s*\{[^}]*place-items:\s*center/s, "generic fallback remains visibly centered in the pet scene");

console.log("Pet renderer checks passed (fixed art contrast over light/dark desktop, reduced-motion/visibility wiring, paused effects and retained motion playhead).");
