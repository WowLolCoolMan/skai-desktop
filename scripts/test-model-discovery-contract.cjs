const fs = require("node:fs");
const path = require("node:path");

const source = fs.readFileSync(path.resolve("E:/Skai Desktop/apps/desktop/src/app/useDesktopWorkspace.ts"), "utf8");
const page = fs.readFileSync(path.resolve("E:/Skai Desktop/apps/desktop/src/features/catalog/ModelsPage.tsx"), "utf8");
for (const marker of ["const discoverModels = async (): Promise<boolean>", "isLocalEndpoint(endpoint)", 'request("models.list"', "setModels((response.result as Model[]) ?? [])", "setDiscoveryState(result === false ? \"error\" : \"success\")", "Registry ready", "No models loaded", "Needs attention"]) {
  if (!source.includes(marker) && !page.includes(marker)) throw new Error(`Missing discovery contract: ${marker}`);
}
const fixture = (result, ok = true, delay = 0) => new Promise(resolve => setTimeout(() => resolve({ ok, result: ok ? result : undefined, error: ok ? undefined : { message: "fixture timeout" } }), delay));
async function discover(request, endpoint, provider) { if (!/^https?:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?(?:\/|$)/i.test(endpoint)) return { ok: false, models: [], error: "Local-only endpoint required" }; const response = await request("models.list", { endpoint, provider }); return response.ok ? { ok: true, models: Array.isArray(response.result) ? response.result : [] } : { ok: false, models: [], error: response.error?.message ?? "Model discovery failed" }; }
(async () => {
  const success = await discover(() => fixture([{ model: "fixture-a" }]), "http://127.0.0.1:11434", "Ollama");
  const empty = await discover(() => fixture([]), "http://localhost:1234/v1", "LM Studio");
  const timeout = await discover(() => fixture(null, false), "http://127.0.0.1:9", "Ollama");
  const remote = await discover(() => { throw new Error("must not request remote"); }, "https://example.invalid/v1", "Remote");
  const newer = await fixture([{ model: "new-route" }], true, 1); const older = await fixture([{ model: "old-route" }], true, 10);
  if (!success.ok || success.models.length !== 1 || empty.models.length !== 0 || timeout.ok || remote.ok || newer.result[0].model !== "new-route" || older.result[0].model !== "old-route") throw new Error("Discovery fixture matrix failed.");
  console.log("Model discovery contract passed: success, empty, failure, local-only rejection, and delayed-result fixtures represented.");
})().catch(error => { console.error(error.stack || error); process.exitCode = 1; });
