const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { createBenchmarkHostEnvironment } = require("../apps/desktop/electron/benchmark-host-environment.cjs");

const root = fs.mkdtempSync(path.join(os.tmpdir(), "skai-benchmark-host-"));
try {
  const sandbox = path.join(root, "sandbox");
  const profile = path.join(sandbox, "profile");
  const project = path.join(sandbox, "project");
  fs.mkdirSync(profile, { recursive: true });
  fs.mkdirSync(project, { recursive: true });
  const app = { getPath(name) { assert.equal(name, "userData"); return path.join(profile, "Skai Desktop"); } };
  const policy = {
    enabled: true,
    sandboxRoot: sandbox,
    grantedProjectRoot: project,
    projectId: "only-project",
    model: "qwen4-pinned",
    ollamaEndpoint: "http://127.0.0.1:11434/v1",
  };
  const previewUrl = `http://127.0.0.1:43123/benchmark-${"ab".repeat(24)}/index.html`;
  const env = createBenchmarkHostEnvironment({ policy, previewUrl, app });
  assert.equal(env.SKAI_BENCHMARK_MODE, "true");
  assert.equal(env.SKAI_BENCHMARK_PROJECT_ID, policy.projectId);
  assert.equal(env.SKAI_BENCHMARK_MODEL, policy.model);
  assert.equal(env.SKAI_BENCHMARK_PREVIEW_URL, previewUrl);
  assert.equal(env.SKAI_SKIP_LEGACY_DATA_MIGRATION, "true");
  assert.equal(env.APPDATA, path.join(sandbox, "host-appdata"));
  assert.equal(env.LOCALAPPDATA, path.join(sandbox, "host-localappdata"));
  for (const [name, value] of Object.entries(env)) {
    if (name.startsWith("SRAI_")) assert.ok(value.startsWith(sandbox + path.sep), `${name} stays under the sandbox`);
  }
  const projectsPath = env.SRAI_PROJECTS_PATH;
  assert.deepEqual(JSON.parse(fs.readFileSync(projectsPath, "utf8")).map((item) => [item.id, item.folderPaths]), [[policy.projectId, [project]]]);
  assert.deepEqual(createBenchmarkHostEnvironment({ policy, previewUrl, app }), env, "restart reuses the same scoped configuration");

  const extraProject = path.join(sandbox, "extra");
  fs.mkdirSync(extraProject);
  fs.writeFileSync(projectsPath, JSON.stringify([
    { id: policy.projectId, folderPaths: [project] },
    { id: "outside-grant", folderPaths: [extraProject] },
  ]));
  assert.throws(() => createBenchmarkHostEnvironment({ policy, previewUrl, app }), /exactly the configured project grant/);

  assert.deepEqual(createBenchmarkHostEnvironment({ policy: { enabled: false }, app }), {});
  assert.throws(() => createBenchmarkHostEnvironment({ policy, app }), /private loopback preview URL/);
  console.log("Benchmark Host environment seeds one disposable project, pins local model settings, redirects every Host store, and rejects grant drift.");
} finally {
  fs.rmSync(root, { recursive: true, force: true });
}
