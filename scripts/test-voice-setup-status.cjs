// Programmatic JSX fixture: no browser, Agent Host, screen reader or real devices.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { createRequire, stripTypeScriptTypes } = require("node:module");
const { test } = require("node:test");
const desktop = path.resolve(__dirname, "../apps/desktop");
const { transformWithOxc } = createRequire(path.join(desktop, "package.json"))("vite");
const read = name => fs.readFileSync(path.join(desktop, "src/features/catalog", name), "utf8");
const tick = () => new Promise(resolve => setImmediate(resolve));

test("one persistent setup status reports steps and errors without replaying microphone outcomes", async () => {
  const source = read("VoiceSetupGuide.tsx").replace(/^import .*;\r?$/gm, "").replace("export function", "function");
  const { code } = await transformWithOxc(source, "VoiceSetupGuide.tsx", { lang: "tsx", jsx: { runtime: "classic" }, tsconfigRaw: false });
  const mic = stripTypeScriptTypes(read("voiceMicCheck.ts").replace(/export /g, ""));
  const slots = [], changes = [], models = [];
  let cursor, effects, dirty, nodes, cleanup, capture, calls = 0, stops = 0;
  let whisper = {state:"not-verified"}, kokoro = {state:"not-verified"};
  const model = { provider:"ollama", endpoint:"http://127.0.0.1:11434", model:"fixture" };
  function effect(fn, deps) {
    const i = cursor++, old = slots[i];
    if (!deps || !old || deps.some((v,j) => !Object.is(v,old[j]))) effects.push(fn);
    slots[i] = deps;
  }
  const env = {
    React:{ createElement(type, props, ...children) { const node = {type, props:props || {}, children}; nodes.push(node); return node; } },
    Card:"section", Button:"button", useLayoutEffect:effect, useEffect:effect,
    useState(initial) {
      const i = cursor++;
      if (!(i in slots)) slots[i] = typeof initial === "function" ? initial() : initial;
      return [slots[i], value => {
        const changed = typeof value === "function" ? value(slots[i]) : value;
        if (!Object.is(changed, slots[i])) { dirty = true; slots[i] = changed; }
      }];
    },
    useRef(initial) { const i = cursor++; return slots[i] ??= {current:initial}; },
    window:{addEventListener(){},removeEventListener(){}},
    sessionStorage:{setItem(){throw new Error("fixture");}}, voiceSetupLinkKey:"fixture",
    localStorage:{getItem(key) { return key === "skai.voice.primaryModel" ? "kokoro-82m-onnx" : JSON.stringify({ model:Object.values(model).join("\u001f") }); }},
    selectedVoiceSettings:() => ({source:"local"}), isLocalEndpoint:() => true,
    uncheckedInstall:{state:"not-verified"}, voiceInstallEvidence:x => x,
    request:async method => method === "voice.whisper.install.status" ? whisper : kokoro,
    navigator:{permissions:{query:async () => ({state:"prompt"})},mediaDevices:{
      getUserMedia() { calls++; return new Promise((resolve,reject) => {capture = {resolve,reject};}); },
    }},
  };
  const render = new Function(...Object.keys(env), mic + "\n" + code + "\nreturn VoiceSetupGuide;")(...Object.values(env));
  function paint() {
    for (let n = 0; n < 6; n++) {
      cursor = 0; effects = []; nodes = []; dirty = false;
      render({models,onNavigate(){}});
      const regions = nodes.filter(x => x.props.role === "status");
      assert.equal(regions.length, 1);
      const message = regions[0].children.join("");
      if (message !== changes.at(-1)) changes.push(message);
      for (const fn of effects) { const done = fn(); if (typeof done === "function") cleanup = done; }
      if (!dirty) return changes.at(-1);
    }
    assert.fail("Setup did not settle");
  }
  const click = label => nodes.find(x => x.type === "button" && x.children[0] === label).props.onClick();
  async function recheck(expected) {
    click("Check prerequisites"); assert.match(paint(), /Checking the local speech runtime/);
    await tick(); assert.match(paint(), expected);
  }
  paint(); await tick(); assert.match(paint(), /could not verify local speech installer status/);
  whisper = kokoro = {state:"missing",detail:"Missing"};
  await recheck(/Step 2 of 5/);
  click("Browse local models"); assert.match(paint(), /Couldn\u2019t open the exact package/);
  models.push(model); assert.match(paint(), /Step 3 of 5/);
  whisper = {state:"installed"}; await recheck(/Step 4 of 5/);
  kokoro = {state:"installed"}; await recheck(/Step 5 of 5/);
  click("Check access now"); paint(); click("Check microphone access");
  assert.equal(calls,1);
  capture.reject(Object.assign(new Error("fixture"),{name:"NotAllowedError"}));
  await tick(); assert.match(paint(), /Microphone permission not granted/);
  click("Check access now"); paint();
  const beforeSuccess = changes.length;
  const track = {readyState:"live",stop(){stops++;}};
  const stream = {getAudioTracks:()=>[track],getTracks:()=>[track]};
  capture.resolve(stream); await tick(); paint();
  assert.deepEqual(changes.slice(beforeSuccess),["Microphone: capture started and stopped."]);
  whisper = {state:"not-verified"}; await recheck(/could not verify local speech installer status/);
  assert.equal(changes.filter(t=>t.includes("capture started and stopped")).length,1);
  // A recheck and an explicit error can settle in the same render.
  click("Check microphone access"); paint(); click("Check prerequisites"); paint();
  capture.reject(Object.assign(new Error("fixture"),{name:"NotAllowedError"})); await tick();
  assert.match(paint(), /could not verify local speech installer status.*Microphone permission not granted/);
  assert.equal(changes.filter(t=>t.includes("Couldn\u2019t open the exact package")).length,1);
  click("Check microphone access"); paint(); cleanup(); capture.resolve(stream); await tick();
  assert.equal(dirty,false,"Late completion after leaving must not update state");
  assert.equal(stops,2);
});
