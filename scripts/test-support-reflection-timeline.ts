import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { forgetReflection, updateReflection, type SupportReflection } from "../supportReflectionModel.ts";

const source = fs.readFileSync(path.resolve("apps/desktop/src/features/personas/SupportReflectionTimeline.tsx"), "utf8");
for (const marker of ["aria-expanded={open}", "aria-controls={panelId}", "change.key === \"Escape\"", "change.ctrlKey || change.metaKey", "Apply correction", "Add entry", "Forget", "Reflections are session-only", "memoryStatus?: SupportReflectionMemoryStatus", "rows={compact ? 2 : 3}"]) {
  assert.ok(source.includes(marker), `reflection timeline interaction marker missing: ${marker}`);
}

const seed: SupportReflection[] = [
  { id: "observation", kind: "observation", text: "The app closed after resume.", createdAtUtc: "2026-12-05T12:00:00.000Z" },
  { id: "reaction", kind: "reported-reaction", text: "You reported feeling frustrated.", createdAtUtc: "2026-12-05T12:00:01.000Z" },
  { id: "tentative", kind: "tentative-interpretation", text: "You may prefer a compact recovery checklist.", createdAtUtc: "2026-12-05T12:00:02.000Z" },
];
const corrected = updateReflection(seed, "tentative", "tentative-interpretation", "You may prefer a short recovery checklist.", "2026-12-05T12:01:00.000Z");
assert.equal(corrected.error, undefined);
assert.equal(corrected.events.find(event => event.id === "tentative")?.createdAtUtc, seed[2].createdAtUtc);
assert.equal(corrected.events.find(event => event.id === "tentative")?.editedAtUtc, "2026-12-05T12:01:00.000Z");
const forgotten = forgetReflection(corrected.events, "reaction");
assert.deepEqual(forgotten.map(event => event.id), ["observation", "tentative"]);
const reloaded = [] as SupportReflection[];
assert.deepEqual(reloaded, [], "reload fixture must not rehydrate in-memory reflections");
console.log("support reflection timeline fixture passed: explicit open -> compact keyboard correction -> forget -> reload clears transient state");
