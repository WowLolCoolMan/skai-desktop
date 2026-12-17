import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const page = readFileSync(new URL("../apps/desktop/src/features/support/SkaiSupportPage.tsx", import.meta.url), "utf8");
const component = page.match(/function SupportCitations\([\s\S]*?\r?\n}\r?\n/)?.[0];
assert.ok(component, "The reviewed reference surface must remain independently testable.");

test("reviewed references preserve allowlisted titles and publishers as plain text", () => {
  assert.match(component, /supportDirectSources\.filter\(\s*source => ids\.includes\(source\.id\)\)/);
  assert.match(component, /<summary>Reviewed sources/);
  assert.match(component, /<li[^>]*>[\s\S]*?source\.title[\s\S]*?source\.publisher/);
  assert.doesNotMatch(component, /source\.url/);
});

test("only the disclosure can receive focus; a citation cannot launch an external action", () => {
  assert.doesNotMatch(component, /<\s*(?:a|area|button|form|input|object|iframe)\b/i);
  assert.doesNotMatch(component, /(?:href|target|tabIndex|role|contentEditable|draggable|on[A-Z]\w*)\s*=/);
  assert.doesNotMatch(component, /(?:window\.|document\.|skaiAgent|openExternal|navigator\.clipboard|\bfetch\s*\()/);
});
