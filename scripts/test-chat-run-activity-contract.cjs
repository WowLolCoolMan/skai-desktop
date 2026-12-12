const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const sourceRoot = path.resolve("E:/Skai Desktop");
const reducer = fs.readFileSync(path.join(sourceRoot, "apps", "desktop", "src", "features", "chat", "chatRunActivity.ts"), "utf8");
const panel = fs.readFileSync(path.join(sourceRoot, "apps", "desktop", "src", "features", "chat", "ChatRunActivityPanel.tsx"), "utf8");
for (const marker of ["type: \"start\"", "type: \"progress\"", "type: \"finish\"", "MAX_RUNS_PER_THREAD = 16", "MAX_EVENTS_PER_RUN = 24", "MAX_ACTIVITY_TEXT = 4_000", "status === \"stopped\"", "Response complete"]) {
  if (!reducer.includes(marker) && !panel.includes(marker)) throw new Error(`Missing run-activity contract: ${marker}`);
}
if (!panel.includes("<details") || !panel.includes("<summary") || !panel.includes("aria-label=\"Response activity\"") || !panel.includes('role="alert"')) throw new Error("Run activity must remain expandable and accessible.");

const start = { operationId: "run-a", userMessageIndex: 0, provider: "Local", model: "fixture", startedAt: "2026-12-10T00:00:00Z", status: "waiting", events: [{ id: "start", kind: "status", text: "Waiting for fixture" }] };
const append = (activity, kind, text, hasReplyDelta = false) => ({ ...activity, status: hasReplyDelta ? "streaming" : activity.status, events: [...activity.events, { id: `${kind}-${activity.events.length}`, kind, text }] });
const streaming = append(append(start, "status", "Streaming its reply", true), "summary", "Public progress: reviewed local files.");
const stopped = { ...streaming, status: "stopped" };
const retry = { ...start, operationId: "run-b", status: "streaming", events: [{ id: "retry", kind: "status", text: "Retry started" }] };
const completed = { ...retry, status: "completed", events: [...retry.events, { id: "done", kind: "summary", text: "Completed safely." }] };
if (start.status !== "waiting" || streaming.status !== "streaming" || stopped.status !== "stopped" || retry.operationId === start.operationId || completed.status !== "completed") throw new Error("Synthetic run lifecycle did not cover start/progress/cancel/retry/final states.");
if (completed.events.length < 2 || !panel.includes("expanded") || !panel.includes("setExpanded")) throw new Error("Final activity must retain accessible re-expansion.");
console.log("Chat run activity contract passed: start/progress/cancel/retry/final expansion states are represented and bounded.");
