const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const source = fs.readFileSync(path.join(root, "apps/desktop/src/features/coding/useCodingWorkspace.ts"), "utf8");

assert.match(source, /const terminalGenerationRef = useRef\(0\)/);
assert.match(source, /const terminalOperationRef = useRef\(0\)/);
assert.match(source, /const terminalProjectRef = useRef<string \| null>\(null\)/);
assert.match(source, /const terminalSessionRef = useRef<string \| null>\(null\)/);
assert.match(source, /terminalGenerationRef\.current \+= 1;[\s\S]*terminalProjectRef\.current = project\.id;/, "switching projects invalidates terminal state");

const runStart = source.indexOf("const runTerminal = async");
const sessionStart = source.indexOf("const startTerminalSession = async", runStart);
assert.ok(runStart >= 0 && sessionStart > runStart, "command runner is present");
const runSource = source.slice(runStart, sessionStart);
assert.match(runSource, /const operationGeneration = terminalGenerationRef\.current/);
assert.match(runSource, /const operationId = \+\+terminalOperationRef\.current/);
assert.match(runSource, /const isCurrentOperation = \(\) => terminalGenerationRef\.current === operationGeneration/);
assert.match(runSource, /if \(!isCurrentOperation\(\)\) return;/, "late command results are ignored");

const writeStart = source.indexOf("const writeTerminalSession = async", sessionStart);
const closeStart = source.indexOf("const closeTerminalSession = async", writeStart);
assert.ok(writeStart >= 0 && closeStart > writeStart, "persistent session operations are present");
const sessionOps = source.slice(sessionStart, closeStart);
assert.match(sessionOps, /terminalSessionRef\.current = result\.sessionId/);
assert.match(sessionOps, /if \(!isCurrentOperation\(\)\) \{[\s\S]*project\.terminal\.close/,
  "a session created after a project switch is closed instead of attached to the new project");
assert.match(sessionOps, /terminalSessionRef\.current === sessionId/);
assert.match(sessionOps, /terminalProjectRef\.current === sessionProjectId/);
assert.match(sessionOps, /if \(!isCurrentOperation\(\)\) return false;/, "late terminal screen results are ignored");

const closeSource = source.slice(closeStart, source.indexOf("  return {", closeStart));
assert.match(closeSource, /const operationId = \+\+terminalOperationRef\.current/);
assert.match(closeSource, /if \(!isCurrentOperation\(\)\) return false;/);
assert.match(closeSource, /terminalSessionRef\.current = null/);

console.log("Coding terminal scope contract passed.");
