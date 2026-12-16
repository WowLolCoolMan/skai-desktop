const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'skai-benchmark-host-'));
const names = ['settings', 'conversations', 'projects', 'undo', 'tasks', 'operations', 'memory', 'corpus', 'queue', 'scheduled'];
for (const name of names) fs.writeFileSync(path.join(root, `${name}.json`), name === 'settings' ? JSON.stringify({ endpoint: 'http://127.0.0.1:9/v1', model: 'fixture-default-model', modelProvider: 'Ollama' }) : '[]');
const exe = process.argv[2];
if (!exe) throw new Error('usage: node scripts/smoke-model-benchmark-host.cjs <agent-host-exe>');
const env = { ...process.env, SKAI_SKIP_LEGACY_DATA_MIGRATION: 'true' };
for (const name of names) env[`SRAI_${name.toUpperCase()}_PATH`] = path.join(root, `${name}.json`);
const child = spawn(exe, ['--stdio'], { cwd: path.dirname(exe), env, stdio: ['pipe', 'pipe', 'pipe'] });
let stdout = '';
let stderr = '';
child.stdout.on('data', (chunk) => { stdout += chunk.toString(); });
child.stderr.on('data', (chunk) => { stderr += chunk.toString(); });
const request = JSON.stringify({ v: 1, id: 'benchmark-smoke', method: 'model.benchmark', params: { provider: 'Ollama', endpoint: 'http://127.0.0.1:11434/v1', model: 'lfm3-omni:2b-q4_K_M', timeoutSeconds: 60 } });
child.stdin.write(`${request}\n`);
const timer = setTimeout(() => { child.kill(); console.error(JSON.stringify({ passed: false, error: 'benchmark timeout', stdout, stderr })); process.exit(1); }, 75_000);
child.stdout.on('data', () => {
  const line = stdout.split(/\r?\n/).find((value) => value.includes('"id":"benchmark-smoke"'));
  if (!line) return;
  clearTimeout(timer);
  try {
    const response = JSON.parse(line);
    if (!response.ok) throw new Error(response.error?.message ?? 'benchmark failed');
    const settingsPath = path.join(root, 'settings.json');
    const settings = JSON.parse(fs.readFileSync(settingsPath, 'utf8'));
    if (settings.model !== 'fixture-default-model' || settings.endpoint !== 'http://127.0.0.1:9/v1')
      throw new Error('benchmark changed the selected chat route');
    const saved = JSON.parse(fs.readFileSync(settingsPath + '.benchmark-history-v1', 'utf8'));
    if (!saved || Object.keys(saved).length !== 1) throw new Error('benchmark sample was not persisted');
    console.log(JSON.stringify({ passed: true, response: response.result, persistedKeys: Object.keys(saved).length, stderrBytes: stderr.length }));
    child.kill();
  } catch (error) {
    console.error(JSON.stringify({ passed: false, error: error.message, response: line }));
    child.kill();
    process.exitCode = 1;
  }
});
child.on('exit', () => { clearTimeout(timer); fs.rmSync(root, { recursive: true, force: true }); });
