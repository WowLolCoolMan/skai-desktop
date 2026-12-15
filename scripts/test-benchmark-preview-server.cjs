const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { createBenchmarkPreviewServer } = require("../apps/desktop/electron/benchmark-preview-server.cjs");

async function run() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "skai-preview-fixture-"));
  const project = path.join(root, "project");
  fs.mkdirSync(project);
  fs.writeFileSync(path.join(project, "index.html"), "<!doctype html><title>Sandbox fixture</title><script>document.body.textContent='local'</script>");
  const server = createBenchmarkPreviewServer({ projectRoot: project, randomBytes: () => Buffer.alloc(24, 0xab) });
  try {
    const preview = await server.listen();
    assert.match(preview.url, /^http:\/\/127\.0\.0\.1:\d+\/benchmark-[a-f0-9]{48}\/index\.html$/);
    const response = await fetch(preview.url);
    assert.equal(response.status, 200);
    assert.match(await response.text(), /Sandbox fixture/);
    assert.match(response.headers.get("content-security-policy"), /connect-src 'none'/);
    assert.match(response.headers.get("content-security-policy"), /default-src 'none'/);
    assert.equal((await fetch(preview.url, { method: "POST" })).status, 405);
    assert.equal((await fetch(`${preview.origin}/wrong/index.html`)).status, 404);
    fs.unlinkSync(path.join(project, "index.html"));
    assert.equal((await fetch(preview.url)).status, 404, "a missing project file fails closed");
    console.log("Benchmark preview serves only the private project index, blocks outbound browser connections by CSP, and rejects writes and other routes.");
  } finally {
    await server.close();
    fs.rmSync(root, { recursive: true, force: true });
  }
}

run().catch((error) => { console.error(error); process.exitCode = 1; });
