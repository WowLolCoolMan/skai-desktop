const assert = require("node:assert/strict");
const { registerUpdateIpc } = require("../apps/desktop/electron/update-ipc.cjs");

async function verify() {
  const calls = new Map(), opened = [];
  const allowed = [
    "https://developers.openai.com/siwc/token-sharing-open-source",
    "https://platform.openai.com/docs/api-reference/authentication",
    "https://code.claude.com/docs/en/legal-and-compliance#authentication-and-credential-use",
  ];
  registerUpdateIpc({
    ipcMain: { handle: (name, call) => calls.set(name, call) },
    BrowserWindow: { fromWebContents: (id) => id === "test-window" },
    shell: { openExternal: async (url) => { opened.push(url); } },
  });
  const open = (url, sender = "test-window") => calls.get("updates:open")({ sender }, url);
  for (const url of allowed) assert.equal(await open(url), true);
  for (const url of [
    allowed[0] + "?redirect=https%3A%2F%2Fexample.invalid",
    allowed[1].replace("https:", "http:"),
    allowed[2].replace("code.claude.com", "username:password@code.claude.com"),
    allowed[2].replace("code.claude.com", "code.claude.com.example.invalid"),
    "https://developers.openai.com/other",
    "https://platform.openai.com/account/api-keys",
    "https://code.claude.com/",
  ]) assert.equal(await open(url), false, url);
  assert.equal(await open(allowed[0], "not-a-browser-window"), false);
  assert.deepEqual(opened, allowed);
  console.log("Exact provider guide links passed: 3 permitted and 8 refused.");
}

verify().catch((error) => { console.error(error); process.exitCode = 1; });
