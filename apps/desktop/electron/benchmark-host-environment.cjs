const path = require("node:path");

function within(root, candidate, pathApi) {
  const relative = pathApi.relative(root, candidate);
  return relative === "" || (!relative.startsWith(`..${pathApi.sep}`) && relative !== ".." && !pathApi.isAbsolute(relative));
}

function createBenchmarkHostEnvironment({ policy, previewUrl, app, fsApi = require("node:fs"), pathApi = path }) {
  if (!policy?.enabled) return {};
  if (typeof previewUrl !== "string" || !/^http:\/\/127\.0\.0\.1:\d+\/benchmark-[a-f0-9]{48}\/index\.html$/.test(previewUrl))
    throw new Error("A private loopback preview URL is required before the benchmark Agent Host can start.");
  const sandboxRoot = fsApi.realpathSync(policy.sandboxRoot);
  const projectRoot = fsApi.realpathSync(policy.grantedProjectRoot);
  const userDataPath = app.getPath("userData");
  fsApi.mkdirSync(userDataPath, { recursive: true });
  const realUserDataPath = fsApi.realpathSync(userDataPath);
  if (!within(sandboxRoot, realUserDataPath, pathApi) || !within(sandboxRoot, projectRoot, pathApi))
    throw new Error("Benchmark profile and project must resolve inside the disposable sandbox.");

  const directory = (candidate) => {
    fsApi.mkdirSync(candidate, { recursive: true });
    const resolved = fsApi.realpathSync(candidate);
    if (!within(sandboxRoot, resolved, pathApi) || resolved === sandboxRoot)
      throw new Error("A benchmark data directory resolved outside its disposable sandbox.");
    return resolved;
  };
  const hostData = directory(pathApi.join(realUserDataPath, "benchmark-host"));
  const appData = directory(pathApi.join(sandboxRoot, "host-appdata"));
  const localAppData = directory(pathApi.join(sandboxRoot, "host-localappdata"));
  if (within(appData, localAppData, pathApi) || within(localAppData, appData, pathApi))
    throw new Error("Benchmark Agent Host data roots must be separate.");

  const projectsPath = pathApi.join(hostData, "projects.json");
  if (fsApi.existsSync(projectsPath)) {
    const projects = JSON.parse(fsApi.readFileSync(projectsPath, "utf8"));
    if (!Array.isArray(projects) || projects.length !== 1 || projects[0]?.id !== policy.projectId
      || !Array.isArray(projects[0].folderPaths) || projects[0].folderPaths.length !== 1
      || fsApi.realpathSync(projects[0].folderPaths[0]) !== projectRoot)
      throw new Error("The benchmark project store must contain exactly the configured project grant.");
  } else {
    if (fsApi.readdirSync(projectRoot).length !== 0)
      throw new Error("The first benchmark project must be an existing empty folder.");
    fsApi.writeFileSync(projectsPath, JSON.stringify([{
      id: policy.projectId,
      name: "Qwen4 benchmark",
      instructions: "",
      folderPaths: [projectRoot],
      updatedAt: new Date().toISOString(),
      gitHubRepository: null,
    }], null, 2), { flag: "wx" });
  }

  const settingsPath = pathApi.join(hostData, "settings.json");
  const expectedSettings = {
    endpoint: policy.ollamaEndpoint,
    model: policy.model,
    modelProvider: "Ollama",
    memoryInjectionEnabled: false,
    airLlmAutoFallbackEnabled: false,
  };
  if (fsApi.existsSync(settingsPath)) {
    const settings = JSON.parse(fsApi.readFileSync(settingsPath, "utf8"));
    if (settings.modelProvider !== "Ollama" || settings.endpoint !== expectedSettings.endpoint
      || settings.model !== expectedSettings.model || settings.memoryInjectionEnabled === true
      || settings.airLlmAutoFallbackEnabled === true)
      throw new Error("Benchmark settings must remain pinned to the local model, with memory and fallback disabled.");
  } else {
    fsApi.writeFileSync(settingsPath, JSON.stringify(expectedSettings, null, 2), { flag: "wx" });
  }

  const files = {
    SRAI_SETTINGS_PATH: settingsPath,
    SRAI_PROJECTS_PATH: projectsPath,
    SRAI_GITHUB_CREDENTIAL_PATH: pathApi.join(hostData, "github-credentials.bin"),
    SRAI_SCHEDULED_TASKS_PATH: pathApi.join(hostData, "scheduled-tasks.json"),
    SRAI_UNDO_PATH: pathApi.join(hostData, "workspace-undo.json"),
    SRAI_TASKS_PATH: pathApi.join(hostData, "agent-tasks.json"),
    SRAI_OPERATIONS_PATH: pathApi.join(hostData, "operations.json"),
    SRAI_CONVERSATIONS_PATH: pathApi.join(hostData, "conversations.json"),
    SRAI_MEMORY_PATH: pathApi.join(hostData, "memory.json"),
    SRAI_CORPUS_PATH: pathApi.join(hostData, "document-corpus.json"),
    SRAI_CHAT_QUEUE_PATH: pathApi.join(hostData, "chat-queue.json"),
    SRAI_QUEUE_PATH: pathApi.join(hostData, "chat-queue.json"),
    SRAI_MCP_CONNECTIONS_PATH: pathApi.join(hostData, "mcp-connections.json"),
    SRAI_LOCAL_ARTIFACTS_PATH: pathApi.join(hostData, "local-artifacts.json"),
    SRAI_ATTACHMENT_DRAFTS_PATH: pathApi.join(hostData, "attachment-drafts.json"),
    SRAI_LOG_DIRECTORY: pathApi.join(hostData, "logs"),
    DOTNET_CLI_HOME: pathApi.join(hostData, "dotnet-cli"),
  };
  return {
    SKAI_BENCHMARK_MODE: "true",
    SKAI_BENCHMARK_SANDBOX_ROOT: sandboxRoot,
    SKAI_BENCHMARK_PROJECT_ROOT: projectRoot,
    SKAI_BENCHMARK_PROJECT_ID: policy.projectId,
    SKAI_BENCHMARK_MODEL: policy.model,
    SKAI_BENCHMARK_OLLAMA_ENDPOINT: policy.ollamaEndpoint,
    SKAI_BENCHMARK_PREVIEW_URL: previewUrl,
    SKAI_SKIP_LEGACY_DATA_MIGRATION: "true",
    DOTNET_SKIP_FIRST_TIME_EXPERIENCE: "1",
    DOTNET_CLI_TELEMETRY_OPTOUT: "1",
    DOTNET_NOLOGO: "1",
    APPDATA: appData,
    LOCALAPPDATA: localAppData,
    ...files,
  };
}

module.exports = { createBenchmarkHostEnvironment };
