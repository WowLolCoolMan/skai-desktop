import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { mapAnswerSources } from "../apps/desktop/src/features/chat/answerSourcesData.ts";

const sourceA = { title: "Guide", url: "https://docs.example.test/a", snippet: "Answer A evidence" };
const sourceB = { title: "Guide", url: "https://docs.example.test/b", snippet: "Answer B evidence" };
const answerA = mapAnswerSources("answer-a", [sourceA, sourceA]);
const answerB = mapAnswerSources("answer-b", [sourceB]);
const empty = mapAnswerSources("answer-empty", []);
assert.equal(answerA.messageId, "answer-a");
assert.equal(answerA.sources.length, 1, "duplicate sources should collapse within an answer");
assert.equal(answerB.sources[0].snippet, "Answer B evidence");
assert.notEqual(answerA.sources[0].snippet, answerB.sources[0].snippet, "sources must stay scoped to their answer");
assert.equal(empty.sources.length, 0, "missing structured sources must not invent source state");

const bounded = mapAnswerSources("answer-bounded", [{ title: "T".repeat(300), url: "file:///local/reference", snippet: "S".repeat(500) }, ...Array.from({ length: 10 }, (_, index) => ({ title: `Source ${index}`, url: `https://example.test/${index}`, snippet: "ok" }))]);
assert.equal(bounded.sources.length, 8, "source count must be bounded");
assert.equal(bounded.sources[0].title.length, 120);
assert.equal(bounded.sources[0].snippet.length, 320);
assert.equal(bounded.sources[0].inert, true, "non-web references remain inert");
assert.equal(bounded.sources[0].host, "Local reference");

const chatMessage = await readFile(new URL("../apps/desktop/src/features/chat/ChatMessage.tsx", import.meta.url), "utf8");
assert.match(chatMessage, /mapAnswerSources\(messageId, message\.sources\)/);
assert.match(chatMessage, /<AnswerSources view=\{answerSources\} \/>/);
assert.doesNotMatch(chatMessage, /window\.open|target=\"_blank\"/);
console.log("Chat answer-source contract passed: bounded, answer-scoped, inert, and rendered only for structured sources.");
