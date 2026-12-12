import type { ChatAttachment } from "../../../shared/contracts";

export type ChatDraftRecord = { tabId: string; conversationId: string | null; draft: string; attachments: ChatAttachment[]; updatedAt: number };
export type LoadedChatDraft = ChatDraftRecord & { migrationSourceKey?: string };

const databaseName = "skai-chat-drafts";
const databaseVersion = 1;
const storeName = "drafts";
const maxDraftCharacters = 24_000;
const maxAttachments = 5;
const maxAttachmentCharacters = 20 * 1024 * 1024;
let databasePromise: Promise<IDBDatabase> | null = null;

const draftStorageKey = (tabId: string, conversationId: string | null) => `${tabId}::${conversationId ?? "new"}`;

function openDatabase(): Promise<IDBDatabase> {
  if (databasePromise) return databasePromise;
  databasePromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(databaseName, databaseVersion);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(storeName)) request.result.createObjectStore(storeName, { keyPath: "tabId" });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => { databasePromise = null; reject(request.error ?? new Error("Chat draft storage could not be opened.")); };
  });
  return databasePromise;
}

function validate(record: ChatDraftRecord): boolean {
  return record.draft.length <= maxDraftCharacters
    && record.attachments.length <= maxAttachments
    && record.attachments.every((item) => typeof item.fileName === "string" && typeof item.content === "string")
    && record.attachments.reduce((total, item) => total + item.content.length, 0) <= maxAttachmentCharacters;
}

export async function loadChatDraft(tabId: string, conversationId: string | null): Promise<LoadedChatDraft | null> {
  try {
    const database = await openDatabase();
    try {
      const record = await new Promise<ChatDraftRecord | undefined>((resolve, reject) => {
        const store = database.transaction(storeName, "readonly").objectStore(storeName);
        const request = store.get(draftStorageKey(tabId, conversationId));
        request.onsuccess = () => {
          if (request.result) {
            resolve(request.result as ChatDraftRecord);
            return;
          }
          // A v1 tab-scoped record belongs to the tab, not a known thread.
          // Only the new-chat scope may inherit it; reusing it for an existing
          // conversation could disclose another thread's draft.
          if (conversationId === null) {
            const legacyRequest = store.get(tabId);
            legacyRequest.onsuccess = () => resolve(legacyRequest.result as ChatDraftRecord | undefined);
            legacyRequest.onerror = () => reject(legacyRequest.error);
          } else {
            const allRequest = store.getAll();
            allRequest.onsuccess = () => {
              const candidates = (allRequest.result as ChatDraftRecord[]).filter((candidate) =>
                candidate.conversationId === conversationId
                && typeof candidate.tabId === "string"
                && candidate.tabId !== draftStorageKey(tabId, conversationId)
                && validate(candidate));
              // Workspace tab IDs can be regenerated during session restore.
              // Rehome a draft only when one prior record proves ownership of
              // this exact conversation; multiple matches are ambiguous.
              resolve(candidates.length === 1 ? candidates[0] : undefined);
            };
            allRequest.onerror = () => reject(allRequest.error);
          }
        };
        request.onerror = () => reject(request.error);
      });
      if (!record || !validate(record)) return null;
      const currentKey = draftStorageKey(tabId, conversationId);
      const migrationSourceKey = conversationId !== null && record.tabId !== currentKey ? record.tabId : undefined;
      return { ...record, tabId, conversationId, ...(migrationSourceKey ? { migrationSourceKey } : {}) };
    } finally { /* Keep the connection open for responsive composer saves. */ }
  } catch { return null; }
}

export async function saveChatDraft(record: ChatDraftRecord, migrationSourceKey?: string): Promise<boolean> {
  if (!record.tabId || !validate(record)) return false;
  try {
    const database = await openDatabase();
    try {
      await new Promise<void>((resolve, reject) => {
        const transaction = database.transaction(storeName, "readwrite");
        const store = transaction.objectStore(storeName);
        const currentKey = draftStorageKey(record.tabId, record.conversationId);
        store.put({ ...record, tabId: currentKey });
        if (migrationSourceKey && migrationSourceKey !== currentKey) store.delete(migrationSourceKey);
        transaction.oncomplete = () => resolve();
        transaction.onerror = () => reject(transaction.error);
        transaction.onabort = () => reject(transaction.error);
      });
      return true;
    } finally { /* Keep the connection open for responsive composer saves. */ }
  } catch { return false; }
}

export async function removeChatDraft(tabId: string): Promise<void> {
  try {
    const database = await openDatabase();
    try {
      await new Promise<void>((resolve, reject) => {
        const transaction = database.transaction(storeName, "readwrite");
        const store = transaction.objectStore(storeName);
        const keysRequest = store.getAllKeys();
        keysRequest.onsuccess = () => {
          for (const key of keysRequest.result) {
            if (key === tabId || (typeof key === "string" && key.startsWith(`${tabId}::`))) store.delete(key);
          }
        };
        keysRequest.onerror = () => transaction.abort();
        transaction.oncomplete = () => resolve();
        transaction.onerror = () => reject(transaction.error);
        transaction.onabort = () => reject(transaction.error);
      });
    } finally { /* Keep the connection open for responsive composer saves. */ }
  } catch { /* Draft cleanup must never block navigation. */ }
}
