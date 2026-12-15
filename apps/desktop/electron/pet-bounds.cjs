function clampPetAxis(position, start, areaSize, windowSize, margin) {
  if (![position, start, areaSize, windowSize, margin].every(Number.isFinite) || areaSize <= 0 || windowSize <= 0) return start;
  // On a work area narrower/shorter than the native pet window, anchoring its
  // leading edge exposes the largest possible part instead of offsetting it
  // farther off-screen in an attempt to preserve impossible margins.
  if (areaSize < windowSize) return start;
  const effectiveMargin = Math.min(Math.max(0, margin), Math.floor((areaSize - windowSize) / 2));
  const minimum = start + effectiveMargin;
  const maximum = start + areaSize - windowSize - effectiveMargin;
  return Math.min(Math.max(position, minimum), maximum);
}

function restorePetBounds({ savedBounds, displays = [], primaryDisplay, width, height, margin = 16, defaultInset = 28 }) {
  const storedPositionIsValid = Boolean(savedBounds && Number.isFinite(savedBounds.x) && Number.isFinite(savedBounds.y));
  const usableDisplays = displays.filter((display) => display?.workArea && [display.workArea.x, display.workArea.y, display.workArea.width, display.workArea.height].every(Number.isFinite));
  const primary = usableDisplays.find((display) => display.id === primaryDisplay?.id) ?? usableDisplays[0] ?? primaryDisplay;
  const fallbackArea = primary?.workArea ?? { x: 0, y: 0, width: Math.max(width, 1), height: Math.max(height, 1) };
  const display = storedPositionIsValid
    ? usableDisplays.find(({ workArea: area }) => savedBounds.x < area.x + area.width && savedBounds.x + width > area.x && savedBounds.y < area.y + area.height && savedBounds.y + height > area.y) ?? primary
    : primary;
  const area = display?.workArea ?? fallbackArea;
  const desiredX = storedPositionIsValid ? savedBounds.x : area.x + area.width - width - defaultInset;
  const desiredY = storedPositionIsValid ? savedBounds.y : area.y + area.height - height - defaultInset;
  return {
    x: clampPetAxis(desiredX, area.x, area.width, width, margin),
    y: clampPetAxis(desiredY, area.y, area.height, height, margin),
    width,
    height,
  };
}

module.exports = { restorePetBounds };
