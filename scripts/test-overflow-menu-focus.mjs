import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { stripTypeScriptTypes } from "node:module";
import vm from "node:vm";

const path = "apps/desktop/src/components/ui/OverflowMenu.tsx";
const source = process.argv.includes("--baseline")
  ? execFileSync("git", ["show", "HEAD:" + path], { encoding: "utf8" })
  : readFileSync(path, "utf8").replaceAll("\r\n", "\n");
// Execute the actual layout effect after a simulated React commit, before timers.
const start = source.indexOf("  useLayoutEffect(() => {\n    if (!open) return;");
assert.ok(start >= 0, "menu focus must run during the layout commit");
const end = source.indexOf("  useEffect(() => {", start);
assert.ok(end > start);
const effect = source.slice(start, end);
assert.match(effect, /\[open, submenu\]/, "submenu commits must refocus");
let focused = null;
const first = { focus() { focused = "enabled"; } };
const trigger = { focus() { focused = "trigger"; } };
let available = true;
const menu = { querySelector(selector) {
  assert.equal(selector, "[role^=menuitem]:not([disabled])");
  return available ? first : null;
} };
let commit;
const context = {
  open: false, submenu: null, menuRef: { current: menu }, triggerRef: { current: trigger },
  useLayoutEffect(fn) { commit = fn; },
};
vm.runInNewContext(stripTypeScriptTypes(effect), context);
commit();
assert.equal(focused, null, "closed menu must not steal focus");
context.open = true;
commit();
assert.equal(focused, "enabled", "opening focuses an enabled action synchronously");
focused = null;
context.submenu = [];
commit();
assert.equal(focused, "enabled", "submenu commit focuses its first enabled action");
available = false;
commit();
assert.equal(focused, "trigger", "empty menu returns focus to trigger");
assert.match(source, /event\.key === "Escape".*close\(\)/, "Escape closes with focus restoration");
assert.match(source, /restoreFocusOnCloseRef\.current = restoreFocus/, "close requests restoration");
assert.match(source, /restoreTriggerFocus\(\);/, "close commit restores trigger focus");
console.log("PASS overflow menu commit focus, submenu, fallback and Escape restoration");
