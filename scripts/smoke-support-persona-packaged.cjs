#!/usr/bin/env node

/*
 * Packaged Support Persona acceptance gate.
 *
 * Safe by default: it never builds, installs, launches Electron, or touches a
 * real profile. Pass an exact staged executable only after an owner has
 * produced it in an isolated disposable profile. The production-path
 * regression is covered by smoke-support-persona.cjs.
 */
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const executable = process.argv.slice(2).find(value => !value.startsWith("-"));
const sourceContracts = [
  ["PersonaWorkshopPage.tsx", "support.persona.status"],
  ["AgentHostLoop.Personas.cs", "localOnly"],
  ["AgentHostLoop.Chat.cs", "local model provider and loopback endpoint"],
];
for (const [file, marker] of sourceContracts) {
  const candidates = [
    path.join(root, "apps/desktop/src/features/personas", file),
    path.join(root, "services/agent-host/Protocol", file),
  ];
  const sourcePath = candidates.find(candidate => fs.existsSync(candidate));
  assert.ok(sourcePath, `Missing production source contract: ${file}`);
  assert.ok(fs.readFileSync(sourcePath, "utf8").includes(marker), `${file} is missing ${marker}`);
}

if (!executable) {
  console.log("PACKAGED_RUNTIME_UNVERIFIED: no exact staged Electron executable was supplied.");
  console.log("Production-path regression remains covered by: npm run smoke:support-persona");
  console.log("When an owner supplies a candidate, rerun: node scripts/smoke-support-persona-packaged.cjs <exact-executable>");
  process.exit(0);
}

const resolvedExecutable = path.resolve(executable);
assert.ok(fs.existsSync(resolvedExecutable), `Packaged executable does not exist: ${resolvedExecutable}`);
const artifactRoot = path.dirname(resolvedExecutable);
const manifestPath = path.join(artifactRoot, "artifact-manifest.json");
assert.ok(fs.existsSync(manifestPath), `Missing artifact manifest beside ${resolvedExecutable}`);
const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
const executableSha256 = crypto.createHash("sha256").update(fs.readFileSync(resolvedExecutable)).digest("hex");
assert.equal(manifest.executable, path.basename(resolvedExecutable), "Artifact manifest executable name does not match the supplied candidate");
assert.equal(manifest.files?.executable, executableSha256, "Artifact manifest executable hash does not match the supplied candidate");
console.log(`PACKAGED_CANDIDATE: ${resolvedExecutable}`);
console.log(`EXE_SHA256: ${executableSha256}`);
console.log("HTTPS_ROUTE_GUARD: required packaged assertion is chat.complete with an https endpoint and a local-only rejection; smoke-support-persona.cjs proves this production path.");
console.log("PACKAGED_RUNTIME_UNVERIFIED: this safe gate fingerprints only; launch requires an owner-approved no-foreground CDP fixture and disposable profile.");
