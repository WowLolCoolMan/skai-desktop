import { useRef } from "react";
import "./AttachmentDraft.css";
import type { ChatAttachment } from "../../../shared/contracts";
import { Button } from "../../components/ui/Primitives";
import { NavIcon } from "../../components/ui/NavIcon";

function isImage(attachment: ChatAttachment) {
  return attachment.mediaType === "image/png" || attachment.mediaType === "image/jpeg";
}

function attachmentKind(attachment: ChatAttachment) {
  const videoTime = attachment.fileName.match(/\.frame-\d+-at-(\d{2})-(\d{2})\.jpg$/i);
  if (videoTime) return `Video frame · ${videoTime[1]}:${videoTime[2]}`;
  if (attachment.fileName.toLowerCase().endsWith(".audio-transcript.txt")) return "Audio transcript · processed locally";
  if (isImage(attachment)) return "Image";
  if (attachment.fileName.toLowerCase().endsWith(".pdf")) return attachment.ocr ? "PDF · English OCR · processed locally" : "PDF · text extracted locally";
  return attachment.mediaType || "Local file";
}

function attachmentPreview(attachment: ChatAttachment) {
  if (isImage(attachment) && attachment.content) return <img src={`data:${attachment.mediaType};base64,${attachment.content}`} alt="" />;
  return <span className="attachment-file-mark">{attachment.fileName.split(".").pop()?.slice(0, 4).toUpperCase() || "FILE"}</span>;
}

function formatFileSize(sizeBytes?: number) {
  if (!Number.isFinite(sizeBytes) || sizeBytes === undefined || sizeBytes < 0) return null;
  if (sizeBytes < 1_000) return `${sizeBytes} B`;
  if (sizeBytes < 1_000_000) return `${(sizeBytes / 1_000).toFixed(sizeBytes < 10_000 ? 1 : 0)} KB`;
  return `${(sizeBytes / 1_000_000).toFixed(sizeBytes < 10_000_000 ? 1 : 0)} MB`;
}

export function AttachmentList({ attachments, onRemove, trustLabel, sharedTrustLabel }: { sharedTrustLabel?: boolean; attachments: ChatAttachment[]; onRemove?: (index: number) => void; trustLabel?: string }) {
  const draftList = useRef<HTMLDivElement>(null);
  const keys = useRef(new WeakMap<ChatAttachment, number>());
  const keySequence = useRef(0);
  if (attachments.length === 0) return null;
  const keyOccurrences = new Map<number, number>();
  function itemKey(attachment: ChatAttachment) {
    let id = keys.current.get(attachment);
    if (id === undefined) {
      id = ++keySequence.current;
      keys.current.set(attachment, id);
    }
    const occurrence = (keyOccurrences.get(id) ?? 0) + 1;
    keyOccurrences.set(id, occurrence);
    return `${id}:${occurrence}`;
  }
  function removeDraftAttachment(index: number) {
    const buttons = draftList.current?.querySelectorAll<HTMLButtonElement>(".attachment-remove");
    const next = buttons?.[index + 1] ?? buttons?.[index - 1];
    if (next) next.focus();
    else draftList.current?.closest(".composer-card")?.querySelector<HTMLButtonElement>(".composer-add-button")?.focus();
    onRemove?.(index);
  }
  return <div ref={draftList} className={`attachment-list ${onRemove ? "attachment-list-composer" : "attachment-list-message"}`} aria-label={onRemove ? "Attached files" : "Message attachments"}>
    {onRemove && <p className="attachment-draft-heading"><strong>Attached to this draft</strong><small>{attachments.length} {attachments.length === 1 ? "file" : "files"}</small>{sharedTrustLabel && <small>{trustLabel}</small>}</p>}
    {attachments.map((attachment, index) => <article className="attachment-card" key={itemKey(attachment)}>
      <div className="attachment-preview" aria-hidden="true">{attachmentPreview(attachment)}</div>
      <div className="attachment-copy"><strong title={attachment.fileName}>{attachment.fileName}</strong><small>{[attachmentKind(attachment), formatFileSize(attachment.sizeBytes)].filter(Boolean).join(" · ")}</small>{attachment.fileName.toLowerCase().endsWith(".audio-transcript.txt") && attachment.content && <span className="attachment-snippet" title={attachment.content}>{attachment.content}</span>}{!sharedTrustLabel && trustLabel && <span className="attachment-trust-label">{trustLabel}</span>}</div>
      {onRemove && <Button variant="ghost" type="button" className="attachment-remove" onClick={() => removeDraftAttachment(index)} aria-label={`Remove ${attachment.fileName}`}><NavIcon name="close" /></Button>}
    </article>)}
  </div>;
}
