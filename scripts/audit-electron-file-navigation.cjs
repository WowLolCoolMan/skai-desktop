"use strict";

const assert = require("node:assert/strict");

// Exercise the production router using real URL parsing and file-document
// History constraints. This audit does not load a file or start Electron.
function withFileHistory(file, fragment, run) {
  const globals = ["window", "localStorage", "PopStateEvent"].map(name => [name, Object.getOwnPropertyDescriptor(globalThis, name)]);
  const entries = [{ url: new URL(fragment, file), state: null }];
  const storage = new Map([["skai.navigation.route", "usage"]]); // conflict with the URL on purpose
  let index = 0;
  function historyEntry(state, target) {
    const url = new URL(target, entries[index].url);
    const document = new URL(url);
    document.hash = "";
    assert.equal(document.href, file, "a file: history write may only change the fragment");
    return { url, state };
  }
  const history = {
    get state() { return entries[index].state; },
    get length() { return entries.length; },
    replaceState(state, _, target) { entries[index] = historyEntry(state, target); },
    pushState(state, _, target) { entries.splice(index + 1, entries.length, historyEntry(state, target)); index++; },
    back() { index = Math.max(0, index - 1); },
    forward() { index = Math.min(entries.length - 1, index + 1); },
  };
  const bindings = {
    window: { history, get location() { return entries[index].url; }, dispatchEvent() {} },
    localStorage: { getItem: key => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value) },
    PopStateEvent: class {},
  };
  try {
    for (const [name, value] of Object.entries(bindings)) {
      Object.defineProperty(globalThis, name, { configurable: true, writable: true, value });
    }
    return run({ history, get url() { return entries[index].url.href; } });
  } finally {
    for (const [name, descriptor] of globals) {
      if (descriptor) Object.defineProperty(globalThis, name, descriptor);
      else delete globalThis[name];
    }
  }
}

module.exports = function auditElectronFileNavigation(navigation) {
  const failures = [];
  let checked = 0;
  function check(platform, name, run) {
    checked++;
    try { run(); }
    catch (error) { failures.push(platform + " " + name + ": " + error.message); }
  }

  for (const [platform, file] of [
    ["Windows", "file:///C:/Example/Skai%20Desktop/index.html?mode=fixture%20only"],
    ["Linux", "file:///opt/example/Skai%20Desktop/index.html?mode=fixture%20only"],
  ]) {
    check(platform, "workspace push/replace and Back/Forward", () => {
      const destination = withFileHistory(file, "#/chat", ({ history }) => {
        assert.equal(navigation.routeFromLocation(), "chat");
        navigation.initializeNavigation("chat");
        assert.deepEqual(navigation.navigate("projects"), { route: "projects", index: 1, length: 2 });
        assert.equal(window.location.href, file + "#/projects");
        history.back();
        assert.equal(navigation.routeFromLocation(), "chat");
        history.forward();
        assert.equal(navigation.routeFromLocation(), "projects");
        assert.deepEqual(navigation.navigate("coding", true), { route: "coding", index: 1, length: 2 });
        assert.equal(history.length, 2);
        return window.location.hash;
      });
      withFileHistory(file, destination, () => {
        assert.equal(navigation.routeFromLocation(), "coding");
        navigation.initializeNavigation("coding");
        assert.equal(window.location.href, file + "#/coding");
      });
    });

    check(platform, "encoded Persona deep link survives reload", () => {
      const personaId = "Sample / # café";
      const conversationId = "Thread % ? /";
      const location = { page: "chat", personaId, conversationId };
      const expected = "#/persona-workshop/chat/Sample%20%2F%20%23%20caf%C3%A9/Thread%20%25%20%3F%20%2F";
      const destination = withFileHistory(file, "#/chat", () => {
        navigation.navigatePersonaWorkshop("chat", personaId, conversationId);
        assert.equal(window.location.href, file + expected);
        assert.deepEqual(navigation.personaWorkshopLocation(), location);
        return window.location.hash;
      });
      withFileHistory(file, destination, () => {
        assert.equal(navigation.routeFromLocation(), "persona-workshop");
        navigation.initializeNavigation("persona-workshop");
        assert.equal(window.location.href, file + expected);
        assert.deepEqual(navigation.personaWorkshopLocation(), location);
      });
    });

    const supportId = "support-thread-audit-1";
    check(platform, "Support session link and Settings return", () => {
      const destination = withFileHistory(file, "#/chat", () => {
        navigation.navigateSupportSession(supportId);
        assert.equal(navigation.routeFromLocation(), "skai-support");
        navigation.navigate("settings");
        navigation.dismissSettings();
        assert.equal(window.location.href, file + "#/skai-support/" + supportId);
        return window.location.hash;
      });
      withFileHistory(file, destination, () => {
        assert.equal(navigation.routeFromLocation(), "skai-support");
        assert.equal(navigation.supportSessionId(), supportId);
      });
    });
    for (const legacy of ["support", "chat"]) {
      check(platform, "legacy Support " + legacy + " link migrates without adding history", () => {
        withFileHistory(file, "#/persona-workshop/" + legacy + "/skai-local-support/" + supportId, ({ history }) => {
          assert.equal(navigation.routeFromLocation(), "skai-support");
          navigation.initializeNavigation("skai-support");
          assert.equal(window.location.href, file + "#/skai-support/" + supportId);
          assert.equal(navigation.supportSessionId(), supportId);
          assert.equal(history.length, 1);
        });
      });
    }
    for (const [reason, fragment] of [
      ["malformed escape", "#/persona-workshop/support/skai-local-support/%E0%A4%A"],
      ["non-Support ID", "#/skai-support/ordinary-thread"],
      ["encoded separator", "#/skai-support/support-thread-audit%2Fextra"],
    ]) {
      check(platform, "rejects " + reason + " as a Support session", () => {
        withFileHistory(file, fragment, ({ history }) => {
          assert.equal(navigation.routeFromLocation(), "skai-support");
          assert.equal(navigation.supportSessionId(), null);
          navigation.initializeNavigation("skai-support");
          assert.equal(window.location.href, file + "#/skai-support");
          assert.equal(navigation.supportSessionId(), null);
          assert.equal(history.length, 1);
        });
      });
    }
  }
  return { checked, failures };
};
