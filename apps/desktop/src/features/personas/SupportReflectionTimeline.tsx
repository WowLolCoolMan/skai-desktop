import { useEffect, useId, useRef, useState, type CSSProperties, type FormEvent } from "react";
import {
  reflectionHints,
  reflectionKinds,
  reflectionLabels,
  sortReflections,
  updateReflection,
  forgetReflection,
  validateReflectionText,
  type ReflectionKind,
  type SupportReflection,
} from "../../../../../supportReflectionModel";

export type SupportReflectionTimelineProps = {
  events: SupportReflection[];
  onChange: (events: SupportReflection[]) => void;
  memoryStatus?: SupportReflectionMemoryStatus;
  compact?: boolean;
  openRequest?: { view: "timeline" | "insights" };
  useNextReply?: boolean;
  onUseNextReply?: (enabled: boolean) => void;
};

export type SupportReflectionMemoryStatus = "checking" | "unavailable" | "unverified";

const retentionDetails: Record<SupportReflectionMemoryStatus, string> = {
  checking: "Skai is checking secure storage. Saving is off.",
  unavailable: "Saving requires encrypted storage and a key protected by this device. This build doesn’t have that setup.",
  unverified: "Skai couldn’t verify secure storage. Saving is off.",
};

const buttonStyle: CSSProperties = { border: "1px solid var(--skai-color-border-strong)", borderRadius: 6, background: "transparent", color: "inherit", padding: "4px 8px", cursor: "pointer" };
const cardStyle: CSSProperties = { border: "1px solid var(--skai-color-border)", borderRadius: 10, padding: 12, display: "grid", gap: 8 };

export function SupportReflectionTimeline({
  events, onChange, memoryStatus = "unavailable", compact = false,
  openRequest, useNextReply = false, onUseNextReply,
}: SupportReflectionTimelineProps) {
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<"timeline" | "insights">("timeline");
  const [adding, setAdding] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftKind, setDraftKind] = useState<ReflectionKind>("observation");
  const [draftText, setDraftText] = useState("");
  const [forgetId, setForgetId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const disclosureRef = useRef<HTMLButtonElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const draftRef = useRef<HTMLTextAreaElement>(null);
  const editing = adding || editingId !== null;
  const panelId = useId();
  useEffect(() => {
    if (openRequest) {
      setView(openRequest.view);
      setOpen(true);
      if (open) headingRef.current?.focus();
    }
  }, [openRequest]);
  useEffect(() => { if (open) headingRef.current?.focus(); }, [open]);
  useEffect(() => { if (editing) draftRef.current?.focus(); }, [editing, editingId]);

  const cancelEdit = () => {
    setEditingId(null);
    setAdding(false);
    setDraftText("");
    setError(null);
    headingRef.current?.focus();
  };

  const close = () => {
    cancelEdit();
    setForgetId(null);
    setOpen(false);
    disclosureRef.current?.focus();
  };

  const beginEdit = (event: SupportReflection) => {
    setAdding(false);
    setEditingId(event.id);
    setDraftKind(event.kind);
    setDraftText(event.text);
    setError(null);
  };

  const beginAdd = () => {
    setEditingId(null);
    setAdding(true);
    setDraftKind("observation");
    setDraftText("");
    setError(null);
  };

  const submit = (event?: FormEvent) => {
    event?.preventDefault();
    const invalid = validateReflectionText(draftKind, draftText);
    if (invalid) { setError(invalid); return; }
    const now = new Date().toISOString();
    if (editingId) {
      const result = updateReflection(events, editingId, draftKind, draftText, now);
      if (result.error) { setError(result.error); return; }
      onChange(sortReflections(result.events));
    } else {
      onChange([...events, { id: crypto.randomUUID(), kind: draftKind, text: draftText.trim(), createdAtUtc: now }]);
    }
    cancelEdit();
  };

  const confirmForget = (id: string) => {
    onChange(forgetReflection(events, id));
    setForgetId(null);
    if (editingId === id) cancelEdit();
    headingRef.current?.focus();
  };

  const editor = <form onSubmit={submit} style={{ display: "grid", gap: 8 }}>
    <label>Type <select value={draftKind} onChange={(change) => setDraftKind(change.target.value as ReflectionKind)}>{reflectionKinds.map((kind) => <option key={kind} value={kind}>{reflectionLabels[kind]}</option>)}</select></label>
    <label style={{ display: "grid", gap: 4 }}>{reflectionLabels[draftKind]}
      <textarea ref={draftRef} value={draftText} onChange={(change) => setDraftText(change.target.value)} onKeyDown={(change) => {
        if (change.key === "Escape") { change.stopPropagation(); cancelEdit(); }
        if ((change.ctrlKey || change.metaKey) && change.key === "Enter") { change.preventDefault(); submit(); }
      }} aria-describedby={`${panelId}-hint`} maxLength={500} rows={compact ? 2 : 3} />
    </label>
    <small id={`${panelId}-hint`}>{reflectionHints[draftKind]}</small>
    {error && <p role="alert" style={{ margin: 0 }}>{error}</p>}
    <div style={{ display: "flex", gap: 8 }}>
      <button type="submit" style={buttonStyle}>{adding ? "Add entry" : "Apply correction"}</button>
      <button type="button" style={buttonStyle} onClick={cancelEdit}>Cancel</button>
    </div>
  </form>;
  const sorted = sortReflections(events);
  const showEntry = (event: SupportReflection) => <article key={event.id} style={cardStyle}>
    {editingId === event.id ? editor : <>
      <strong>{reflectionLabels[event.kind]}</strong>
      <p style={{ margin: 0, overflowWrap: "anywhere" }}>{event.text}</p>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <button type="button" style={buttonStyle} onClick={() => beginEdit(event)}>Correct</button>
        {forgetId === event.id ? <><span role="status">Forget this reflection?</span><button type="button" style={buttonStyle} onClick={() => confirmForget(event.id)}>Forget</button><button type="button" style={buttonStyle} onClick={() => setForgetId(null)}>Keep</button></> : <button type="button" style={buttonStyle} onClick={() => setForgetId(event.id)}>Forget</button>}
      </div>
    </>}
  </article>;

  return <section aria-label="Support reflection timeline" style={{ display: "grid", gap: 10, maxWidth: 720 }}>
    <button
      ref={disclosureRef}
      type="button"
      aria-expanded={open}
      aria-controls={panelId}
      onClick={() => open ? close() : setOpen(true)}
      style={{ ...buttonStyle, justifySelf: "start" }}
    >
      Reflection{events.length ? ` · ${events.length}` : ""}
    </button>
    {open && <div id={panelId} onKeyDown={(event) => { if (event.key === "Escape") close(); }} style={{ display: "grid", gap: 10 }}>
      <div style={cardStyle}>
        <h3 ref={headingRef} tabIndex={-1} style={{ margin: 0, fontSize: compact ? 15 : 17 }}>{view === "timeline" ? "Event timeline" : "What Skai can see"}</h3>
        <p style={{ margin: 0 }}>You added these entries to this conversation. Skai also sees the messages you send. Reflection entries go to your local model only when you choose to include them in the next reply.</p>
        <div role="status">
          <strong>Reflections are session-only</strong>
          <p style={{ margin: "4px 0" }}>{retentionDetails[memoryStatus]}</p>
          <p style={{ margin: 0 }}>Forget removes an entry from this timeline. Restarting Skai or removing Support clears your session.</p>
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
          <button type="button" style={buttonStyle} aria-pressed={view === "timeline"} onClick={() => { cancelEdit(); setView("timeline"); }}>Timeline</button>
          <button type="button" style={buttonStyle} aria-pressed={view === "insights"} onClick={() => { cancelEdit(); setView("insights"); }}>Inspect reflections</button>
          <button type="button" style={buttonStyle} onClick={beginAdd}>New entry</button>
        </div>
      </div>
      {adding && <div style={cardStyle}>{editor}</div>}
      {view === "timeline" ? sorted.map(showEntry) : [
        { label: "Observations and reported reactions", entries: sorted.filter((entry) => entry.kind !== "tentative-interpretation") },
        { label: "Tentative interpretations", entries: sorted.filter((entry) => entry.kind === "tentative-interpretation") },
      ].map(({ label, entries }) => <section key={label} aria-label={label} style={{ display: "grid", gap: 8 }}>
        <strong>{label}</strong>{entries.length ? entries.map(showEntry) : <p>None recorded.</p>}
      </section>)}
      {!events.length && view === "timeline" && <p>No reflections yet. Choose New entry to add one.</p>}
      {onUseNextReply && <label><input type="checkbox" checked={useNextReply && events.length > 0} disabled={!events.length} onChange={(event) => onUseNextReply(event.target.checked)} /> Include the latest eight entries in the next reply</label>}
    </div>}
  </section>;
}

