import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { test } from "node:test";
import { navigate, routeFromLocation } from "../apps/desktop/src/app/navigation.ts";

// Execute the production hook with an in-memory hook/history fixture. Holding
// passive effects across a project click deterministically exposes the race;
// this does not launch React, Electron, a backend, or a browser profile.
const fixtureKey = Symbol.for("skai.fixture.chatProjectHandoff");
let hooksInRender;
globalThis[fixtureKey] = {
  useState: (...args) => hooksInRender.useState(...args),
  useRef: (...args) => hooksInRender.useRef(...args),
  useEffect: (...args) => hooksInRender.useEffect(...args),
  useCallback: (callback) => callback,
};
const shim = "data:text/javascript," + encodeURIComponent(
  'export const { useState, useRef, useEffect, useCallback } = globalThis[Symbol.for("skai.fixture.chatProjectHandoff")];',
);
const sourceRoot = new URL("../apps/desktop/src/", import.meta.url).href;
const source = new URL("app/useWorkspaceSessionTabs.ts", sourceRoot);
const loader = registerHooks({
  resolve(specifier, context, next) {
    if (context.parentURL === source.href && specifier === "react") return { url: shim, shortCircuit: true };
    if (context.parentURL?.startsWith(sourceRoot) && /^\.\.?(\/[\w.-]+)+$/.test(specifier) && !/\.[mc]?[jt]sx?$/.test(specifier)) {
      return next(specifier + ".ts", context);
    }
    return next(specifier, context);
  },
});
const { useWorkspaceSessionTabs } = await import(source.href).finally(() => loader.deregister());
delete globalThis[fixtureKey];

const project = { id: "project-one", name: "Synthetic project" };
const first = { id: "conversation-a", title: "First conversation", projectId: null, mode: "ChatBot" };
const previous = { id: "conversation-b", title: "Previously active conversation", projectId: null, mode: "ChatBot" };
const saved = { id: "project-conversation", title: "Existing project work", projectId: project.id, mode: "Coding Agent" };
const outgoing = { id: "chat-tab", title: previous.title, conversationId: previous.id, projectId: null, route: "chat" };
const expected = { ...outgoing, conversationId: first.id, title: first.title };
const other = { ...outgoing, id: "other-chat-tab" };
const projectTab = { id: "coding-tab", title: saved.title, conversationId: saved.id, projectId: project.id, route: "coding" };
const tabsKey = "skai.workspace.tabs.v1";
const activeKey = "skai.workspace.activeTab.v1";
const draftPrefix = "skai.chat.draft.tab.";
const draftEntries = {
  [draftPrefix + "chat-tab.conversation.conversation-a"]: "Draft for A only",
  [draftPrefix + "other-chat-tab.conversation.conversation-b"]: "Draft for B only",
};

function withFixture(options, exercise) {
  const globals = { window: globalThis.window, localStorage: globalThis.localStorage, PopStateEvent: globalThis.PopStateEvent };
  const tab = options.outgoing ?? outgoing;
  const initialTabs = [tab, other, ...(options.openProject === false ? [] : [projectTab])];
  const initialPath = options.path ?? "/chat";
  const entries = [{
    path: initialPath,
    state: {
      skaiNavigation: { route: initialPath.slice(1), index: 0, length: 1 },
      skaiHomeTabId: tab.id,
      skaiHomeTab: tab,
      fixtureMarker: "preserve unrelated history state",
    },
  }];
  const storage = new Map([[tabsKey, JSON.stringify(initialTabs)], [activeKey, tab.id], ...Object.entries(draftEntries)]);
  const listeners = new Map();
  const actions = [];
  let index = 0;
  const getLocation = () => new URL(entries[index].path, "https://skai.fixture.invalid");
  const history = {
    get state() { return entries[index].state; },
    replaceState(state, _title, url = getLocation().href) {
      const next = new URL(url, getLocation());
      entries[index] = { state: structuredClone(state), path: next.pathname + next.search + next.hash };
    },
    pushState(state, _title, url) {
      entries.splice(++index);
      entries.push({ path: url, state: structuredClone(state) });
    },
    back() {
      assert.ok(index > 0);
      index -= 1;
      window.dispatchEvent({ type: "popstate", state: this.state });
    },
  };
  globalThis.PopStateEvent = class { constructor(type) { this.type = type; this.state = null; } };
  globalThis.localStorage = {
    getItem: (key) => storage.get(key) ?? null,
    setItem: (key, value) => storage.set(key, value),
  };
  globalThis.window = {
    get location() { return getLocation(); },
    history,
    addEventListener: (type, receive) => listeners.set(type, receive),
    removeEventListener: (type) => listeners.delete(type),
    dispatchEvent: (event) => listeners.get(event.type)?.(event),
  };
  const conversations = [first, previous, ...(options.savedProject === false ? [] : [saved])];
  const chat = {
    conversationId: options.conversationId === undefined ? first.id : options.conversationId,
    conversations,
    get activeConversation() { return options.active ?? conversations.find((item) => item.id === this.conversationId) ?? null; },
    selectConversation(id) { this.conversationId = id; actions.push(["select-chat", id]); },
    startNewChat(id) { this.conversationId = null; actions.push(["new-chat", id]); },
    setResponseMode(mode, id) { actions.push(["response-mode", mode, id]); },
    createConversation({ project: receiver }) {
      actions.push(["create-project-thread", receiver.id]);
      return Promise.resolve(null);
    },
  };
  const coding = {
    projects: [project],
    selectProject(target, reset) { actions.push(["select-project", target.id, reset]); return Promise.resolve(); },
  };
  const slots = [];
  let effects;
  let cursor;
  hooksInRender = {
    useState(initial) {
      const position = cursor++;
      if (!(position in slots)) slots[position] = typeof initial === "function" ? initial() : initial;
      return [slots[position], (update) => { slots[position] = typeof update === "function" ? update(slots[position]) : update; }];
    },
    useRef(initial) {
      const position = cursor++;
      if (!(position in slots)) slots[position] = { current: initial };
      return slots[position];
    },
    useEffect(run) { effects.push(run); },
  };
  function render(route = routeFromLocation(), flushPassive = false) {
    cursor = 0;
    effects = [];
    const result = useWorkspaceSessionTabs({
      chat, coding, route, connection: "connecting", agentMode: "ChatBot",
      setAgentModeState() {}, setModel() {}, setProvider() {}, setEndpoint() {}, setError() {},
      onNavigate: (target) => navigate(target),
    });
    if (flushPassive) for (const effect of effects) effect();
    return result;
  }
  try {
    // Mount the real navigation listener while the saved slot matches prev.
    // Then change the Chat owner without flushing the passive sync effect.
    const initialOwner = chat.conversationId;
    chat.conversationId = tab.conversationId;
    render(options.renderRoute ?? routeFromLocation(), true);
    chat.conversationId = initialOwner;
    exercise({ history, entries, storage, actions, render, chat });
    assert.deepEqual(Object.fromEntries([...storage].filter(([key]) => key.startsWith(draftPrefix))), draftEntries);
  } finally {
    hooksInRender = undefined;
    Object.assign(globalThis, globals);
  }
}

test("opening an existing project snapshots the outgoing Chat before navigation; tab and Back restore the exact owner", () => {
  withFixture({}, ({ history, entries, actions, render }) => {
    render().openProjectTab(project);
    const open = render();
    assert.deepEqual(open.workspaceTabs.find((tab) => tab.id === outgoing.id), expected);
    assert.deepEqual(open.workspaceTabs.find((tab) => tab.id === other.id), other);
    assert.deepEqual(open.workspaceTabs.find((tab) => tab.id === projectTab.id), projectTab);
    assert.equal(open.activeWorkspaceTabId, projectTab.id);
    assert.deepEqual(entries[0].state.skaiHomeTab, expected);
    assert.equal(entries[0].state.fixtureMarker, "preserve unrelated history state");
    assert.deepEqual(actions.filter(([action]) => ["select-project", "create-project-thread", "new-chat", "select-chat"].includes(action)), [
      ["select-chat", saved.id], ["select-project", project.id, false],
    ]);
    history.back();
    assert.equal(render().activeWorkspaceTabId, outgoing.id);
    assert.deepEqual(actions.at(-1), ["select-chat", first.id]);

    // Direct tab selection uses the same ID + conversation owner, not a clone.
    const active = render();
    active.selectWorkspaceTab(active.workspaceTabs.find((tab) => tab.id === outgoing.id));
    assert.deepEqual(actions.at(-1), ["select-chat", first.id]);
  });
});

test("opening a project without an open tab reuses its existing thread and snapshots the outgoing tab", () => {
  withFixture({ openProject: false }, ({ actions, entries, render }) => {
    render().openProjectTab(project);
    assert.deepEqual(entries[0].state.skaiHomeTab, expected);
    assert.equal(render().workspaceTabs.find((tab) => tab.projectId === project.id)?.conversationId, saved.id);
    assert.ok(!actions.some(([operation]) => operation === "create-project-thread" || operation === "new-chat"));
  });
});

test("opening a fresh project still requests exactly one thread; Chat retains its prior owner", () => {
  withFixture({ openProject: false, savedProject: false }, ({ history, actions, render }) => {
    render().openProjectTab(project);
    assert.deepEqual(actions.filter(([operation]) => operation === "create-project-thread"), [["create-project-thread", project.id]]);
    assert.deepEqual(render().workspaceTabs.find((tab) => tab.id === outgoing.id), expected);
    history.back();
    assert.deepEqual(actions.at(-1), ["select-chat", first.id]);
  });
});

test("a blank Chat returns to its own new-draft slot without creating a conversation", () => {
  const blank = { ...outgoing, conversationId: null, title: "New chat" };
  withFixture({ outgoing: blank, conversationId: null }, ({ history, actions, render }) => {
    render().openProjectTab(project);
    history.back();
    assert.equal(render().activeWorkspaceTabId, blank.id);
    assert.deepEqual(actions.findLast(([op]) => op === "new-chat"), ["new-chat", blank.id]);
    assert.ok(!actions.some(([op]) => op === "create-project-thread"));
  });
});

test("a missing, stale or project-owned Chat identity does not overwrite the outgoing slot", () => {
  for (const options of [
    { conversationId: "unconfirmed" },
    { active: previous },
    { conversationId: saved.id },
    { conversationId: null },
  ]) {
    withFixture(options, ({ entries, render }) => {
      render().openProjectTab(project);
      assert.deepEqual(render().workspaceTabs.find((tab) => tab.id === outgoing.id), outgoing);
      assert.deepEqual(entries[0].state.skaiHomeTab, outgoing);
    });
  }
});

test("a pending non-Chat browser location is not relabeled or given another Chat's owner", () => {
  withFixture({ path: "/settings", renderRoute: "chat" }, ({ entries, render }) => {
    render("chat").openProjectTab(project);
    assert.equal(entries[0].path, "/settings");
    assert.deepEqual(entries[0].state.skaiHomeTab, outgoing);
    assert.deepEqual(render().workspaceTabs.find((tab) => tab.id === outgoing.id), outgoing);
  });
});
