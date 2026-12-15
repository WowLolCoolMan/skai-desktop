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
  // Older releases wrote visible=true as their default. Only trust a value
  // written after the hidden-by-default preference migration.
  return Boolean(state && typeof state === "object" && state.visibilityVersion === 2 && state.visible === true);
}

module.exports = { createPetStateStore, shouldShowPetOnStartup };
