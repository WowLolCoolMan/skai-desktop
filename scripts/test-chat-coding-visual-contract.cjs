"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const read = (name) => fs.readFileSync(path.join(__dirname, "..", "apps", "desktop", "src", "features", "chat", name), "utf8");

const activity = read("ChatThreadActivity.tsx");
assert.match(activity, /<details className="thread-run-current" open=\{/);
assert.match(activity, /<details className="thread-activity-timeline">/);
assert.match(activity, /<details className="thread-dependency-graph">/);
assert.ok(activity.indexOf('<details className="thread-run-current"') < activity.indexOf('<details className="thread-activity-timeline"'));
assert.match(activity, /onTaskAction\(task\.id, "cancel"\)/);
assert.match(activity, /onTaskAction\(task\.id, "retry"\)/);

const chat = read("ChatPage.tsx");
assert.doesNotMatch(chat, /className="coding-mode-badge"/);
assert.match(chat, /className="section-kicker"\}[\s\S]*CODING AGENT|className="section-kicker">\{temporaryChat \? "TEMPORARY CHAT" : isCodingAgent \? "CODING AGENT"/);
assert.match(chat, /isCodingAgent && threadTasks\.length > 0 && <section className="chat-activity-inline"/);
console.log("Chat/Coding visual source contracts passed.");
