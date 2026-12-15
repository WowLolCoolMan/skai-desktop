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
const [releaseMajor, releaseMinor, releasePatch] = packageJson.version.split(".").map(Number);
const currentVersion = packageJson.version;
const previousVersion = `${releaseMajor}.${releaseMinor}.${releasePatch - 1}`;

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

requireContract("tag-triggered release workflow", /tags:\s*\[['\"]v\*['\"]\]/);
requireContract("diagnostic manual dispatch trigger", /workflow_dispatch:/);
requireContract("tag-only release job", /if:\s*startsWith\(github\.ref,\s*['\"]refs\/tags\/['\"]\)/);
requireContract("release signing gate", /RELEASE_SIGNING_READY/);
requireContract("packaged smoke gate", /PACKAGED_SMOKE_READY/);
requireContract("literal true gate enforcement", /\$\{!gate\}[\s\S]*!=[\s\S]*true/);
requireContract("Windows signing material", /WINDOWS_CODESIGN_CERT_BASE64/);
requireContract("Windows timestamp signing", /signtool\.exe[\s\S]*\/tr\s+\$env:WINDOWS_CODESIGN_TIMESTAMP_URL/);
requireContract("Windows executable and Agent Host are signed", /targets\s*=\s*@\(\(Join-Path \$publish 'Skai Desktop\.exe'\), \$host\)/);
requireContract("Windows manifest hashes refresh after signing", /artifact-manifest\.json[\s\S]*manifest\.files\.executable[\s\S]*manifest\.files\.agentHost[\s\S]*Get-FileHash/);
requireContract("Signed per-user NSIS installer is built", /package:windows:installer/);
requireContract("Installer and uninstaller signatures are verified", /SKAI_REQUIRE_SIGNED_INSTALLER:\s*'true'[\s\S]*Get-AuthenticodeSignature/);
requireContract("Root and desktop package versions match", { test: () => desktopPackage.version === currentVersion });
requireContract("Previous release installer is used for upgrade smoke", new RegExp(`ref:\\s+v${previousVersion.replaceAll(".", "\\.")}[\\s\\S]*smoke-windows-installer\\.cjs`));
requireContract("Clean install, upgrade, uninstall evidence is published", /windows-install-lifecycle-evidence\.json/);
requireContract("Updater-enabled previous-version fixture exercises the local feed and installer", /smoke-windows-update-feed\.cjs/);
requireContract("Linux signing material", /RELEASE_GPG_PRIVATE_KEY/);
requireContract("Linux detached signature", /--detach-sign/);
requireContract("Electron release packaging job", /\n  electron:\s*\n\s+name:\s+Package Electron/);
requireContract("Electron Windows and Linux matrix", /rid:\s+win-x64[\s\S]*rid:\s+linux-x64/);
requireContract("Electron packaged smoke gate", /smoke:electron:artifact/);
requireContract("Electron Windows signature evidence", /SIGNATURES-electron-win-x64\.txt/);
requireContract("Electron Linux signature evidence", /SIGNATURES-electron-linux-x64\.txt/);
requireContract("Linux updater-compatible AppImage build", /package:linux:appimage/);
requireContract("Windows updater metadata is attached", /dist\/installer\/win-x64\/latest\.yml/);
requireContract("Windows installer and Linux AppImage use the package version", { test: (text) => text.includes(`Skai-Desktop-${currentVersion}-Setup-x64.exe`) && text.includes(`Skai-Desktop-${currentVersion}-x64.AppImage`) });
requireContract("Linux updater metadata and AppImage are attached", new RegExp(`latest-linux\\.yml[\\s\\S]*Skai-Desktop-${currentVersion.replaceAll(".", "\\.")}-x64\\.AppImage`));
requireContract("AppImage metadata validator checks artifact integrity", /validate-update-metadata\.cjs/);
requireContract("Electron release readiness gate", /ELECTRON_PACKAGED_READY/);
requireContract("Release waits for Electron packaging", /needs:\s*\[electron\]/);
requireContract("no legacy Uno packaging", { test: (text) => !/SkaiDesktop\.Native|NATIVE_MIGRATION_COMPLETE|\n  package:/.test(text) });
const releaseCoreTestStep = namedStepText(workflow, "Core tests");
const releaseLinuxDepsStep = namedStepText(workflow, "Install Linux sandbox and credential test dependencies");
if (!/^\s+shell:\s*bash\s*$/m.test(releaseCoreTestStep) || !/^\s+run:\s*bash scripts\/ci-with-disposable-secret-service\.sh npm test\s*$/m.test(releaseCoreTestStep)) {
  errors.push("Release Core tests must run inside the disposable unlocked Linux Secret Service.");
}
for (const packageName of ["dbus-daemon", "gnome-keyring", "libsecret-tools"]) {
  if (!releaseLinuxDepsStep.includes(packageName)) errors.push(`Release verify job must install ${packageName} for its Secret Service fixture.`);
}
requireContract("Release downloads Electron artifacts", /pattern:\s+Skai-Desktop-\*/);
requireContract("release signature evidence gate", /Require signed artifact evidence/);
requireContract("release requires lifecycle evidence", /missing clean Windows install\/upgrade\/uninstall evidence/);
requireContract("non-empty signature evidence check", /if \[ ! -s "\$signature" \]/);
requireContract("every-artifact signature evidence check", /required_signatures=\([\s\S]*SIGNATURES-electron-linux-x64\.txt[\s\S]*if \[ ! -s "\$signature" \]/);
requireContract("release contents write permission", /contents:\s*write/);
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
if (!/^\s+run:\s*bash scripts\/ci-with-disposable-secret-service\.sh npm test\s*$/m.test(coreTestStep)) {
  errors.push("Electron Core tests must run inside the disposable unlocked Linux Secret Service.");
}
if (!/^\s+run:\s*bash scripts\/ci-with-disposable-secret-service\.sh npm run smoke:agent-host\s*$/m.test(protocolSmokeStep)) {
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

console.log("Release workflow audit passed (Electron-only, tag-only, gated, signed-evidence contract).");
