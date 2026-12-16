import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { ChatAttachment } from "../../../shared/contracts";
import { loadChatDraft, saveChatDraft } from "./chatDraftStore";

const CHAT_DRAFT_KEY_PREFIX = "skai.chat.draft.";

const chatDraftKey = (tabId: string, conversationId: string | null) => `${CHAT_DRAFT_KEY_PREFIX}tab.${tabId}.conversation.${conversationId ?? "new"}`;
const chatDraftScope = (tabId: string, conversationId: string | null) => `${tabId}::${conversationId ?? "new"}`;

function sameAttachmentSelection(left: ChatAttachment[], right: ChatAttachment[]) {
  return left === right || (left.length === right.length && left.every((attachment, index) => attachment === right[index]));
}

function readChatDraft(tabId: string, conversationId: string | null) {
  const scopedKey = chatDraftKey(tabId, conversationId);
  const scoped = localStorage.getItem(scopedKey);
  if (scoped !== null) return scoped;
  const legacyKey = conversationId === null ? null : `${CHAT_DRAFT_KEY_PREFIX}${conversationId}`;
  // Only a key naming the exact conversation proves ownership. Unscoped
  // legacy drafts have no tab or thread owner, so leave them untouched.
  const legacy = legacyKey ? localStorage.getItem(legacyKey) : null;
  if (legacyKey && legacy !== null) {
    localStorage.setItem(scopedKey, legacy);
    if (legacyKey !== scopedKey) localStorage.removeItem(legacyKey);
    return legacy;
  }
  if (conversationId !== null) {
    const ownerSuffix = `.conversation.${conversationId}`;
    const previousKeys = Object.keys(localStorage).filter((key) =>
      key.startsWith(`${CHAT_DRAFT_KEY_PREFIX}tab.`) && key.endsWith(ownerSuffix));
    if (previousKeys.length === 1) {
      const previousValue = localStorage.getItem(previousKeys[0]);
      if (previousValue !== null) {
        localStorage.setItem(scopedKey, previousValue);
        localStorage.removeItem(previousKeys[0]);
        return previousValue;
      }
    }
  }
  return "";
}

export function useChatDraft(tabId: string, conversationId: string | null, attachments: ChatAttachment[], onSetAttachments: (attachments: ChatAttachment[]) => void) {
  const [draft, setDraft] = useState(() => readChatDraft(tabId, conversationId));
  const [persistenceWarning, setPersistenceWarning] = useState<string | null>(null);
  const latestDraftRef = useRef(draft);
  const tabRef = useRef(tabId);
  const conversationRef = useRef(conversationId);
  const hydrationRef = useRef("");
  const pendingFirstSave = useRef<{ conversationId: string; draft: string; attachments: ChatAttachment[] } | null>(null);
  const prepareFirstSave = (savedId: string, nextDraft: string, nextAttachments: ChatAttachment[]) => {
    if (tabRef.current !== tabId || conversationRef.current !== null || conversationId !== null) return;
    pendingFirstSave.current = { conversationId: savedId, draft: nextDraft, attachments: nextAttachments };
  };
  const hydrationGenerationRef = useRef(0);
  const latestAttachmentsRef = useRef(attachments);
  latestAttachmentsRef.current = attachments;

  const updateDraft = (value: string) => {
    // Commit the draft to its owner synchronously at the input event. A fast
    // thread switch can happen before the next passive effect, so the effect
    // alone is too late to preserve the old thread's last keystroke.
    if (tabRef.current !== tabId || conversationRef.current !== conversationId) return;
    latestDraftRef.current = value;
    try { localStorage.setItem(chatDraftKey(tabId, conversationId), value); }
    catch { setPersistenceWarning("This draft could not be saved locally. It may be too large or local storage may be unavailable."); }
    setDraft(value);
  };

  useLayoutEffect(() => {
    const generation = ++hydrationGenerationRef.current;
    const scope = chatDraftScope(tabId, conversationId);
    const scopeChanged = tabRef.current !== tabId || conversationRef.current !== conversationId;
    let firstSave: typeof pendingFirstSave.current = null;
    if (scopeChanged) {
      // An explicit tab/thread switch can never consume another scope's first-save handoff.
      const pending = pendingFirstSave.current;
      firstSave = tabRef.current === tabId && conversationRef.current === null && pending?.conversationId === conversationId ? pending : null;
      pendingFirstSave.current = null;
      tabRef.current = tabId;
      conversationRef.current = conversationId;
      hydrationRef.current = "";
      const tabDraft = firstSave?.draft ?? readChatDraft(tabId, conversationId);
      latestDraftRef.current = tabDraft;
      setDraft(tabDraft);
      latestAttachmentsRef.current = firstSave?.attachments ?? [];
      onSetAttachments(latestAttachmentsRef.current);
      if (firstSave) updateDraft(tabDraft);
    }
    let active = true;
    const startingDraft = readChatDraft(tabId, conversationId);
    const startingAttachments = latestAttachmentsRef.current;
    void loadChatDraft(tabId, conversationId).then((record) => {
      if (!active || tabRef.current !== tabId || conversationRef.current !== conversationId || hydrationGenerationRef.current !== generation) return;
      const draftEditedDuringHydration = latestDraftRef.current !== startingDraft;
      const attachmentsEditedDuringHydration = !sameAttachmentSelection(latestAttachmentsRef.current, startingAttachments);
      const restoredDraft = draftEditedDuringHydration
        ? latestDraftRef.current
        : localStorage.getItem(chatDraftKey(tabId, conversationId)) ?? record?.draft ?? latestDraftRef.current;
      if (!draftEditedDuringHydration) updateDraft(restoredDraft);
      const restoredAttachments = attachmentsEditedDuringHydration ? latestAttachmentsRef.current : firstSave?.attachments ?? record?.attachments ?? latestAttachmentsRef.current;
      if (!attachmentsEditedDuringHydration && (firstSave || record)) onSetAttachments(restoredAttachments);
      hydrationRef.current = scope;
      localStorage.setItem(chatDraftKey(tabId, conversationId), restoredDraft);
      void saveChatDraft({ tabId, conversationId, draft: restoredDraft, attachments: restoredAttachments, updatedAt: Date.now() }, record?.migrationSourceKey).then((saved) => {
        if (tabRef.current === tabId && conversationRef.current === conversationId && hydrationGenerationRef.current === generation) setPersistenceWarning(saved ? null : "This draft could not be saved locally. It may be too large or local storage may be unavailable.");
      });
    });
    return () => { active = false; };
  // Hydrate whenever the workspace tab or conversation changes. A single tab
  // can host many threads, so retaining the previous thread's composer here
  // would leak private draft text and attachments into the next conversation.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tabId, conversationId]);

  useEffect(() => {
    const scope = chatDraftScope(tabId, conversationId);
    if (hydrationRef.current !== scope) return;
    localStorage.setItem(chatDraftKey(tabId, conversationId), draft);
    const timer = window.setTimeout(() => {
      void saveChatDraft({ tabId, conversationId, draft: latestDraftRef.current, attachments: latestAttachmentsRef.current, updatedAt: Date.now() }).then((saved) => {
        if (tabRef.current === tabId && conversationRef.current === conversationId) setPersistenceWarning(saved ? null : "This draft could not be saved locally. It may be too large or local storage may be unavailable.");
      });
    }, 300);
    return () => window.clearTimeout(timer);
  }, [draft, tabId, conversationId]);

  useLayoutEffect(() => {
    const scope = chatDraftScope(tabId, conversationId);
    if (hydrationRef.current !== scope) return;
    void saveChatDraft({ tabId, conversationId, draft: latestDraftRef.current, attachments, updatedAt: Date.now() }).then((saved) => {
      if (tabRef.current === tabId && conversationRef.current === conversationId) setPersistenceWarning(saved ? null : "This draft could not be saved locally. It may be too large or local storage may be unavailable.");
    });
  }, [attachments, tabId, conversationId]);

  return { draft, updateDraft, persistenceWarning, prepareFirstSave };
}
