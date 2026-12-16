const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const { stripTypeScriptTypes } = require("node:module");
const test = require("node:test");
function fixture(available = true) {
  const read = p => fs.readFileSync(require.resolve("../apps/desktop/" + p), "utf8");
  const handlers = {};
  const native = { webContents: {}, setTitleBarOverlay(pair) { this.pair = pair; } };
  const ipc = { module: {}, process: { platform: "win32" } };
  vm.runInNewContext(read("electron/window-ipc.cjs"), ipc);
  ipc.module.exports.registerWindowIpc({ ipcMain: { on() {}, handle(n,f) { handlers[n]=f; } }, getMainWindow: () => native });
  const light = ["#f5f7fb","#18213a"], dark = ["#0c1324","#e7edf7"];
  let palette = light, schedule, frame, cleanup;
  const pending = [];
  const style = () => ({ setProperty(k,v) { this[k]=v; }, removeProperty(k) { delete this[k]; } });
  const bar={style:style()}, menu={style:style()};
  const root={style:style(),dataset:{},querySelector:()=>bar,querySelectorAll:()=>[menu]};
  const bridge={platform:"win32"};
  if (available) bridge.setTitleBarTheme=(...args)=>new Promise(resolve => pending.push(ok => resolve(ok && handlers["window:set-titlebar-theme"]({sender:native.webContents},...args))));
  const ctx={
    document:{documentElement:root}, window:{skaiAgent:{window:bridge}},
    useEffect(fn,deps) { if (!deps.length) { const result=fn(); if(result) cleanup=result; } },
    MutationObserver: class { constructor(fn) { schedule=fn; } observe() {} disconnect() {} },
    requestAnimationFrame(fn) { frame=fn; },
    getComputedStyle:()=>({getPropertyValue:k=>{
      if (!k.includes("-bootstrap-")) return palette[k.endsWith("canvas")?0:1];
      const token = read("src/design-system/tokens.css").match(new RegExp(k + ":\\s*(#[0-9a-f]{6})"));
      assert.ok(token, "missing startup palette token");
      return token[1];
    }})
  };
  vm.runInNewContext(stripTypeScriptTypes(read("src/theme/useThemeEngine.ts").replace(/^import .*$/gm,"").replace(/^export /gm,"")),ctx);
  ctx.useThemeEngine(()=>{},"light");
  return {light,dark,pending,native,root,cleanup:()=>cleanup?.(),change(p){palette=p;schedule();frame();}, async ack(ok){assert.ok(pending.length);pending.shift()(ok);await Promise.resolve();await Promise.resolve();}};
}
test("serialized updates reconcile native success and latest refusal",async()=>{
  const f=fixture();
  await f.ack(true);
  f.change(f.dark);
  f.change(f.light);
  assert.equal(f.pending.length,1);
  await f.ack(true);
  assert.equal(f.root.style["--skai-native-titlebar-background"],f.dark[0]);
  await f.ack(false);
  assert.equal(f.native.pair.color,f.dark[0]);
  assert.equal(f.root.style["--skai-native-titlebar-background"],f.dark[0]);
  assert.equal(f.root.dataset.nativeTitlebarSyncing,"true");
  f.cleanup();
  assert.equal(f.root.dataset.nativeTitlebarSyncing,undefined);
});
test("missing bridge and cleanup during IPC",async()=>{
  assert.equal(fixture(false).pending.length,0);
  const f=fixture();
  f.cleanup();
  await f.ack(true);
  assert.equal(f.root.dataset.nativeTitlebarSyncing,undefined);
});

test("startup pins the BrowserWindow default until acknowledgment", async () => {
  const f = fixture();
  const main = fs.readFileSync(require.resolve("../apps/desktop/electron/main.cjs"), "utf8");
  const nativeDefault = main.match(/titleBarOverlay: \{ color: "(#[0-9a-f]{6})", symbolColor: "(#[0-9a-f]{6})"/);
  assert.ok(nativeDefault, "native BrowserWindow startup palette missing");
  assert.equal(f.root.style["--skai-native-titlebar-background"], nativeDefault[1]);
  assert.equal(f.root.style["--skai-native-titlebar-foreground"], nativeDefault[2]);
  assert.equal(f.root.style["--skai-native-titlebar-foreground"], "#aab0bf");
  assert.equal(f.pending.length, 1);
  await f.ack(true);
  assert.equal(f.native.pair.color, f.light[0]);
  assert.equal(f.root.dataset.nativeTitlebarSyncing, undefined);
  f.cleanup();
});

test("acknowledged native overlay keeps the toolbar paired after sync", async () => {
  const f = fixture();
  assert.equal(f.root.dataset.nativeTitlebarOverlay, "true");
  const main = fs.readFileSync(require.resolve("../apps/desktop/electron/main.cjs"), "utf8");
  const nativeDefault = main.match(/titleBarOverlay: \{ color: "(#[0-9a-f]{6})", symbolColor: "(#[0-9a-f]{6})"/);
  assert.ok(nativeDefault, "native BrowserWindow startup palette missing");
  assert.equal(f.root.style["--skai-native-titlebar-background"], nativeDefault[1]);
  assert.equal(f.root.style["--skai-native-titlebar-foreground"], nativeDefault[2]);
  await f.ack(true);
  assert.equal(f.root.dataset.nativeTitlebarOverlay, "true");
  assert.equal(f.root.dataset.nativeTitlebarSyncing, undefined);
  const css = fs.readFileSync(require.resolve("../apps/desktop/src/theme/surfaces.css"), "utf8");
  const toolbar = css.match(/html\[data-native-titlebar-overlay="true"\] \.app-toolbar\s*\{([^}]+)\}/)?.[1];
  assert.ok(toolbar, "persistent native-toolbar rule");
  assert.match(toolbar, /background-color:\s*var\(--skai-native-titlebar-background\)\s*!important;/);
  assert.match(toolbar, /background-image:\s*none\s*!important;/);
  assert.match(toolbar, /transition:\s*none\s*!important;/);
  const mainCss = fs.readFileSync(require.resolve("../apps/desktop/src/styles.css"), "utf8");
  assert.doesNotMatch(mainCss, /data-native-titlebar-syncing[^\n]+\.app-toolbar/, "no transient toolbar cascade");
  assert.match(css, /\.app-menu-trigger:is\(:hover, :focus-visible, \[aria-expanded="true"\]\)\s*\{[^}]*background-color:\s*color-mix\(in srgb, var\(--skai-native-titlebar-background\) 90%, var\(--skai-native-titlebar-foreground\)\)/);
  assert.match(css, /\.app-menu-trigger:focus-visible\s*\{[^}]*outline-color:\s*var\(--skai-native-titlebar-foreground\)/);
  f.cleanup();
  assert.equal(f.root.dataset.nativeTitlebarOverlay, undefined);
});

test("rapid theme transitions leave the latest acknowledged pair active", async () => {
  const f = fixture();
  await f.ack(true);
  f.change(f.dark);
  f.change(f.light);
  f.change(f.dark);
  assert.equal(f.pending.length, 1);
  await f.ack(true);
  assert.equal(f.native.pair.color, f.dark[0]);
  assert.equal(f.root.style["--skai-native-titlebar-background"], f.dark[0]);
  assert.equal(f.root.dataset.nativeTitlebarOverlay, "true");
  assert.equal(f.root.dataset.nativeTitlebarSyncing, undefined);
  f.cleanup();
});

test("logged Windows palette pairs remain legible across acknowledgment", async () => {
  const css = fs.readFileSync(require.resolve("../apps/desktop/src/theme/surfaces.css"), "utf8");
  assert.match(css, /html\[data-native-titlebar-overlay="true"\] \.app-toolbar \.app-menu-trigger\s*\{\s*color:\s*var\(--skai-native-titlebar-foreground\)\s*!important;\s*transition:\s*none\s*!important;/);
  const luminance = hex => {
    const rgb = hex.slice(1).match(/../g).map(v => parseInt(v,16)/255).map(v => v <= .04045 ? v/12.92 : ((v+.055)/1.055)**2.4);
    return .2126*rgb[0]+.7152*rgb[1]+.0722*rgb[2];
  };
  const contrast = (a,b) => { const x=luminance(a), y=luminance(b); return (Math.max(x,y)+.05)/(Math.min(x,y)+.05); };
  const f = fixture();
  await f.ack(true);
  for (const pair of [f.dark, f.light, f.dark]) {
    f.change(pair);
    const bg = f.root.style["--skai-native-titlebar-background"];
    const fg = f.root.style["--skai-native-titlebar-foreground"];
    assert.ok(contrast(bg,fg) >= 4.5);
    await f.ack(true);
    assert.equal(f.root.style["--skai-native-titlebar-background"], pair[0]);
    assert.equal(f.root.style["--skai-native-titlebar-foreground"], pair[1]);
    assert.ok(contrast(pair[0],pair[1]) >= 4.5);
  }
  // These are the opposite-palette combinations recorded by Windows CI.
  assert.ok(contrast("#f5f7fb","#9198a1") < 4.5);
  assert.ok(contrast("#0d1117","#555f79") < 4.5);
  f.cleanup();
});
