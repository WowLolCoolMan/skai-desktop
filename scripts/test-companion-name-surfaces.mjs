import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const src = name => readFileSync(new URL("../apps/desktop/src/" + name, import.meta.url), "utf8");

test("visible Companion navigation uses a chosen name rather than a fixed label", () => {
  const rail = src("components/layout/GlobalRail.tsx");
  assert.match(rail, /const companionName = useCompanionDisplayName\(\)/);
  assert.doesNotMatch(rail, /item\.label === "Companion" \? "Skai Companion"/);
  assert.match(rail, /id: "companion-home"[\s\S]*?label: companionName/);
});

test("in-app question identity is display-only and separate from owned profile/Support/pets", () => {
  const page = src("features/companion/CompanionPage.tsx");
  const localCard = page.slice(page.indexOf('className="companion-incoming-card"'), page.indexOf('className="companion-layout"'));
  assert.match(localCard, /<bdi>\{companionName\}<\/bdi>/);
  assert.doesNotMatch(localCard, /new Notification|showNotification|openExternal|request\(/);
  assert.doesNotMatch(src("components/overlays/PetWindow.tsx"), /useCompanionDisplayName|readCompanionDisplayName/);
  assert.doesNotMatch(src("features/support/SkaiSupportPage.tsx"), /useCompanionDisplayName|readCompanionDisplayName/);
});

test("Quick Actions filters an entered full command by plain text, not display isolates", () => {
  const palette = src("components/overlays/CommandPalette.tsx");
  assert.match(palette, /id: "companion", \.\.\.companionQuickActionLabels\(companionName\)/);
  assert.match(palette, /command\.searchLabel \?\? command\.label/);
  assert.match(palette, /query\.normalize\("NFC"\)/);
});
