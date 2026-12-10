import type { MessageSource } from "../../app/types";

export type AnswerSourcesView = {
  messageId: string;
  sources: Array<MessageSource & { label: string; host: string; inert: boolean }>;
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

export function mapAnswerSources(messageId: string, sources: readonly MessageSource[] | null | undefined): AnswerSourcesView {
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
  return { messageId, sources: mapped };
}
