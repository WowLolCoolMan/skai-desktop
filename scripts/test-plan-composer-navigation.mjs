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

const commandItems = [standalone, {id:"fixture-middle"}, project, {id:"fixture-last"}];
const navigate = (key, initial, extra = {}, items = commandItems) => {
  let next = initial;
  let preventCount = 0;
  const nextEvent = { ...event(key), preventDefault: () => preventCount++, ...extra };
  const action = vm.runInNewContext(handler, {
    commandMatches: items, activeCommandIndex: Math.max(0, Math.min(initial, items.length - 1)),
    selectComposerCommand: () => assert.fail("unexpected command invocation"), dismissCommands: () => {},
    setCommandIndex: update => { next = typeof update === "function" ? update(next) : update; }
  });
  return [action(nextEvent), next, preventCount];
};
assert.deepEqual(navigate("ArrowDown", 3), [true, 0, 1], "slash Down wraps tail to head");
assert.deepEqual(navigate("ArrowUp", 0), [true, 3, 1], "slash Up wraps head to tail");
assert.deepEqual(navigate("ArrowDown", 2), [true, 3, 1]);
assert.deepEqual(navigate("ArrowUp", 2), [true, 1, 1]);
assert.deepEqual(navigate("Home", 2), [true, 0, 1]);
assert.deepEqual(navigate("End", 1), [true, 3, 1]);
assert.deepEqual(navigate("ArrowDown", 6), [true, 0, 1], "use visible last item when the list has shrunk");
assert.deepEqual(navigate("ArrowDown", 1, {shiftKey:true}), [false, 1, 0], "preserve native Shift+Arrow");
assert.deepEqual(navigate("ArrowUp", 0, {}, []), [false, 0, 0], "no option when the list is empty");
assert.deepEqual(navigate("ArrowUp", 0, {}, [standalone]), [true, 0, 1], "single option wraps to itself");
const contextStart = composer.indexOf("const handleKeyDown = ");
const contextEnd = composer.indexOf("    if (commandQuery !== null && handleCommandKeys(event)) return;", contextStart);
assert.ok(contextStart >= 0 && contextEnd > contextStart);
const contextHandler = stripTypeScriptTypes(composer.slice(contextStart, contextEnd) + "\n}; handleKeyDown");
for (const [key, start, expected] of [["ArrowDown", 2, 0], ["ArrowUp", 0, 2]]) {
  let next = start;
  const action = vm.runInNewContext(contextHandler, {
    contextQuery:"", contextMatches:["a","b","c"],
    setCommandIndex: update => { next = update(next); }, selectContextCommand: () => assert.fail("unexpected selection")
  });
  action(event(key));
  assert.equal(next, expected, "@ context wraps in both directions");
}
const optionId = /^ +const activeCommandId = (.+);$/m.exec(composer)?.[1];
const contextId = /^ +const activeContextId = (.+);$/m.exec(composer)?.[1];
const textareaOwns = /aria-activedescendant=\{([^{}]+)\}/.exec(composer)?.[1];
const menu = readFileSync(new URL("../../components/ui/ComposerCommandMenu.tsx", root), "utf8");
const searchOwns = /aria-activedescendant=\{(.*)\} \/>\}/.exec(menu)?.[1];
assert.ok(optionId && contextId && textareaOwns && searchOwns, "both input owners derive IDs from current options");
assert.ok(menu.includes('id={`composer-command-${command.id}`}') && menu.includes('aria-selected={index === activeIndex}'));
function ids({browseCommands = false, typed = "/", contextQuery = null, commands = commandItems, contexts = [], index = 0}) {
  const activeCommandId = vm.runInNewContext(optionId, {commandMatches:commands, activeCommandIndex:index});
  const activeContextId = vm.runInNewContext(contextId, {contextMatches:contexts, commandIndex:index, activeContextIndex:index});
  const commandQuery = typed === null ? null : "";
  return [
    vm.runInNewContext(textareaOwns, {browseCommands, commandQuery, contextQuery, activeCommandId, activeContextId}),
    browseCommands ? vm.runInNewContext(searchOwns, {commands, activeIndex:index}) : undefined
  ];
}
assert.deepEqual(ids({index:3}), ["composer-command-fixture-last",undefined]);
assert.deepEqual(ids({browseCommands:true,index:3}), [undefined,"composer-command-fixture-last"]);
assert.deepEqual(ids({browseCommands:true,commands:[]}), [undefined,undefined]);
assert.deepEqual(ids({typed:null,contextQuery:"",contexts:[{id:"fixture-context"}]}), ["composer-command-fixture-context",undefined]);
assert.deepEqual(ids({typed:null}), [undefined,undefined]);
assert.deepEqual(ids({commands:[]}), [undefined,undefined]);
console.log("PASS slash and @ wrap, shortcut modifiers, no empty or hidden focused option ID");
