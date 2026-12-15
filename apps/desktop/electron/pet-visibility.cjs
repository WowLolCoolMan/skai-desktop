function createPetVisibilityController({
  getPetWindow,
  getPetReady,
  startEntrance,
  stopEntrance,
  stopBehavior,
  stopWander,
  scheduleWander,
  scheduleBehaviorAttack,
  flushMessages,
  persistState,
  sendVisibility,
  refreshTrayMenu,
}) {
  function setVisible(visible) {
    const window = getPetWindow();
    if (!window || window.isDestroyed()) return false;
    if (visible) {
      const wasVisible = window.isVisible();
      const entering = !wasVisible && startEntrance();
      if (!wasVisible && !entering) window.showInactive();
      if (!entering) {
        scheduleWander();
        scheduleBehaviorAttack();
      }
    } else {
      stopEntrance(true);
      stopBehavior(true);
      stopWander();
      window.hide();
    }
    if (visible && getPetReady()) flushMessages();
    persistState();
    sendVisibility(visible);
    void refreshTrayMenu();
    return true;
  }

  return { setVisible };
}

module.exports = { createPetVisibilityController };
