import { useEffect, useMemo, useRef, useState } from "react";
import type { DesktopScheduledTask, ScheduledTaskDraft } from "../../../shared/contracts";
import { Button, Card, EmptyState } from "../../components/ui/Primitives";
import { parseFutureScheduleLocalInput, scheduleLocalInput } from "./scheduleLocalInput";
import "./ChatSchedulesPanel.css";

function dueLabel(value: string) { const date = new Date(value); return Number.isNaN(date.getTime()) ? "Time unavailable" : date.toLocaleString([], { dateStyle: "medium", timeStyle: "short" }); }
function repeatLabel(minutes?: number | null) { if (!minutes) return "Once"; if (minutes === 60) return "Hourly"; if (minutes === 1440) return "Daily"; if (minutes === 10080) return "Weekly"; return `Every ${minutes} minutes`; }

type Props = {
  conversationId: string | null;
  scheduled: DesktopScheduledTask[];
  busyTask: string | null;
  onSchedule: (draft: ScheduledTaskDraft) => Promise<boolean>;
  onPreview: (prompt: string, workspaceMode?: "ChatBot" | "Coding Agent") => Promise<string | null>;
  onTransition: (id: string, operation: "pause" | "resume" | "cancel" | "runNow") => Promise<boolean>;
};

const oneHourFromNow = () => scheduleLocalInput(new Date(Date.now() + 60 * 60 * 1000));
const invalidLocalTimeMessage = "Choose a valid future local time. Some times are skipped when the clocks change.";

export function ChatSchedulesPanel({ conversationId, ...props }: Props) {
  return conversationId ? <ConversationSchedules key={conversationId} conversationId={conversationId} {...props} /> : null;
}

function ConversationSchedules({ conversationId, scheduled, busyTask, onSchedule, onPreview, onTransition }: Omit<Props, "conversationId"> & { conversationId: string }) {
  const [open, setOpen] = useState(false);
  const [prompt, setPrompt] = useState("");
  const [when, setWhen] = useState(oneHourFromNow);
  const [repeat, setRepeat] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<{ key: string; text: string; dueAtIso: string } | null>(null);
  const [previewBusy, setPreviewBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const generation = useRef(0);
  const previewPending = useRef(false);
  const savePending = useRef(false);
  const localTimeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || "this device's time zone";
  const owned = useMemo(() => scheduled.filter((task) => task.conversationId === conversationId), [conversationId, scheduled]);
  const promptValue = prompt.trim();
  const draftKey = JSON.stringify([conversationId, promptValue, when, repeat]);
  const currentPreview = preview?.key === draftKey ? preview : null;
  useEffect(() => () => { generation.current += 1; }, []);

  const invalidatePreview = () => {
    generation.current += 1;
    setPreview(null);
    setError(null);
  };

  const runPreview = async () => {
    if (!promptValue || previewPending.current || savePending.current || busyTask === "schedule-preview") return;
    const dueAt = parseFutureScheduleLocalInput(when);
    if (!dueAt) { setPreview(null); setError(invalidLocalTimeMessage); return; }
    const requestGeneration = ++generation.current;
    previewPending.current = true;
    setPreviewBusy(true);
    setError(null);
    setPreview(null);
    try {
      const text = await onPreview(promptValue, "ChatBot");
      if (requestGeneration !== generation.current) return;
      if (text) setPreview({ key: draftKey, text, dueAtIso: dueAt.toISOString() });
      else setError("Preview did not complete. Check your local model and try again.");
    } catch {
      if (requestGeneration === generation.current) setError("Preview did not complete. Check your local model and try again.");
    } finally {
      previewPending.current = false;
      setPreviewBusy(false);
    }
  };

  const submit = async () => {
    if (!promptValue || savePending.current || previewPending.current) return;
    const dueAt = parseFutureScheduleLocalInput(when);
    if (!dueAt) { setPreview(null); setError(invalidLocalTimeMessage); return; }
    if (currentPreview?.dueAtIso !== dueAt.toISOString()) { setPreview(null); setError("Preview this version of the schedule before enabling it."); return; }
    savePending.current = true;
    setSaving(true);
    setError(null);
    try {
      const saved = await onSchedule({ prompt: promptValue, conversationId, dueAt: dueAt.toISOString(), repeatEveryMinutes: repeat ? Number(repeat) : null, workspaceMode: "ChatBot", dryRunCompleted: true, triggerType: "schedule", overlapPolicy: "skip" });
      if (saved) { invalidatePreview(); setPrompt(""); setWhen(oneHourFromNow()); setRepeat(""); setOpen(false); }
      else setError("The schedule could not be saved.");
    } catch {
      setError("The schedule could not be saved.");
    } finally {
      savePending.current = false;
      setSaving(false);
    }
  };

  return <Card className={`chat-schedules-panel thread-schedule-card ${open ? "is-open" : ""}`}>
    <div className="chat-schedules-heading">
      <div><p className="section-kicker">THIS CONVERSATION</p><strong>Scheduled runs</strong><small>{owned.length ? `${owned.length} local schedule${owned.length === 1 ? "" : "s"}` : "Run a prompt later in this thread"}</small></div>
      <Button variant="ghost" type="button" disabled={saving} onClick={() => { if (open) invalidatePreview(); setOpen(!open); }} aria-expanded={open}>{open ? "Close" : "Schedule"}</Button>
    </div>
    {open && <div className="chat-schedules-body">
      <div className="chat-schedule-form">
        <label>Prompt<input value={prompt} disabled={saving} maxLength={6_000} onChange={(event) => { invalidatePreview(); setPrompt(event.target.value); }} placeholder="Review project activity" /></label>
        <label>Run at (local time)<input type="datetime-local" value={when} disabled={saving} onChange={(event) => { invalidatePreview(); setWhen(event.target.value); }} /></label>
        <label>Repeat<select value={repeat} disabled={saving} onChange={(event) => { invalidatePreview(); setRepeat(event.target.value); }}><option value="">Once</option><option value="60">Hourly</option><option value="1440">Daily</option><option value="10080">Weekly</option></select></label>
        <small className="chat-schedule-timezone">Time zone: {localTimeZone}</small>
        <Button variant="secondary" type="button" disabled={saving || previewBusy || busyTask === "schedule-preview" || !promptValue} onClick={() => void runPreview()}>{previewBusy ? "Previewing…" : "Run preview"}</Button>
        <Button variant="primary" type="button" disabled={saving || previewBusy || busyTask === "schedule" || !promptValue || !currentPreview} onClick={() => void submit()}>{saving ? "Saving…" : currentPreview ? "Enable" : "Preview first"}</Button>
      </div>
      {currentPreview && <p className="chat-schedule-preview" role="status"><strong>Preview complete. Schedule not enabled.</strong> {currentPreview.text}</p>}
      {error && <p className="surface-error" role="alert">{error}</p>}
      {owned.length === 0 ? <EmptyState title="No schedules in this thread" description="Scheduled results will return here as assistant messages." /> : <div className="chat-schedule-list">{owned.map((task) => <div className="chat-schedule-row" key={task.id}><div><strong>{task.prompt}</strong><small>{task.status} · {dueLabel(task.dueAt)} · {repeatLabel(task.repeatEveryMinutes)}</small>{task.outcome && <small>Last result: {task.outcome}</small>}</div><div>{task.status === "scheduled" && <Button variant="ghost" disabled={busyTask === task.id} onClick={() => void onTransition(task.id, "pause")}>Pause</Button>}{task.status === "paused" && <Button variant="ghost" disabled={busyTask === task.id} onClick={() => void onTransition(task.id, "resume")}>Resume</Button>}{task.status === "scheduled" && <Button variant="secondary" disabled={busyTask === task.id} onClick={() => void onTransition(task.id, "runNow")}>Run now</Button>}{(task.status === "scheduled" || task.status === "paused") && <Button variant="ghost" disabled={busyTask === task.id} onClick={() => void onTransition(task.id, "cancel")}>Cancel</Button>}</div></div>)}</div>}
    </div>}
  </Card>;
}
