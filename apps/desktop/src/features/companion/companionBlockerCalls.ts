import {
  evaluateHostUrgentQuestion,
  type CompanionUrgentQuestionHostSnapshot,
  type HostUrgentQuestionEnvelopeV1,
} from "./companionHostUrgentQuestionContract";

const DEBOUNCE_MS = 5_000;
const CONTINUOUS_WORK_MS = 20_000;
const LAST_PROGRESS_MS = 45_000;
const READBACK_MS = 5_000;
const RING_COOLDOWN_MS = 60_000;
const SEEN_QUESTION_MS = 10 * 60_000;
const CALL_LIMIT_MS = 90_000;
const SILENCE_MS = 25_000;
const REPEAT_AFTER_MS = 8_000;
const REVIEW_MS = 120_000;
const REASONS = new Set(["needs-user-direction", "missing-user-context"]);

type Origin = Readonly<{ projectId: string; runId: string; threadId: string }>;
type QuestionScope = Origin & Readonly<{
  grantId: string; grantRevision: number; taskRevision: number; questionId: string;
}>;

export type CompanionBlockerReadback = CompanionUrgentQuestionHostSnapshot & Readonly<{
  checkedAt: number;
  preference: {
    optedIn: boolean; doNotDisturb: boolean; outsideQuietHours: boolean;
    localVoice: "ready" | "unavailable"; userBusyElsewhere: boolean;
  };
  thread: {
    id: string; projectId: string; latestRunId: string;
    activeSince: number; lastProgressAt: number; progressCount: number;
  };
  question: {
    id: string; status: "unresolved" | "resolved"; text: string;
    reasonCode: string; blockedSince: number;
  };
}>;

export type PrivateBlockerReview = Readonly<{
  id: number;
  scope: QuestionScope;
  question: string;
  answer: string | null;
  taskDrafts: readonly string[];
}>;
export type BlockerCallEnd = "done" | "resolved" | "silence" | "timeout" | "interrupted" | "unavailable" | "stale";

type Candidate = Readonly<{
  scope: QuestionScope; question: string; reason: string;
  openedAt: number; expiresAt: number;
}>;
type Session = {
  id: number; candidate: Candidate; acceptedAt: number; threshold: number;
  lastUserInput: number; repeated: boolean; answer: string | null; taskDrafts: string[];
};

function bounded(value: unknown, limit: number): value is string {
  return typeof value === "string" && value.length <= limit
    && value.trim().length > 0 && !/[\u0000-\u001f\u007f]/u.test(value);
}

function readOrigin(envelope: unknown, threadId: string): Origin | null {
  if (!envelope || typeof envelope !== "object") return null;
  const { projectId, runId } = envelope as Partial<HostUrgentQuestionEnvelopeV1>;
  return bounded(projectId, 160) && bounded(runId, 160) && bounded(threadId, 160)
    ? Object.freeze({ projectId, runId, threadId }) : null;
}

/**
 * No UI, media, Host, task mutation or notification transport. A future main
 * process must supply an authenticated Host event plus a fresh authoritative
 * readback, verified local call availability, and real explicit user gestures.
 * The legacy page's plain task journal events are not such a source.
 */
export function createCompanionBlockerCalls(options: {
  now(): number;
  readCurrent(origin: Origin): CompanionBlockerReadback | null;
  /** Read from validated Companion settings, never from the account/profile name. */
  resolveCompanionDisplayName?(): string | null;
  /** Releases this ID’s owned UI and media; this signal is not native shutdown evidence. */
  onHangup?(event: Readonly<{ type: "companion-call-stopped"; id: number; reason: BlockerCallEnd }>): void;
}) {
  let sequence = 0;
  let lastClock = -Infinity;
  let lastOffer = -Infinity;
  const seen = new Map<string, number>();
  let offered: { id: number; candidate: Candidate } | null = null;
  let active: Session | null = null;
  let review: { value: PrivateBlockerReview; candidate: Candidate; expiresAt: number } | null = null;

  const monotonicNow = () => {
    const now = options.now();
    if (!Number.isFinite(now) || now < lastClock) return NaN;
    lastClock = now;
    return now;
  };

  const read = ({ projectId, runId, threadId }: Origin, now: number) => {
    if (!Number.isFinite(now)) return null;
    try {
      const current = options.readCurrent({ projectId, runId, threadId });
      if (!current?.thread || !current.question || typeof current.question.text !== "string" || !current.preference
          || !Number.isFinite(current.checkedAt)
          || current.checkedAt > now || now - current.checkedAt > READBACK_MS) return null;
      return current;
    } catch { return null; }
  };
  const allowed = (current: CompanionBlockerReadback, ringing: boolean) =>
    current.preference.optedIn === true && current.preference.doNotDisturb === false
    && current.preference.outsideQuietHours === true && current.preference.localVoice === "ready"
    && (!ringing || current.preference.userBusyElsewhere === true);

  const currentScope = (candidate: Candidate, current: CompanionBlockerReadback): "current" | "resolved" | "stale" => {
    const { scope } = candidate;
    const { thread, question, activeProjectGrant: grant, currentTask: task } = current;
    if (!grant || grant.projectId !== scope.projectId || grant.grantId !== scope.grantId || grant.revision !== scope.grantRevision
        || thread.id !== scope.threadId || thread.projectId !== scope.projectId || thread.latestRunId !== scope.runId
        || !task || task.id !== scope.runId || task.projectId !== scope.projectId
        || question.id !== scope.questionId || question.blockedSince !== candidate.openedAt) return "stale";
    if (question.status === "resolved") return "resolved";
    return question.status === "unresolved"
      && question.text.trim() === candidate.question && question.reasonCode === candidate.reason
      && task.status === "blocked" && task.requiresApproval === false && task.revision === scope.taskRevision
      ? "current" : "stale";
  };

  const check = (candidate: Candidate, now: number, ringing: boolean) => {
    const current = read(candidate.scope, now);
    return current && allowed(current, ringing) ? currentScope(candidate, current) : "unavailable";
  };

  const end = (session: Session, reason: BlockerCallEnd) => {
    if (active !== session) return;
    active = null;
    session.answer = null;
    session.taskDrafts.length = 0;
    try { options.onHangup?.(Object.freeze({ type: "companion-call-stopped", id: session.id, reason })); }
    catch { review = null; }
  };

  const sweep = (now: number) => {
    for (const [key, expiresAt] of seen) if (now >= expiresAt) seen.delete(key);
    if (offered && (now >= offered.candidate.expiresAt || check(offered.candidate, now, true) !== "current")) offered = null;
    if (review && (now >= review.expiresAt || check(review.candidate, now, false) !== "current")) review = null;
    if (!active) return;
    const state = check(active.candidate, now, false);
    if (state !== "current") end(active, state);
    else if (now >= active.threshold) end(active, "timeout");
    else if (now - active.lastUserInput >= SILENCE_MS) end(active, "silence");
  };

  const preview = () => offered ? Object.freeze({
    id: offered.id, expiresAt: offered.candidate.expiresAt, kind: "private-blocker-offer" as const,
  }) : null;

  const privateDisplayName = () => {
    try {
      const name = options.resolveCompanionDisplayName?.();
      return bounded(name, 48) && !/[\u202a-\u202e\u2066-\u2069]/u.test(name) ? name.trim() : null;
    } catch { return null; }
  };

  const sessionFor = (id: number, now: number) => {
    sweep(now);
    return active?.id === id ? active : null;
  };

  return {
    observe(envelope: unknown, originatingThreadId: string) {
      const now = monotonicNow();
      sweep(now);
      if (active || offered || review || now - lastOffer < RING_COOLDOWN_MS) return null;
      const origin = readOrigin(envelope, originatingThreadId);
      if (!origin) return null;
      const current = read(origin, now);
      if (!current || !allowed(current, true)) return null;
      const verdict = evaluateHostUrgentQuestion(envelope, { ...current, enabled: true, doNotDisturb: false, now: new Date(now) });
      if (verdict.kind !== "offer" || !REASONS.has(verdict.offer.reasonCode)) return null;
      const { offer } = verdict;
      const { thread, question, activeProjectGrant: grant, currentTask: task } = current;
      const openedAt = Date.parse((envelope as HostUrgentQuestionEnvelopeV1).createdAt);
      if (!grant || !task || question.blockedSince !== openedAt
          || now - openedAt < DEBOUNCE_MS || !Number.isSafeInteger(thread.progressCount) || thread.progressCount < 2
          || !Number.isFinite(thread.activeSince) || !Number.isFinite(thread.lastProgressAt)
          || openedAt - thread.activeSince < CONTINUOUS_WORK_MS
          || thread.lastProgressAt < thread.activeSince || thread.lastProgressAt > openedAt
          || openedAt - thread.lastProgressAt > LAST_PROGRESS_MS) return null;
      const scope = Object.freeze({ ...origin, grantId: grant.grantId, grantRevision: grant.revision,
        taskRevision: task.revision, questionId: offer.decisionId });
      const key = JSON.stringify([scope.projectId, scope.runId, scope.threadId, scope.questionId]);
      const candidate = Object.freeze({ scope, question: offer.question, reason: offer.reasonCode, openedAt, expiresAt: offer.expiresAt });
      if (seen.has(key) || currentScope(candidate, current) !== "current") return null;
      // Stable question ID + first blocked timestamp: reissued event IDs cannot reset expiry.
      seen.set(key, openedAt + SEEN_QUESTION_MS);
      lastOffer = now;
      offered = { id: ++sequence, candidate };
      return preview();
    },
    tick() { sweep(monotonicNow()); return preview(); },
    accept(id: number) {
      const now = monotonicNow();
      sweep(now);
      if (offered?.id !== id) return null;
      const candidate = offered.candidate;
      offered = null;
      active = { id, candidate, acceptedAt: now, threshold: now + CALL_LIMIT_MS, lastUserInput: now,
        repeated: false, answer: null, taskDrafts: [] };
      return Object.freeze({ id, question: candidate.question, companionDisplayName: privateDisplayName() });
    },
    decline(id: number) {
      sweep(monotonicNow());
      if (offered?.id !== id) return false;
      offered = null;
      return true;
    },
    repeat(id: number) {
      const now = monotonicNow();
      const session = sessionFor(id, now);
      if (!session || session.repeated || now - session.acceptedAt < REPEAT_AFTER_MS) return null;
      session.repeated = true;
      return session.candidate.question;
    },
    captureAnswer(id: number, text: string) {
      const now = monotonicNow();
      const session = sessionFor(id, now);
      if (!session || !bounded(text, 1600)) return false;
      session.answer = text.trim();
      session.lastUserInput = now;
      return true;
    },
    keepTaskDraft(id: number, text: string, userChoice: "keep-as-draft") {
      const now = monotonicNow();
      const session = sessionFor(id, now);
      if (!session || userChoice !== "keep-as-draft" || !bounded(text, 1000)
          || session.taskDrafts.length >= 3 || session.taskDrafts.includes(text.trim())) return false;
      session.taskDrafts.push(text.trim());
      session.lastUserInput = now;
      return true;
    },
    done(id: number): PrivateBlockerReview | null {
      const now = monotonicNow();
      const session = sessionFor(id, now);
      if (!session) return null;
      const { candidate, answer, taskDrafts } = session;
      const value = answer || taskDrafts.length ? Object.freeze({
        id, scope: candidate.scope, question: candidate.question, answer, taskDrafts: Object.freeze([...taskDrafts]),
      }) : null;
      review = value ? { value, candidate, expiresAt: now + REVIEW_MS } : null;
      end(session, "done");
      return review?.value === value ? value : null;
    },
    interrupt(id: number) {
      const session = sessionFor(id, monotonicNow());
      if (!session) return false;
      end(session, "interrupted");
      return true;
    },
    discardReview(id: number) {
      sweep(monotonicNow());
      if (review?.value.id !== id) return false;
      review = null;
      return true;
    },
    /** Separate explicit review. Return a scoped note, not an approval, command or resume. */
    confirmAnswerForAttachment(id: number, userChoice: "attach-reviewed-note") {
      sweep(monotonicNow());
      if (review?.value.id !== id || !review.value.answer || userChoice !== "attach-reviewed-note") return null;
      const { scope, answer } = review.value;
      review = null;
      return Object.freeze({ kind: "reviewed-answer-note" as const, scope, answer });
    },
  };
}
