'use strict';
const fs = require('node:fs');
const path = require('node:path');

function stable(version) {
  if (typeof version !== 'string' || !/^(0|[1-9]\d{0,8})\.(0|[1-9]\d{0,8})\.(0|[1-9]\d{0,8})$/.test(version))
    throw new Error('Release requires a canonical stable SemVer');
  return version;
}
const windowsInstaller = version => `Skai-Desktop-${stable(version)}-Setup-x64.exe`;
const linuxAppImage = version => `Skai-Desktop-${stable(version)}-x64.AppImage`;
function metadata(version, desktopVersion) {
  stable(version);
  if (desktopVersion !== version) throw new Error('Root and desktop release versions differ');
  const [major, minor, patch] = version.split('.').map(Number);
  if (patch === 0) throw new Error('First patch of a series needs an explicit reviewed previous-release policy');
  return { version, previousVersion: `${major}.${minor}.${patch - 1}`, windowsInstaller: windowsInstaller(version), linuxAppImage: linuxAppImage(version) };
}
function read(root = path.resolve(__dirname,'..')) {
  const readVersion = file => JSON.parse(fs.readFileSync(path.join(root,file),'utf8')).version;
  return metadata(readVersion('package.json'),readVersion('apps/desktop/package.json'));
}
function assertInstallerName(file, version) {
  if (path.basename(file) !== windowsInstaller(version)) throw new Error('Windows installer filename does not match the reviewed release version');
}
function assertFeedVersion(feed, version) {
  const name = windowsInstaller(version);
  if (feed?.version !== version || feed.path !== name || feed.files?.length !== 1 || feed.files[0]?.url !== name)
    throw new Error('Windows updater feed target does not match the reviewed installer/version');
}
if (require.main === module) {
  const m = read();
  const [mode] = process.argv.slice(2);
  if (mode !== 'github' || !process.env.GITHUB_ENV || !process.env.GITHUB_OUTPUT) throw new Error('expected a GitHub Actions metadata output context');
  fs.appendFileSync(process.env.GITHUB_ENV, [
    `SKAI_CANDIDATE_VERSION=${m.version}`, `SKAI_PREVIOUS_VERSION=${m.previousVersion}`,
    `SKAI_WINDOWS_INSTALLER=${m.windowsInstaller}`, `SKAI_LINUX_APPIMAGE=${m.linuxAppImage}`,
    '',
  ].join('\n'));
  fs.appendFileSync(process.env.GITHUB_OUTPUT, `previous-tag=v${m.previousVersion}\n`);
}
module.exports={ stable,windowsInstaller,linuxAppImage,metadata,read,assertInstallerName,assertFeedVersion };
