import { useEffect, useId, useMemo, useState } from "react";
import type { ChatArtifact, Message, Model } from "../../app/types";
import type { ChatAttachment } from "../../../shared/contracts";
import { Button } from "../../components/ui/Primitives";
import { AttachmentList } from "./AttachmentList";
import { MessageContent } from "./MessageContent";
import { AnswerSources } from "./AnswerSources";
import { mapAnswerSources } from "./answerSourcesData";
import { speakNativeResponse, stopNativeSpeech } from "../../services/nativeTts";
import { isAirLlmModelId, isAirLlmProvider } from "../../services/localOnly";
import { validateLocalGlb } from "./localPawnArtifact";

type ChatMessageProps = {
  reading?: boolean;
  message: Message;
  index: number;
  busy: boolean;
  conversationId: string | null;
  projectId?: string | null;
  copied: boolean;
  onCopy: (content: string, index: number) => void;
  models: Model[];
  airLlmReady?: boolean | null;
  onRetry: (index: number, model?: Model) => void;
  onArtifactRetry: (index: number) => void;
  onFork: (index: number) => void;
  onEdit: (index: number, content: string, attachments: ChatAttachment[]) => Promise<boolean>;
};

export function ChatMessage({ reading, message, index, models, airLlmReady = null, busy, conversationId, projectId = null, copied, onCopy, onRetry, onArtifactRetry, onFork, onEdit }: ChatMessageProps) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(message.content);
  const [editAttachments, setEditAttachments] = useState<ChatAttachment[]>(message.attachments ?? []);
  const [saving, setSaving] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [linkCopied, setLinkCopied] = useState(false);
  const contentId = `chat-message-content-${useId().replaceAll(":", "")}`;
  const messageId = `chat-message-${encodeURIComponent(conversationId ?? "new")}-${index}`;
  const answerSources = message.role === "assistant" && message.sources?.length ? mapAnswerSources(messageId, message.sources, projectId) : null;
  const hasLongContent = message.content.length > 6000;
  const messageTimestamp = message.createdAtUtc && Number.isFinite(Date.parse(message.createdAtUtc)) ? new Date(message.createdAtUtc) : null;
  const messageModelLabel = message.modelDisplayName || message.model || "Model not recorded";
  const routeChanged = message.role === "assistant" && (message.modelFallback === true
    || Boolean(message.modelProvider && message.requestedModelProvider && message.modelProvider.toLowerCase() !== message.requestedModelProvider.toLowerCase())
    || Boolean(message.model && message.requestedModel && message.model !== message.requestedModel));
  const visibleModels = useMemo(() => airLlmReady === true ? models : models.filter((item) => !isAirLlmProvider(item.provider) && !isAirLlmModelId(item.model)), [airLlmReady, models]);

  const downloadArtifact = async (artifact: ChatArtifact) => {
    try {
      const supportedObj = artifact.fileName === "chess-pawn.obj" && artifact.mediaType === "model/obj";
      const supportedGlb = artifact.fileName === "chess-pawn.glb" && artifact.mediaType === "model/gltf-binary";
      const supportedPng = artifact.mediaType === "image/png" && artifact.fileName.toLowerCase().endsWith(".png");
      if (artifact.kind !== "download" || (!supportedObj && !supportedGlb && !supportedPng)
        || !Number.isSafeInteger(artifact.sizeBytes) || artifact.sizeBytes < 1 || artifact.sizeBytes > (supportedPng ? 5 * 1024 * 1024 : 250_000)) throw new Error("unsupported artifact");
      const binary = atob(artifact.contentBase64);
      const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0));
      if (bytes.byteLength !== artifact.sizeBytes) throw new Error("size mismatch");
      if (supportedPng && (bytes.length < 8 || ![137, 80, 78, 71, 13, 10, 26, 10].every((byte, index) => bytes[index] === byte))) throw new Error("invalid PNG signature");
      const digest = await crypto.subtle.digest("SHA-256", bytes);
      const hash = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
      if (hash !== artifact.sha256) throw new Error("hash mismatch");
      if (supportedGlb) validateLocalGlb(bytes);
      const url = URL.createObjectURL(new Blob([bytes], { type: artifact.mediaType }));
      const anchor = document.createElement("a"); anchor.href = url; anchor.download = artifact.fileName; anchor.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1_000);
    } catch { window.dispatchEvent(new CustomEvent("skai:toast", { detail: { message: `The local ${artifact.fileName} artifact failed its integrity check.` } })); }
  };

  useEffect(() => {
    if (!editing) { setDraft(message.content); setEditAttachments(message.attachments ?? []); }
  }, [editing, message.content, message.attachments]);

  const saveEdit = async () => {
    const content = draft.trim();
    if (!content || saving || busy) return;
    setSaving(true);
    const saved = await onEdit(index, content, editAttachments);
    setSaving(false);
    if (saved) setEditing(false);
  };

  const actions = <div className="message-actions">
      <Button variant="ghost" title={copied ? "Copied" : "Copy"} onClick={() => onCopy(message.content, index)}>{reading ? <ReadingIcon type={copied ? "check" : "copy"} label={copied ? "Copied" : "Copy"} /> : copied ? "Copied" : "Copy"}</Button>
      <Button variant="ghost" type="button" title="Copy link to this message" onClick={() => { const url = new URL(window.location.href); url.hash = messageId; const copy = navigator.clipboard?.writeText; if (!copy) { window.location.hash = messageId; return; } void copy.call(navigator.clipboard, url.toString()).then(() => { setLinkCopied(true); window.setTimeout(() => setLinkCopied(false), 1500); }).catch(() => { window.location.hash = messageId; }); }}>{reading ? <ReadingIcon type={linkCopied ? "check" : "link"} label={linkCopied ? "Link copied" : "Copy link"} /> : linkCopied ? "Link copied" : "Copy link"}</Button>
      {message.role === "user" && <Button title="Edit" variant="ghost" disabled={busy || !conversationId || saving} onClick={() => { setDraft(message.content); setEditAttachments(message.attachments ?? []); setEditing(true); }}>{reading ? <ReadingIcon type="edit" label="Edit" /> : "Edit"}</Button>}
      {message.role === "assistant" && <><Button title="Read aloud" variant="ghost" type="button" onClick={() => void speakNativeResponse(message.content, true)} aria-label="Read this reply aloud">{reading ? <ReadingIcon type="speak" label="Read aloud" /> : "Read aloud"}</Button><Button title="Stop audio" variant="ghost" type="button" onClick={stopNativeSpeech} aria-label="Stop reading this reply">{reading ? <ReadingIcon type="stop" label="Stop audio" /> : "Stop audio"}</Button></>}
      {message.role === "assistant" && <Button title="Retry" variant="ghost" disabled={busy} onClick={() => onRetry(index)}>{reading ? <ReadingIcon type="retry" label="Retry" /> : "Retry"}</Button>}
      {message.role === "user" && message.artifactRunId && ["failed", "cancelled", "interrupted"].includes(message.artifactRunStatus ?? "") && <Button variant="ghost" type="button" disabled={busy} onClick={() => onArtifactRetry(index)}>Retry local file</Button>}
      {message.role === "assistant" && visibleModels.some((item) => !reading || !message.model || item.model !== message.model) && <select className="message-retry-model" aria-label="Retry this reply with another model" defaultValue="" disabled={busy} onChange={(event) => { const selected = visibleModels.find((item) => JSON.stringify([item.provider ?? "", item.endpoint ?? "", item.model]) === event.target.value); event.currentTarget.value = ""; if (selected) onRetry(index, selected); }}><option value="">Retry with model…</option>{visibleModels.filter((item) => !message.model || item.model !== message.model).slice(0, 24).map((item) => { const key = JSON.stringify([item.provider ?? "", item.endpoint ?? "", item.model]); return <option value={key} key={key}>{item.displayName || item.model}</option>; })}</select>}
      <Button title="Fork from here" variant="ghost" onClick={() => onFork(index)} disabled={!conversationId}>{reading ? <ReadingIcon type="fork" label="Fork from here" /> : "Fork from here"}</Button>
    </div>;

  return <article id={messageId} className={`message-bubble chat-message ${message.role}`}>
    <div className="message-meta"><span>{message.role === "user" ? "You" : messageModelLabel}</span>{routeChanged && <small className="message-route-attribution">Used {message.modelProvider || "provider not reported"}{message.modelFallback ? " fallback" : ""} · requested {message.requestedModelProvider || "previous route"}{message.requestedModel ? ` / ${message.requestedModel}` : ""}</small>}{messageTimestamp && <time className="message-timestamp" dateTime={message.createdAtUtc} title={messageTimestamp.toLocaleString()}>{messageTimestamp.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })}</time>}{!reading && actions}</div>
    {message.role === "user" && message.artifactRunId && message.artifactRunStatus && <p className={`chat-artifact-run-status is-${message.artifactRunStatus}`} role="status">Local file run · {message.artifactRunStatus === "interrupted" ? "Interrupted; choose Retry to continue." : message.artifactRunStatus}</p>}
    {editing ? <div className="message-edit-form"><textarea value={draft} onChange={(event) => setDraft(event.target.value)} rows={4} aria-label="Edit user message" autoFocus />{editAttachments.length > 0 && <><p className="message-edit-attachments-label">Included attachments</p><AttachmentList attachments={editAttachments} onRemove={(attachmentIndex) => setEditAttachments((current) => current.filter((_, itemIndex) => itemIndex !== attachmentIndex))} trustLabel="Included with edited message · retained locally" /></>}<p className="message-edit-hint">Existing attachments stay with this message unless you remove them above.</p><div className="message-edit-actions"><Button variant="ghost" type="button" disabled={saving} onClick={() => { setDraft(message.content); setEditAttachments(message.attachments ?? []); setEditing(false); }}>Cancel</Button><Button variant="primary" type="button" disabled={saving || !draft.trim()} onClick={() => void saveEdit()}>{saving ? "Regenerating…" : "Save & regenerate"}</Button></div></div> : <><div id={contentId} className={`message-content-region${hasLongContent && !expanded ? " is-collapsed" : ""}`}><MessageContent content={message.content} /></div>{hasLongContent && <Button className="message-content-toggle" variant="ghost" type="button" aria-expanded={expanded} aria-controls={contentId} onClick={() => setExpanded((value) => !value)}>{expanded ? "Collapse response" : "Show full response"}</Button>}</>}
    <AttachmentList attachments={message.attachments ?? []} trustLabel="Conversation content · retained locally" />
    {message.artifacts?.map((artifact) => <section className="chat-artifact-card" key={`${artifact.fileName}-${artifact.sha256}`} aria-label={`Generated file ${artifact.fileName}`}>
      <div><strong>{artifact.fileName}</strong><span>{artifact.mediaType} · {artifact.sizeBytes.toLocaleString()} bytes · SHA-256 verified on download</span></div>
      <Button type="button" variant="secondary" onClick={() => void downloadArtifact(artifact)}>Download {artifact.fileName.split(".").at(-1)?.toUpperCase()}</Button>
    </section>)}
    {answerSources && <AnswerSources view={answerSources} answer={message.content} />}
    {reading && actions}
  </article>;
}

const readingPaths = {
  copy: "M9 8h11v13H9z M15 5V3H4v13h2",
  check: "M4 12l5 5L20 6",
  edit: "M4 16L16 4a2.8 2.8 0 014 4L8 20l-5 1z M14 6l4 4",
  link: "M10 13a5 5 0 007 0l3-3a5 5 0 00-7-7l-2 2 M14 11a5 5 0 00-7 0l-3 3a5 5 0 007 7l2-2",
  speak: "M3 9h4l5-4v14l-5-4H3z M16 9a5 5 0 010 6 M19 6a9 9 0 010 12",
  stop: "M6 6h12v12H6z",
  retry: "M4 5v6h6 M4 11a8 8 0 111 6",
  fork: "M6 20V7a2 2 0 100-4 2 2 0 000 4 M6 18c0-8 12 0 12-11a2 2 0 100-4 2 2 0 000 4",
};

function ReadingIcon({ type, label }: { type: keyof typeof readingPaths; label: string }) {
  return <><span className="sr-only">{label}</span><svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.7" fill="none" strokeLinecap="round" strokeLinejoin="round"><path d={readingPaths[type]} /></svg></>;
}
