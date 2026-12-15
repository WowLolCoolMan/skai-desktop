const DISPLAY_EVENTS = ["display-added", "display-removed", "display-metrics-changed"];

function createPetDisplayRecovery({ screen, getPetWindow, resolveBounds, persistBounds = () => {}, onBeforeRecovery = () => {}, onRecovered = () => {}, canPosition = true }) {
  let started = false;
  const recover = () => {
    if (!canPosition) return;
    const window = getPetWindow();
    if (!window || window.isDestroyed()) return;
    let current;
    try { current = window.getBounds(); } catch { return; }
    const next = resolveBounds(current);
    if (!next || next.x === current.x && next.y === current.y && next.width === current.width && next.height === current.height) return;
    try {
      onBeforeRecovery();
      window.setBounds(next);
      persistBounds();
      onRecovered();
    } catch {}
  };
  const start = () => {
    if (started || !canPosition) return false;
    started = true;
    for (const event of DISPLAY_EVENTS) screen.on(event, recover);
    return true;
  };
  const dispose = () => {
    if (!started) return false;
    started = false;
    for (const event of DISPLAY_EVENTS) screen.removeListener(event, recover);
    return true;
  };
  return { start, dispose, recover };
}

module.exports = { DISPLAY_EVENTS, createPetDisplayRecovery };
