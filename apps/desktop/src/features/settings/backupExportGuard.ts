export type BackupCategory = "conversations" | "settings" | "personas" | "projects";
export const backupCategories: readonly BackupCategory[] = ["conversations", "settings", "personas", "projects"];

const MaxArchiveCharacters = 16_000_000;
const record = (value: unknown): Record<string, unknown> | null =>
  typeof value === "object" && value !== null && !Array.isArray(value) ? value as Record<string, unknown> : null;
const sameCategories = (actual: unknown, expected: readonly BackupCategory[]) =>
  expected.length > 0 && Array.isArray(actual) && actual.length === expected.length &&
  new Set(actual).size === expected.length && expected.every(category => actual.includes(category));

export type BackupExportPreview = {
  categories: Array<{ id: BackupCategory; label: string; count: number; description: string }>;
  sourcePlatform: string; portability: string; redaction: string; privacyNote: string; maxArchiveBytes: number;
};

export function verifyBackupExportPreview(value: unknown, expected: readonly BackupCategory[]): BackupExportPreview | null {
  const preview = record(value);
  if (!preview) return null;
  const { categories, sourcePlatform, portability, redaction, privacyNote, maxArchiveBytes } = preview;
  if (!Array.isArray(categories) || categories.length !== expected.length ||
      typeof sourcePlatform !== "string" || typeof portability !== "string" ||
      typeof redaction !== "string" || typeof privacyNote !== "string" ||
      typeof maxArchiveBytes !== "number" || !Number.isInteger(maxArchiveBytes) ||
      maxArchiveBytes <= 0 || maxArchiveBytes > MaxArchiveCharacters) return null;
  const recognized = categories.map(record);
  if (!sameCategories(recognized.map(item => item?.id), expected) ||
      recognized.some(item => !item || typeof item.label !== "string" || typeof item.description !== "string" ||
        typeof item.count !== "number" || !Number.isSafeInteger(item.count) || item.count < 0)) return null;
  return { categories: recognized as BackupExportPreview["categories"], sourcePlatform, portability, redaction, privacyNote, maxArchiveBytes };
}

export function backupExportIntent(passphrase: string, allowUnencrypted: boolean): "encrypted" | "unencrypted" | null {
  if (passphrase === "") return allowUnencrypted ? "unencrypted" : null;
  // .NET treats whitespace-only strings as an instruction to export plain text.
  // Never trim a valid passphrase: leading and trailing spaces can be part of it.
  return passphrase.length >= 10 && passphrase.length <= 1024 &&
    !/\p{Cc}/u.test(passphrase) && !/^[\p{White_Space}\uFEFF]+$/u.test(passphrase) ? "encrypted" : null;
}

export function verifyBackupDownload(value: unknown, expected: readonly BackupCategory[], encrypted: boolean, maxArchiveBytes: number) {
  const result = record(value);
  if (!result) return null;
  const { fileName, content, redactions } = result;
  if (result.encrypted !== encrypted || !sameCategories(result.categories, expected) ||
      typeof fileName !== "string" || /\p{Cc}/u.test(fileName) || !/^skai-workspace-backup-\d{8}-\d{6}\.skai-backup$/.test(fileName) ||
      typeof content !== "string" || content.length === 0 || content.length > Math.min(maxArchiveBytes, MaxArchiveCharacters) ||
      typeof redactions !== "number" || !Number.isSafeInteger(redactions) || redactions < 0) return null;
  try {
    const envelope = record(JSON.parse(content));
    if (!envelope || envelope.format !== "skai.workspace.backup" || envelope.version !== 1 || envelope.encrypted !== encrypted ||
        typeof envelope.digest !== "string" || !/^[0-9a-f]{64}$/.test(envelope.digest) ||
        typeof envelope.data !== "string" || !envelope.data) return null;
    // This checks the documented v1 envelope shape/choice. Only the Host
    // authenticates/decrypts an archive on import; the UI does not claim that.
    const hasBinaryField = (field: unknown, pattern: RegExp) => typeof field === "string" && pattern.test(field);
    if (encrypted ? !hasBinaryField(envelope.salt, /^[A-Za-z0-9+/]{22}==$/) ||
      !hasBinaryField(envelope.nonce, /^[A-Za-z0-9+/]{16}$/) ||
      !hasBinaryField(envelope.tag, /^[A-Za-z0-9+/]{22}==$/)
      : [envelope.salt, envelope.nonce, envelope.tag].some(value => value != null)) return null;
    return { fileName, content, redactions };
  } catch { return null; }
}
