#!/usr/bin/env node

/* Synthetic citation round trip. No network, profile, model, or user memory. */
const assert = require("node:assert/strict");
const https = require("node:https");
const http = require("node:http");
const { formatOfflineCitation, listOfflineSources, resolveOfflineSource } = require("../supportOfflineSources.cjs");

const failNetwork = () => { throw new Error("network access is forbidden in the offline source test"); };
https.request = failNetwork;
http.request = failNetwork;
global.fetch = failNetwork;

const sources = listOfflineSources();
assert.equal(sources.length, 3, "expected the reviewed source records and aggregate index");
for (const source of sources) {
  assert.match(source.id, /^support:\/\/offline-safety/);
  const urls = source.url
    ? [source.url]
    : (source.references ?? []).map(referenceId => resolveOfflineSource(referenceId)?.url).filter(Boolean);
  assert.ok(urls.length > 0 && urls.every(url => /^https:\/\//.test(url)), `source ${source.id} needs direct HTTPS references`);
  assert.ok(source.summary && source.use, `source ${source.id} needs an original summary and use boundary`);
}

const who = resolveOfflineSource("support://offline-safety/who-pfa");
const lifeline = resolveOfflineSource("support://offline-safety/988-help-someone");
assert.equal(who.publisher, "World Health Organization");
assert.equal(lifeline.publisher, "988 Suicide & Crisis Lifeline");
assert.match(formatOfflineCitation(who.id), /Psychological First Aid/);
assert.match(formatOfflineCitation(lifeline.id), /Help Someone Else/);
assert.match(formatOfflineCitation("support://offline-safety"), /Psychological First Aid/);
assert.match(formatOfflineCitation("support://offline-safety"), /Help Someone Else/);

assert.equal(resolveOfflineSource("support://offline-safety/fabricated"), null, "fabricated IDs must fail closed");
assert.equal(formatOfflineCitation("https://example.invalid/fabricated"), null, "external IDs must not resolve");
assert.equal(resolveOfflineSource({ toString: () => "support://offline-safety/who-pfa" }), null, "non-string IDs must fail closed");

const serialized = JSON.stringify(sources);
assert.doesNotMatch(serialized, /user|memory|conversation|prompt|secret/i, "index must not contain user-derived fields");
console.log("support offline source index passed: reviewed direct references -> citation formatting -> fabricated-ID rejection -> network-free/no-user-data contract");
