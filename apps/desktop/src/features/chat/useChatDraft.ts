import { useEffect, useRef, useState } from "react";
import type { ChatAttachment } from "../../../shared/contracts";
import { loadChatDraft, saveChatDraft } from "./chatDraftStore";

const CHAT_DRAFT_KEY_PREFIX = "skai.chat.draft.";
const LEGACY_CHAT_DRAFT_KEY = "skai.chat.draft";

const chatDraftKey = (tabId: string, conversationId: string | null) => `${CHAT_DRAFT_KEY_PREFIX}tab.${tabId}.conversation.${conversationId ?? "new"}`;
const chatDraftScope = (tabId: string, conversationId: string | null) => `${tabId}::${conversationId ?? "new"}`;

function readChatDraft(tabId: string, conversationId: string | null) {
  const scopedKey = chatDraftKey(tabId, conversationId);
  const scoped = localStorage.getItem(scopedKey);
  if (scoped !== null) return scoped;
  const legacyKey = `${CHAT_DRAFT_KEY_PREFIX}${conversationId ?? "new"}`;
  const legacy = localStorage.getItem(legacyKey) ?? localStorage.getItem(LEGACY_CHAT_DRAFT_KEY);
  if (legacy !== null) {
    localStorage.setItem(scopedKey, legacy);
    if (legacyKey !== scopedKey) localStorage.removeItem(legacyKey);
    localStorage.removeItem(LEGACY_CHAT_DRAFT_KEY);
    return legacy;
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
  const hydrationGenerationRef = useRef(0);
  const latestAttachmentsRef = useRef(attachments);
  latestAttachmentsRef.current = attachments;

  const updateDraft = (value: string) => { latestDraftRef.current = value; setDraft(value); };

  useEffect(() => {
    const generation = ++hydrationGenerationRef.current;
    const scope = chatDraftScope(tabId, conversationId);
    const scopeChanged = tabRef.current !== tabId || conversationRef.current !== conversationId;
    if (scopeChanged) {
      tabRef.current = tabId;
      conversationRef.current = conversationId;
      hydrationRef.current = "";
      const tabDraft = readChatDraft(tabId, conversationId);
      latestDraftRef.current = tabDraft;
      setDraft(tabDraft);
      latestAttachmentsRef.current = [];
      onSetAttachments([]);
    }
    let active = true;
    const startingDraft = readChatDraft(tabId, conversationId);
    const startingAttachments = latestAttachmentsRef.current;
    void loadChatDraft(tabId, conversationId).then((record) => {
      if (!active || tabRef.current !== tabId || conversationRef.current !== conversationId || hydrationGenerationRef.current !== generation) return;
      const draftEditedDuringHydration = latestDraftRef.current !== startingDraft;
      const attachmentsEditedDuringHydration = latestAttachmentsRef.current !== startingAttachments;
      const restoredDraft = draftEditedDuringHydration
        ? latestDraftRef.current
        : localStorage.getItem(chatDraftKey(tabId, conversationId)) ?? record?.draft ?? latestDraftRef.current;
      if (!draftEditedDuringHydration) updateDraft(restoredDraft);
      const restoredAttachments = attachmentsEditedDuringHydration ? latestAttachmentsRef.current : record?.attachments ?? latestAttachmentsRef.current;
      if (!attachmentsEditedDuringHydration && record) onSetAttachments(record.attachments);
      hydrationRef.current = scope;
      localStorage.setItem(chatDraftKey(tabId, conversationId), restoredDraft);
      void saveChatDraft({ tabId, conversationId, draft: restoredDraft, attachments: restoredAttachments, updatedAt: Date.now() }).then((saved) => {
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

  useEffect(() => {
    const scope = chatDraftScope(tabId, conversationId);
    if (hydrationRef.current !== scope) return;
    void saveChatDraft({ tabId, conversationId, draft: latestDraftRef.current, attachments, updatedAt: Date.now() }).then((saved) => {
      if (tabRef.current === tabId && conversationRef.current === conversationId) setPersistenceWarning(saved ? null : "This draft could not be saved locally. It may be too large or local storage may be unavailable.");
    });
  }, [attachments, tabId, conversationId]);

  return { draft, updateDraft, persistenceWarning };
}
