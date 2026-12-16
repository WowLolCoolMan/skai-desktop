async function invokeFunction(command, callback, args = []) {
  if (typeof callback !== "function") throw new TypeError("A fixed probe function is required.");
  if (!Array.isArray(args)) throw new TypeError("Probe arguments must be an array.");

  const page = await command("Runtime.evaluate", { expression: "window", returnByValue: false });
  const objectId = page.result?.objectId;
  if (!objectId) throw new Error("DevTools did not return a page object for the smoke probe.");

  try {
    const result = await command("Runtime.callFunctionOn", {
      objectId,
      functionDeclaration: callback.toString(),
      arguments: args.map((value) => ({ value })),
      awaitPromise: true,
      returnByValue: true,
      userGesture: true,
    });
    if (result.exceptionDetails) {
      throw new Error(result.exceptionDetails.text || result.exceptionDetails.exception?.description || "Renderer function call failed");
    }
    return result.result?.value;
  } finally {
    await command("Runtime.releaseObject", { objectId }).catch(() => {});
  }
}

function invokeFunctionFromRawCdp(command, callback, args) {
  return invokeFunction(async (method, params) => {
    const response = await command(method, params);
    if (response.error) throw new Error(response.error.message || "DevTools command failed.");
    if (!response.result) throw new Error("DevTools did not return a command result.");
    return response.result;
  }, callback, args);
}

module.exports = { invokeFunction, invokeFunctionFromRawCdp };
