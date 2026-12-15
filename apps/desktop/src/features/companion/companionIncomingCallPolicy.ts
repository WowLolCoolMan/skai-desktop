export const COMPANION_INCOMING_CALL_TTL_MS = 60_000;
const urgentQuestionEventType = "task.urgent_question";

export type CompanionIncomingCallSignal = {
  eventId: string;
  runId: string;
  projectId: string;
  eventType: string;
  timestamp: string;
  payload: Record<string, string>;
  task: { id: string; projectId?: string | null; title: string; status: string; requiresApproval?: boolean };
};

export type CompanionIncomingCallSettings = {
  enabled: boolean;
  doNotDisturb: boolean;
  grantedProjectIds: readonly string[];
  quietHours: { enabled: boolean; start: string; end: string };
};

export type CompanionIncomingCallOffer = {
  blockerId: string;
  eventId: string;
  runId: string;
  projectId: string;
  projectName: string;
  taskTitle: string;
  question: string;
  createdAt: number;
  expiresAt: number;
};

export type CompanionIncomingCallAnswer = {
  action: "open-conversation";
  projectId: string;
  runId: string;
  question: string;
};

function validClock(value: string) {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
}

export function isWithinQuietHours(start: string, end: string, now: Date): boolean {
  if (!validClock(start) || !validClock(end)) return false;
  const minute = now.getHours() * 60 + now.getMinutes();
  const parse = (value: string) => {
    const [hours, minutes] = value.split(":").map(Number);
    return hours * 60 + minutes;
  };
  const from = parse(start);
  const to = parse(end);
  if (from === to) return true;
  return from < to ? minute >= from && minute < to : minute >= from || minute < to;
}

function buildOffer(signal: CompanionIncomingCallSignal, settings: CompanionIncomingCallSettings, projectName: string, now: Date, ttlMs: number): CompanionIncomingCallOffer | null {
  if (!settings.enabled || settings.doNotDisturb || !settings.grantedProjectIds.includes(signal.projectId)) return null;
  if (settings.quietHours.enabled && isWithinQuietHours(settings.quietHours.start, settings.quietHours.end, now)) return null;
  if (signal.eventType !== urgentQuestionEventType || signal.task.id !== signal.runId || signal.task.projectId !== signal.projectId) return null;
  if (signal.task.status.toLowerCase() !== "blocked" || signal.task.requiresApproval === true) return null;
  if (signal.payload.urgency !== "urgent" || signal.payload.requiresUserResponse !== "true") return null;
  const question = (signal.payload.question ?? "").trim();
  const createdAt = Date.parse(signal.timestamp);
  if (!signal.eventId || !signal.runId || !signal.projectId || !question || question.length > 500 || !Number.isFinite(createdAt)) return null;
  const expiresAt = createdAt + ttlMs;
  if (expiresAt <= now.getTime()) return null;
  return {
    blockerId: `${signal.projectId}:${signal.runId}`,
    eventId: signal.eventId,
    runId: signal.runId,
    projectId: signal.projectId,
    projectName: projectName.trim().slice(0, 120) || "Authorized project",
    taskTitle: signal.task.title.trim().slice(0, 180) || "Blocked task",
    question: question.slice(0, 500),
    createdAt,
    expiresAt,
  };
}

/** Inert offer policy: answering only opens Companion chat; it cannot approve or resume a task. */
export function createCompanionIncomingCallPolicy(ttlMs = COMPANION_INCOMING_CALL_TTL_MS) {
  let active: CompanionIncomingCallOffer | null = null;
  const handledBlockers = new Set<string>();

  return {
    get current() { return active; },
    observe(signal: CompanionIncomingCallSignal, settings: CompanionIncomingCallSettings, projectName: string, now = new Date()): CompanionIncomingCallOffer | null {
      if (active && active.expiresAt <= now.getTime()) {
        handledBlockers.add(active.blockerId);
        active = null;
      }
      const next = buildOffer(signal, settings, projectName, now, ttlMs);
      if (!next) {
        if (!settings.enabled || settings.doNotDisturb || (settings.quietHours.enabled && isWithinQuietHours(settings.quietHours.start, settings.quietHours.end, now)) || !settings.grantedProjectIds.includes(signal.projectId)) active = null;
        return null;
      }
      if (handledBlockers.has(next.blockerId)) return null;
      if (active?.blockerId === next.blockerId) return active;
      active = next;
      return active;
    },
    answer(): CompanionIncomingCallAnswer | null {
      if (!active) return null;
      const offer = active;
      active = null;
      handledBlockers.add(offer.blockerId);
      return { action: "open-conversation", projectId: offer.projectId, runId: offer.runId, question: offer.question };
    },
    dismiss(): boolean {
      if (!active) return false;
      handledBlockers.add(active.blockerId);
      active = null;
      return true;
    },
    expire(now = Date.now()): boolean {
      if (!active || active.expiresAt > now) return false;
      handledBlockers.add(active.blockerId);
      active = null;
      return true;
    },
    suppress(): void { active = null; },
    hasHandled(blockerId: string): boolean { return handledBlockers.has(blockerId); },
  };
}
