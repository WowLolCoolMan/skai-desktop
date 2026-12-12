import type { MessageSource } from "../../app/types";

export type AnswerSourcesView = {
  messageId: string;
  projectId: string | null;
  sources: Array<MessageSource & { label: string; host: string; inert: boolean; capturedExcerpt: string }>;
};

const MAX_SOURCES = 8;
const MAX_TITLE = 120;
const MAX_URL = 512;
const MAX_SNIPPET = 320;
const MAX_EXCERPT = 1200;
const LOCAL_SOURCE_ID = /^lp_[0-9a-f]{32}$/;

function clean(value: unknown, max: number) {
  return typeof value === "string" ? value.replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, max) : "";
}

function cleanExcerpt(value: unknown, max: number) {
  return typeof value === "string" ? value.replace(/\r\n?/g, "\n").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "").trim().slice(0, max) : "";
}

function sourceHost(url: string) {
  try { return new URL(url).host || "Local reference"; } catch { return "Local reference"; }
}

export function mapAnswerSources(messageId: string, sources: readonly MessageSource[] | null | undefined, projectId: string | null = null): AnswerSourcesView {
  const seen = new Set<string>();
  const mapped: AnswerSourcesView["sources"] = [];
  for (const source of (sources ?? []).slice(0, MAX_SOURCES)) {
    const isLocal = source?.kind === "local";
    const title = clean(source?.title, MAX_TITLE) || "Untitled source";
    const url = clean(source?.url, MAX_URL);
    const snippet = clean(source?.snippet, MAX_SNIPPET);
    const key = isLocal ? `${source?.projectId}\u0000${source?.answerId}\u0000${source?.sourceId}` : `${title}\u0000${url}\u0000${snippet}`;
    if (seen.has(key)) continue;
    seen.add(key);
    // A local source is displayable only inside the project and answer that own it.
    // Identifiers and metadata never become a path or URL resolver input here.
    if (isLocal && (!projectId || source.projectId !== projectId || source.answerId !== messageId || !LOCAL_SOURCE_ID.test(source.sourceId ?? ""))) continue;
    const inert = isLocal || !/^https?:\/\//i.test(url);
    const state = ["current", "deleted", "excluded", "changed", "unavailable", "unknown"].includes(source?.state ?? "") ? source.state : (isLocal ? "unknown" : undefined);
    mapped.push({ title, url: isLocal ? "" : url, snippet, ...(isLocal ? { kind: "local" as const, sourceId: source.sourceId, projectId: source.projectId, answerId: source.answerId, state, revision: clean(source.revision, 80), line: Number.isSafeInteger(source.line) && Number(source.line) > 0 ? Number(source.line) : undefined } : { kind: "remote" as const }), capturedExcerpt: cleanExcerpt(source?.capturedExcerpt, MAX_EXCERPT), label: `Source ${mapped.length + 1}`, host: isLocal ? "Local project source" : sourceHost(url), inert });
  }
  return { messageId, projectId, sources: mapped };
}

function indentLiteral(value: string) {
  return value.replace(/\r\n?/g, "\n").split("\n").map((line) => `    ${line}`).join("\n");
}

function safeFilename(value: string) {
  const stem = clean(value, 72).normalize("NFKD").replace(/[^\w -]/g, "").trim().replace(/[ -]+/g, "-").toLowerCase();
  return `${stem || "answer"}.md`;
}

export function buildAnswerMarkdown(answer: string, view: AnswerSourcesView, includeExcerpts: boolean) {
  const lines = ["# Answer", "", indentLiteral(answer), "", "## Sources", ""];
  const remote = view.sources.filter((source) => source.kind !== "local");
  for (const source of remote) {
    lines.push(`- ${source.title}${source.url ? ` — ${source.url}` : ""}`);
    if (includeExcerpts && source.snippet) lines.push("", indentLiteral(`Preview: ${source.snippet}`));
  }
  const local = view.sources.filter((source) => source.kind === "local");
  if (includeExcerpts) {
    for (const source of local) {
      lines.push(indentLiteral(`Source: ${source.title}`));
      const stateText = source.state === "current" ? "Recorded current at last check; access was not revalidated for export"
        : source.state === "deleted" ? "Historical excerpt; original document was deleted"
          : source.state === "excluded" ? "Historical excerpt; project sources were excluded"
            : source.state === "changed" ? "Historical excerpt; document changed since capture"
              : source.state === "unavailable" ? "Historical excerpt; current document unavailable"
                : "Historical excerpt; current document status unknown";
      lines.push(indentLiteral(`State: ${stateText}`));
      if (Number.isSafeInteger(source.line) && Number(source.line) > 0) lines.push(indentLiteral(`Line: ${source.line}`));
      if (source.revision) lines.push(indentLiteral(`Captured revision: ${source.revision}`));
      if (source.capturedExcerpt) lines.push("", indentLiteral(source.capturedExcerpt));
    }
  }
  if (!remote.length && (!local.length || !includeExcerpts)) lines.push(local.length ? "Local source details and excerpts were omitted." : "No source references were attached to this answer.");
  lines.push("", "This Markdown file is a portable text snapshot. It does not grant access to local files or fetch any URLs.", "");
  return { fileName: safeFilename(view.messageId), markdown: lines.join("\n") };
}
