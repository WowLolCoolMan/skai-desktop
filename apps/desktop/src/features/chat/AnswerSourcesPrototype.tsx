import { useState } from "react";

export type AnswerSourcePrototype = {
  title: string;
  url: string;
  snippet: string;
};

export type AnswerSourcesView = {
  messageId: string;
  mode: "research" | "chat";
  sources: Array<AnswerSourcePrototype & { label: string; host: string; inert: boolean }>;
  hasSources: boolean;
};

const MAX_SOURCES = 8;
const MAX_TITLE = 120;
const MAX_URL = 512;
const MAX_SNIPPET = 320;

function clean(value: unknown, max: number) {
  return typeof value === "string" ? value.replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, max) : "";
}

function sourceHost(url: string) {
  try { return new URL(url).host || "Local reference"; } catch { return "Local reference"; }
}

export function mapAnswerSources(messageId: string, mode: "research" | "chat", sources: readonly AnswerSourcePrototype[] | null | undefined): AnswerSourcesView {
  const seen = new Set<string>();
  const mapped = (sources ?? []).slice(0, MAX_SOURCES).map((source) => {
    const title = clean(source?.title, MAX_TITLE) || "Untitled source";
    const url = clean(source?.url, MAX_URL);
    const snippet = clean(source?.snippet, MAX_SNIPPET);
    const key = `${title}\u0000${url}\u0000${snippet}`;
    if (seen.has(key)) return null;
    seen.add(key);
    const inert = !/^https?:\/\//i.test(url);
    return { title, url, snippet, label: `Source ${seen.size}`, host: sourceHost(url), inert };
  }).filter((source): source is AnswerSourcesView["sources"][number] => Boolean(source));
  return { messageId, mode, sources: mapped, hasSources: mapped.length > 0 };
}

export function AnswerSourcesPrototype({ view }: { view: AnswerSourcesView }) {
  const [expanded, setExpanded] = useState(false);
  if (!view.hasSources) return view.mode === "research" ? <p className="answer-sources-empty" role="status">No sources were attached to this answer.</p> : null;
  return <section className="answer-sources-prototype" aria-label={`Sources for answer ${view.messageId}`}>
    <button type="button" aria-expanded={expanded} onClick={() => setExpanded((value) => !value)}>{view.sources.length} source{view.sources.length === 1 ? "" : "s"} · {expanded ? "Hide details" : "Show sources"}</button>
    {expanded && <ol>{view.sources.map((source) => <li key={`${view.messageId}-${source.label}`}><strong>{source.label} · {source.title}</strong><small>{source.host}{source.inert ? " · local/inert reference" : ""}</small>{source.snippet && <p>{source.snippet}</p>}</li>)}</ol>}
  </section>;
}
