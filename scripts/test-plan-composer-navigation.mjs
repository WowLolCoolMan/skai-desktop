import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { stripTypeScriptTypes } from "node:module";
import vm from "node:vm";
const root = new URL("../apps/desktop/src/features/chat/", import.meta.url);
const { findComposerCommands, typedCommandQuery } = await import(new URL("composerCommands.ts", root));
const query = typedCommandQuery("/plan");
assert.equal(query, "plan");
const availability = { plan: true, verify: false, catchup: false };
const standalone = findComposerCommands(query, [], { ...availability, projectBound: false })[0];
const project = findComposerCommands(query, [], { ...availability, projectBound: true })[0];
assert.equal(standalone?.label, "Choose a project to plan");
assert.equal(project?.label, "Open task planner");
assert.equal(standalone.action, "plan");
assert.equal(project.action, "plan");
assert.ok(!findComposerCommands(query, [], { ...availability, plan: false }).some(c => c.action === "plan"));
const composer = readFileSync(new URL("ChatComposer.tsx", root), "utf8");
const page = readFileSync(new URL("ChatPage.tsx", root), "utf8");
assert.match(page, /onOpenTaskPlanner=\{\(\) => workspaceMode === "project" \? openPlanner\(\) : onNavigate\("projects"\)\}/);
assert.match(composer, /if \(command.action === "plan"\) onOpenTaskPlanner\?\.\(\)/);
const a = composer.indexOf("const handleCommandKeys = ");
const b = composer.indexOf("  useEffect(", a);
const handler = stripTypeScriptTypes(composer.slice(a, b) + "\n;handleCommandKeys");
let selected = [], dismissed = 0, prevented = 0;
const handle = vm.runInNewContext(handler, {
  commandMatches: [standalone], activeCommandIndex: 0,
  selectComposerCommand: c => selected.push(c.id), dismissCommands: () => dismissed++,
  setCommandIndex: () => {}
});
const event = key => ({ key, nativeEvent: { isComposing: false }, preventDefault: () => prevented++, stopPropagation: () => {} });
assert.equal(handle(event("Enter")), true);
assert.deepEqual(selected, ["plan"]);
assert.equal(handle(event("Escape")), true);
assert.equal(dismissed, 1);
assert.equal(prevented, 2);
assert.equal(handle({ ...event("Enter"), nativeEvent: { isComposing: true } }), false);
console.log("PASS standalone/project Plan labels, keyboard selection/Escape/IME and route contract");

const selectStart = composer.indexOf("const selectComposerCommand = ");
const selectEnd = composer.indexOf("  const handleCommandKeys =", selectStart);
assert.ok(selectStart >= 0 && selectEnd > selectStart);
for (const projectId of [null, "project-fixture"]) {
  const calls = [];
  const select = vm.runInNewContext(
    stripTypeScriptTypes(composer.slice(selectStart, selectEnd) + "\n;selectComposerCommand"),
    { browseCommands: false, projectId, dismissCommands: () => calls.push("dismiss"),
      onDraftChange: value => calls.push(["draft", value]),
      onOpenTaskPlanner: () => calls.push("open-plan"),
      onNavigate: () => calls.push("unexpected-route") }
  );
  select(projectId ? project : standalone);
  assert.equal(calls.at(-1), "open-plan");
  assert.ok(!calls.includes("unexpected-route"));
}
console.log("PASS Plan selection opens the supplied action in both contexts");
