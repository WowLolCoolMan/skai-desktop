import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { stripTypeScriptTypes } from "node:module";
import vm from "node:vm";

const source = readFileSync(new URL("../apps/desktop/src/app/useWorkspaceSessionTabs.ts", import.meta.url), "utf8");
const selectStart = source.indexOf("  const pendingHomeSelection = ");
const selectEnd = source.indexOf("  useEffect(", selectStart);
const restoreStart = source.indexOf("  restoreHomeRef.current = ");
const restoreEnd = source.indexOf("  useEffect(", restoreStart);
assert.ok(selectStart >= 0 && selectEnd > selectStart && restoreStart > selectEnd && restoreEnd > restoreStart);
const behavior = stripTypeScriptTypes(source.slice(selectStart, selectEnd) + source.slice(restoreStart, restoreEnd)
  + "\n;({ pendingHomeSelection, openHomeMode, restore: restoreHomeRef.current });");
const item = (id, route, conversationId, projectId = null) => ({ id, route, conversationId, projectId, title: id });
const chatA = item("tab-a", "chat", "chat-a");
const chatB = item("tab-b", "chat", "chat-b");
const codeX = item("tab-x", "coding", "code-x", "project-x");
const badOld = item("tab-missing", "chat", "removed-chat");
function fixture({ tabs, last = {}, historyTab, historyId, actual = codeX, destination = "chat", from = "coding" }) {
  let active = actual.id;
  let counter = 0;
  let visible = from;
  let target = destination;
  const drafts = new Map([[actual.id, "current draft"], [badOld.id, "preserved stale draft"]]);
  const calls = [];
  const requests = [];
  const selected = ["project-x","project-y"].map(id => ({id}));
  const history = { state: { skaiNavigation: { index: 1 }, skaiHomeTabId: historyId ?? historyTab?.id, skaiHomeTab: historyTab } };
  const chat = {
    conversations: [{ id: "chat-a", mode:"ChatBot" },{ id: "chat-b", mode:"ChatBot" },{ id:"code-x", mode:"Coding Agent", projectId:"project-x" },{ id:"code-y", mode:"Coding Agent", projectId:"project-y" }],
    conversationId: actual.conversationId,
    selectConversation(id) {
      calls.push(["conversation", id]);
      if (this.conversations.some(record => record.id === id)) this.conversationId = id;
    },
    startNewChat(id) { calls.push(["blank", id]); this.conversationId = null; },
    setResponseMode() {}
  };
  const coding = {
    projects: selected,
    selectedProject: from === "coding" ? selected[0] : null,
    selectProject(project, shouldNavigate) {
      calls.push(["project", project.id, shouldNavigate]);
      this.selectedProject = project;
      return new Promise(resolve => requests.push(resolve));
    },
  };
  const state = vm.runInNewContext(behavior, {
    useRef: current => ({current}), useCallback: fn => fn, restoreHomeRef: {},
    get route() { return visible; }, get activeWorkspaceTabId() { return active; }, get workspaceTabs() { return tabs; },
    chat, coding, localStorage: { setItem() {} }, window: { history },
    readLastHomeTabs: () => last, routeFromLocation: () => target, createWorkspaceTabId: () => `isolated-${++counter}`,
    setAgentModeState() {}, ensureProjectThread: () => assert.fail("Passive history created a project thread"),
    setActiveWorkspaceTabId: id => { active = id; },
    setWorkspaceTabs: apply => { tabs = apply(tabs); },
    onNavigate: destination => { calls.push(["navigate", destination]); visible = destination; },
  });
  return {
    state, calls, drafts, requests, chat,
    get active() { return active; }, get tabs() { return tabs; },
    pop(next = target, selectedHistory = historyTab, selectedId = selectedHistory?.id ?? historyId) {
      target = visible = next; history.state = { ...history.state, skaiHomeTabId: selectedId, skaiHomeTab: selectedHistory };
      state.restore(history);
    }
  };
}

{
  const f = fixture({ tabs: [codeX, chatB, badOld], last:{chat:badOld.id}, historyTab:badOld });
  f.pop();
  assert.equal(f.active, chatB.id, "invalid saved and existing fallback must not select an unavailable conversation");
  assert.equal(f.chat.conversationId, chatB.conversationId, "active tab owns visible conversation");
  assert.equal(f.drafts.get(badOld.id), "preserved stale draft");
}
{
  const badSaved = { ...chatA, conversationId:"removed-chat" };
  const f = fixture({ tabs: [codeX, chatA], historyTab:badSaved });
  f.pop();
  assert.equal(f.active, chatA.id);
  assert.equal(f.chat.conversationId, chatA.conversationId, "fallback to existing tab only when its conversation is current");
}
{
  const f = fixture({ tabs: [codeX, badOld], historyId:badOld.id, last:{chat:badOld.id} });
  f.pop();
  assert.equal(f.active, "isolated-1", "fresh workspace when all candidates are invalid");
  assert.equal(f.chat.conversationId, null, "fresh workspace does not carry another conversation");
  assert.equal(f.drafts.get(codeX.id), "current draft");
  assert.equal(f.drafts.get(badOld.id), "preserved stale draft");
}
{
  const f = fixture({ tabs: [codeX, chatA], historyTab:{...chatA, conversationId:"chat-b"} });
  f.pop();
  assert.equal(f.active, chatA.id);
  assert.equal(f.chat.conversationId, "chat-b", "valid snapshot may restore an earlier conversation attached to the tab");
  assert.ok(f.tabs.some(tab => tab.id==="tab-a" && tab.conversationId==="chat-b"));
}
{
  const wrongProject = {...codeX, projectId:"project-y"};
  const codeY = item("tab-y","coding","code-y","project-y");
  const f = fixture({ tabs: [wrongProject, codeY, chatA], actual:chatA, from:"chat", destination:"coding", historyTab:wrongProject });
  f.pop();
  assert.equal(f.active, codeY.id, "a coding conversation cannot bind to another project's tab");
  assert.equal(f.chat.conversationId, "code-y");
  const late = f.requests[0];
  assert.ok(late, "valid project request remains pending");
  f.pop("chat", chatA);
  late();
  await Promise.resolve();
  assert.equal(f.active, chatA.id);
  assert.equal(f.chat.conversationId, "chat-a", "late project load does not take over another workspace");
  assert.deepEqual(f.calls, [["conversation","code-y"],["project","project-y",false],["conversation","chat-a"]]);
  assert.equal(f.drafts.get(chatA.id),"current draft");
}
{
  const f = fixture({ tabs:[codeX, chatA], actual:codeX });
  f.state.openHomeMode("ChatBot");
  assert.equal(f.active, chatA.id, "switcher retains an eligible chat");
  assert.equal(f.chat.conversationId, "chat-a");
}
console.log("PASS Home history session ownership: stale snapshots/tabs, blank recovery, valid snapshots, project match, late project loads and home switch");
