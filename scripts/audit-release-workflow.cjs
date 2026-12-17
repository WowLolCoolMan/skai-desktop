const fs = require("node:fs");
const path = require("node:path");
const root = path.resolve(__dirname, "..");
const workflowPath = path.join(root, ".github", "workflows", "release.yml");
const electronWorkflowPath = path.join(root, ".github", "workflows", "electron-ci.yml");
const installerSmokePath = path.join(root, "scripts", "smoke-windows-installer.cjs");
const disposableSecretServicePath = path.join(root, "scripts", "ci-with-disposable-secret-service.sh");
const errors = [];
const namedStepText = (source, name) => {
  const lines = source.split(/\r?\n/);
  const start = lines.findIndex((line) => line.trim() === `- name: ${name}`);
  if (start < 0) return "";
  const indentation = lines[start].match(/^\s*/)?.[0].length ?? 0;
  let end = lines.length;
  for (let index = start + 1; index < lines.length; index += 1) {
    if (/^\s*-\s/.test(lines[index]) && (lines[index].match(/^\s*/)?.[0].length ?? 0) === indentation) {
      end = index;
      break;
    }
  }
  return lines.slice(start, end).join("\n");
};
const packageJson = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
const desktopPackage = JSON.parse(fs.readFileSync(path.join(root, "apps", "desktop", "package.json"), "utf8"));
const currentVersion = packageJson.version;

let workflow = "";
try {
  workflow = fs.readFileSync(workflowPath, "utf8");
} catch (error) {
  errors.push(`Unable to read .github/workflows/release.yml: ${error.message}`);
}

for (const [label, workflowFile] of [["release", workflowPath], ["Electron CI", electronWorkflowPath]]) {
  try {
    const source = fs.readFileSync(workflowFile, "utf8");
    const setupNodeSteps = [...source.matchAll(/uses:\s*actions\/setup-node@v4[\s\S]{0,160}?node-version:\s*(\d+)/g)];
    if (!setupNodeSteps.length || setupNodeSteps.some((step) => step[1] !== "24")) {
      errors.push(`${label} workflow must use Node.js 24 for all setup-node steps (local MCP runtime requirement).`);
    }
  } catch (error) {
    errors.push(`Unable to read ${path.relative(root, workflowFile)}: ${error.message}`);
  }
}

const requireContract = (label, pattern) => {
  if (workflow && !pattern.test(workflow)) errors.push(`Missing release contract: ${label}`);
};

requireContract("diagnostic manual dispatch trigger", /workflow_dispatch:/);
requireContract("release signing gate", /RELEASE_SIGNING_READY/);
requireContract("packaged smoke gate", /PACKAGED_SMOKE_READY/);
requireContract("literal true gate enforcement", /\$\{!gate\}[\s\S]*!=[\s\S]*true/);
requireContract("Windows signing material", /WINDOWS_CODESIGN_CERT_BASE64/);
requireContract("Windows timestamp signing", /signtool\.exe[\s\S]*\/tr\s+\$env:WINDOWS_CODESIGN_TIMESTAMP_URL/);
const windowsSigningStep = namedStepText(workflow, "Sign Windows Electron payload");
if (!/^\s*\$agentHostExe\s*=\s*Join-Path \$publish 'resources\/agent-host\/SkaiDesktop\.AgentHost\.exe'\s*$/m.test(windowsSigningStep) ||
    !/^\s*\$targets\s*=\s*@\(\(Join-Path \$publish 'Skai Desktop\.exe'\), \$agentHostExe\)\s*$/m.test(windowsSigningStep)) {
  errors.push("Current Windows signing step must target the exact desktop and Agent Host paths.");
}
const signatureCheck = windowsSigningStep.search(/^\s*if \(\$signature\.Status -ne 'Valid'\) \{ throw /m);
const checkoutCommit = windowsSigningStep.search(/^\s*\$checkoutCommit = \(git -C \$env:GITHUB_WORKSPACE rev-parse --verify 'HEAD\^\{commit\}'\)\.Trim\(\)\s*$/m);
const finalizeSignedReceipt = windowsSigningStep.search(/^\s*node scripts\/finalize-windows-provenance\.cjs \$publish --expected-commit \$checkoutCommit\s*$/m);
const finalizerFailure = windowsSigningStep.search(/^\s*if \(\$LASTEXITCODE -ne 0\) \{ throw 'Signed Windows provenance finalization failed\.' \}\s*$/m);
if (signatureCheck < 0 || checkoutCommit <= signatureCheck || finalizeSignedReceipt <= checkoutCommit || finalizerFailure <= finalizeSignedReceipt) {
  errors.push("Current Windows signing step must validate Authenticode and finalize the exact checkout provenance, in that order.");
}
if (/^\s*\$host\s*=/im.test(workflow)) errors.push("Windows signing must avoid the reserved Host variable.");
requireContract("Signed per-user NSIS installer is built", /package:windows:installer/);
requireContract("Installer and uninstaller signatures are verified", /SKAI_REQUIRE_SIGNED_INSTALLER:\s*'true'[\s\S]*Get-AuthenticodeSignature/);
requireContract("Root and desktop package versions match", { test: () => desktopPackage.version === currentVersion });
requireContract("Validated previous release runs upgrade smoke", /ref:\s+\$\{\{ steps\.release-version\.outputs\.previous-tag \}\}[\s\S]*smoke-windows-installer\.cjs/);
requireContract("Clean install, upgrade, uninstall evidence is published", /windows-install-lifecycle-evidence\.json/);
requireContract("Updater-enabled previous-version fixture exercises the local feed and installer", /smoke-windows-update-feed\.cjs/);
requireContract("Linux signing material", /RELEASE_GPG_PRIVATE_KEY/);
requireContract("Linux detached signature", /--detach-sign/);
requireContract("Electron release packaging job", /\n  electron:\s*\n\s+if:[^\n]*\n\s+name:\s+Package Electron/);
requireContract("Electron Windows and Linux matrix", /rid:\s+win-x64[\s\S]*rid:\s+linux-x64/);
requireContract("Electron packaged smoke gate", /smoke:electron:artifact/);
requireContract("Electron Windows signature evidence", /SIGNATURES-electron-win-x64\.txt/);
requireContract("Electron Linux signature evidence", /SIGNATURES-electron-linux-x64\.txt/);
requireContract("Linux updater-compatible AppImage build", /package:linux:appimage/);
requireContract("Windows updater metadata is attached", /dist\/installer\/win-x64\/latest\.yml/);
requireContract("Windows installer and Linux AppImage use validated filenames", /node scripts\/release-version\.cjs github[\s\S]*env\.SKAI_WINDOWS_INSTALLER[\s\S]*env\.SKAI_LINUX_APPIMAGE/);
requireContract("Linux updater metadata and AppImage are attached", /latest-linux\.yml[\s\S]*env\.SKAI_LINUX_APPIMAGE/);
requireContract("AppImage metadata validator checks artifact integrity", /validate-update-metadata\.cjs/);
requireContract("Electron release readiness gate", /ELECTRON_PACKAGED_READY/);
requireContract("Release waits for Electron packaging", /needs:\s*\[electron\]/);
requireContract("no legacy Uno packaging", { test: (text) => !/SkaiDesktop\.Native|NATIVE_MIGRATION_COMPLETE|\n  package:/.test(text) });
const candidateJob = workflow.replace(/\r\n/g, "\n").split("\n  candidate:\n")[1] || "";
const workflowEnv = workflow.replace(/\r\n/g, "\n").split(/\n(?=\S)/).find(section => section.startsWith("env:\n")) || "";
for (const flag of ["SIGNING_READY", "UNSIGNED_TEST"]) {
  const key = "CANDIDATE_" + flag + ":";
  const binding = "  " + key + " ${{ vars.RELEASE_" + flag + " }}";
  if (!workflowEnv.split("\n").includes(binding) || workflow.split(/\r?\n/).filter(line => line.trimStart().startsWith(key)).length !== 1)
    errors.push("Candidate requires a shared signing mode without step overrides: " + key);
}
const verifyJob = workflow.replace(/\r\n/g, "\n").split("\n  verify:\n")[1]?.split("\n  electron:\n")[0] || "";
if (!/^\s*run: node scripts\/release-candidate\.cjs check-mode\s*$/m.test(verifyJob) ||
    !/^\s*node scripts\/release-candidate\.cjs check-mode\s*$/m.test(namedStepText(candidateJob, "Require release gates")))
  errors.push("Release requires signing mode preflight before packaging and candidate preparation.");
const evidenceStep = namedStepText(candidateJob, "Require signed artifact evidence or label unsigned test assets");
if (!/^\s*if \[ "\$\{CANDIDATE_UNSIGNED_TEST:-\}" = 'true' \]; then\s*$/m.test(evidenceStep))
  errors.push("Candidate evidence must use the shared unsigned-test flag.");
const stagedStepOrder = [
  "actions/checkout@v4", "actions/download-artifact@v8", "Stage exactly this run and attempt",
  "Generate release checksums", "Seal unpublished candidate inventory", "actions/upload-artifact@v4",
];
const order = stagedStepOrder.map(marker => candidateJob.indexOf(marker));
const checkouts = [...candidateJob.matchAll(/actions\/checkout@/g)];
if (!/needs:\s*\[electron\]/.test(candidateJob) ||
    !candidateJob.includes("actions/checkout@v4\n        with:\n          persist-credentials: false") ||
    !/^\s*- uses: actions\/checkout@v4\s*$/m.test(candidateJob.split("steps:")[1]?.split("\n").slice(0,2).join("\n") || "") ||
    checkouts.length !== 1 || order.some((position,index) => position < 0 || (index > 0 && position <= order[index-1]))) {
  errors.push("Candidate must check out first, then download, stage, checksum, seal, and upload without another checkout.");
}
const releaseCoreTestStep = namedStepText(workflow, "Core tests");
const releaseLinuxDepsStep = namedStepText(workflow, "Install Linux sandbox and credential test dependencies");
if (!/^\s+shell:\s*bash\s*$/m.test(releaseCoreTestStep) || !/^\s+run:\s*xvfb-run -a bash scripts\/ci-with-disposable-secret-service\.sh npm test\s*$/m.test(releaseCoreTestStep)) {
  errors.push("Release Core tests must run inside the disposable unlocked Linux Secret Service.");
}
for (const packageName of ["dbus-daemon", "gnome-keyring", "libsecret-tools"]) {
  if (!releaseLinuxDepsStep.includes(packageName)) errors.push(`Release verify job must install ${packageName} for its Secret Service fixture.`);
}
for (const platform of ["win-x64","linux-x64"]) {
  const exact = "name: Skai-Desktop-electron-" + platform + "-${{ github.run_id }}-${{ github.run_attempt }}-${{ github.sha }}";
  requireContract("Download exact " + platform + " run/attempt", {test: text => text.includes(exact)});
}
if (/merge-multiple:\s*true|pattern:\s*Skai-Desktop-electron/.test(workflow)) errors.push("Candidate cannot merge artifact globs across attempts.");
requireContract("release signature evidence gate", /Require signed artifact evidence/);
requireContract("release requires lifecycle evidence", /missing clean Windows install\/upgrade\/uninstall evidence/);
requireContract("non-empty signature evidence check", /if \[ ! -s "\$signature" \]/);
requireContract("every-artifact signature evidence check", /required_signatures=\([\s\S]*SIGNATURES-electron-linux-x64\.txt[\s\S]*if \[ ! -s "\$signature" \]/);
requireContract("candidate main only", /if:\s*github\.ref == 'refs\/heads\/main'/);
requireContract("candidate upload", /skai-reviewed-candidate-/);
if (/softprops\/action-gh-release|gh\s+release\s+(create|upload|edit)|contents:\s*write|tags:\s*\[/.test(workflow)) errors.push("Candidate workflow must not publish or be triggered by tags.");
requireContract("checksum generation", /sha256sum/);

let installerSmoke = "";
try {
  installerSmoke = fs.readFileSync(installerSmokePath, "utf8");
} catch (error) {
  errors.push(`Unable to read scripts/smoke-windows-installer.cjs: ${error.message}`);
}
if (installerSmoke && !/Import-Module \$module -ErrorAction Stop[\s\S]*Get-AuthenticodeSignature/.test(installerSmoke)) {
  errors.push("Missing installer contract: Authenticode module is imported explicitly for signature evidence.");
}
if (installerSmoke && !/if \(!parsed\.status\) throw new Error\(/.test(installerSmoke)) {
  errors.push("Missing installer contract: absent Authenticode status fails the lifecycle smoke.");
}

let disposableSecretService = "";
try {
  disposableSecretService = fs.readFileSync(disposableSecretServicePath, "utf8");
} catch (error) {
  errors.push(`Unable to read scripts/ci-with-disposable-secret-service.sh: ${error.message}`);
}
let electronCi = "";
try {
  electronCi = fs.readFileSync(electronWorkflowPath, "utf8");
} catch (error) {
  errors.push(`Unable to read .github/workflows/electron-ci.yml: ${error.message}`);
}
const coreTestStep = namedStepText(electronCi, "Core tests");
const protocolSmokeStep = namedStepText(electronCi, "Smoke replacement protocol");
if (!/^\s+run:\s*xvfb-run -a bash scripts\/ci-with-disposable-secret-service\.sh npm test\s*$/m.test(coreTestStep)) {
  errors.push("Electron Core tests must run inside the disposable unlocked Linux Secret Service.");
}
if (!/^\s+run:\s*xvfb-run -a bash scripts\/ci-with-disposable-secret-service\.sh npm run smoke:agent-host\s*$/m.test(protocolSmokeStep)) {
  errors.push("The replacement protocol smoke must share the disposable Linux Secret Service fixture.");
}
for (const [label, pattern] of [
  ["fresh temporary HOME", /HOME=\"\$scratch\/home\"/],
  ["isolated XDG runtime", /XDG_RUNTIME_DIR=\"\$scratch\/runtime\"/],
  ["unlocked disposable GNOME keyring", /gnome-keyring-daemon --unlock --components=secrets/],
  ["fixture readiness probe", /disposable fixture probe[\s\S]*secret-tool lookup application skaidesktop-ci-fixture/],
  ["fixture probe verification and cleanup", /secret-tool store[\s\S]*secret-tool lookup[\s\S]*secret-tool clear/],
  ["no ambient GitHub credential", /Unexpected GitHub credential in the disposable keyring/],
  ["temporary fixture cleanup", /cleanup\(\)[\s\S]*rm -rf \"\$scratch\"[\s\S]*trap cleanup EXIT/],
]) {
  if (disposableSecretService && !pattern.test(disposableSecretService)) errors.push(`Missing disposable Secret Service contract: ${label}.`);
}

if (errors.length > 0) {
  console.error("Release workflow audit failed:");
  for (const error of errors) console.error(`- ${error}`);
  process.exit(1);
}

console.log("Release workflow audit passed (Electron-only, private main candidate, gated, signed-evidence contract).");
