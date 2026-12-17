// Drive the actual renderer hook with deferred, out-of-order synthetic receipts.
// Deliberately no network, Host, runtime, real timers, or browser storage.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { test } = require("node:test");
const { stripTypeScriptTypes } = require("node:module");
const feature = path.resolve(process.env.SKAI_CURATED_TEST_ROOT ?? path.join(__dirname, ".."), "apps/desktop/src/features/catalog");
const prefix = { id:"starter", repository:"Starter fixture", source:"Ollama", kind:"llm", downloads:1, tags:[], installRoute:"ollama-pull", installable:true, sizeBytes:400000000 };
const real = { ...prefix, id:"full", repository:"Full catalog fixture" };
const ok = models => ({ ok:true, result:{models} });
const failure = { ok:false, error:{ message:"Catalog fixture unavailable" } };

function fixture(savedProvider) {
  const storage = new Map(), searches = [], timers = new Map();
  let timerId = 0;
  const state = [];
  const listeners = new Map();
  let cursor = 0, current = "Models", dirty = false;
  let runtimeProvider = "Ollama", runtimeEndpoint = "http://localhost:11434/v1", query = "";
  let layout = [], passive = [];
  const same = (previous, next) => previous && next &&
    previous.length === next.length && previous.every((value, index) => Object.is(value, next[index]));
  const effect = (pending, run, deps) => {
    const slot = state[cursor++] ??= {};
    if (same(slot.deps, deps)) return;
    pending.push(() => {
      slot.cleanup?.();
      slot.deps = deps;
      slot.cleanup = run();
    });
  };
  const react = {
    useState(init) {
      const i = cursor++;
      if (!(i in state)) state[i] = typeof init === "function" ? init() : init;
      return [state[i], value => {
        const next = typeof value === "function" ? value(state[i]) : value;
        if (!Object.is(state[i], next)) { state[i] = next; dirty = true; }
      }];
    },
    useRef(init) {
      const i = cursor++;
      if (!(i in state)) state[i] = { current: init };
      return state[i];
    },
    useMemo(calc, deps) {
      const slot = state[cursor++] ??= {};
      if (!same(slot.deps, deps)) { slot.deps = deps; slot.value = calc(); }
      return slot.value;
    },
    useLayoutEffect(run, deps) { effect(layout, run, deps); },
    useEffect(run, deps) { effect(passive, run, deps); }
  };
  function load(file) {
    const content = fs.readFileSync(path.join(feature, file), "utf8");
    const exports = {};
    const names = [];
    const code = stripTypeScriptTypes(content, { mode: "transform" })
      .replace(/^import (.+) from ("[^"]+");$/gm, (_, bindings, id) => "const " + bindings + " = require(" + id + ");")
      .replace(/^export function ([A-Za-z_$][A-Za-z0-9_$]*)/gm, (_, name) => { names.push(name); return "function " + name; })
      .replace(/^export const ([A-Za-z_$][A-Za-z0-9_$]*)/gm, (_, name) => { names.push(name); return "const " + name; })
      + "\nObject.assign(exports, {" + names.join(",") + "});";
    vm.runInNewContext(code, {
      require(id) {
        if (id === "react") return react;
        const modules = {
          "./marketplaceModelFilters": "marketplaceModelFilters.ts",
          "../../services/localRouteEvidence": "../../services/localRouteEvidence.ts",
          "../../services/localOnly": "../../services/localOnly.ts"
        };
        if (Object.hasOwn(modules, id)) return load(modules[id]);
        throw new Error("Unexpected import: " + id);
      },
      exports,
      Error,
      URL,
      window: {
        setTimeout(fn, delay) {
          assert.equal(delay, 30_000);
          timers.set(++timerId, fn);
          return timerId;
        },
        clearTimeout(id) { timers.delete(id); },
        addEventListener(name, listener) { listeners.set(name, listener); },
        removeEventListener(name, listener) { if (listeners.get(name) === listener) listeners.delete(name); }
      },
      localStorage: { getItem(name) { return storage.get(name) ?? null; }, setItem(name, value) { storage.set(name, value); } }
    }, { filename: file });
    return exports;
  }
  const { useMarketplaceModelSearch } = load("useMarketplaceModelSearch.ts");
  const request = async (method, params) => {
    switch (method) {
      case "marketplace.models.search":
        return new Promise((resolve, reject)=>searches.push({ params, resolve, reject }));
      case "models.runtime.status": return {ok:true,result:{available:true,provider:params.provider,status:"ready"}};
      case "system.capacity": return {ok:true,result:{}};
      default: throw new Error("Unexpected fixture method: "+method);
    }
  };
  const render = () => {
    for(let commit=0;commit<16;commit++){
      cursor=0; layout=[]; passive=[]; dirty=false;
      const result=useMarketplaceModelSearch({
        section:current, query, runtimeProvider, runtimeEndpoint, installedModels:[],
        setSection(next){current=next}, setQuery(next){query=next}, request,
        formatSize:()=>"fixture", normalizeSource:v=>v.toLowerCase(), normalizeModelSearchQuery:v=>v.trim(),
        marketplacePreference:(key,fallback)=>key === "models.provider" ? savedProvider ?? fallback : fallback
      });
      for(const run of layout)run();
      for(const run of passive)run();
      if(!dirty)return result;
    }
    throw Error("Fixture did not settle");
  };
  const flush=async()=>{render(); await new Promise(r=>setImmediate(r)); return render()};
  const enter=section=>{current=section;return flush()};
  const changeQuery=value=>{query=value;return flush()};
  const route=value=>{runtimeEndpoint=value;return flush()};
  const internal=()=>searches.filter(row=>row.params.curatedOnly);
  const full=()=>searches.filter(row=>!row.params.curatedOnly);
  return {render,flush,enter,changeQuery,route,internal,full,timers};
}

const preview = state => Array.from(state.curatedPreview ?? state.models.filter(item=>item.id==="starter").map(item=>item.repository));
const contents = state => Array.from(state.models, item=>item.id);
const available = async () => {
  const f=fixture();
  await f.flush();
  assert.equal(f.internal().length,1,"One optional shortlist request");
  assert.equal(f.full().length,1,"One authoritative search");
  return f;
};

test("temporary preview is independently labeled data, never the authoritative model set", async()=>{
  const f=await available();
  f.internal()[0].resolve(ok([prefix,prefix,{...prefix, repository:"",id:"bad"},{...prefix,source:"Hugging Face",repository:"not curated"}]));
  const s=await f.flush();
  assert.deepEqual(preview(s),[prefix.repository]);
  assert.deepEqual(contents(s),[],"Preview cannot surface actionable rows");
  assert.equal(s.modelLoading,true);
  f.full()[0].resolve(ok([real]));
  const final=await f.flush();
  assert.deepEqual(preview(final),[]);
  assert.deepEqual(contents(final),["full"]);
  assert.equal(final.modelLoading,false);
});

test("primary empty success before a late preview stays empty", async()=>{
  const f=await available();
  f.full()[0].resolve(ok([]));
  await f.flush();
  f.internal()[0].resolve(ok([prefix]));
  const s=await f.flush();
  assert.deepEqual(preview(s),[]); assert.deepEqual(contents(s),[]);
  assert.equal(s.modelLoading,false); assert.equal(s.modelError,null);
});

test("primary failure does not retain or adopt shortlist; primary timeout still terminates", async()=>{
  for(const timeout of [false,true]){
    const f=await available();
    f.internal()[0].resolve(ok([prefix]));
    await f.flush();
    if(timeout) [...f.timers.values()][0](); else f.full()[0].resolve(failure);
    const s=await f.flush();
    assert.deepEqual(preview(s),[]); assert.deepEqual(contents(s),[]);
    assert.equal(s.modelLoading,false);
    assert.match(s.modelError,timeout?/too long/i:/fixture unavailable/i);
    assert.equal(f.timers.size,0);
  }
});

test("closing and re-entering Models invalidates both results and restarts once", async()=>{
  const f=await available();
  await f.enter("Installed");
  assert.equal(f.timers.size,0,"Abandon old local wait when leaving");
  await f.enter("Models");
  assert.equal(f.full().length,2);
  f.internal()[0].resolve(ok([prefix]));
  f.full()[0].resolve(ok([{...real,id:"old"}]));
  const loading=await f.flush();
  assert.equal(loading.modelLoading,true);
  assert.deepEqual(preview(loading),[]); assert.deepEqual(contents(loading),[]);
  f.full()[1].resolve(ok([real]));
  const done=await f.flush();
  assert.deepEqual(contents(done),["full"]);
});

test("size/filter/query A→B→A cannot revive any old tentative preview", async()=>{
  for(const field of ["setSize","setTaskFilter","query"]){
    const f=await available();
    if(field==="query"){await f.changeQuery("draft");await f.changeQuery("");}
    else{
      f.render()[field](field==="setSize"?"Tiny":"Coding");
      const s=await f.flush();
      s[field](field==="setSize"?"Any size":"All tasks");
      await f.flush();
    }
    f.internal()[0].resolve(ok([prefix]));
    const s=await f.flush();
    assert.deepEqual(preview(s),[]); assert.equal(s.modelLoading,true);
    f.full()[0].resolve(ok([real]));
    assert.deepEqual(contents(await f.flush()),["full"],"Client-only filters or a query draft do not restart the submitted search");
  }
});

test("provider or runtime changes bind the next primary receipt to a different owner", async()=>{
  for(const field of ["provider","runtime"]){
    const f=await available();
    if(field==="provider"){f.render().setProvider("Hugging Face"); await f.flush();}
    else await f.route("http://localhost:23456/v1");
    assert.equal(f.full().length,2);
    f.internal()[0].resolve(ok([prefix]));f.full()[0].resolve(failure);
    const s=await f.flush();
    assert.deepEqual(preview(s),[]); assert.equal(s.modelError,null);
    assert.equal(s.modelLoading,true);
    f.full()[1].resolve(ok([real]));
    assert.deepEqual(contents(await f.flush()),["full"]);
  }
});

test("Cancel releases local wait and late primary/preview success cannot resurrect rows", async()=>{
  const f=await available();
  f.render().cancelModelSearch();
  const cancelled=await f.flush();
  assert.equal(f.timers.size,0);
  assert.equal(cancelled.modelLoading,false);
  f.internal()[0].resolve(ok([prefix]));f.full()[0].resolve(ok([real]));
  const later=await f.flush();
  assert.deepEqual(preview(later),[]); assert.deepEqual(contents(later),[]);
});

test("preview request rejection is independent; authoritative success remains usable", async()=>{
  const f=await available();
  f.internal()[0].reject(new Error("Preview fixture unavailable"));
  const loading=await f.flush();
  assert.equal(loading.modelLoading,true); assert.equal(loading.modelError,null);
  f.full()[0].resolve(ok([real]));
  const final=await f.flush();
  assert.deepEqual(contents(final),["full"]); assert.equal(final.modelError,null);
});


const clearCallsite=path.join(feature, "MarketplacePage.tsx");
for(const provider of ["All providers","Hugging Face","ModelScope"]){
  test("Clear model search keeps the normal catalog path for " + provider, async ()=>{
    const page=fs.readFileSync(clearCallsite, "utf8");
    const handler=page.match(/aria-label="Clear model search" title="Clear search" onClick=\{(\(\)\s*=>\s*\{[^}]*\})\}/)?.[1];
    assert.ok(handler,"Fixture runs the actual Clear search callback body");
    const f=fixture(provider);
    await f.flush();
    f.full()[0].resolve(ok([real]));
    const finished=await f.changeQuery("finished draft");
    const fullBefore=f.full().length;
    const cleared=[];
    vm.runInNewContext("(" + handler + ")()", {
      setQuery(value){cleared.push(value); void f.changeQuery(value);},
      searchModels:finished.searchModels, provider:finished.provider, uncensored:finished.uncensored
    });
    assert.deepEqual(cleared,[""]);
    const loading=await f.flush();
    assert.equal(loading.modelLoading,true);
    assert.equal(f.full().length,fullBefore+1,provider + " Clear requires a new authoritative search");
    assert.equal(f.full().at(-1).params.provider,provider);
    assert.equal(f.full().at(-1).params.query,"");
    f.full().at(-1).resolve(ok([real]));
    assert.deepEqual(contents(await f.flush()),["full"]);
  });
}

test("selected Ollama entry and reentry must use normal primary semantics", async()=>{
  const f=fixture("Ollama");
  await f.flush();
  assert.equal(f.full().length,1,"Initial selected-provider request must be primary");
  assert.equal(f.full().at(-1).params.provider,"Ollama");
  assert.equal(f.internal().length,0,"Selected provider should not run extra preview lookup");
  await f.enter("Installed");
  const state=await f.enter("Models");
  assert.equal(f.full().length,2,"Reopen also makes a normal authoritative provider request");
  assert.equal(state.modelLoading,true);
});

test("reviewed Ollama packages require explicit download confirmation and disclose unpinned tags", ()=>{
  const ui=fs.readFileSync(path.join(feature,"MarketplaceModelResults.tsx"),"utf8");
  const host=fs.readFileSync(path.join(__dirname,"../services/agent-host/Protocol/AgentHostLoop.ReviewedGemma.cs"),"utf8");
  for(const text of ['setReviewModel(model)', 'Confirm Ollama download', 'does not pin the tag or verify it still matches the reviewed digest', 'disabled={!reviewModel.installable || installing !== null || !installRouteAvailable(reviewModel)}', 'setReviewModel(null); void installModel(model)']) assert.ok(ui.includes(text));
  for(const sha of ["6114515d63c17436a7c0417d82820ac65ad643e2806c5a3c89cb62846436ed0b","ecc91950beaff35d7b3057dfe2b5e5d6a5e0f66bf69228b179b08bd3054619f7"]) assert.ok(host.includes(sha));
});
