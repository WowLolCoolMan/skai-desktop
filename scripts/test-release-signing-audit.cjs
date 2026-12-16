const fs = require("node:fs");

const mode = process.env.SKAI_SIGNING_AUDIT_MUTATION;
if (mode) {
  const readFileSync = fs.readFileSync;
  fs.readFileSync = function (file, ...args) {
    const result = readFileSync.call(this, file, ...args);
    if (typeof file !== "string" || !file.endsWith("release.yml") || typeof result !== "string") return result;
    const start = result.indexOf("- name: Sign Windows Electron payload");
    const end = result.indexOf("- name: Build and verify the signed Windows installer", start);
    if (start < 0 || end < 0) throw new Error("Current signing step missing from fixture.");
    const step = result.slice(start, end);
    let changed;
    switch (mode) {
      case "missing-finalizer":
        changed = step.replace(/^\s*node scripts\/finalize-windows-provenance\.cjs .*$/m, "");
        break;
      case "wrong-commit":
        changed = step.replace("--expected-commit $checkoutCommit", "--expected-commit $previousCommit");
        break;
      case "reserved-host":
        changed = step.replace(/\$agentHostExe/g, "$HoSt");
        break;
      default:
        throw new Error("Unknown signing audit fixture mutation.");
    }
    if (changed === step) throw new Error("Signing audit fixture did not apply.");
    return result.slice(0, start) + changed + result.slice(end);
  };
} else {
  const { test } = require("node:test");
  const assert = require("node:assert/strict");
  const { spawnSync } = require("node:child_process");
  const path = require("node:path");
  for (const [mutation, diagnostic] of [
    ["missing-finalizer", /Current Windows signing step must validate Authenticode and finalize the exact checkout provenance/],
    ["wrong-commit", /Current Windows signing step must validate Authenticode and finalize the exact checkout provenance/],
    ["reserved-host", /Windows signing must avoid the reserved Host variable/],
  ]) {
    test("Current Windows signing audit rejects " + mutation, () => {
      const result = spawnSync(process.execPath, [
        "--require", __filename, path.join(__dirname, "audit-release-workflow.cjs"),
      ], { encoding: "utf8", env: { ...process.env, SKAI_SIGNING_AUDIT_MUTATION: mutation } });
      assert.ifError(result.error);
      assert.equal(result.status, 1);
      assert.match(result.stderr, diagnostic);
    });
  }
}
