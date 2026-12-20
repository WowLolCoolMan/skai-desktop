import { Fragment, useEffect, useRef, useState } from "react";
import type { Message, Model } from "../../app/types";
import type { ChatRunActivity } from "./chatRunActivity";
import { ChatRunActivityPanel } from "./ChatRunActivityPanel";
import type { ChatAttachment } from "../../../shared/contracts";
import { Button } from "../../components/ui/Primitives";
import { ChatMessage } from "./ChatMessage";
import { IDLE, SETTLE_MS, createAutoScrollState, selectUserScrolled, transitionAutoScroll, type AutoScrollEvent, type AutoScrollState } from "../../components/workspace/opencode-auto-scroll-machine";

const CHAT_SCROLL_KEY_PREFIX = "skai.chat.scroll.";
const chatScrollKey = (conversationId: string | null) => `${CHAT_SCROLL_KEY_PREFIX}${conversationId ?? "new"}`;
type ChatScrollPosition = { top: number; messageCount: number; wasAtLatest: boolean };

function localDayKey(value: string) {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return null;
  return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
}

function dayLabel(value: string) {
  const date = new Date(value);
  const today = new Date();
  const yesterday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1);
  if (localDayKey(value) === localDayKey(today.toISOString())) return "Today";
  if (localDayKey(value) === localDayKey(yesterday.toISOString())) return "Yesterday";
  return date.toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric", year: date.getFullYear() === today.getFullYear() ? undefined : "numeric" });
}

type ChatMessageListProps = {
  reading?: boolean;
  conversationId: string | null;
  projectId?: string | null;
  messages: Message[];
  busy: boolean;
  runActivities: ChatRunActivity[];
  models: Model[];
  copiedMessage: number | null;
  onCopy: (content: string, index: number) => void;
  onRetry: (index: number, model?: Model) => void;
  onArtifactRetry: (index: number) => void;
  onFork: (index: number) => void;
  onEdit: (index: number, content: string, attachments: ChatAttachment[]) => Promise<boolean>;
};

export function ChatMessageList({ reading, conversationId, projectId = null, messages, busy, runActivities, models, copiedMessage, onCopy, onRetry, onArtifactRetry, onFork, onEdit }: ChatMessageListProps) {
  const [showJumpToLatest, setShowJumpToLatest] = useState(false);
  const [newOutputCount, setNewOutputCount] = useState(0);
  const [newActivityStartIndex, setNewActivityStartIndex] = useState<number | null>(null);
  const messageListRef = useRef<HTMLDivElement>(null);
  const previousConversationIdRef = useRef(conversationId);
  const lastReadMessageCountRef = useRef(messages.length);
  const messagesCountRef = useRef(messages.length);
  messagesCountRef.current = messages.length;
  const previousMessageCountRef = useRef(messages.length);
  const previousLatestContentRef = useRef(messages.at(-1)?.content ?? "");
  const restoreScrollPendingRef = useRef(true);
  const stickToLatestRef = useRef(true);
  const scrollMachineRef = useRef<AutoScrollState>(IDLE);
  const settleAttemptRef = useRef(0);
  const dispatchScroll = (event: AutoScrollEvent) => {
    const transition = transitionAutoScroll(scrollMachineRef.current, event);
    scrollMachineRef.current = transition.state;
    stickToLatestRef.current = !selectUserScrolled(transition.state);
    return transition.effects;
  };
  const savedScrollPositionsRef = useRef(new Map<string, ChatScrollPosition>());
  const latestContent = messages.at(-1)?.content ?? "";
  const activitiesByUserIndex = new Map<number, ChatRunActivity[]>();
  for (const activity of runActivities) activitiesByUserIndex.set(activity.userMessageIndex, [...(activitiesByUserIndex.get(activity.userMessageIndex) ?? []), activity]);
  const hasActiveActivity = runActivities.some((activity) => activity.status === "waiting" || activity.status === "streaming");

  useEffect(() => {
    const key = chatScrollKey(conversationId);
    return () => {
      // A newly mounted conversation may not have loaded its messages yet. Do not
      // overwrite that conversation's saved position with the empty list's zero.
      if (restoreScrollPendingRef.current) return;
      const node = messageListRef.current;
      // React clears refs before effect cleanup on unmount; that is not a real
      // scroll position and must not be persisted as zero.
      if (!node) return;
      const remembered = savedScrollPositionsRef.current.get(key);
      if (remembered) {
        try { localStorage.setItem(key, JSON.stringify(remembered)); } catch { /* The in-memory position still protects this mounted workspace. */ }
        return;
      }
      const distanceFromLatest = node.scrollHeight - node.scrollTop - node.clientHeight;
      if (node.scrollTop === 0) {
        try {
          const saved = JSON.parse(localStorage.getItem(key) ?? "null") as { top?: number; wasAtLatest?: boolean } | null;
          // A route can reset the outgoing list before this cleanup runs. Keep
          // the last user-scrolled offset instead of replacing it with that reset.
          if (saved && Number(saved.top) > 0 && saved.wasAtLatest === false) return;
        } catch { /* Continue with the current DOM position for older values. */ }
      }
      localStorage.setItem(key, JSON.stringify({ top: Math.max(0, Math.round(node.scrollTop)), messageCount: lastReadMessageCountRef.current, wasAtLatest: distanceFromLatest < 56 }));
    };
  }, [conversationId, messages.length]);

  useEffect(() => {
    const node = messageListRef.current;
    if (!node) return;
    const updateScrollState = (event?: Event) => {
      const distanceFromLatest = node.scrollHeight - node.scrollTop - node.clientHeight;
      if (event && !restoreScrollPendingRef.current) {
        dispatchScroll({ type: "scroll", overflow: node.scrollHeight > node.clientHeight, scrollTop: node.scrollTop, maxScroll: Math.max(0, node.scrollHeight - node.clientHeight), threshold: 56 });
      }
      const atLatest = event ? !selectUserScrolled(scrollMachineRef.current) : distanceFromLatest < 56;
      if (!event && restoreScrollPendingRef.current) stickToLatestRef.current = atLatest;
      if (atLatest) lastReadMessageCountRef.current = messagesCountRef.current;
      setShowJumpToLatest(!atLatest && node.scrollHeight > node.clientHeight + 12);
      if (atLatest) { setNewOutputCount(0); setNewActivityStartIndex(null); }
      if (event && !restoreScrollPendingRef.current) {
        const key = chatScrollKey(conversationId);
        const position = { top: Math.max(0, Math.round(node.scrollTop)), messageCount: lastReadMessageCountRef.current, wasAtLatest: atLatest };
        savedScrollPositionsRef.current.set(key, position);
        try { localStorage.setItem(key, JSON.stringify(position)); } catch { /* Scroll restoration is best-effort when local storage is full. */ }
      }
    };
    node.addEventListener("scroll", updateScrollState, { passive: true });
    updateScrollState();
    // Adding context or growing the editor changes available reading height.
    // Keep the last reply in view only if the reader has not scrolled away.
    const resize = reading ? new ResizeObserver(() => {
      if (!restoreScrollPendingRef.current && stickToLatestRef.current) node.scrollTop = node.scrollHeight;
    }) : null;
    resize?.observe(node);
    return () => {
      resize?.disconnect();
      node.removeEventListener("scroll", updateScrollState);
    };
  }, [conversationId, messages.length > 0, reading]);

  useEffect(() => {
    const conversationChanged = previousConversationIdRef.current !== conversationId;
    if (conversationChanged) {
      previousConversationIdRef.current = conversationId;
      restoreScrollPendingRef.current = true;
      previousMessageCountRef.current = messages.length;
      previousLatestContentRef.current = latestContent;
      const scrollKey = chatScrollKey(conversationId);
      let saved: ChatScrollPosition | null = savedScrollPositionsRef.current.get(scrollKey) ?? null;
      if (!saved) {
        try {
          const raw = JSON.parse(localStorage.getItem(scrollKey) ?? "null");
          if (raw && typeof raw === "object") saved = { top: Number(raw.top) || 0, messageCount: Number(raw.messageCount) || 0, wasAtLatest: raw.wasAtLatest !== false };
          else if (typeof raw === "number") saved = { top: raw, messageCount: messages.length, wasAtLatest: true };
        } catch { /* Older builds stored only the scroll offset. */ }
      }
      lastReadMessageCountRef.current = saved?.messageCount ?? messages.length;
      const unseenCount = Math.max(0, messages.length - (saved?.messageCount ?? messages.length));
      setNewOutputCount(saved?.wasAtLatest === false ? unseenCount : 0);
      setNewActivityStartIndex(saved?.wasAtLatest === false && unseenCount > 0 ? Math.min(saved?.messageCount ?? 0, messages.length - 1) : null);
    } else {
      const addedMessages = Math.max(0, messages.length - previousMessageCountRef.current);
      const contentChanged = latestContent !== previousLatestContentRef.current;
      if (!stickToLatestRef.current && (addedMessages > 0 || contentChanged)) {
        setNewActivityStartIndex((current) => current ?? Math.min(previousMessageCountRef.current, Math.max(0, messages.length - 1)));
        setNewOutputCount((current) => current + Math.max(addedMessages, contentChanged ? 1 : 0));
      }
      previousMessageCountRef.current = messages.length;
      previousLatestContentRef.current = latestContent;
    }
    if (conversationChanged || restoreScrollPendingRef.current) {
      // Wait for persisted messages before consuming the restore request. On an
      // initial mount, the first render can be empty while the conversation loads.
      if (conversationId && messages.length === 0) return;
      restoreScrollPendingRef.current = false;
      const scrollKey = chatScrollKey(conversationId);
      const raw = savedScrollPositionsRef.current.get(scrollKey) ?? localStorage.getItem(scrollKey) ?? (reading ? { top: 0, messageCount: messages.length, wasAtLatest: true } : "0");
      scrollMachineRef.current = createAutoScrollState(busy);
      stickToLatestRef.current = true;
      let savedTop: number;
      try {
        const value = typeof raw === "string" ? JSON.parse(raw) as { top?: number; messageCount?: number; wasAtLatest?: boolean } | number : raw;
        savedTop = typeof value === "number" ? value : Number(value.top ?? 0);
        if (typeof value === "object" && value !== null) {
          scrollMachineRef.current = createAutoScrollState(busy);
          if (value.wasAtLatest === false) dispatchScroll({ type: "pause", overflow: true });
          else stickToLatestRef.current = true;
        }
      } catch { savedTop = Number(raw); }
      const top = Number.isFinite(savedTop) ? Math.max(0, savedTop) : 0;
      const position = typeof raw === "object" && raw !== null
        ? { top, messageCount: Number(raw.messageCount) || lastReadMessageCountRef.current, wasAtLatest: raw.wasAtLatest !== false }
        : { top, messageCount: lastReadMessageCountRef.current, wasAtLatest: stickToLatestRef.current };
      savedScrollPositionsRef.current.set(scrollKey, position);
      // A fresh Chat should open on the last turn. Preserve a reader’s saved offset,
      // but not stale pixels when the window has changed size since the last visit.
      const list = messageListRef.current;
      const frame = window.requestAnimationFrame(() => {
        if (list && list === messageListRef.current) list.scrollTop = reading && position.wasAtLatest ? list.scrollHeight : top;
      });
      return () => window.cancelAnimationFrame(frame);
      return;
    }
    if (!stickToLatestRef.current) return;
    window.requestAnimationFrame(() => {
      const list = messageListRef.current;
      if (!list || !stickToLatestRef.current) return;
      // Follow streaming output without a smooth animation competing with
      // the reader's own scroll input.
      dispatchScroll({ type: "flight.started", top: Math.max(0, list.scrollHeight - list.clientHeight) });
      list.scrollTop = list.scrollHeight;
    });
  }, [conversationId, latestContent, messages.length, busy, reading]);

  useEffect(() => {
    const attempt = ++settleAttemptRef.current;
    const effects = dispatchScroll({ type: "working.changed", working: busy, attempt });
    if (!effects.some((effect) => effect.type === "settle.start")) return;
    const timer = window.setTimeout(() => dispatchScroll({ type: "settle.elapsed", attempt }), SETTLE_MS);
    return () => window.clearTimeout(timer);
  }, [busy]);

  const jumpToLatest = () => {
    dispatchScroll({ type: "scroll.bottom", force: true });
    setShowJumpToLatest(false);
    setNewOutputCount(0);
    setNewActivityStartIndex(null);
    const list = messageListRef.current;
    if (list) {
      dispatchScroll({ type: "flight.started", top: Math.max(0, list.scrollHeight - list.clientHeight) });
      list.scrollTop = list.scrollHeight;
    }
  };

  useEffect(() => {
    let targetId = window.location.hash.slice(1);
    try { targetId = decodeURIComponent(targetId); } catch { return; }
    if (!targetId.startsWith(`chat-message-${encodeURIComponent(conversationId ?? "new")}-`)) return;
    window.requestAnimationFrame(() => document.getElementById(targetId)?.scrollIntoView({ block: "center" }));
  }, [conversationId, messages.length]);

  return <>
    <div className="message-list" ref={messageListRef}>{messages.map((message, index) => {
      const timestamp = message.createdAtUtc && Number.isFinite(Date.parse(message.createdAtUtc)) ? message.createdAtUtc : null;
      const previousTimestamp = index > 0 ? messages[index - 1].createdAtUtc : null;
      const dayChanged = timestamp && (!previousTimestamp || !Number.isFinite(Date.parse(previousTimestamp)) || localDayKey(timestamp) !== localDayKey(previousTimestamp));
      return <Fragment key={`message-${index}`}>{dayChanged && <time className="chat-date-separator" dateTime={timestamp!}>{dayLabel(timestamp!)}</time>}{newActivityStartIndex === index && <div className="new-activity-divider" role="separator">New activity</div>}<ChatMessage reading={reading} message={message} index={index} models={models} busy={busy} conversationId={conversationId} projectId={projectId} copied={copiedMessage === index} onCopy={onCopy} onRetry={onRetry} onArtifactRetry={onArtifactRetry} onFork={onFork} onEdit={onEdit} />{message.role === "user" && activitiesByUserIndex.get(index)?.map((activity) => <ChatRunActivityPanel activity={activity} key={activity.operationId} />)}</Fragment>;
    })}{busy && !hasActiveActivity ? <p className="chat-run-activity-preparing" role="status">Preparing the local model request…</p> : null}</div>
    {showJumpToLatest && <div className="chat-latest-action"><Button variant="secondary" type="button" onClick={jumpToLatest}>{newOutputCount ? `${newOutputCount} new ${newOutputCount === 1 ? "message" : "messages"} · ` : ""}Jump to latest ↓</Button></div>}
  </>;
}
