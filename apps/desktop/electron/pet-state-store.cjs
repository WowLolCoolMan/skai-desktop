function createPetStateStore({ app, fs, fsSync, path }) {
  const filePath = () => path.join(app.getPath("userData"), "pet-window.json");

  function read() {
    try {
      const parsed = JSON.parse(fsSync.readFileSync(filePath(), "utf8"));
      return parsed && typeof parsed === "object" ? parsed : {};
    } catch {
      return {};
    }
  }

  function write(state) {
    const directory = app.getPath("userData");
    return fs.mkdir(directory, { recursive: true })
      .then(() => fs.writeFile(filePath(), JSON.stringify(state, null, 2), "utf8"));
  }

  return { read, write };
}

function shouldShowPetOnStartup(state) {
  // Pets are optional. An unset preference is an opt-out until the user enables
  // the companion; an explicit saved choice is retained across restarts.
  return Boolean(state && typeof state === "object" && state.visible === true);
}

module.exports = { createPetStateStore, shouldShowPetOnStartup };
