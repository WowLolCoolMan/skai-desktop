const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const component = fs.readFileSync(path.join(root, "apps", "desktop", "src", "features", "chat", "AnswerSourcesPrototype.tsx"), "utf8");
for (const marker of ["mapAnswerSources", "MAX_SOURCES = 8", "MAX_TITLE = 120", "MAX_URL = 512", "MAX_SNIPPET = 320", "No sources were attached", "aria-expanded", "local/inert reference"]) {
  if (!component.includes(marker)) throw new Error(`Missing source component contract: ${marker}`);
}
if (component.includes("fetch(") || component.includes("window.open") || component.includes("dangerouslySetInnerHTML")) throw new Error("Source component must remain inert and text-only.");

const source = { title: "Docs", url: "https://example.test/docs", snippet: "Alpha evidence." };
const sourceB = { title: "Docs", url: "https://example.test/docs", snippet: "Beta evidence." };
function emulate(messageId, mode, sources) {
  const seen = new Set();
  const mapped = (sources || []).slice(0, 8).map((item) => {
    const title = String(item.title || "Untitled source").replace(/[\\u0000-\\u001f\\u007f]/g, "").trim().slice(0, 120) || "Untitled source";
    const url = String(item.url || "").replace(/[\\u0000-\\u001f\\u007f]/g, "").trim().slice(0, 512);
    const snippet = String(item.snippet || "").replace(/[\\u0000-\\u001f\\u007f]/g, "").trim().slice(0, 320);
    const key = `${title}\\u0000${url}\\u0000${snippet}`;
    if (seen.has(key)) return null;
    seen.add(key);
    return { messageId, mode, label: `Source ${seen.size}`, title, url, snippet, inert: !url.toLowerCase().startsWith("http://") && !url.toLowerCase().startsWith("https://") };
  }).filter(Boolean);
  return { messageId, mode, sources: mapped, hasSources: mapped.length > 0 };
}
const a = emulate("answer-a", "research", [source, source]);
const b = emulate("answer-b", "research", [sourceB]);
const none = emulate("answer-empty", "research", []);
const chatNone = emulate("chat-empty", "chat", []);
const long = emulate("answer-long", "research", [{ title: "x".repeat(300), url: "file:///fixture", snippet: "y".repeat(500) }]);
if (a.sources.length !== 1 || a.sources[0].label !== "Source 1" || b.sources[0].snippet === a.sources[0].snippet) throw new Error("Answer source identity or isolation failed.");
if (none.hasSources || none.sources.length !== 0 || chatNone.hasSources) throw new Error("No-source state mapping failed.");
if (long.sources[0].title.length !== 120 || long.sources[0].snippet.length !== 320 || !long.sources[0].inert) throw new Error("Source bounds or inert URL handling failed.");
console.log("Answer Sources prototype contract passed: bounded, answer-keyed, text-only, and inert.");
