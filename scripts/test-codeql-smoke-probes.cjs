const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const { invokeFunction, invokeFunctionFromRawCdp } = require("./lib/cdp-function-call.cjs");

test("fixed CDP probe passes supplied text as a structured argument", async () => {
  const payload = 'Task title: "Blue sky"\nKeep the second line.';
  const workflow = { nodes: [{ type: "synthetic-preview" }], enabled: true };
  const calls = [];
  const command = async (method, params) => {
    calls.push({ method, params });
    if (method === "Runtime.evaluate") return { result: { objectId: "synthetic-window" } };
    if (method === "Runtime.callFunctionOn") return { result: { value: { accepted: true } } };
    if (method === "Runtime.releaseObject") return {};
    throw new Error("Unexpected synthetic CDP method " + method);
  };
  const value = await invokeFunction(command, function (text, config) { return { text, config }; }, [payload, workflow]);
  assert.deepEqual(value, { accepted: true });
  assert.deepEqual(calls.map((call) => call.method), [
    "Runtime.evaluate",
    "Runtime.callFunctionOn",
    "Runtime.releaseObject",
  ]);
  assert.equal(calls[0].params.expression, "window");
  assert.equal(calls[1].params.arguments[0].value, payload);
  assert.deepEqual(calls[1].params.arguments[1].value, workflow);
  assert.equal(calls[1].params.functionDeclaration.includes(payload), false);
  assert.equal(calls[1].params.functionDeclaration.includes(JSON.stringify(workflow)), false);
  assert.equal(calls[1].params.userGesture, true);
});

test("CDP object is released when the renderer probe reports an exception", async () => {
  const calls = [];
  const command = async (method, params) => {
    calls.push(method);
    if (method === "Runtime.evaluate") return { result: { objectId: "synthetic-window" } };
    if (method === "Runtime.callFunctionOn") return { exceptionDetails: { text: "synthetic probe error" } };
    if (method === "Runtime.releaseObject") return {};
    throw new Error("Unexpected synthetic CDP method " + method);
  };
  await assert.rejects(invokeFunction(command, function () {}, []), /synthetic probe error/);
  assert.deepEqual(calls, ["Runtime.evaluate", "Runtime.callFunctionOn", "Runtime.releaseObject"]);
});

test("the probe helper rejects missing functions and releases missing target objects safely", async () => {
  await assert.rejects(invokeFunction(async () => ({ result: {} }), null, []), /fixed probe function/);
  await assert.rejects(invokeFunction(async () => ({ result: {} }), function () {}, []), /page object/);
});

test("the alerted smoke sites use fixed probes and structured values", () => {
  const read = (name) => fs.readFileSync(path.join(__dirname, name), "utf8");
  const benchmark = read("smoke-benchmark-electron.cjs");
  const image = read("smoke-chat-comfy-image-renderer.cjs");
  const accessibility = read("smoke-electron-accessibility.cjs");

  assert.match(benchmark, /evaluateFunction\(socket, function \(prompt\)[\s\S]*?\}, \[prompt\]\);/);
  assert.match(benchmark, /function \(conversationId\)[\s\S]*?\}, \[task\.conversationId\]\);/);
  assert.match(benchmark, /function \(splitTab\)[\s\S]*?\}, \[splitTab\]\);/);
  assert.match(benchmark, /function \(taskTitle, buttonLabel\)[\s\S]*?\}, \[task\.title, buttonLabel\]\);/);
  assert.match(benchmark, /function \(projectId\)[\s\S]*?\}, \[projectId\]\);/);
  assert.match(benchmark, /function \(probeScript\)[\s\S]*?\}, \[gameProbeScript\]\);/);
  assert.doesNotMatch(benchmark, /JSON\.stringify\((?:prompt|task\.conversationId|splitTab|task\.title|buttonLabel|projectId|gameProbeScript)\)/);

  assert.match(image, /function \(modeLabel, prompt\)[\s\S]*?\}, \[mode === "Coding Agent" \? "Message your coding agent" : "Message your model", prompt\]\);/);
  assert.match(image, /window.__imageWorkflow=JSON\.parse\(document\.querySelector\("#fixture-workflow"\)\.textContent\)/);
  assert.match(image, /workflow, mode\)[\s\S]*?\}, \[workflow, "Coding Agent"\]\);/);
  assert.match(image, /function \(prompt\)[\s\S]*?\}, \[retryPrompt\]\);/);
  assert.match(image, /function \(threadId\)[\s\S]*?\}, \[threadId\]\);/);
  assert.doesNotMatch(image, /JSON\.stringify\((?:prompt|workflow|mode|retryPrompt|threadId)\)/);

  assert.match(accessibility, /callFunction\(async function \(textSizeSetup\)[\s\S]*?\}, \[largeTextSetup\]\)/);
  assert.match(accessibility, /sample\.ratio < 4\.5/);
  assert.match(accessibility, /requiresNativeSync = window\.skaiAgent\?\.window\?\.platform === "win32"/);
});

test("all three protected scripts remain bounded to these local smoke entry points", () => {
  const read = (name) => fs.readFileSync(path.join(__dirname, name), "utf8");
  for (const file of [
    "smoke-benchmark-electron.cjs",
    "smoke-chat-comfy-image-renderer.cjs",
    "smoke-electron-accessibility.cjs",
  ]) {
    assert.ok(read(file).includes("Runtime.evaluate"), file + " retains fixed read probes");
  }
});

test("image smoke unwraps raw CDP envelopes and releases the renderer handle", async () => {
  const calls = [];
  const command = async (method, params) => {
    calls.push({ method, params });
    if (method === "Runtime.evaluate") return { id: 1, result: { result: { objectId: "window-1" } } };
    if (method === "Runtime.callFunctionOn") return { id: 2, result: { result: { value: "ready" } } };
    if (method === "Runtime.releaseObject") return { id: 3, result: {} };
    throw new Error("Unexpected fixture method");
  };
  const result = await invokeFunctionFromRawCdp(command, function (state) { return state; }, ["ready"]);
  assert.equal(result, "ready");
  assert.deepEqual(calls.map(({ method }) => method), ["Runtime.evaluate", "Runtime.callFunctionOn", "Runtime.releaseObject"]);
  assert.deepEqual(calls[1].params.arguments, [{ value: "ready" }]);
  assert.deepEqual(calls[2].params, { objectId: "window-1" });

  calls.length = 0;
  const failsOnProbe = async (method, params) => {
    if (method === "Runtime.callFunctionOn") return { id: 2, error: { message: "synthetic CDP failure" } };
    return command(method, params);
  };
  await assert.rejects(invokeFunctionFromRawCdp(failsOnProbe, function () {}), /synthetic CDP failure/);
  assert.deepEqual(calls.map(({ method }) => method), ["Runtime.evaluate", "Runtime.releaseObject"]);
  const image = fs.readFileSync(path.join(__dirname, "smoke-chat-comfy-image-renderer.cjs"), "utf8");
  assert.match(image, /=> invokeFunctionFromRawCdp\(cdp, callback, args\)/);
});