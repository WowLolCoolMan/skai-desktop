import assert from "node:assert/strict";
import { formatModelFitAdmissionMessage } from "./model-fit-admission-message.mjs";

const fits = formatModelFitAdmissionMessage({ state: "fits", confidence: "estimated" });
assert.match(fits, /Fits together \(estimated\)/);
assert.match(fits, /does not mean this work can start now/);
assert.match(fits, /Next: start it from its normal work area/);
assert.doesNotMatch(fits, /swap|replace a model/i);

const unknown = formatModelFitAdmissionMessage({ state: "unknown", confidence: "unknown" });
assert.match(unknown, /local telemetry or role memory\/placement estimates are missing, stale, or incomplete/);
assert.match(unknown, /cannot confirm these roles fit together or can start now/);
assert.match(unknown, /Next: queue this work for local review/);
assert.match(unknown, /without starting or changing models/);
assert.doesNotMatch(unknown, /swap|replace a model/i);

const pressure = formatModelFitAdmissionMessage({ state: "pressure" });
assert.match(pressure, /Next: queue this work for local review/);
assert.match(pressure, /without starting or changing models/);

console.log("PASS Model Fit admission wording distinguishes fit from start, explains unknowns, and names one safe next action.");