import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
const text = readFileSync(new URL("../apps/desktop/src/App.tsx", import.meta.url), "utf8");
const start = text.indexOf("  const codingProjectId =");
const end = text.indexOf("  const applyLayoutPreset", start);
assert.ok(start >= 0 && end > start);
const code = text.slice(start, end) + ";({ workspaceTabItems, workspaceTabsVisible, hasCodingTools, contextualTabLabel })";
const tabs = [{ id: "chat", route: "chat", projectId: null }, { id: "draft", route: "coding", projectId: null }, { id: "a", route: "coding", projectId: "a" }, { id: "b", route: "coding", projectId: "b" }];
function state(route, selectedProject, active = "chat", workspaceTabs = tabs) {
  return vm.runInNewContext(code, { mainContentRoute: route, workspace: { routeState: { selectedProject }, workspaceTabs, activeWorkspaceTabId: active } });
}
const ids = (value) => Array.from(value.workspaceTabItems, (tab) => tab.id);
assert.deepEqual(ids(state("coding", null)), ["draft"]);
assert.deepEqual(ids(state("coding", { id: "a" }, "b")), ["a"]);
assert.equal(state("chat", { id: "a" }).workspaceTabsVisible, false);
assert.equal(state("coding", null, "chat", [tabs[0]]).workspaceTabsVisible, false);
assert.equal(state("coding", { id: "a" }, "a").hasCodingTools, true);
assert.equal(state("coding", null).contextualTabLabel, "New coding thread");
assert.equal(state("coding", { id: "a" }).contextualTabLabel, "New side chat");
console.log("7 Chat/Coding tab boundary assertions passed.");
