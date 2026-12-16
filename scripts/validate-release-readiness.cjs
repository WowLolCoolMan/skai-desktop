const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");

const root = path.resolve(__dirname, "..");
const workflow = fs.readFileSync(path.join(root, ".github", "workflows", "release.yml"), "utf8");
const required = [
  ["Windows signing gate", "RELEASE_SIGNING_READY"],
  ["Windows installer lifecycle", "Install, upgrade, and uninstall the exact signed installers"],
  ["Linux AppImage packaging", "package:linux:appimage"],
  ["Linux exact-artifact smoke", "Smoke-test exact packaged Electron artifact on Linux"],
  ["Updater metadata verification", "validate-update-metadata.cjs"],
];
for (const [label, marker] of required) if (!workflow.includes(marker)) throw new Error(`Release workflow is missing the ${label} gate.`);
require("./release-version.cjs").read(root);
for (const reference of ["node scripts/release-version.cjs github","env.SKAI_WINDOWS_INSTALLER","env.SKAI_LINUX_APPIMAGE"]) {
  if (!workflow.includes(reference)) throw new Error(`Release workflow does not use versioned package metadata: ${reference}.`);
}
const artifactRoot = process.env.SKAI_ARTIFACT_ROOT;
if (artifactRoot) {
  const manifestPath = path.join(path.resolve(artifactRoot), "artifact-manifest.json");
  const provenancePath = path.join(path.resolve(artifactRoot), "provenance.json");
  const rendererManifestPath = path.join(path.resolve(artifactRoot), "renderer-manifest.tsv");
  for (const requiredPath of [manifestPath, provenancePath, rendererManifestPath]) {
    if (!fs.existsSync(requiredPath)) throw new Error(`Artifact provenance file is missing: ${requiredPath}`);
  }
  const manifestHash = crypto.createHash("sha256").update(fs.readFileSync(manifestPath)).digest("hex");
  const rendererHash = crypto.createHash("sha256").update(fs.readFileSync(rendererManifestPath)).digest("hex");
  const provenance = JSON.parse(fs.readFileSync(provenancePath, "utf8"));
  if (provenance.artifactManifestSha256 !== manifestHash || provenance.rendererManifestSha256 !== rendererHash) throw new Error("Artifact provenance hashes do not match the packaged files.");
  if (!/^[0-9a-f]{40}$/.test(provenance.sourceCommit || "")) throw new Error("Artifact provenance is missing a full source commit.");
  if (provenance.dirty) throw new Error("Artifact provenance reports a dirty source tree.");
}
console.log("Release workflow contains signing, Windows lifecycle, Linux AppImage, exact-artifact, and updater-metadata gates.");
console.log("Cryptographic signing and clean-machine upgrade/rollback evidence still require the configured CI secrets and Windows/Ubuntu runners.");
