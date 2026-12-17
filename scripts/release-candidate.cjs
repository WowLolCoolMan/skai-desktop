'use strict';
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const {read,windowsInstaller,linuxAppImage} = require('./release-version.cjs');
const manifestName = 'candidate-manifest.json';
const repo = 'WowLolCoolMan/skai-desktop';
const hex = /^[0-9a-f]{64}$/;
const oid = /^[0-9a-f]{40}$/;
const decimal = /^[1-9]\d{0,19}$/;
const fail = (yes, message) => { if (!yes) throw new Error(message); };
const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim();

function signedMode(env) {
  const { CANDIDATE_SIGNING_READY: ready, CANDIDATE_UNSIGNED_TEST: testing } = env;
  const valid = flag => flag === undefined || flag === '' || flag === 'false' || flag === 'true';
  fail(valid(ready) && valid(testing) && ((ready === 'true') !== (testing === 'true')),
    'select exactly one signing mode with literal true; disable the other with false or unset it');
  return ready === 'true';
}

// Check the workflow's evidence contract, not the actual cryptographic signatures.
function checkSummary(evidence, id) {
  const summary = evidence.get('SIGNATURES.txt');
  if (!id.signed) {
    fail(summary.equals(Buffer.from('UNSIGNED TEST RELEASE: artifacts are not trusted publisher-signed.\n')),
      'unsigned signing evidence must carry the exact test warning');
    return;
  }
  const windows = evidence.get('SIGNATURES-electron-win-x64.txt');
  const linux = evidence.get('SIGNATURES-electron-linux-x64.txt');
  fail(!summary.includes('UNSIGNED TEST RELEASE') && summary.equals(Buffer.concat([windows,linux])),
    'combined signing evidence must match both platform reports');
  const rows = windows.toString('utf8').split(/\r?\n/).filter(line => /^(file|status)=/.test(line));
  const targets = ['Skai Desktop.exe','SkaiDesktop.AgentHost.exe',windowsInstaller(id.version)];
  fail(rows.join('\n') === targets.map(file => 'file='+file+'\nstatus=Valid').join('\n'),
    'Windows signing evidence must report all three targets as Valid');
}

function names(version, signed) {
  const setup = windowsInstaller(version), appImage = linuxAppImage(version);
  return [
    'Skai-Desktop-electron-win-x64.zip', 'Skai-Desktop-electron-linux-x64.tar.gz',
    setup, appImage,
    'latest.yml', 'latest-linux.yml', 'windows-install-lifecycle-evidence.json',
    'SHA256SUMS.txt', 'SHA256SUMS-electron-win-x64.txt', 'SHA256SUMS-electron-linux-x64.txt',
    'SIGNATURES.txt',
    ...(signed ? ['SIGNATURES-electron-win-x64.txt', 'SIGNATURES-electron-linux-x64.txt',
      'Skai-Desktop-electron-linux-x64.tar.gz.asc', appImage + '.asc'] : ['SIGNATURES-electron-win-x64.txt']),
  ].sort();
}
function identity(id) {
  fail(id.schema === 1 && id.repository === repo && oid.test(id.commit) && oid.test(id.tree) &&
    decimal.test(id.run) && decimal.test(id.attempt) && id.tag === 'v' + id.version &&
    typeof id.signed === 'boolean', 'invalid candidate identity');
}
function hash(file) {
  const fd = fs.openSync(file, 'r');
  try {
    const h = createHash('sha256'), b = Buffer.alloc(1024*1024); let n;
    while ((n = fs.readSync(fd, b)) !== 0) h.update(b.subarray(0, n));
    return h.digest('hex');
  } finally { fs.closeSync(fd); }
}
function inventory(dir,id,alreadySealed) {
  dir = fs.realpathSync(dir);
  const expected = names(id.version,id.signed);
  const files = fs.readdirSync(dir).filter(n => !(alreadySealed && n === manifestName)).sort();
  fail(JSON.stringify(files) === JSON.stringify(expected), 'unexpected or missing candidate payload');
  const evidence = new Map();
  const entries = files.map(name => {
    const file = path.join(dir,name), st = fs.lstatSync(file);
    fail(st.isFile() && !st.isSymbolicLink() && st.size > 0 && fs.realpathSync(file) === file, 'unsafe or empty candidate asset: ' + name);
    if (name.startsWith('SIGNATURES')) {
      fail(st.size <= 128*1024, 'oversized signing evidence: ' + name);
      const bytes = fs.readFileSync(file);
      evidence.set(name, bytes);
      return {name, size: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex')};
    }
    return {name, size: st.size, sha256: hash(file)};
  });
  checkSummary(evidence,id);
  return entries;
}
function seal(dir,id) {
  identity(id);
  const doc = { ...id, files: inventory(dir,id,false) };
  fs.writeFileSync(path.join(dir,manifestName), JSON.stringify(doc,null,2)+'\n', {flag:'wx'});
  return hash(path.join(dir,manifestName));
}
function verify(dir,approved,resolvedTag) {
  identity(approved);
  fail(approved.signed === true && hex.test(approved.manifestSha256), 'signed independent approval with manifest SHA-256 required');
  fail(resolvedTag === approved.commit, 'tag does not resolve to the approved source commit');
  const m = path.join(dir,manifestName), st = fs.lstatSync(m);
  fail(st.isFile() && !st.isSymbolicLink() && st.size < 65536 && hash(m) === approved.manifestSha256, 'candidate receipt substitution');
  const actual = JSON.parse(fs.readFileSync(m,'utf8'));
  identity(actual);
  for (const k of ['repository','run','attempt','commit','tree','version','tag','signed'])
    fail(actual[k] === approved[k], 'wrong candidate ' + k);
  fail(JSON.stringify(actual.files) === JSON.stringify(inventory(dir,actual,true)), 'asset bytes do not match the reviewed receipt');
  return { tag:actual.tag, commit:actual.commit, files:actual.files, published:false };
}
if (require.main === module) {
  try {
    const [mode,dir,approvedPath] = process.argv.slice(2);
    fail(mode === 'check-mode' || dir, 'usage: check-mode | seal DIR | verify DIR TRUSTED_APPROVAL_JSON');
    if (mode === 'check-mode') {
      signedMode(process.env);
    } else if (mode === 'seal') {
      const version = read().version;
      const env = process.env;
      const signed = signedMode(env);
      fail(git('rev-parse','HEAD') === env.CANDIDATE_SHA, 'checkout does not match candidate SHA');
      const id = {schema:1, repository:env.CANDIDATE_REPOSITORY, run:env.CANDIDATE_RUN, attempt:env.CANDIDATE_ATTEMPT,
        commit:env.CANDIDATE_SHA, tree:git('rev-parse','HEAD^{tree}'), version, tag:'v'+version,
        signed};
      console.log(seal(dir,id));
    } else {
      fail(mode === 'verify' && approvedPath, 'verification requires trusted approval JSON');
      const approval = JSON.parse(fs.readFileSync(approvedPath,'utf8'));
      identity(approval);
      names(approval.version,approval.signed);
      const commit = git('rev-parse','--verify','refs/tags/'+approval.tag+'^{commit}');
      fail(git('rev-parse',commit+'^{tree}') === approval.tree,'local tag tree does not match approval');
      console.log(JSON.stringify(verify(dir,approval,commit)));
    }
  } catch (err) { console.error('HOLD: ' + err.message); process.exitCode=2; }
}
module.exports = {seal,verify,names};
