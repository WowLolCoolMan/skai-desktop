import { useState } from "react";
import type { AnswerSourcesView } from "./answerSourcesData";
import { buildAnswerMarkdown } from "./answerSourcesData";

export function AnswerSources({ view, answer }: { view: AnswerSourcesView; answer: string }) {
  const [expanded, setExpanded] = useState(false);
  const [includeExcerpts, setIncludeExcerpts] = useState(false);
  if (!view.sources.length) return null;
  const exportAnswer = () => {
    const result = buildAnswerMarkdown(answer, view, includeExcerpts);
    const url = URL.createObjectURL(new Blob([result.markdown], { type: "text/markdown;charset=utf-8" }));
    const anchor = document.createElement("a"); anchor.href = url; anchor.download = result.fileName; anchor.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1_000);
  };
  return <section className="answer-sources" aria-label={`Sources for answer ${view.messageId}`}>
    <button type="button" aria-expanded={expanded} onClick={() => setExpanded((value) => !value)}>{view.sources.length} source{view.sources.length === 1 ? "" : "s"} · {expanded ? "Hide details" : "Show sources"}</button>
    {expanded && <><ol>{view.sources.map((source) => <li key={`${view.projectId ?? "chat"}-${view.messageId}-${source.sourceId ?? source.label}`}><strong>{source.label} · {source.title}</strong><small>{source.kind === "local" ? source.state === "current" ? "Current at last check · access not revalidated" : `Historical excerpt · ${source.state ?? "state unknown"}` : `${source.host}${source.inert ? " · reference only" : ""}`}</small>{source.kind !== "local" && source.snippet && <p>{source.snippet}</p>}{source.kind === "local" && source.capturedExcerpt && <p>Excerpt is included in exports only when you choose it.</p>}</li>)}</ol><div className="answer-source-export"><label><input type="checkbox" checked={includeExcerpts} onChange={(event) => setIncludeExcerpts(event.target.checked)} /> Include source excerpts</label><button type="button" onClick={exportAnswer}>Export answer (.md)</button></div></>}
  </section>;
}
