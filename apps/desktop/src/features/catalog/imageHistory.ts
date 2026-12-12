export type ImageHistoryEntry = {
  id?: string;
  url: string;
  fileName: string;
  createdAt: string;
  provider: "comfyui" | "diffusers";
  prompt: string;
  mediaType?: "image" | "video" | "audio" | "model";
  model?: string;
  seed?: number;
  width?: number;
  height?: number;
  workflow?: string;
  origin?: "generated" | "edited" | "imported" | "user-authored";
  /** Stable Agent Host operation that produced this local output. */
  operationId?: string;
  /** Digest of generated inline media, verified whenever it is reopened. */
  sha256?: string;
  availability?: "available" | "unavailable";
  unavailableReason?: string;
};

const databaseName = "skai-image-history";
const databaseVersion = 1;
const storeName = "outputs";
const maxEntries = 24;
const maxStoredCharacters = 32 * 1024 * 1024;
const maxImageCharacters = 7_500_000;

function decodeGeneratedMedia(entry: ImageHistoryEntry): Uint8Array | null {
  if (entry.operationId && (entry.operationId.length > 128 || entry.operationId.trim() !== entry.operationId || /[\u0000-\u001f\u007f]/.test(entry.operationId)))
    throw new Error("The generated media operation ID is invalid.");
  // Audio history remains compatible with existing inline outputs; this bounded
  // durability check is specifically for the image/video outputs from ComfyUI.
  if (entry.mediaType === "audio") return null;
  if (!entry.operationId) {
    try {
      const parsed = new URL(entry.url);
      if (entry.provider === "comfyui" && ["127.0.0.1", "localhost", "[::1]"].includes(parsed.hostname)) return null;
    } catch { /* Embedded historical output is validated below. */ }
  }
  const match = /^data:(image\/(?:png|jpeg)|video\/(?:mp4|webm|quicktime));base64,([A-Za-z0-9+/]*={0,2})$/i.exec(entry.url);
  if (!match) throw new Error("Generated media must be embedded locally before it can be saved to history.");
  const declaredType = match[1].toLowerCase();
  const expectedType = entry.mediaType === "video" ? "video" : entry.mediaType === "image" ? "image" : null;
  if (!expectedType || !declaredType.startsWith(`${expectedType}/`)) throw new Error("The generated media type does not match its embedded content.");
  let binary: string;
  try { binary = atob(match[2]); } catch { throw new Error("The generated media encoding is invalid."); }
  const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0));
  const valid = declaredType === "image/png"
    ? bytes.length >= 8 && [137, 80, 78, 71, 13, 10, 26, 10].every((byte, index) => bytes[index] === byte)
    : declaredType === "image/jpeg"
      ? bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff
      : declaredType.startsWith("video/") && (
        (bytes.length >= 12 && String.fromCharCode(...bytes.slice(4, 8)) === "ftyp")
        || (declaredType === "video/webm" && bytes.length >= 4 && bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3)
      );
  if (!valid || bytes.length === 0 || bytes.length > maxImageCharacters) throw new Error("The generated media content failed its format or size check.");
  return bytes;
}

async function verifyGeneratedMedia(entry: ImageHistoryEntry): Promise<ImageHistoryEntry> {
  const bytes = decodeGeneratedMedia(entry);
  if (!bytes) return { ...entry, availability: "available", unavailableReason: undefined };
  const digest = await crypto.subtle.digest("SHA-256", Uint8Array.from(bytes).buffer as ArrayBuffer);
  const sha256 = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
  if (entry.sha256 && entry.sha256.toLowerCase() !== sha256) throw new Error(`The saved ${entry.fileName} content failed its SHA-256 check.`);
  return { ...entry, sha256, availability: "available", unavailableReason: undefined };
}

function unavailableHistoryRecord(value: unknown, index: number): ImageHistoryEntry & { id: string } {
  const record = value && typeof value === "object" ? value as Partial<ImageHistoryEntry> : {};
  const fileName = typeof record.fileName === "string" && record.fileName.trim() ? record.fileName.replace(/[\u0000-\u001f\u007f]/g, "").slice(0, 260) : "Unavailable generated output";
  const createdAt = typeof record.createdAt === "string" && Number.isFinite(Date.parse(record.createdAt)) ? record.createdAt.slice(0, 40) : new Date(0).toISOString();
  const provider = record.provider === "diffusers" ? "diffusers" : "comfyui";
  const mediaType = record.mediaType === "video" || record.mediaType === "audio" ? record.mediaType : "image";
  const id = typeof record.id === "string" && record.id.length <= 256 ? record.id : `unavailable-history-${index}`;
  return {
    id,
    url: "",
    fileName,
    createdAt,
    provider,
    prompt: typeof record.prompt === "string" ? record.prompt.slice(0, 2_000) : "",
    mediaType,
    operationId: typeof record.operationId === "string" && record.operationId.length <= 128 ? record.operationId : undefined,
    sha256: typeof record.sha256 === "string" && /^[0-9a-f]{64}$/i.test(record.sha256) ? record.sha256.toLowerCase() : undefined,
    availability: "unavailable",
    unavailableReason: "This saved output failed its integrity or format check. It is kept in history without a preview.",
  };
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(databaseName, databaseVersion);
    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains(storeName)) {
        database.createObjectStore(storeName, { keyPath: "id" });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Image history could not be opened."));
  });
}

function readAll(store: IDBObjectStore): Promise<Array<ImageHistoryEntry & { id: string }>> {
  return new Promise((resolve, reject) => {
    const request = store.getAll();
    request.onsuccess = () => resolve(request.result as Array<ImageHistoryEntry & { id: string }>);
    request.onerror = () => reject(request.error ?? new Error("Image history could not be read."));
  });
}

/** Read bounded local history, retaining invalid records as safe, visible unavailable entries. */
export async function loadImageHistory(): Promise<ImageHistoryEntry[]> {
  try {
    const database = await openDatabase();
    try {
      const transaction = database.transaction(storeName, "readonly");
      const records = await readAll(transaction.objectStore(storeName));
      const verified: Array<ImageHistoryEntry & { id: string }> = [];
      for (let index = 0; index < records.length; index++) {
        const record = records[index];
        try { verified.push({ ...await verifyGeneratedMedia(record), id: record.id }); }
        catch { verified.push(unavailableHistoryRecord(record, index)); }
      }
      return verified.sort((left, right) => right.createdAt.localeCompare(left.createdAt)).slice(0, maxEntries);
    } finally {
      database.close();
    }
  } catch {
    return [];
  }
}

/** Remove expired Skai-owned previews only; source media files are never touched. */
export async function pruneImageHistoryBefore(cutoff: Date): Promise<number> {
  try {
    const database = await openDatabase();
    try {
      const transaction = database.transaction(storeName, "readwrite");
      let removed = 0;
      await new Promise<void>((resolve, reject) => {
        transaction.oncomplete = () => resolve();
        transaction.onerror = () => reject(transaction.error ?? new Error("Generated media retention could not be applied."));
        transaction.onabort = () => reject(transaction.error ?? new Error("Generated media retention was interrupted."));
        const cursorRequest = transaction.objectStore(storeName).openCursor();
        cursorRequest.onerror = () => reject(cursorRequest.error ?? new Error("Generated media history could not be read."));
        cursorRequest.onsuccess = () => {
          const cursor = cursorRequest.result;
          if (!cursor) return;
          const entry = cursor.value as ImageHistoryEntry & { id: string };
          const createdAt = Date.parse(entry.createdAt);
          if (!Number.isNaN(createdAt) && createdAt < cutoff.getTime()) {
            cursor.delete();
            removed += 1;
          }
          cursor.continue();
        };
      });
      return removed;
    } finally { database.close(); }
  } catch {
    return 0;
  }
}

/** Remove only Skai's generated-output index and embedded previews in this browser profile. */
export async function clearImageHistory(): Promise<void> {
  const database = await openDatabase();
  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = database.transaction(storeName, "readwrite");
      transaction.objectStore(storeName).clear();
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error ?? new Error("Generated media history could not be cleared."));
      transaction.onabort = () => reject(transaction.error ?? new Error("Generated media history cleanup was interrupted."));
    });
  } finally {
    database.close();
  }
}

/** Persist image outputs locally, keeping recent records within strict count and size limits. */
export async function saveImageHistory(entries: ImageHistoryEntry[]): Promise<void> {
  if (!entries.length) return;
  const prepared = await Promise.all(entries.map(verifyGeneratedMedia));
  const database = await openDatabase();
  try {
    const transaction = database.transaction(storeName, "readwrite");
    const store = transaction.objectStore(storeName);
    await new Promise<void>((resolve, reject) => {
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error ?? new Error("Generated media history could not be saved."));
      transaction.onabort = () => reject(transaction.error ?? new Error("Generated media history save was interrupted."));
      const request = store.getAll();
      request.onerror = () => reject(request.error ?? new Error("Generated media history could not be read."));
      request.onsuccess = () => {
        const unique = new Map<string, ImageHistoryEntry & { id: string }>();
        const existing = request.result as Array<ImageHistoryEntry & { id: string }>;
        for (let index = 0; index < existing.length + prepared.length; index++) {
          const isExisting = index < existing.length;
          let entry = isExisting ? existing[index] : prepared[index - existing.length];
          if (!entry || entry.url.length > maxImageCharacters || !entry.fileName || !entry.createdAt || (entry.workflow?.length ?? 0) > 1_000_000) {
            if (!isExisting) continue;
            entry = unavailableHistoryRecord(entry, index);
          } else if (!entry.url && entry.availability !== "unavailable") {
            if (!isExisting) continue;
            entry = unavailableHistoryRecord(entry, index);
          }
          const id = entry.id || (entry.operationId ? `${entry.operationId}:${entry.fileName}` : `${entry.createdAt}:${entry.fileName}`);
          unique.set(id, { ...entry, id });
        }

        const newest = [...unique.values()].sort((left, right) => right.createdAt.localeCompare(left.createdAt));
        const retained: Array<ImageHistoryEntry & { id: string }> = [];
        let storedCharacters = 0;
        for (const entry of newest) {
          const metadataCharacters = JSON.stringify({ ...entry, url: "" }).length;
          if (retained.length >= maxEntries || storedCharacters + entry.url.length + metadataCharacters > maxStoredCharacters) continue;
          retained.push(entry);
          storedCharacters += entry.url.length + metadataCharacters;
        }

        store.clear();
        for (const entry of retained) store.put(entry);
      };
    });
  } finally {
    database.close();
  }
}
