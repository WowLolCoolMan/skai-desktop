const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { initializeBenchmarkLaunch, readBenchmarkLaunch, runStartupService } = require("../apps/desktop/electron/benchmark-launch.cjs");

assert.deepEqual(readBenchmarkLaunch({ SKAI_BENCHMARK_MODE: "false" }), { enabled: false });
assert.throws(() => readBenchmarkLaunch({ SKAI_BENCHMARK_MODE: "true" }), /requires a sandbox root/);
assert.throws(() => readBenchmarkLaunch({ SKAI_BENCHMARK_MODE: "true", SKAI_ELECTRON_SMOKE: "true" }), /cannot be combined/);

const root = path.resolve("C:/skai-benchmark-fixture");
const env = {
  SKAI_BENCHMARK_MODE: "true",
  SKAI_BENCHMARK_SANDBOX_ROOT: root,
  SKAI_BENCHMARK_APP_DATA: path.join(root, "profile"),
  SKAI_BENCHMARK_PROJECT_ROOT: path.join(root, "project"),
  SKAI_BENCHMARK_PROJECT_ID: "benchmark-project",
  SKAI_BENCHMARK_MODEL: "hf.co/mradermacher/Qwen4-35B-A3B-heretic-uncensored-i1-GGUF:IQ2_XXS",
  SKAI_BENCHMARK_OLLAMA_ENDPOINT: "http://127.0.0.1:11434/v1",
};
const events = [];
const fsApi = {
  realpathSync: (candidate) => path.resolve(candidate),
  statSync: () => ({ isDirectory: () => true }),
};
const app = {
  setPath(name, value) { events.push(["setPath", name, value]); },
  getPath(name) { events.push(["getPath", name]); return path.join(root, "profile", "Skai Desktop"); },
};
const launch = initializeBenchmarkLaunch({ app, env, fsApi });
assert.equal(launch.enabled, true);
assert.equal(launch.showInitialWindow, false);
assert.equal(launch.trayEnabled, false);
assert.equal(launch.updaterEnabled, false);
assert.equal(launch.agentHostEnabled, true, "the confined Agent Host is enabled only for explicit benchmark startup.");
assert.equal(Object.isFrozen(launch), true);
assert.deepEqual(events.shift(), ["setPath", "appData", path.join(root, "profile")]);
app.getPath("userData");
assert.equal(events[0][0], "getPath", "profile resolution follows the isolated app-data override.");
assert.throws(() => initializeBenchmarkLaunch({ app: { setPath() {} }, env, fsApi: {
  ...fsApi,
  realpathSync: (candidate) => candidate === env.SKAI_BENCHMARK_PROJECT_ROOT ? "C:/outside-project" : path.resolve(candidate),
} }), /Resolved benchmark directories must remain separate descendants/);
assert.throws(() => initializeBenchmarkLaunch({ app: { setPath() {} }, env, fsApi: {
  realpathSync: (candidate) => path.resolve(candidate),
  statSync: () => ({ isDirectory: () => false }),
} }), /must already exist as a real directory/);

const started = [];
for (const [name, label] of [["agentHost", "host"], ["globalLauncher", "launcher"], ["pet", "pet"], ["tray", "tray"], ["updater", "updater"]])
  runStartupService(launch, name, () => started.push(label));
assert.deepEqual(started, ["host"], "benchmark startup starts only the explicitly confined Agent Host.");

const ordinary = [];
for (const [name, label] of [["agentHost", "host"], ["globalLauncher", "launcher"], ["pet", "pet"], ["tray", "tray"], ["updater", "updater"]])
  runStartupService({ enabled: false }, name, () => ordinary.push(label));
assert.deepEqual(ordinary, ["host", "launcher", "pet", "tray", "updater"], "ordinary startup keeps its existing service sequence.");

for (const [appDataPath, projectRoot] of [
  [path.join(root, "profile"), "C:/Users/basic/Documents"],
  [path.join(root, "profile"), path.join(root, "profile", "project")],
  ["relative/profile", path.join(root, "project")],
]) assert.throws(() => readBenchmarkLaunch({ ...env, SKAI_BENCHMARK_APP_DATA: appDataPath, SKAI_BENCHMARK_PROJECT_ROOT: projectRoot }));
assert.throws(() => readBenchmarkLaunch({ ...env, SKAI_BENCHMARK_OLLAMA_ENDPOINT: "http://localhost:11434/v1" }), /127\.0\.0\.1/);
assert.throws(() => readBenchmarkLaunch({ ...env, SKAI_BENCHMARK_OLLAMA_ENDPOINT: "http://127.0.0.1:11434/other" }), /127\.0\.0\.1/);

const mainSource = fs.readFileSync(path.join(__dirname, "../apps/desktop/electron/main.cjs"), "utf8");
const policyIndex = mainSource.indexOf("initializeBenchmarkLaunch({ app, env: process.env");
const startupConcerns = ["app.getPath(", "app.requestSingleInstanceLock()", "createUpdateManager({", "createTrayController({"];
for (const laterStartupConcern of startupConcerns) {
  assert.ok(policyIndex >= 0 && mainSource.indexOf(laterStartupConcern) > policyIndex, `benchmark policy must precede ${laterStartupConcern}`);
}
assert.match(mainSource, /if \(benchmarkLaunch\.showInitialWindow !== false\) mainWindow\.show\(\)/);
const previewStartIndex = mainSource.indexOf("benchmarkPreviewServer = createBenchmarkPreviewServer");
const hostStartIndex = mainSource.indexOf('runStartupService(benchmarkLaunch, "agentHost", startAgentHost)');
assert.ok(previewStartIndex >= 0 && hostStartIndex > previewStartIndex, "the private preview is ready before the Host starts");
assert.match(mainSource, /guest\.session\.webRequest\.onBeforeRequest[\s\S]*?callback\(\{ cancel: details\.url !== benchmarkPreview\?\.url \}\)/);
assert.match(mainSource, /parameters\?\.url !== benchmarkPreview\.url/);
assert.match(mainSource, /getHostEnvironment: \(\) => createBenchmarkHostEnvironment\(\{ policy: benchmarkLaunch, previewUrl: benchmarkPreview\?\.url, app, fsApi: fsSync, pathApi: path \}\)/);
for (const service of ["agentHost", "globalLauncher", "pet", "tray", "updater"])
  assert.match(mainSource, new RegExp(`runStartupService\\(benchmarkLaunch, "${service}"`));
console.log("Benchmark startup applies disposable app data before profile resolution, starts only its scoped Agent Host, suppresses optional services, and preserves ordinary startup order.");
