/* Guard the renderer's first-load boundary. */
const fs = require("node:fs");
const path = require("node:path");

const assetsDir = path.resolve(process.env.SKAI_RENDERER_DIST ?? path.join("apps", "desktop", "dist"), "assets");
const maxStartupBytes = 750_000;
const maxMonacoBytes = 4_500_000;

function fail(message) {
  throw new Error(`[renderer-bundle] ${message}`);
}

if (!fs.existsSync(assetsDir)) fail(`renderer assets are missing: ${assetsDir}. Run npm run desktop:build first.`);

const assets = fs.readdirSync(assetsDir).map((name) => {
  const file = path.join(assetsDir, name);
  return { name, file, bytes: fs.statSync(file).size };
});
const startup = assets.filter((asset) => /^index-.*\.js$/.test(asset.name));
const monaco = assets.filter((asset) => /^monacoEditors-.*\.js$/.test(asset.name));
const monacoLanguage = assets.filter((asset) => /^(?:register|javascript)-.*\.js$/.test(asset.name));
if (startup.length === 0) fail("no hashed startup index JavaScript chunk was found");
if (monaco.length === 0) fail("no lazy Monaco editor chunk was found");
if (monacoLanguage.length === 0) fail("no lazy Monaco language chunk was found");

const startupBytes = startup.reduce((sum, asset) => sum + asset.bytes, 0);
if (startupBytes > maxStartupBytes) fail(`startup JavaScript is ${startupBytes} bytes; expected <= ${maxStartupBytes}`);

const startupSource = startup.map((asset) => fs.readFileSync(asset.file, "utf8")).join("\n");
if (/monaco-editor|monacoSetup|MonacoEnvironment/.test(startupSource)) {
  fail("startup JavaScript contains a Monaco implementation import; keep the editor behind monacoLazy.tsx");
}

const monacoBytes = monaco.reduce((sum, asset) => sum + asset.bytes, 0);
if (monacoBytes > maxMonacoBytes) fail(`lazy Monaco JavaScript is ${monacoBytes} bytes; expected <= ${maxMonacoBytes}`);

console.log(`[renderer-bundle] passed ${JSON.stringify({
  startupChunks: startup.map(({ name, bytes }) => ({ name, bytes })),
  startupBytes,
  monacoChunks: monaco.map(({ name, bytes }) => ({ name, bytes })),
  monacoBytes,
  monacoLanguageChunks: monacoLanguage.map(({ name, bytes }) => ({ name, bytes })),
  monacoLanguageBytes: monacoLanguage.reduce((sum, asset) => sum + asset.bytes, 0),
  maxStartupBytes,
  maxMonacoBytes,
})}`);
