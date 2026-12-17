import type { SupportReflection } from "../../../../../supportReflectionModel";
import { browserSupportClock, createActiveSupportReminder, type SupportReminderClock } from "./activeSupportReminder";

export type SupportModelRoute = { model: string; provider: string; endpoint: string };
export type SupportTurn = { role: "user" | "assistant"; content: string; sourceIds?: string[]; usedReflections?: true };

export type SupportSession = {
  id: string;
  route: SupportModelRoute;
  messages: SupportTurn[];
  reflections: SupportReflection[];
  draft: string;
  draftRevision: number;
  error: string | null;
};
type Pending = { id: string; token: symbol; draftRevision: number; preview: SupportTurn };
type SupportAction = "enable" | "remove";
type Snapshot = { sessions: SupportSession[]; pending: Pending | null; reminderVisible: boolean; optIn: boolean | null; action: SupportAction | null };

// One instance per app workspace, alive across route changes only. Never sent to
// a storage API, normal Chat, Persona Workshop, search, exports, or analytics.
export function createSupportSessionStore(clock: SupportReminderClock = browserSupportClock) {
  let state: Snapshot = { sessions: [], pending: null, reminderVisible: false, optIn: null, action: null };
  const listeners = new Set<() => void>();
  function publish(next: Snapshot) {
    state = next;
    listeners.forEach(listener => listener());
  }
  function update(id: string, patch: Partial<SupportSession>) {
    if (!state.sessions.some(item => item.id === id)) return;
    publish({ ...state, sessions: state.sessions.map(item => item.id === id ? { ...item, ...patch } : item) });
  }
  const reminder = createActiveSupportReminder(clock, reminderVisible => publish({ ...state, reminderVisible }));
  return {
    getSnapshot: () => state,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    reminder,
    setOptIn(optIn: boolean) { publish({ ...state, optIn }); },
    startAction(action: SupportAction) {
      if (state.action) return false;
      publish({ ...state, action });
      return true;
    },
    endAction() { publish({ ...state, action: null }); },
    add(id: string, route: SupportModelRoute) {
      publish({ ...state, sessions: [{ id, route, messages: [], reflections: [], draft: "", draftRevision: 0, error: null }, ...state.sessions] });
    },
    setDraft(id: string, draft: string) {
      const session = state.sessions.find(item => item.id === id);
      if (session) update(id, { draft, draftRevision: session.draftRevision + 1 });
    },
    setReflections(id: string, reflections: SupportReflection[]) { update(id, { reflections }); },
    setError(id: string, error: string | null) { update(id, { error }); },
    beginReply(id: string) {
      const session = state.sessions.find(item => item.id === id);
      if (!session || state.pending) return null;
      const pending: Pending = { id, token: Symbol(), draftRevision: session.draftRevision, preview: { role: "user", content: session.draft.trim() } };
      publish({ ...state, pending, sessions: state.sessions.map(item => item.id === id ? { ...item, draft: "", error: null } : item) });
      return pending.token;
    },
    finishReply(token: symbol, result: { messages: SupportTurn[] } | { error: string; attemptedText: string }) {
      const pending = state.pending;
      if (!pending || pending.token !== token) return;
      const sessions = state.sessions.map(item => {
        if (item.id !== pending.id) return item;
        if ("messages" in result) return { ...item, messages: result.messages };
        return { ...item, error: result.error, draft: item.draftRevision === pending.draftRevision ? item.draft || result.attemptedText : item.draft };
      });
      publish({ ...state, sessions, pending: null });
    },
    discard(id: string) {
      publish({ ...state, sessions: state.sessions.filter(item => item.id !== id), pending: state.pending?.id === id ? null : state.pending });
    },
    clear() {
      reminder.reset();
      publish({ ...state, sessions: [], pending: null, reminderVisible: false });
    },
  };
}

export type SupportSessionStore = ReturnType<typeof createSupportSessionStore>;
