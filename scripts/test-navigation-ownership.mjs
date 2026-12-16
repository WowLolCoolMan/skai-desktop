import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { isRoute, routeFromLocation, personaWorkshopLocation, rememberWorkspaceRoute }
  from "../apps/desktop/src/app/navigation.ts";
import { composerCommands, findComposerCommands } from "../apps/desktop/src/features/chat/composerCommands.ts";

const source = name => readFileSync(new URL("../apps/desktop/src/" + name, import.meta.url), "utf8");
const allRoutes = [...source("app/types.ts").match(/export type Route\s*=([\s\S]*?);/)[1].matchAll(/"([a-z-]+)"/g)].map(m => m[1]);
const rail = source("components/layout/GlobalRail.tsx");
const ownerBlock = rail.match(/export const trayOwner\s*=\s*\{([\s\S]*?)\}\s*as const/)[1];
const ownerPairs = [...ownerBlock.matchAll(/(?:"([a-z-]+)"|([a-z-]+)):\s*"([^"]+)"/g)].map(m => [m[1] ?? m[2], m[3]]);
const primaryRoutes = [...rail.match(/const destinations:[^=]*=\s*\[([\s\S]*?)\];/)[1].matchAll(/route:\s*"([a-z-]+)"/g)].map(m => m[1]);
const shell = source("App.tsx");
const view = source("app/AppRouteView.tsx");
const aliases = new Map([["workbench", "chat"], ["plugins", "marketplace"], ["personas", "persona-workshop"], ["persona-groups", "persona-workshop"]]);
const shellOwners = new Set(["Home", "Search", "Projects", "Companion", "Create", "Marketplace", "Profiler", "More"]);

// Renderer modules are not imported here. The two real, dependency-free
// navigation / composer modules run against invented locations and storage.
function locationFixture(protocol, path, stored) {
  const previous = { window: globalThis.window, localStorage: globalThis.localStorage };
  const data = new Map(stored ? [["skai.navigation.route", stored]] : []);
  globalThis.window = { location: { protocol, pathname: protocol === "file:" ? "/fixture/index.html" : path, hash: protocol === "file:" ? "#" + path : "" } };
  globalThis.localStorage = { getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key,value) };
  return () => Object.assign(globalThis, previous);
}

function assertOwnership(routes, owners, primaries) {
  assert.equal(new Set(routes).size, routes.length, "duplicate stable Route ID");
  assert.equal(new Set(owners.map(([id]) => id)).size, owners.length, "duplicate shell owner");
  assert.deepEqual(owners.map(([id]) => id).sort(), [...routes].sort(), "each Route needs exactly one existing shell owner");
  for (const [,owner] of owners) assert.ok(shellOwners.has(owner), "do not extend the shell via another independent tray");
  assert.equal(new Set(primaries).size, primaries.length);
  assert.deepEqual(primaries, ["chat", "search", "projects", "persona-workshop", "images", "marketplace"],
    "new capabilities belong under a current owner, not a new first-level product area by default");
}

test("new routes need one owner and cannot create a second Tray/root", () => {
  assertOwnership(allRoutes,ownerPairs,primaryRoutes);
  assert.throws(() => assertOwnership([...allRoutes,"fixture-route"],ownerPairs,primaryRoutes));
  assert.throws(() => assertOwnership(allRoutes,[...ownerPairs,["chat","More"]],primaryRoutes));
  assert.throws(() => assertOwnership(allRoutes,ownerPairs,[...primaryRoutes,"coding"]));
  const owner = new Map(ownerPairs);
  for (const [alias, canonical] of aliases) assert.equal(owner.get(alias),owner.get(canonical));
  for (const component of ["Sidebar","GlobalRail","SkaiProfiler","WorkspaceTabs"]) {
    assert.equal([...shell.matchAll(new RegExp("<" + component + "\\b","g"))].length,1,component + " shell owner");
  }
});

test("stable deep links resolve existing aliases on browser paths and packaged hash paths", () => {
  const canonicalRoutes = allRoutes.filter(route => !aliases.has(route));
  for (const route of canonicalRoutes) assert.ok(isRoute(route), route);
  for (const protocol of ["https:", "file:"]) {
    for (const route of allRoutes) {
      const restore = locationFixture(protocol,"/"+route);
      try { assert.equal(routeFromLocation(), aliases.get(route) ?? route, protocol + route); }
      finally { restore(); }
    }
  }
});

test("canonical and historical persona thread forms preserve identity; Settings never overwrites startup route", () => {
  for (const protocol of ["https:", "file:"]) {
    const restore = locationFixture(protocol,"/persona-workshop/chat/-/thread%207","images");
    try {
      assert.deepEqual(personaWorkshopLocation(),{page:"chat",personaId:null,conversationId:"thread 7"});
      rememberWorkspaceRoute("settings");
      assert.equal(localStorage.getItem("skai.navigation.route"),"images");
    } finally { restore(); }
    const restoreLegacy = locationFixture(protocol,"/persona-workshop/chat/thread%207");
    try { assert.deepEqual(personaWorkshopLocation(),{page:"chat",personaId:null,conversationId:"thread 7"}); }
    finally { restoreLegacy(); }
  }
});

test("registered routes own render branches; aliases and legacy terminal fallback are named exceptions, not feature forwarding", () => {
  const explicit = new Set([...view.matchAll(/\broute === "([a-z-]+)"/g)].map(m => m[1]));
  for (const route of allRoutes.filter(x => !aliases.has(x) && x !== "terminal")) assert.ok(explicit.has(route), route);
  assert.match(view,/return <TerminalPage\b/,"current terminal branch is implicit; make it explicit before adding catch-all routing");
  assert.match(view,/if \(route === "coding" \|\| route === "projects"\)/,"Coding/Projects must share one primary editor workspace");
});

test("composer classifies every entry as navigation, local capability or editable draft, never multiple", () => {
  const ids = new Set();
  for (const item of composerCommands) {
    assert.equal(ids.has(item.id),false,item.id);
    ids.add(item.id);
    assert.equal(item.shortcut,"/" + item.id);
    assert.equal(["route","action","prompt"].filter(key => typeof item[key] === "string").length,1,item.id);
    if (item.route) assert.ok(allRoutes.includes(item.route),item.id);
    if (item.action) assert.ok(["plan","verify","catchup"].includes(item.action),"declare a capability's scope before adding it");
  }
  const off = { plan:false,verify:false,catchup:false };
  const on = { plan:true,verify:true,catchup:true };
  const saved = [{ id:"x",name:"Fixture draft",alias:"plan",prompt:"Draft only" }];
  const offRows = findComposerCommands("",saved,off);
  assert.ok(!offRows.some(x => x.action),"disabled capabilities must not forward somewhere else");
  assert.deepEqual(offRows.filter(x => x.id==="saved-plan").map(x=>x.prompt),["Draft only"]);
  for (const key of Object.keys(on)) assert.equal(findComposerCommands(key,saved,on)[0].action,key);
  assert.equal(composerCommands.find(x=>x.id==="voice").route,"voice-workbench","setup is navigation, not a call");
  assert.equal(composerCommands.find(x=>x.id==="coding").route,"coding","same shared editor owner");
});

test("global palette navigation uses existing canonical owners rather than parallel destinations", () => {
  const palette = source("components/overlays/CommandPalette.tsx");
  const rows = palette.match(/const commands:\s*Command\[\]\s*=\s*\[([\s\S]*?)\];/)[1];
  const entries = [...rows.matchAll(/id:\s*"([a-z-]+)"[^\n]*?route:\s*"([a-z-]+)"/g)];
  const canonical = entries.map(([,id,route]) => [id,route]);
  assert.ok(canonical.length >= 6,"static navigation registry must remain independently testable");
  assert.equal(new Set(canonical.map(([id])=>id)).size,canonical.length);
  for (const [id, route] of canonical) {
    assert.ok(allRoutes.includes(route) && !aliases.has(route),id);
    const slash = composerCommands.find(row=>row.id===id);
    if (slash?.route) assert.equal(slash.route,route,id + " must agree with composer");
  }
});
