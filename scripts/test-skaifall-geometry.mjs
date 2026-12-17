import assert from "node:assert/strict";
import test from "node:test";
import { mapSkaiFallMarker } from "../apps/desktop/src/features/companion/skaiFallGeometry.mjs";

const bounds = (x, y, width, height) => ({ x, y, width, height });
const right = {
  sessionId: "fixture-call", targetId: "fixture-window", revision: 20,
  windowPixels: bounds(100, 200, 401, 201),
  display: { id: "right", bounds: bounds(0, 0, 1920, 1080), scale: 1 },
};
const left = {
  ...right,
  windowPixels: bounds(-1120, -650, 801, 401),
  display: { id: "left", bounds: bounds(-2560, -800, 2560, 1440), scale: 2 },
};
const corner = { x: 1, y: 1 };
const map = (source, current = source, point = corner) => mapSkaiFallMarker({ source, current, point });
const failure = (reason) => ({ ok: false, reason });

test("scale is window-local on differently scaled displays, including negative origins", () => {
  const center = { x: 0.5, y: 0.5 };
  assert.deepEqual(map(right, right, center).point, { x: 200, y: 100 });
  assert.deepEqual(map(left, { ...left }, center).point, { x: 200, y: 100 });
  assert.deepEqual(map(left), { ok: true, point: { x: 400, y: 200 }, viewport: { width: 400.5, height: 200.5 } });
  const movedLeft = { ...left, windowPixels: bounds(-2100, 0, 801, 401) };
  assert.deepEqual(map(movedLeft, movedLeft, center), map(left, left, center));
});

test("normalized endpoints map to first/last actual pixels and handle fractional scaling", () => {
  const frame = { ...right, windowPixels: bounds(10, 20, 6, 5), display: { ...right.display, scale: 1.25 } };
  assert.deepEqual(map(frame, frame, { x: 0, y: 0 }).point, { x: 0, y: 0 });
  assert.deepEqual(map(frame, frame, { x: 0.5, y: 0.375 }).point, { x: 2.4, y: 1.6 });
  assert.deepEqual(map(frame).point, { x: 4, y: 3.2 });
  const pixel = { ...left, windowPixels: bounds(-2560, -800, 1, 1) };
  assert.deepEqual(map(pixel), { ok: true, point: { x: 0, y: 0 }, viewport: { width: 0.5, height: 0.5 } });
});

test("a window exactly inside a display edge is valid; spill or a neighboring window is rejected", () => {
  const edge = { ...left, windowPixels: bounds(-1, 633, 1, 7) };
  assert.equal(map(edge).ok, true);
  for (const windowPixels of [
    bounds(-1, 633, 2, 7), bounds(-1, 633, 1, 8),
    bounds(-2561, -800, 1, 1), bounds(-2560, -801, 1, 1),
    bounds(0, 0, 1, 1),
  ]) {
    assert.deepEqual(map({ ...left, windowPixels }), failure("outside-display"));
  }
});

test("stale snapshots cannot produce a marker after target, session, display, or geometry changes", () => {
  for (const current of [
    { ...right, sessionId: "other-call" },
    { ...right, targetId: "other-window" },
    { ...right, revision: right.revision + 1 },
    { ...right, revision: right.revision - 1 },
    { ...right, windowPixels: { ...right.windowPixels, x: 101 } },
    { ...right, windowPixels: { ...right.windowPixels, width: 400 } },
    { ...right, display: { ...right.display, id: "other-display" } },
    { ...right, display: { ...right.display, scale: 1.25 } },
    { ...right, display: { ...right.display, bounds: { ...right.display.bounds, x: -10 } } },
  ]) {
    assert.deepEqual(map(right, current), failure("stale-target"));
  }
});

test("invalid data fails closed without coercion or coordinates", () => {
  for (const display of [
    undefined, { ...right.display, scale: 0 }, { ...right.display, scale: 0.1 },
    { ...right.display, scale: 12 }, { ...right.display, scale: Infinity },
    { ...right.display, scale: "1" }, { ...right.display, id: "" },
  ]) assert.deepEqual(map({ ...right, display }), failure("invalid-snapshot"));
  for (const windowPixels of [
    bounds(0, 0, 0, 1), bounds(0, 0, -1, 1), bounds(0.2, 0, 4, 1),
    bounds(2 ** 31 - 1, 0, 2, 1), bounds(-(2 ** 31) - 1, 0, 1, 1),
    bounds(0, 0, 32_769, 1),
  ]) assert.deepEqual(map({ ...right, windowPixels }), failure("invalid-snapshot"));
  for (const revision of [NaN, -1, "20", 2 ** 53]) assert.deepEqual(map({ ...right, revision }), failure("invalid-snapshot"));
  for (const targetId of ["", " leading", "control\nname", "s".repeat(129)]) assert.deepEqual(map({ ...right, targetId }), failure("invalid-snapshot"));
  for (const point of [null, { x: NaN, y: 0.5 }, { x: 1.01, y: 0.2 }, { x: 1, y: -0.01 }, { x: "0", y: 0.5 }]) {
    assert.deepEqual(map(right, right, point), failure("invalid-point"));
  }
  assert.deepEqual(mapSkaiFallMarker(null), failure("invalid-snapshot"));
});

test("deterministically bounds marker to its viewport without a display device", () => {
  for (const scale of [1, 1.25, 1.5, 2, 3]) {
    for (let axis = 1; axis <= 33; axis++) {
      const frame = { ...left, windowPixels: bounds(-2220, -500, axis, 34 - axis), display: { ...left.display, scale } };
      for (let step = 0; step <= 20; step++) {
        const result = map(frame, frame, { x: step / 20, y: (20 - step) / 20 });
        assert.equal(result.ok, true);
        assert.ok(result.point.x >= 0 && result.point.x < result.viewport.width);
        assert.ok(result.point.y >= 0 && result.point.y < result.viewport.height);
      }
    }
  }
});
