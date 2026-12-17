import assert from "node:assert/strict";
import { test } from "node:test";
import * as navigation from "../apps/desktop/src/app/navigation.ts";

const base = "https://skai-fixture.invalid";

function fixture(input, storedRoute, protocol) {
  const previousWindow = globalThis.window;
  const previousLocalStorage = globalThis.localStorage;
  const entries = [protocol === "file:" ? new URL("file:///fixture/index.html#" + input) : new URL(input, base)];
  const states = [null];
  const local = new Map(storedRoute ? [["skai.navigation.route", storedRoute]] : []);
  let index = 0;
  let popEvents = 0;
  const history = {
    get state() { return states[index]; },
    replaceState(state, _, url) { states[index] = state; entries[index] = new URL(url, entries[index]); },
    pushState(state, _, url) { entries.splice(index + 1, Infinity, new URL(url, entries[index])); states.splice(index + 1, Infinity, state); ++index; },
    back() { if (index > 0) --index; },
    forward() { if (index < entries.length - 1) ++index; },
  };
  const previousPopStateEvent = globalThis.PopStateEvent;
  globalThis.PopStateEvent = class {};
  globalThis.window = { get location() { return entries[index]; }, history, dispatchEvent() { ++popEvents; } };
  globalThis.localStorage = { getItem: key => local.get(key) ?? null, setItem: (key, value) => local.set(key, value) };
  return {
    get path() { return protocol === "file:" ? entries[index].hash.slice(1) : entries[index].pathname; },
    get popEvents() { return popEvents; },
    local, history, get length() { return entries.length; },
    restore() { Object.assign(globalThis, { window: previousWindow, localStorage: previousLocalStorage, PopStateEvent: previousPopStateEvent }); },
  };
}

for (const protocol of ["https:", "file:"]) {
  const id = "support-thread-a12";
  test(protocol + " gives standalone Skai Support its own route and Settings return", () => {
    const f = fixture("/coding", "chat", protocol);
    try {
      navigation.initializeNavigation("coding");
      navigation.navigate("skai-support");
      assert.equal(navigation.routeFromLocation(), "skai-support");
      assert.equal(f.path, "/skai-support");
      navigation.navigateSupportSession(id);
      assert.equal(navigation.supportSessionId(), id);
      navigation.navigate("settings");
      assert.equal(navigation.settingsOrigin().route, "skai-support");
      assert.equal(f.local.get("skai.navigation.route"), "skai-support");
      navigation.dismissSettings();
      assert.equal(navigation.supportSessionId(), id);
      f.history.back();
      assert.equal(navigation.supportSessionId(), null);
      f.history.forward();
      assert.equal(navigation.supportSessionId(), id);
    } finally { f.restore(); }
  });

  for (const input of ["/persona-workshop/support/skai-local-support/" + id, "/persona-workshop/chat/skai-local-support/" + id]) {
    test(protocol + " canonicalizes legacy Support history in place: " + input, () => {
      const f = fixture(input, "persona-workshop", protocol);
      try {
        assert.equal(navigation.routeFromLocation(), "skai-support");
        assert.equal(navigation.supportSessionId(), id);
        navigation.initializeNavigation(navigation.routeFromLocation());
        assert.equal(f.path, "/skai-support/" + id);
        assert.equal(f.length, 1);
        assert.equal(f.popEvents, 0);
      } finally { f.restore(); }
    });
  }

  test(protocol + " routes legacy non-chat Support actions to home and rejects unrelated/invalid session IDs", () => {
    for (const input of ["/persona-workshop/settings/skai-local-support/" + id, "/persona-workshop/support/skai-local-support/%E0%A4%A", "/skai-support/ordinary-chat"]) {
      const f = fixture(input, undefined, protocol);
      try {
        assert.equal(navigation.routeFromLocation(), "skai-support");
        assert.equal(navigation.supportSessionId(), null);
        navigation.initializeNavigation(navigation.routeFromLocation());
        assert.equal(f.path, "/skai-support");
      } finally { f.restore(); }
    }
  });

  test(protocol + " leaves ordinary persona and group links alone", () => {
    for (const [input, expected] of [
      ["/persona-workshop/chat/fictional-persona/chat-1", { page: "chat", personaId: "fictional-persona", conversationId: "chat-1" }],
      ["/persona-workshop/chat/group-1", { page: "chat", personaId: null, conversationId: "group-1" }],
      ["/persona-groups", { page: "groups", personaId: null, conversationId: null }],
    ]) {
      const f = fixture(input, undefined, protocol);
      try {
        assert.equal(navigation.routeFromLocation(), "persona-workshop");
        assert.deepEqual(navigation.personaWorkshopLocation(), expected);
      } finally { f.restore(); }
    }
  });
}
