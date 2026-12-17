"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const crypto = require("node:crypto");
const { spawnSync } = require("node:child_process");
const script = path.join(__dirname, "finalize-windows-provenance.cjs");
const historicalAirLlmCommit = "cae18c0bbed0b618412034721ecebd4ad7a945b9";
const sha = value => crypto.createHash("sha256").update(value).digest("hex");
function fixture(commit = "a".repeat(40), version = "0.1.6", historical = false) {
  const root = fs.mkdtempSync(path.join(process.env.SKAI_TEST_SCRATCH || os.tmpdir(), "win-x64-"));
  const put = (name, data) => { const f = path.join(root, name); fs.mkdirSync(path.dirname(f), {recursive:true}); fs.writeFileSync(f, data); };
  const read = name => fs.readFileSync(path.join(root, name));
  const json = (name, value) => put(name, JSON.stringify(value, null, 2) + "\n");
  const workers = {
    diffusersWorker: "resources/agent-host/diffusers/skai_diffusers.py",
    petBackgroundWorker: "resources/agent-host/diffusers/skai_pet_background.py",
  };
  if (historical) workers.airLlmWorker = "resources/agent-host/airllm/skai_airllm.py";
  put("Skai Desktop.exe", "original exe");
  put("resources/agent-host/SkaiDesktop.AgentHost.exe", "original host");
  for (const [key, name] of Object.entries(workers)) put(name, "dummy " + key);
  put("resources/app/dist/index.html", "dummy renderer");
  put("renderer-manifest.tsv", sha("dummy renderer") + "  index.html\n");
  const files = {executable:sha("original exe"),agentHost:sha("original host")};
  for (const [key, name] of Object.entries(workers)) files[key] = sha(read(name));
  const manifest = {product:"Skai Desktop",version,platform:"win32",architecture:"x64",
    source:{commit,dirty:false},executable:"Skai Desktop.exe",files};
  json("artifact-manifest.json", manifest);
  const receipt = {sourceCommit:commit,dirty:false,packagePath:"win-x64",
    artifactManifestSha256:sha(read("artifact-manifest.json")),rendererManifestSha256:sha(read("renderer-manifest.tsv"))};
  json("provenance.json", receipt);
  const run = (...args) => spawnSync(process.execPath, [script, root, "--expected-commit", commit, ...args], {encoding:"utf8"});
  return {root,put,read,json,manifest,receipt,run};
}
function signed(f) {
  f.put("Skai Desktop.exe","signed dummy exe");
  f.put("resources/agent-host/SkaiDesktop.AgentHost.exe","signed dummy host");
}
function fails(result, pattern) {
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, pattern);
}
test("finalization updates the binary hashes and only the receipt manifest hash", () => {
  const f=fixture(); signed(f);
  const result=f.run(); assert.equal(result.status,0,result.stderr);
  const manifest=JSON.parse(f.read("artifact-manifest.json"));
  const receipt=JSON.parse(f.read("provenance.json"));
  assert.deepEqual(manifest,{...f.manifest,files:{...f.manifest.files,executable:sha("signed dummy exe"),agentHost:sha("signed dummy host")}});
  assert.deepEqual(receipt,{...f.receipt,artifactManifestSha256:sha(f.read("artifact-manifest.json"))});
  assert.equal(f.run("--verify").status,0);
  f.put("Skai Desktop.exe","changed after finalization");
  fails(f.run("--verify"),/binary hash mismatch/);
});
test("current package rejects both legacy and unlisted retired payloads", () => {
  const legacy = fixture(undefined, undefined, true);
  fails(legacy.run("--verify"), /Removed AirLLM payload/);
  const stealth = fixture();
  stealth.put("resources/agent-host/airllm/skai_airllm.py", "unlisted fixture");
  fails(stealth.run("--verify"), /Removed AirLLM payload/);
  fails(stealth.run("--verify", "--historical-package"), /Removed AirLLM payload/);
  fails(legacy.run("--verify", "--historical-package"), /Removed AirLLM payload/);
});

test("historical lifecycle finalization still verifies the old worker hash", () => {
  const f = fixture(historicalAirLlmCommit, "0.1.6", true); signed(f);
  const final = f.run("--historical-package"); assert.equal(final.status, 0, final.stderr);
  const verified = f.run("--verify", "--historical-package"); assert.equal(verified.status, 0, verified.stderr);
  f.put("resources/agent-host/airllm/skai_airllm.py", "tampered");
  fails(f.run("--verify", "--historical-package"), /Worker hash mismatch: airLlmWorker/);
  const recent = fixture(undefined, "0.1.7");
  assert.equal(recent.run("--verify", "--historical-package").status, 0);
  const stripped = fixture(historicalAirLlmCommit, "0.1.6");
  fails(stripped.run("--verify", "--historical-package"), /must retain its declared AirLLM worker/);
});

test("current artifact still rejects tampering with either local image worker", () => {
  const diffusers = fixture(); diffusers.put("resources/agent-host/diffusers/skai_diffusers.py", "tampered");
  fails(diffusers.run("--verify"), /Worker hash mismatch: diffusersWorker/);
  const pet = fixture(); pet.put("resources/agent-host/diffusers/skai_pet_background.py", "tampered");
  fails(pet.run("--verify"), /Worker hash mismatch: petBackgroundWorker/);
});

test("stale manifest receipt fails before any rewrite", () => {
  const f=fixture(); signed(f);
  f.json("artifact-manifest.json",{...f.manifest,version:"0.1.7"});
  const before=f.read("provenance.json");
  fails(f.run(),/provenance hashes do not match/);
  assert.deepEqual(f.read("provenance.json"),before);
});
test("tampered renderer file or manifest fails closed", () => {
  const file=fixture(); signed(file); file.put("resources/app/dist/index.html","tampered");
  fails(file.run(),/Renderer file mismatch/);
  const manifest=fixture(); manifest.put("renderer-manifest.tsv","tampered\n");
  fails(manifest.run(),/provenance hashes do not match/);
});
test("missing, malformed and inconsistent receipts fail closed", () => {
  const missing=fixture();
  // This path is an owned synthetic fixture, never a package or user profile.
  fs.renameSync(path.join(missing.root,"provenance.json"),path.join(missing.root,"receipt-absent.json"));
  fails(missing.run(),/ENOENT/);
  const malformed=fixture(); malformed.put("provenance.json","{");
  fails(malformed.run(),/SyntaxError/);
  const wrong=fixture(); wrong.json("provenance.json",{...wrong.receipt,sourceCommit:"b".repeat(40)});
  fails(wrong.run(),/source identity/);
  const placeholder=fixture(); placeholder.json("provenance.json",{...placeholder.receipt,rendererManifestSha256:"0".repeat(64)});
  fails(placeholder.run(),/provenance hashes/);
});
test("missing historical provenance and placeholder artifact hashes are rejected", () => {
  const legacy=fixture();
  legacy.json("artifact-manifest.json",{product:"Skai Desktop",version:"0.1.5",platform:"win32",architecture:"x64",executable:"Skai Desktop.exe",files:legacy.manifest.files});
  fs.renameSync(path.join(legacy.root,"provenance.json"),path.join(legacy.root,"receipt-absent.json"));
  fails(legacy.run(),/ENOENT/);
  const bad=fixture();
  bad.json("artifact-manifest.json",{...bad.manifest,files:{...bad.manifest.files,agentHost:"0".repeat(64)}});
  bad.json("provenance.json",{...bad.receipt,artifactManifestSha256:sha(bad.read("artifact-manifest.json"))});
  fails(bad.run(),/Invalid artifact hash/);
});
test("both Windows workflow paths finalize and verify before installer packaging", () => {
  const workflow=fs.readFileSync(path.join(__dirname,"../.github/workflows/release.yml"),"utf8");
  const section=(start,end)=>{const a=workflow.indexOf(start),b=workflow.indexOf(end,a);assert.ok(a>=0&&b>a);return workflow.slice(a,b)};
  const current=section("      - name: Build and verify the signed Windows installer","      - name: Check out the previous release");
  const previous=section("      - name: Build the signed previous-version installer","      - name: Install, upgrade, and uninstall");
  const sign=section("      - name: Sign Windows Electron payload","      - name: Build and verify the signed Windows installer");
  assert.match(sign,/Get-AuthenticodeSignature/);
  assert.ok(sign.indexOf("Get-AuthenticodeSignature")<sign.indexOf("finalize-windows-provenance.cjs"));
  const currentVerify=current.indexOf("finalize-windows-provenance.cjs $publish --expected-commit $checkoutCommit --verify");
  assert.ok(currentVerify>=0&&currentVerify<current.indexOf("npm run package:windows:installer"));
  assert.match(current,/git -C \$env:GITHUB_WORKSPACE rev-parse --verify/);
  assert.match(sign,/git -C \$env:GITHUB_WORKSPACE rev-parse --verify/);
  assert.match(sign,/--expected-commit \$checkoutCommit/);
  const finalize=previous.indexOf("'finalize-windows-provenance.cjs') $previousPackage --expected-commit $previousCommit --historical-package");
  const verify=previous.indexOf("'finalize-windows-provenance.cjs') $previousPackage --expected-commit $previousCommit --verify --historical-package");
  assert.match(previous,/git -C \$previous rev-parse --verify/);
  const installer=previous.indexOf("package-windows-installer.cjs') $previousPackage");
  assert.ok(finalize>=0&&verify>finalize&&installer>verify);
  assert.match(previous,/Get-AuthenticodeSignature/);
  assert.doesNotMatch(current + sign,/--historical-package/);
});

test("finalized receipt passes the existing release readiness entry point", () => {
  const f=fixture(); signed(f);
  const final=f.run();assert.equal(final.status,0,final.stderr);
  const validator=process.env.SKAI_RELEASE_VALIDATOR || path.join(__dirname,"validate-release-readiness.cjs");
  const result=spawnSync(process.execPath,[validator],{encoding:"utf8",env:{...process.env,SKAI_ARTIFACT_ROOT:f.root}});
  assert.equal(result.status,0,result.stderr);
});

test("consistent but wrong source must not match the independently checked-out commit", () => {
  const f=fixture();
  const { inspect }=require(script);
  assert.throws(()=>inspect(f.root,true,"b".repeat(40)),/checkout commit/);
  const before=f.read("provenance.json");
  const result=spawnSync(process.execPath,[script,f.root,"--expected-commit","b".repeat(40)],{encoding:"utf8"});
  fails(result,/checkout commit/);
  assert.deepEqual(f.read("provenance.json"),before);
});

test("next patch release policy selects the current real metadata version", () => {
  const root=process.env.SKAI_RELEASE_ROOT || path.resolve(__dirname,"..");
  const policy=require(path.join(root,"scripts/release-version.cjs"));
  const current=policy.read(root).version;
  const [major,minor,patch]=current.split(".").map(Number);
  const next=[major,minor,patch+1].join(".");
  assert.equal(policy.metadata(next,next).previousVersion,current);
  assert.throws(()=>policy.metadata(next,current),/versions differ/);
  const witness=fixture(process.env.SKAI_SCHEMA_COMMIT || "a".repeat(40),current);
  const verified=witness.run("--verify");
  assert.equal(verified.status,0,verified.stderr);
});
