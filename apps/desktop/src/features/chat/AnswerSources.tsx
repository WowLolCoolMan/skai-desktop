import { useState } from "react";
import type { AnswerSourcesView } from "./answerSourcesData";

export function AnswerSources({ view }: { view: AnswerSourcesView }) {
  const [expanded, setExpanded] = useState(false);
  if (!view.sources.length) return null;
  return <section className="answer-sources" aria-label={`Sources for answer ${view.messageId}`}>
    <button type="button" aria-expanded={expanded} onClick={() => setExpanded((value) => !value)}>{view.sources.length} source{view.sources.length === 1 ? "" : "s"} · {expanded ? "Hide details" : "Show sources"}</button>
    {expanded && <ol>{view.sources.map((source) => <li key={`${view.messageId}-${source.label}`}><strong>{source.label} · {source.title}</strong><small>{source.host}{source.inert ? " · local reference" : ""}</small>{source.snippet && <p>{source.snippet}</p>}</li>)}</ol>}
  </section>;
}
