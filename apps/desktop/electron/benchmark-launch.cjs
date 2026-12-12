const path = require("node:path");

function within(parent, candidate, pathApi = path) {
  const relative = pathApi.relative(parent, candidate);
  return relative === "" || (!relative.startsWith(`..${pathApi.sep}`) && relative !== ".." && !pathApi.isAbsolute(relative));
}

function readBenchmarkLaunch(env, pathApi = path) {
  if (env.SKAI_BENCHMARK_MODE !== "true") return { enabled: false };
  if (env.SKAI_ELECTRON_SMOKE === "true") throw new Error("Benchmark mode cannot be combined with packaged Electron smoke mode.");
  const sandboxRoot = env.SKAI_BENCHMARK_SANDBOX_ROOT;
  const appDataPath = env.SKAI_BENCHMARK_APP_DATA;
  const projectRoot = env.SKAI_BENCHMARK_PROJECT_ROOT;
  const projectId = env.SKAI_BENCHMARK_PROJECT_ID;
  const model = env.SKAI_BENCHMARK_MODEL;
  const ollamaEndpoint = env.SKAI_BENCHMARK_OLLAMA_ENDPOINT || "http://127.0.0.1:11434/v1";
  if (![sandboxRoot, appDataPath, projectRoot, projectId, model].every((value) => typeof value === "string" && value.trim()))
    throw new Error("Benchmark mode requires a sandbox root, disposable app-data path, project root and ID, and pinned model.");
  if (![sandboxRoot, appDataPath, projectRoot].every((value) => pathApi.isAbsolute(value)))
    throw new Error("Benchmark paths must be absolute; benchmark mode is disabled.");
  if (projectId.length > 128 || /[\u0000-\u001f\u007f]/.test(projectId) || model.length > 256 || /[\u0000-\u001f\u007f]/.test(model))
    throw new Error("Benchmark project ID or model identity is invalid.");
  let endpoint;
  try { endpoint = new URL(ollamaEndpoint); } catch { throw new Error("Benchmark Ollama endpoint is invalid."); }
  if (endpoint.protocol !== "http:" || endpoint.hostname.toLowerCase() !== "127.0.0.1"
    || endpoint.port !== "11434" || endpoint.pathname !== "/v1" || endpoint.username || endpoint.password || endpoint.search || endpoint.hash)
    throw new Error("Benchmark model traffic is restricted to http://127.0.0.1:11434/v1.");
  const sandbox = pathApi.resolve(sandboxRoot);
  const appData = pathApi.resolve(appDataPath);
  const project = pathApi.resolve(projectRoot);
  if (!within(sandbox, appData, pathApi) || !within(sandbox, project, pathApi) || appData === sandbox || project === sandbox || within(appData, project, pathApi) || within(project, appData, pathApi))
    throw new Error("Benchmark app data and project grant must be separate disposable descendants of the declared sandbox root.");
  return Object.freeze({
    enabled: true,
    sandboxRoot: sandbox,
    appDataPath: appData,
    grantedProjectRoot: project,
    showInitialWindow: false,
    trayEnabled: false,
    updaterEnabled: false,
    agentHostEnabled: true,
    petEnabled: false,
    globalLauncherEnabled: false,
    projectId,
    model,
    ollamaEndpoint: endpoint.toString().replace(/\/$/, ""),
  });
}

function initializeBenchmarkLaunch({ app, env = process.env, pathApi = path, fsApi = require("node:fs") }) {
  const policy = readBenchmarkLaunch(env, pathApi);
  if (!policy.enabled) return policy;
  const realDirectory = (candidate, label) => {
    let resolved;
    try {
      resolved = fsApi.realpathSync(candidate);
      if (!fsApi.statSync(resolved).isDirectory()) throw new Error("not a directory");
    } catch {
      throw new Error(`Benchmark ${label} must already exist as a real directory inside the disposable sandbox.`);
    }
    return resolved;
  };
  const sandboxRoot = realDirectory(policy.sandboxRoot, "sandbox root");
  const appDataPath = realDirectory(policy.appDataPath, "app-data path");
  const grantedProjectRoot = realDirectory(policy.grantedProjectRoot, "project grant");
  if (!within(sandboxRoot, appDataPath, pathApi) || !within(sandboxRoot, grantedProjectRoot, pathApi)
    || appDataPath === sandboxRoot || grantedProjectRoot === sandboxRoot
    || within(appDataPath, grantedProjectRoot, pathApi) || within(grantedProjectRoot, appDataPath, pathApi))
    throw new Error("Resolved benchmark directories must remain separate descendants of the disposable sandbox root.");
  const resolvedPolicy = Object.freeze({ ...policy, sandboxRoot, appDataPath, grantedProjectRoot });
  app.setPath("appData", appDataPath);
  return resolvedPolicy;
}

function runStartupService(policy, service, action) {
  if (!policy.enabled || policy[`${service}Enabled`]) action();
}

module.exports = { initializeBenchmarkLaunch, readBenchmarkLaunch, runStartupService };
