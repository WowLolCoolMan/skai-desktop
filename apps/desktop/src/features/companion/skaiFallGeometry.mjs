/*
 * SPDX-License-Identifier: MIT
 * Copyright (c) 2026 DeskDive contributors
 *
 * The inclusive pixel-center mapping and scale-after-origin approach are
 * adapted from DeskDive v0.2.0, src/desktop/geometry.rs, commit
 * 2fbecbb10422d497c9d5ae5f5815acf7d56155dc.
 * Full upstream license: public/notices/DeskDive-MIT.txt.
 *
 * SkaiFall deliberately accepts only inert metadata for one window on one
 * display. This module reads no device, and returns drawing coordinates only.
 */

const MIN_ORIGIN = -(2 ** 31);
const MAX_COORDINATE = 2 ** 31 - 1;
const MAX_AXIS_PIXELS = 32_768;

const invalid = (reason) => ({ ok: false, reason });
const validId = (value) => typeof value === "string" && value.length > 0 &&
  value.length <= 128 && value === value.trim() && !/[\u0000-\u001f\u007f]/u.test(value);
const validOrigin = (value) => Number.isInteger(value) && value >= MIN_ORIGIN && value <= MAX_COORDINATE;
const validExtent = (value) => Number.isInteger(value) && value >= 1 && value <= MAX_AXIS_PIXELS;

function validRect(rect) {
  return !!rect && validOrigin(rect.x) && validOrigin(rect.y) &&
    validExtent(rect.width) && validExtent(rect.height) &&
    rect.x + rect.width - 1 <= MAX_COORDINATE && rect.y + rect.height - 1 <= MAX_COORDINATE;
}

function validSnapshot(snapshot) {
  return !!snapshot && validId(snapshot.sessionId) && validId(snapshot.targetId) &&
    Number.isSafeInteger(snapshot.revision) && snapshot.revision >= 0 &&
    validRect(snapshot.windowPixels) && validId(snapshot.display?.id) &&
    validRect(snapshot.display.bounds) && Number.isFinite(snapshot.display.scale) &&
    snapshot.display.scale >= 0.25 && snapshot.display.scale <= 8;
}

function sameRect(a, b) {
  return a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height;
}

function encloses(display, window) {
  return window.x >= display.x && window.y >= display.y &&
    window.x + window.width <= display.x + display.width &&
    window.y + window.height <= display.y + display.height;
}

const isUnit = (value) => Number.isFinite(value) && value >= 0 && value <= 1;

export function mapSkaiFallMarker(options) {
  const { source, current, point } = options ?? {};
  if (!validSnapshot(source) || !validSnapshot(current)) return invalid("invalid-snapshot");

  if (source.sessionId !== current.sessionId || source.targetId !== current.targetId ||
      source.revision !== current.revision || source.display.id !== current.display.id ||
      source.display.scale !== current.display.scale ||
      !sameRect(source.windowPixels, current.windowPixels) ||
      !sameRect(source.display.bounds, current.display.bounds)) return invalid("stale-target");

  if (!encloses(current.display.bounds, current.windowPixels)) return invalid("outside-display");
  if (!point || !isUnit(point.x) || !isUnit(point.y)) return invalid("invalid-point");

  const { x, y, width, height } = current.windowPixels;
  const { scale } = current.display;
  // Endpoints designate the first and last actual pixel centers. Subtract
  // the window origin before scaling; global offsets are not window offsets.
  const toLocal = (position, origin, count) => (origin + Math.round(position * (count - 1)) - origin) / scale;
  return {
    ok: true,
    point: { x: toLocal(point.x, x, width), y: toLocal(point.y, y, height) },
    viewport: { width: width / scale, height: height / scale },
  };
}
