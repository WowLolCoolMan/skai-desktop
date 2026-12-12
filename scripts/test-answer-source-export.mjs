import assert from "node:assert/strict";
import { buildAnswerMarkdown, mapAnswerSources } from "../apps/desktop/src/features/chat/answerSourcesData.ts";

const answerId = "chat-a-3";
const local = {
  kind: "local", sourceId: "lp_79a4021b8f5e4294b2fd167a4d680f01", projectId: "project-a", answerId,
  title: "Station log", url: "file:///C:/private/notes.txt", snippet: "", state: "deleted",
  revision: "rev-2", line: 4, capturedExcerpt: "<script>do not run</script>\nhttps://untrusted.invalid/image.png",
};
const remote = { kind: "remote", title: "Reference", url: "https://example.test/article", snippet: "A public summary." };

const mapped = mapAnswerSources(answerId, [local, remote], "project-a");
assert.equal(mapped.sources.length, 2);
assert.equal(mapped.sources[0].url, "", "local path-like values must never become links");
assert.equal(mapped.sources[0].host, "Local project source");
assert.equal(mapAnswerSources(answerId, [local], "project-b").sources.length, 0, "foreign project sources are not shown");
assert.equal(mapAnswerSources("other-answer", [local], "project-a").sources.length, 0, "foreign answer sources are not shown");
assert.equal(mapAnswerSources(answerId, [{ ...local, sourceId: "../notes.txt" }], "project-a").sources.length, 0, "path-shaped ids are rejected");

const omitted = buildAnswerMarkdown("Answer body", mapped, false);
assert.match(omitted.fileName, /\.md$/);
assert.match(omitted.markdown, /https:\/\/example\.test\/article/, "existing remote citations remain in exports");
assert.doesNotMatch(omitted.markdown, /A public summary\./, "remote excerpts are opt-in while citation links remain");
assert.doesNotMatch(omitted.markdown, /Station log|rev-2|do not run|untrusted\.invalid/, "local labels and excerpt data require explicit opt-in");

const included = buildAnswerMarkdown("Answer body", mapped, true);
assert.match(included.markdown, /Historical excerpt; original document was deleted/);
assert.match(included.markdown, /Captured revision: rev-2/);
assert.match(included.markdown, /Preview: A public summary\./);
assert.match(included.markdown, /Station log/);
assert.match(included.markdown, /    <script>do not run<\/script>/, "document content is emitted as literal indented text");
assert.match(included.markdown, /    https:\/\/untrusted\.invalid\/image\.png/, "content URLs remain inert text");
assert.doesNotMatch(included.markdown, /file:\/\/C:/, "local file URLs are never exported");

const current = buildAnswerMarkdown("Answer", mapAnswerSources(answerId, [{ ...local, state: "current" }], "project-a"), true);
assert.match(current.markdown, /Recorded current at last check; access was not revalidated/);
const unknown = buildAnswerMarkdown("Answer", mapAnswerSources(answerId, [{ ...local, state: undefined }], "project-a"), true);
assert.match(unknown.markdown, /Historical excerpt; current document status unknown/);
console.log("Answer source export scope, opt-in, historical labels, inert content, and remote citations passed.");
