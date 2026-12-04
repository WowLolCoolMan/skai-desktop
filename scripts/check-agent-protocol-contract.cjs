const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const read = (relativePath) => fs.readFileSync(path.join(root, relativePath), "utf8");

const clientContracts = read("apps/desktop/shared/contracts.ts");
const hostLoop = read("services/agent-host/Protocol/AgentHostLoop.cs");
const dispatch = read("services/agent-host/Protocol/AgentHostLoop.Dispatch.cs");

const clientVersion = Number(clientContracts.match(/AGENT_PROTOCOL_VERSION\s*=\s*(\d+)\s+as\s+const/)?.[1]);
const hostVersion = Number(hostLoop.match(/ProtocolVersion\s*=\s*(\d+)\s*;/)?.[1]);
if (!Number.isInteger(clientVersion) || !Number.isInteger(hostVersion)) {
  throw new Error("Could not read the client/host protocol versions.");
}
if (clientVersion !== hostVersion) {
  throw new Error(`Client protocol v${clientVersion} does not match Agent Host v${hostVersion}.`);
}

const switchMethods = [...dispatch.matchAll(/^\s*"([^"]+)"\s*=>/gm)].map((match) => match[1]);
const runtimeHealth = dispatch.match(/new RuntimeHealth\(\s*"agent-host",\s*ProtocolVersion,\s*"ready",\s*\[(.*?)\]\)\)/s);
if (!runtimeHealth) throw new Error("Could not read the runtime.health capability list.");
const advertisedMethods = [...runtimeHealth[1].matchAll(/"([^"]+)"/g)].map((match) => match[1]);

const duplicates = (values) => values.filter((value, index) => values.indexOf(value) !== index);
const duplicateMethods = [...new Set([...duplicates(switchMethods), ...duplicates(advertisedMethods)])];
if (duplicateMethods.length) throw new Error(`Duplicate Agent Host protocol methods: ${duplicateMethods.join(", ")}`);

const missingHandlers = advertisedMethods.filter((method) => !switchMethods.includes(method));
if (missingHandlers.length) {
  const details = [
    missingHandlers.length ? `advertised without a dispatcher: ${missingHandlers.join(", ")}` : "",
  ].filter(Boolean).join("; ");
  throw new Error(`Agent Host capability contract drift (${details}).`);
}

const notAdvertised = switchMethods.filter((method) => !advertisedMethods.includes(method));
if (notAdvertised.length) {
  console.warn(`Agent protocol contract warning: ${notAdvertised.length} dispatcher methods are not advertised by runtime.health (${notAdvertised.join(", ")}).`);
}
console.log(`Agent protocol contract passed: v${clientVersion}; ${advertisedMethods.length} advertised methods have dispatchers.`);
