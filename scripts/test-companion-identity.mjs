import assert from "node:assert/strict";
import test from "node:test";
import {
  COMPANION_PREFERENCES_KEY,
  DEFAULT_COMPANION_NAME,
  companionIdentityEvent,
  companionQuickActionLabels,
  isolateCompanionDisplayName,
  matchesCompanionSearch,
  readCompanionDisplayName,
  resetCompanionDisplayName,
  resolveCompanionDisplayName,
  saveCompanionDisplayName,
  subscribeCompanionDisplayName,
  validateCompanionDisplayName,
  writeCompanionSettings,
} from "../apps/desktop/src/features/companion/companionIdentity.ts";

const userKey = "skai.local-profile.v1";
const prefs = { name: "Sky Legacy", avatar: "fixture-star", model: "fixture-local", projectIds: ["fixture-project"], doNotDisturb: true };
const user = JSON.stringify({ username: "Fixture Operator", status: "IDLE" });
const pet = JSON.stringify({ name: "Fixture Sprite" });
function withStorage(t, callback) {
  const saved = [Object.getOwnPropertyDescriptor(globalThis, "window"), Object.getOwnPropertyDescriptor(globalThis, "localStorage")];
  const storage = new Map([[COMPANION_PREFERENCES_KEY, JSON.stringify(prefs)], [userKey, user], ["fixture.pet", pet]]);
  const events = new EventTarget();
  const fixture = {
    failWrite: false,
    getItem(key) { return storage.get(key) ?? null; },
    setItem(key, value) { if (this.failWrite) throw Error("Unavailable fixture"); storage.set(key, value); },
  };
  Object.defineProperty(globalThis, "window", { value: events, configurable: true });
  Object.defineProperty(globalThis, "localStorage", { value: fixture, configurable: true });
  t.after(() => {
    for (const [key, descriptor] of ["window", "localStorage"].map((key, i) => [key, saved[i]])) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    }
  });
  return callback({ storage, events, fixture });
}

test("normalizes display names without admitting executable markup or direction controls", () => {
  const accented = "  Cafe\u0301\u00a0\u00a0& Fox  ";
  assert.deepEqual(validateCompanionDisplayName(accented), { ok: true, name: "Café & Fox" });
  for (const invalid of ["", " ", "<b>Sample</b>", "A\u202eB", "A\u200eB", "A\nB", "A\u200bB", "A\u{E0061}B", "\u200d", "X".repeat(33)]) {
    assert.equal(validateCompanionDisplayName(invalid).ok, false, invalid);
    assert.equal(resolveCompanionDisplayName(invalid), DEFAULT_COMPANION_NAME);
  }
  assert.equal(validateCompanionDisplayName("Fox 🦊").ok, true);
  assert.equal(validateCompanionDisplayName("\u0646\u0648\u0631").ok, true);
  assert.equal(resolveCompanionDisplayName(1234), DEFAULT_COMPANION_NAME);
  assert.equal(isolateCompanionDisplayName("\u0646\u0648\u0631"), "\u2068\u0646\u0648\u0631\u2069");
  assert.equal(isolateCompanionDisplayName("A\u202eB"), "\u2068" + DEFAULT_COMPANION_NAME + "\u2069");
});

test("save, reload and reset touch only the local Companion name and protect other prefs", t => withStorage(t, ({ storage }) => {
  assert.equal(readCompanionDisplayName(), "Sky Legacy");
  assert.equal(saveCompanionDisplayName("Fox & Moon", "Sky Legacy").ok, true);
  assert.deepEqual(JSON.parse(storage.get(COMPANION_PREFERENCES_KEY)), { ...prefs, name: "Fox & Moon" });
  assert.equal(readCompanionDisplayName(), "Fox & Moon");
  assert.equal(writeCompanionSettings({ avatar: "fixture-moon", name: "Stale value" }), true);
  assert.equal(readCompanionDisplayName(), "Fox & Moon");
  assert.equal(saveCompanionDisplayName("Stale edit", "Sky Legacy").ok, false);
  assert.equal(resetCompanionDisplayName("Fox & Moon").ok, true);
  assert.equal(readCompanionDisplayName(), DEFAULT_COMPANION_NAME);
  const { name: _previous, ...expected } = prefs;
  assert.deepEqual(JSON.parse(storage.get(COMPANION_PREFERENCES_KEY)), { ...expected, avatar: "fixture-moon" });
  assert.equal(storage.get(userKey), user);
  assert.equal(storage.get("fixture.pet"), pet);
}));

test("updates subscribers in the same session and on storage change without disclosing the name in an event payload", t => withStorage(t, ({ storage, events, fixture }) => {
  const observations = [];
  let emittedDetail;
  events.addEventListener(companionIdentityEvent, event => { emittedDetail = event.detail; });
  const detach = subscribeCompanionDisplayName(() => observations.push(readCompanionDisplayName()));
  assert.equal(saveCompanionDisplayName("Fox Profile", "Sky Legacy").ok, true);
  assert.equal(emittedDetail, undefined);
  events.dispatchEvent(Object.assign(new Event("storage"), { key: userKey }));
  storage.set(COMPANION_PREFERENCES_KEY, JSON.stringify({ ...prefs, name: "Fresh Profile" }));
  events.dispatchEvent(Object.assign(new Event("storage"), { key: COMPANION_PREFERENCES_KEY }));
  fixture.failWrite = true;
  assert.equal(saveCompanionDisplayName("Not saved", "Fresh Profile").ok, false);
  assert.equal(readCompanionDisplayName(), "Fresh Profile");
  assert.deepEqual(observations, ["Fox Profile", "Fresh Profile"]);
  detach();
  events.dispatchEvent(new Event(companionIdentityEvent));
  assert.equal(observations.length, 2);
}));

test("search finds the current alias and the stable Companion feature names", () => {
  const name = "Café Fox";
  for (const term of ["Café", "Cafe\u0301 Fox", "fox", "skai companion", "SKY", "companion"]) {
    assert.equal(matchesCompanionSearch(term, name), true, term);
  }
  assert.equal(matchesCompanionSearch("Q", "Q"), true);
  for (const term of ["", "former personal alias", "<b>Café</b>"]) assert.equal(matchesCompanionSearch(term, name), false);
});

test("visually blank aliases are rejected without breaking visible multilingual names", () => {
  for (const value of ["\u2800", "\u3164", "\uFFA0", "\u115F", "\u1160", "\u2800 \u3164\uFE0F"]) {
    assert.equal(validateCompanionDisplayName(value).ok, false, JSON.stringify(value));
    assert.equal(resolveCompanionDisplayName(value), DEFAULT_COMPANION_NAME);
  }
  assert.equal(validateCompanionDisplayName("Fox \u{1F469}\u200D\u{1F680}").ok, true);
  assert.equal(validateCompanionDisplayName("\u067E\u200C\u0633").ok, true);
  assert.equal(validateCompanionDisplayName("\u2801\u2800\u2803").ok, true);
});

test("Quick Actions displays isolated names but searches the exact plain displayed phrase", () => {
  const juniper = companionQuickActionLabels("Juniper");
  assert.deepEqual(juniper, { label: "Open \u2068Juniper\u2069", searchLabel: "Open Juniper" });
  const accented = companionQuickActionLabels("Cafe\u0301");
  assert.equal(accented.searchLabel.normalize("NFC").toLowerCase(), "open café");
  const arabic = companionQuickActionLabels("\u0646\u0648\u0631");
  assert.match(arabic.label, /\u2068.*\u2069/u);
  assert.doesNotMatch(arabic.searchLabel, /[\u2066-\u2069]/u);
});
