"use strict";
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");

const sha = bytes => crypto.createHash("sha256").update(bytes).digest("hex");
const hash = value => typeof value === "string" && /^[0-9a-f]{64}$/.test(value) && !/^0+$/.test(value);
const read = file => fs.readFileSync(file);
const json = file => JSON.parse(read(file).toString("utf8"));
const encode = value => JSON.stringify(value, null, 2) + "\n";
function requireValue(condition, message) {
  if (!condition) throw new Error(message);
}
function fileHash(file) {
  const stat = fs.lstatSync(file);
  requireValue(stat.isFile() && stat.size > 0, "Missing or empty artifact file: " + file);
  return sha(read(file));
}
function checkRenderer(root, bytes) {
  const dist = path.join(root, "resources", "app", "dist");
  const expected = new Map();
  const lines = bytes.toString("utf8").split("\n");
  requireValue(lines.pop() === "" && lines.length > 0, "Malformed renderer manifest.");
  for (const line of lines) {
    const m = /^([0-9a-f]{64})  (.+)$/.exec(line);
    requireValue(m && hash(m[1]) && !m[2].includes("\\") && !m[2].includes(":")
      && m[2].split("/").every(part => part && part !== "." && part !== "..")
      && !expected.has(m[2]), "Malformed or duplicate renderer manifest entry.");
    expected.set(m[2], m[1]);
  }
  requireValue(expected.has("index.html"), "Renderer entry point is missing.");
  const seen = new Set();
  function walk(directory, prefix = "") {
    requireValue(fs.lstatSync(directory).isDirectory(), "Invalid renderer directory.");
    for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
      const rel = prefix ? prefix + "/" + entry.name : entry.name;
      const file = path.join(directory, entry.name);
      if (entry.isDirectory()) walk(file, rel);
      else {
        requireValue(entry.isFile() && expected.has(rel) && fileHash(file) === expected.get(rel), "Renderer file mismatch: " + rel);
        seen.add(rel);
      }
    }
  }
  walk(dist);
  requireValue(seen.size === expected.size, "Renderer manifest references missing files.");
}
const airLlmRelease = { version: "0.1.6", commit: "cae18c0bbed0b618412034721ecebd4ad7a945b9" };
const workerPaths = {
  diffusersWorker: ["resources", "agent-host", "diffusers", "skai_diffusers.py"],
  petBackgroundWorker: ["resources", "agent-host", "diffusers", "skai_pet_background.py"],
};
function inspect(root, verifyBinaries, expectedCommit, historicalPackage = false) {
  requireValue(typeof expectedCommit === "string" && /^[0-9a-f]{40}$/.test(expectedCommit)
    && !/^0+$/.test(expectedCommit), "A full independently resolved checkout commit is required.");
  const manifestPath = path.join(root, "artifact-manifest.json");
  const receiptPath = path.join(root, "provenance.json");
  const manifestBytes = read(manifestPath);
  const manifest = JSON.parse(manifestBytes.toString("utf8"));
  const receipt = json(receiptPath);
  const rendererBytes = read(path.join(root, "renderer-manifest.tsv"));
  requireValue(manifest && receipt && typeof manifest === "object" && typeof receipt === "object", "Malformed provenance.");
  requireValue(manifest.product === "Skai Desktop" && manifest.platform === "win32"
    && manifest.architecture === "x64" && manifest.executable === "Skai Desktop.exe"
    && typeof manifest.version === "string" && manifest.version.length > 0, "Unexpected Windows artifact manifest.");
  requireValue(typeof receipt.sourceCommit === "string" && /^[0-9a-f]{40}$/.test(receipt.sourceCommit)
    && !/^0+$/.test(receipt.sourceCommit) && manifest.source?.commit === receipt.sourceCommit
    && receipt.dirty === false && manifest.source?.dirty === false
    && receipt.packagePath === "win-x64", "Invalid or inconsistent source identity.");
  requireValue(receipt.sourceCommit === expectedCommit, "Artifact source does not match the checkout commit.");
  requireValue(hash(receipt.artifactManifestSha256) && hash(receipt.rendererManifestSha256)
    && receipt.artifactManifestSha256 === sha(manifestBytes)
    && receipt.rendererManifestSha256 === sha(rendererBytes), "Artifact provenance hashes do not match.");
  // Only the separately rebuilt previous-release package may declare the
  // historical worker. Verify it, rather than weakening the previous seal.
  const legacyDirectory = path.join(root, "resources", "agent-host", "airllm");
  const legacyPayload = fs.lstatSync(legacyDirectory, { throwIfNoEntry: false });
  const legacyHashDeclared = Object.hasOwn(manifest.files ?? {}, "airLlmWorker");
  const checkedWorkers = { ...workerPaths };
  const legacyBaseline = historicalPackage === true && expectedCommit === airLlmRelease.commit;
  if (legacyBaseline) {
    requireValue(manifest.version === airLlmRelease.version && legacyPayload?.isDirectory() && legacyHashDeclared,
      "The historical v0.1.6 package must retain its declared AirLLM worker for exact verification.");
    checkedWorkers.airLlmWorker = ["resources", "agent-host", "airllm", "skai_airllm.py"];
  } else {
    requireValue(!legacyPayload && !legacyHashDeclared, "Removed AirLLM payload is not permitted in current or other historical artifacts.");
  }
  for (const key of ["executable", "agentHost", ...Object.keys(checkedWorkers)]) {
    requireValue(hash(manifest.files?.[key]), "Invalid artifact hash: " + key);
  }
  checkRenderer(root, rendererBytes);
  for (const [key, parts] of Object.entries(checkedWorkers)) {
    requireValue(fileHash(path.join(root, ...parts)) === manifest.files[key], "Worker hash mismatch: " + key);
  }
  const executable = fileHash(path.join(root, "Skai Desktop.exe"));
  const agentHost = fileHash(path.join(root, "resources", "agent-host", "SkaiDesktop.AgentHost.exe"));
  if (verifyBinaries) requireValue(executable === manifest.files.executable && agentHost === manifest.files.agentHost, "Windows binary hash mismatch.");
  return { manifestPath, receiptPath, manifest, receipt, executable, agentHost };
}
function finalize(root, expectedCommit, historicalPackage = false) {
  // Validate the original pair before accepting the post-signing binary hashes.
  const state = inspect(root, false, expectedCommit, historicalPackage);
  state.manifest.files.executable = state.executable;
  state.manifest.files.agentHost = state.agentHost;
  const finalBytes = Buffer.from(encode(state.manifest));
  state.receipt.artifactManifestSha256 = sha(finalBytes);
  fs.writeFileSync(state.manifestPath, finalBytes);
  fs.writeFileSync(state.receiptPath, encode(state.receipt), "utf8");
  inspect(root, true, expectedCommit, historicalPackage);
}
if (require.main === module) {
  const [directory, flag, expectedCommit, ...modes] = process.argv.slice(2);
  requireValue(directory && flag === "--expected-commit" && expectedCommit
    && new Set(modes).size === modes.length && modes.every(mode => mode === "--verify" || mode === "--historical-package"),
    "Usage: node finalize-windows-provenance.cjs <win-x64 package> --expected-commit <sha> [--verify] [--historical-package]");
  const root = path.resolve(directory);
  const verify = modes.includes("--verify");
  const historical = modes.includes("--historical-package");
  if (verify) inspect(root, true, expectedCommit, historical);
  else finalize(root, expectedCommit, historical);
  console.log(verify ? "Windows artifact provenance verified." : "Windows artifact provenance finalized and verified.");
}
module.exports = { finalize, inspect };
