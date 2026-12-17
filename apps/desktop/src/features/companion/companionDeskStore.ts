export type CompanionThreadRef = Readonly<{ projectId: string; threadId: string }>;
export const DESK_TEXT_LIMIT = 500;
const NOTE_LIMIT = 24;
const WORK_NOTE_LIMIT = 12;
const LESSON_LIMIT = 24;
const PLAN_LIMIT = 24;
const ACTIVITY_LIMIT = 40;

function validId(value: unknown): value is string {
  return typeof value === "string" && value.length <= 200 && value.trim() === value && value.length > 0;
}

export type DeskMode = "off" | "ready" | "paused";
export type LessonKind = "worked" | "mistake";
export type PlanDecision = "draft" | "approved" | "declined";
type Row = Readonly<{ id: string; at: string }>;
export type DeskNote = Row & Readonly<{ text: string }>;
export type WorkNoteKind = "reviewed-lesson" | "prepared-draft" | "recorded-approval" | "recorded-decline";
export type DeskWorkNote = Row & Readonly<{ projectId: string; kind: WorkNoteKind }>;
export const workNoteCopy: Record<WorkNoteKind, { tried: string; result: string; next: string }> = {
  "reviewed-lesson": {
    tried: "Filed the excerpts you chose as a project lesson.",
    result: "Saved them as user-reported, without reading the rest of the thread.",
    next: "Decide if this is worth turning into one simple check.",
  },
  "prepared-draft": {
    tried: "Turned a reviewed lesson into a short written proposal.",
    result: "The draft is ready to review; no task or file change was started.",
    next: "Read the exact scope and approve or decline the draft.",
  },
  "recorded-approval": {
    tried: "Recorded your approval for the displayed draft.",
    result: "Nothing was started, and no permissions changed.",
    next: "If you want it carried out, choose and authorize the work separately.",
  },
  "recorded-decline": {
    tried: "Recorded that you declined the displayed draft.",
    result: "Nothing was started.",
    next: "Keep the lesson if it’s still useful, or delete it.",
  },
};
export type DeskLesson = Row & Readonly<{
  source: CompanionThreadRef; kind: LessonKind; prompt: string; outcome: string; lesson: string;
  evidence: "user-reported";
}>;
export type DeskPlan = Row & Readonly<{ lessonId: string; kind: LessonKind; decision: PlanDecision; decidedAt?: string }>;

export const deskActivityLabels = {
  "suggestions-on": "Enabled suggestions in this workspace",
  "suggestions-off": "Turned off workspace suggestions",
  "suggestions-pause": "Paused workspace suggestions",
  "suggestions-resume": "Resumed workspace suggestions",
  "add-note": "Saved a diary note",
  "delete-note": "Deleted a diary note",
  "delete-work-note": "Deleted a Companion work note",
  "share-lesson": "Saved a reviewed project lesson",
  "delete-lesson": "Deleted a lesson and its drafts",
  "draft-plan": "Drafted a local follow-up proposal",
  "approve-plan": "Recorded an approval for the displayed proposal",
  "decline-plan": "Recorded a decline for the displayed proposal",
  "delete-plan": "Deleted a proposal",
  "revoke-project": "Removed notebook entries for a revoked project",
} as const;
type ActivityKind = keyof typeof deskActivityLabels;
export type DeskActivity = Row & Readonly<{ kind: ActivityKind }>;
export type CompanionDeskState = Readonly<{
  mode: DeskMode;
  notes: readonly DeskNote[];
  workNotes: readonly DeskWorkNote[];
  lessons: readonly DeskLesson[];
  plans: readonly DeskPlan[];
  activity: readonly DeskActivity[];
}>;

export type DeskAction =
  | { type: "set-mode"; mode: DeskMode }
  | { type: "add-note"; text: string }
  | { type: "delete-note"; id: string }
  | { type: "delete-work-note"; id: string }
  | { type: "share-lesson"; source: CompanionThreadRef; kind: LessonKind; prompt: string; outcome: string; lesson: string; explicitlyReviewed: boolean }
  | { type: "delete-lesson"; id: string }
  | { type: "draft-plan"; lessonId: string }
  | { type: "decide-plan"; id: string; decision: "approved" | "declined"; reviewedExactPlan: boolean }
  | { type: "delete-plan"; id: string }
  | { type: "clear-activity" }
  | { type: "reset" };

type DeskScope = (thread: CompanionThreadRef) => boolean;
export type DeskResult =
  | "ok" | "unchanged" | "not-allowed" | "review-required" | "invalid-text"
  | "possible-secret" | "limit" | "already-drafted" | "not-found";
type CleanText = { value: string } | { error: "invalid-text" | "possible-secret" };

// This is a conservative catch for common credential formats, not secret detection.
// The source text is hand-entered and must be reviewed by the person before saving.
const possibleSecret = /-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----|\b(?:api[ _-]?key|password|passwd|access[ _-]?token|client[ _-]?secret)\s*[:=]\s*\S|\bBearer\s+[A-Za-z0-9._~-]{12,}|:\/\/[^/\s:@]+:[^/\s@]+@/i;

function cleanText(value: unknown): CleanText {
  if (typeof value !== "string" || value.length > DESK_TEXT_LIMIT || /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/.test(value)) return { error: "invalid-text" };
  const text = value.trim();
  if (!text) return { error: "invalid-text" };
  if (possibleSecret.test(text)) return { error: "possible-secret" };
  return { value: text };
}

export function companionPlanCopy(kind: LessonKind) {
  return kind === "mistake"
    ? { title: "Define a check for what went wrong", scope: "Review the reported outcome. Write one condition that would show the mistake is fixed." }
    : { title: "Capture what’s worth repeating", scope: "Review the reported outcome. Write one step worth repeating and one way to confirm it helped." };
}

function newState(): CompanionDeskState {
  return { mode: "off", notes: [], workNotes: [], lessons: [], plans: [], activity: [] };
}

export function deskThreadIsAllowed(ref: CompanionThreadRef, hasThread: DeskScope): boolean {
  if (!ref || !validId(ref.projectId) || !validId(ref.threadId)) return false;
  try { return hasThread(ref) === true; } catch { return false; }
}

/** Single renderer session only. No persistence, request, worker, or capability adapter. */
export function createCompanionDeskStore({ nextId, now }: { nextId: () => string; now: () => string }) {
  let state = newState();
  const subscribers = new Set<() => void>();
  const row = () => ({ id: nextId(), at: now() });
  const commit = (next: CompanionDeskState): DeskResult => {
    state = next;
    for (const notify of subscribers) notify();
    return "ok";
  };
  const record = (next: CompanionDeskState, kind: ActivityKind, work?: Pick<DeskWorkNote, "kind" | "projectId">): DeskResult => {
    // These are short, outward-facing receipts for actions this store actually performed.
    const workNotes = work && next.mode === "ready" ? [{ ...row(), ...work }, ...next.workNotes].slice(0, WORK_NOTE_LIMIT) : next.workNotes;
    return commit({ ...next, workNotes, activity: [{ ...row(), kind }, ...next.activity].slice(0, ACTIVITY_LIMIT) });
  };

  function dispatch(action: DeskAction, hasThread: DeskScope): DeskResult {
    switch (action.type) {
      case "set-mode": {
        if (action.mode === state.mode) return "unchanged";
        if (action.mode === "paused" && state.mode !== "ready") return "not-allowed";
        if (action.mode !== "off" && action.mode !== "ready" && action.mode !== "paused") return "not-allowed";
        const kind = action.mode === "off" ? "suggestions-off" : action.mode === "paused" ? "suggestions-pause" : state.mode === "paused" ? "suggestions-resume" : "suggestions-on";
        return record({ ...state, mode: action.mode }, kind);
      }
      case "add-note": {
        if (state.notes.length >= NOTE_LIMIT) return "limit";
        const text = cleanText(action.text);
        if ("error" in text) return text.error;
        return record({ ...state, notes: [{ ...row(), text: text.value }, ...state.notes] }, "add-note");
      }
      case "delete-note": {
        const notes = state.notes.filter((note) => note.id !== action.id);
        return notes.length === state.notes.length ? "not-found" : record({ ...state, notes }, "delete-note");
      }
      case "delete-work-note": {
        const workNotes = state.workNotes.filter((note) => note.id !== action.id);
        return workNotes.length === state.workNotes.length ? "not-found" : record({ ...state, workNotes }, "delete-work-note");
      }
      case "share-lesson": {
        if (!deskThreadIsAllowed(action.source, hasThread)) return "not-allowed";
        if (action.explicitlyReviewed !== true) return "review-required";
        if (state.lessons.length >= LESSON_LIMIT) return "limit";
        if (action.kind !== "worked" && action.kind !== "mistake") return "not-allowed";
        const prompt = cleanText(action.prompt);
        const outcome = cleanText(action.outcome);
        const lesson = cleanText(action.lesson);
        if ("error" in prompt) return prompt.error;
        if ("error" in outcome) return outcome.error;
        if ("error" in lesson) return lesson.error;
        // Copy exactly the two IDs and reviewed strings. Never spread a thread or a full message object.
        const source = { projectId: action.source.projectId, threadId: action.source.threadId };
        return record({ ...state, lessons: [{ ...row(), source, prompt: prompt.value, outcome: outcome.value, lesson: lesson.value, kind: action.kind, evidence: "user-reported" }, ...state.lessons] }, "share-lesson", { kind: "reviewed-lesson", projectId: source.projectId });
      }
      case "delete-lesson": {
        const lessons = state.lessons.filter((lesson) => lesson.id !== action.id);
        if (lessons.length === state.lessons.length) return "not-found";
        return record({ ...state, lessons, plans: state.plans.filter((plan) => plan.lessonId !== action.id) }, "delete-lesson");
      }
      case "draft-plan": {
        const lesson = state.lessons.find((item) => item.id === action.lessonId);
        if (!lesson || !deskThreadIsAllowed(lesson.source, hasThread)) return "not-allowed";
        if (state.plans.some((plan) => plan.lessonId === lesson.id)) return "already-drafted";
        if (state.plans.length >= PLAN_LIMIT) return "limit";
        return record({ ...state, plans: [{ ...row(), lessonId: lesson.id, kind: lesson.kind, decision: "draft" }, ...state.plans] }, "draft-plan", { kind: "prepared-draft", projectId: lesson.source.projectId });
      }
      case "decide-plan": {
        const plan = state.plans.find((item) => item.id === action.id);
        if (!plan || plan.decision !== "draft") return "not-found";
        const lesson = state.lessons.find((item) => item.id === plan.lessonId);
        if (!lesson || !deskThreadIsAllowed(lesson.source, hasThread)) return "not-allowed";
        if (action.decision !== "approved" && action.decision !== "declined") return "not-allowed";
        if (action.decision === "approved" && action.reviewedExactPlan !== true) return "review-required";
        const decidedAt = now();
        const plans = state.plans.map((item) => item.id === plan.id ? { ...item, decision: action.decision, decidedAt } : item);
        return record({ ...state, plans }, action.decision === "approved" ? "approve-plan" : "decline-plan", {
          kind: action.decision === "approved" ? "recorded-approval" : "recorded-decline", projectId: lesson.source.projectId,
        });
      }
      case "delete-plan": {
        const plans = state.plans.filter((plan) => plan.id !== action.id);
        return plans.length === state.plans.length ? "not-found" : record({ ...state, plans }, "delete-plan");
      }
      case "clear-activity": return commit({ ...state, activity: [] });
      case "reset": return commit(newState());
      default: return "not-allowed";
    }
  }

  function revokeProject(projectId: string) {
    const revoked = new Set(state.lessons.filter((lesson) => lesson.source.projectId === projectId).map((lesson) => lesson.id));
    const workNotes = state.workNotes.filter((note) => note.projectId !== projectId);
    if (revoked.size === 0 && workNotes.length === state.workNotes.length) return;
    record({ ...state, workNotes,
      lessons: state.lessons.filter((lesson) => !revoked.has(lesson.id)),
      plans: state.plans.filter((plan) => !revoked.has(plan.lessonId)),
    }, "revoke-project");
  }

  return {
    getSnapshot: () => state,
    subscribe(notify: () => void) { subscribers.add(notify); return () => { subscribers.delete(notify); }; },
    dispatch,
    revokeProject,
  };
}
