import { useCallback, useEffect, useRef, useState } from "react";
import { Button, StatusBadge } from "../../components/ui/Primitives";
import { clearImageHistory, loadImageHistory, pruneImageHistoryBefore, saveImageHistory, type ImageHistoryEntry } from "../catalog/imageHistory";
import { WorkspaceRetentionControls } from "./WorkspaceRetentionControls";
import { backupCategories, backupExportIntent, verifyBackupDownload, verifyBackupExportPreview, type BackupCategory, type BackupExportPreview } from "./backupExportGuard";
import "./WorkspaceBackupManager.css";
import "./WorkspaceMediaCleanupPreview.css";
import "./WorkspaceBackupExportGuard.css";

type RestorePreview = { integrity: string; encrypted: boolean; createdAtUtc: string; sourcePlatform: string; targetPlatform: string; archiveDigest: string; stateFingerprint: string; portability: string; excluded: string[]; categories: Array<{ id: BackupCategory; label: string; incoming: number; existing: number; collisions: number; description: string }> };
type StorageOverview = { localRoot: string; totalBytes: number; rows: Array<{ label: string; bytes: number; exists: boolean }>; privacy: Array<{ integration: string; data: string; route: string }>; retention: string; cleanup: string };
type RestoreReport = { atUtc: string; sourceFile: string; imported: Record<string, number>; skipped: Record<string, number>; selected: BackupCategory[] };

const allCategories = [...backupCategories];
// Keep one export in flight across Settings navigation within this renderer.
let workspaceBackupExportInFlight = false;
const formatBytes = (bytes: number) => bytes <= 0 ? "0 B" : bytes < 1_000_000 ? `${Math.max(1, Math.round(bytes / 1_000))} KB` : `${(bytes / 1_000_000).toFixed(1)} MB`;

export function WorkspaceBackupManager() {
  const [selected, setSelected] = useState<BackupCategory[]>(allCategories);
  const [exportPreview, setExportPreview] = useState<BackupExportPreview | null>(null);
  const [exportPassphrase, setExportPassphrase] = useState("");
  const [allowUnencrypted, setAllowUnencrypted] = useState(false);
  const [exportFeedback, setExportFeedback] = useState<{ kind: "error" | "notice"; message: string } | null>(null);
  const mounted = useRef(false);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const [restorePassphrase, setRestorePassphrase] = useState("");
  const [fileName, setFileName] = useState("");
  const [archive, setArchive] = useState("");
  const [restorePreview, setRestorePreview] = useState<RestorePreview | null>(null);
  const [restoreCategories, setRestoreCategories] = useState<BackupCategory[]>([]);
  const [policies, setPolicies] = useState<Partial<Record<BackupCategory, "keep" | "replace">>>({});
  const [storage, setStorage] = useState<StorageOverview | null>(null);
  const [mediaHistoryBytes, setMediaHistoryBytes] = useState(0);
  const [mediaHistoryCount, setMediaHistoryCount] = useState(0);
  const [mediaCleanupAt, setMediaCleanupAt] = useState(() => window.localStorage.getItem("skai.media.lastCleanupUtc"));
  const [clearedMediaHistory, setClearedMediaHistory] = useState<ImageHistoryEntry[]>([]);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [reloadRequired, setReloadRequired] = useState(false);
  const [restoreReport, setRestoreReport] = useState<RestoreReport | null>(() => {
    try { return JSON.parse(window.localStorage.getItem("skai.workspace.lastRestoreReport") ?? "null") as RestoreReport | null; } catch { return null; }
  });

  const request = useCallback(async (method: string, params: Record<string, unknown> = {}) => {
    const response = await window.skaiAgent?.request(method, params);
    if (!response?.ok) throw new Error(response?.error?.message ?? "The local storage operation failed.");
    return response.result;
  }, []);

  const refreshStorage = useCallback(async () => {
    try {
      const configuredMediaDays = Number(window.localStorage.getItem("skai.mediaRetentionDays") ?? 0);
      if ([7, 30, 90, 365].includes(configuredMediaDays)) await pruneImageHistoryBefore(new Date(Date.now() - configuredMediaDays * 24 * 60 * 60 * 1_000));
      const [overview, media] = await Promise.all([request("workspace.storage.overview"), loadImageHistory()]);
      setStorage(overview as StorageOverview);
      setMediaHistoryCount(media.length);
      setMediaHistoryBytes(media.reduce((total, item) => total + Math.floor(item.url.length * 0.75), 0));
    }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Storage usage could not be loaded."); }
  }, [request]);

  const clearMediaHistory = async () => {
    if (!mediaHistoryCount || !window.confirm(`Remove ${mediaHistoryCount} saved generated media preview(s) from this device? This does not remove originals from other folders or services.`)) return;
    setBusy("clear-media"); setError(""); setNotice("");
    try { const previous = await loadImageHistory(); await clearImageHistory(); setClearedMediaHistory(previous); const cleanupAt = new Date().toISOString(); window.localStorage.setItem("skai.media.lastCleanupUtc", cleanupAt); setMediaCleanupAt(cleanupAt); setMediaHistoryCount(0); setMediaHistoryBytes(0); setNotice(previous.length ? "Generated media history was cleared. You can undo this cleanup while this page remains open." : "Generated media history was cleared from this device."); await refreshStorage(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Generated media history could not be cleared."); }
    finally { setBusy(""); }
  };
  const undoMediaCleanup = async () => {
    if (!clearedMediaHistory.length || busy) return;
    setBusy("undo-media"); setError(""); setNotice("");
    try { await saveImageHistory(clearedMediaHistory); setClearedMediaHistory([]); setNotice("Generated media history was restored on this device."); await refreshStorage(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Generated media history could not be restored."); }
    finally { setBusy(""); }
  };

  const exportWorkspaceManifest = async () => {
    setBusy("manifest"); setError(""); setNotice("");
    const safeRequest = async (method: string, params: Record<string, unknown> = {}) => {
      try { return await request(method, params); } catch { return null; }
    };
    const listRecords = (value: unknown) => Array.isArray(value) ? value.filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === "object" && !Array.isArray(item)) : [];
    const compactRecords = (value: unknown, labelKeys: string[]) => listRecords(value).map((item) => {
      const id = typeof item.id === "string" ? item.id : undefined;
      const label = labelKeys.map((key) => item[key]).find((candidate): candidate is string => typeof candidate === "string" && candidate.trim().length > 0);
      return { ...(id ? { id } : {}), ...(label ? { label } : {}) };
    });
    try {
      const [projects, conversations, tasks, connections, models, backup] = await Promise.all([
        safeRequest("projects.list"),
        safeRequest("conversations.list", { includeArchived: true }),
        safeRequest("tasks.list"),
        safeRequest("mcp.connections.list"),
        safeRequest("models.list"),
        safeRequest("workspace.backup.preview", { categories: allCategories }),
      ]);
      const layoutKeys = ["skai.workspace.tabs.v1", "skai.workspace.activeTab.v1", "skai.sidebar.width", "skai.theme", "skai.density"];
      const layouts = Object.fromEntries(layoutKeys.map((key) => [key, window.localStorage.getItem(key)]));
      const manifest = {
        format: "skai.workspace.manifest.v1",
        generatedAtUtc: new Date().toISOString(),
        sourcePlatform: navigator.platform || "unknown",
        privacy: "Inventory only. This manifest contains labels, IDs, counts, and selected layout preferences; it does not include prompts, message content, credentials, file contents, or secrets.",
        counts: {
          projects: listRecords(projects).length,
          chats: listRecords(conversations).length,
          tasks: listRecords(tasks).length,
          tools: listRecords(connections).length,
          models: listRecords(models).length,
        },
        projects: compactRecords(projects, ["name", "title"]),
        chats: compactRecords(conversations, ["title", "name"]),
        tasks: compactRecords(tasks, ["title", "name"]),
        tools: compactRecords(connections, ["name", "serverName", "id"]),
        models: compactRecords(models, ["displayName", "model", "name"]),
        backupCategories: listRecords((backup as { categories?: unknown } | null)?.categories).map((category) => ({
          id: typeof category.id === "string" ? category.id : undefined,
          label: typeof category.label === "string" ? category.label : undefined,
          count: typeof category.count === "number" ? category.count : 0,
        })),
        layouts,
      };
      const url = URL.createObjectURL(new Blob([JSON.stringify(manifest, null, 2)], { type: "application/json" }));
      const link = document.createElement("a"); link.href = url; link.download = `skai-workspace-manifest-${new Date().toISOString().replace(/[.:]/g, "-")}.json`; link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
      setNotice("Workspace manifest saved to your Downloads. It contains inventory and layout metadata only.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Workspace manifest export failed."); }
    finally { setBusy(""); }
  };

  useEffect(() => { void refreshStorage(); }, [refreshStorage]);

  const toggleCategory = (category: BackupCategory) => {
    if (busy) return;
    setSelected(current => current.includes(category) ? current.filter(item => item !== category) : [...current, category]);
    setExportPreview(null);
    setAllowUnencrypted(false);
    setExportFeedback(null);
  };

  const exportIntent = backupExportIntent(exportPassphrase, allowUnencrypted);

  const previewExport = async () => {
    if (!selected.length || busy) return;
    const categories = [...selected];
    setExportPreview(null); setAllowUnencrypted(false);
    setBusy("preview-export"); setExportFeedback(null);
    try {
      const preview = verifyBackupExportPreview(await request("workspace.backup.preview", { categories }), categories);
      if (!preview) throw new Error("Skai could not verify the selected categories. Preview the backup again.");
      setExportPreview(preview);
    }
    catch (cause) { if (mounted.current) setExportFeedback({ kind: "error", message: cause instanceof Error ? cause.message : "Backup preview failed." }); }
    finally { setBusy(""); }
  };

  const exportBackup = async () => {
    if (busy || !exportPreview || !exportIntent) return;
    if (workspaceBackupExportInFlight) {
      setExportFeedback({ kind: "error", message: "A backup is already being prepared. Wait for it to finish and then retry." });
      return;
    }
    const categories = exportPreview.categories.map(item => item.id);
    const encrypted = exportIntent === "encrypted";
    workspaceBackupExportInFlight = true;
    setBusy("export"); setExportFeedback(null);
    try {
      const response = await request("workspace.backup.export", { categories, passphrase: encrypted ? exportPassphrase : null });
      // The screen was left while the export was pending. Never start a
      // detached download from a view that the user already closed.
      if (!mounted.current) return;
      const result = verifyBackupDownload(response, categories, encrypted, exportPreview.maxArchiveBytes);
      if (!result) throw new Error("Skai could not verify the backup matched your export choices. No download was started.");
      const url = URL.createObjectURL(new Blob([result.content], { type: "application/json" }));
      try {
        const link = document.createElement("a");
        link.href = url; link.download = result.fileName; link.click();
      } catch (cause) {
        URL.revokeObjectURL(url);
        throw cause;
      }
      window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
      setExportFeedback({ kind: "notice", message: "Backup download requested. " + (encrypted ? "The archive is marked encrypted with your passphrase." : "Anyone with the unencrypted file can read it. Store it somewhere private.") + " Secret-like values redacted: " + result.redactions + "." });
      setExportPassphrase(""); setAllowUnencrypted(false);
    } catch (cause) {
      if (mounted.current) setExportFeedback({ kind: "error", message: cause instanceof Error ? cause.message : "Workspace backup export failed." });
    } finally {
      workspaceBackupExportInFlight = false;
      if (mounted.current) setBusy("");
    }
  };

  const chooseFile = async (file?: File) => {
    setArchive(""); setFileName(file?.name ?? ""); setRestorePreview(null); setRestoreCategories([]); setError(""); setNotice("");
    if (!file) return;
    try {
      if (file.size > 16_000_000) throw new Error("Choose a backup smaller than 16 MB.");
      const text = await file.text();
      setArchive(text);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "The backup file could not be read."); }
  };

  const previewRestore = async () => {
    if (!archive) return;
    setBusy("preview-restore"); setError(""); setNotice("");
    try {
      const preview = await request("workspace.backup.restore.preview", { content: archive, passphrase: restorePassphrase || null, fileName }) as RestorePreview;
      setRestorePreview(preview);
      setRestoreCategories(preview.categories.map(category => category.id));
      setPolicies(Object.fromEntries(preview.categories.map(category => [category.id, "keep"])));
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Restore preview failed."); }
    finally { setBusy(""); }
  };

  const applyRestore = async () => {
    if (!restorePreview || restoreCategories.length === 0) return;
    setBusy("restore"); setError(""); setNotice("");
    try {
      const result = await request("workspace.backup.restore.apply", {
        content: archive,
        passphrase: restorePassphrase || null,
        categories: restoreCategories,
        policies,
        archiveDigest: restorePreview.archiveDigest,
        stateFingerprint: restorePreview.stateFingerprint,
      }) as { imported: Record<string, number>; skipped: Record<string, number> };
      const report: RestoreReport = { atUtc: new Date().toISOString(), sourceFile: fileName || "selected backup", imported: result.imported, skipped: result.skipped, selected: restoreCategories };
      setRestoreReport(report);
      window.localStorage.setItem("skai.workspace.lastRestoreReport", JSON.stringify(report));
      setNotice(`Restore complete. ${restoreCategories.map(category => `${category}: ${result.imported[category] ?? 0} restored, ${result.skipped[category] ?? 0} kept`).join(" · ")}.`);
      setReloadRequired(restoreCategories.includes("settings") && (result.imported.settings ?? 0) > 0);
      await refreshStorage();
      setArchive(""); setFileName(""); setRestorePreview(null); setRestoreCategories([]);
      setRestorePassphrase("");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Workspace restore failed."); }
    finally { setBusy(""); }
  };

  return <section className="workspace-backup-manager" aria-label="Workspace backup and data ownership">
    <div className="workspace-backup-heading"><div><p className="section-kicker">PORTABLE WORKSPACE</p><h3>Backup and restore</h3><p>Choose exactly what to carry to another Skai installation. Credentials and machine-specific folder paths stay on this device.</p><p className="workspace-backup-help">Chats in a workspace backup include saved message attachments. Unsent Chat drafts and their staged attachments stay on this device and are not included. Markdown Chat export includes attachment names only.</p></div><div className="workspace-backup-heading-actions"><StatusBadge tone="neutral">Local-first</StatusBadge><Button variant="secondary" type="button" disabled={busy !== ""} onClick={() => void exportWorkspaceManifest()}>{busy === "manifest" ? "Preparing manifest…" : "Export workspace manifest"}</Button></div></div>
    <div className="workspace-backup-card">
      <div className="workspace-backup-card-heading"><div><h4>Create a backup</h4><p>Preview each category before exporting. Encryption is optional and uses a passphrase you control.</p></div></div>
      <div className="workspace-backup-categories">{allCategories.map(category => <label key={category}><input type="checkbox" disabled={busy !== ""} checked={selected.includes(category)} onChange={() => toggleCategory(category)} /><span>{category === "conversations" ? "Chats" : category === "projects" ? "Project metadata" : category[0].toUpperCase() + category.slice(1)}</span></label>)}</div>
      {exportPreview && <div className="workspace-backup-preview"><strong>Export includes</strong><p>Portable source: {exportPreview.sourcePlatform}</p>{exportPreview.categories.map(category => <div key={category.id}><span>{category.label}</span><span>{category.count.toLocaleString()} {category.id === "settings" ? "preference set" : "items"}</span><small>{category.description}</small></div>)}<p>{exportPreview.portability}</p><p>{exportPreview.redaction}</p><p>{exportPreview.privacyNote}</p></div>}
      <label className="workspace-backup-field">Encrypt with a passphrase <input type="password" autoComplete="new-password" maxLength={1024} disabled={busy !== ""} value={exportPassphrase} onChange={event => { setExportPassphrase(event.target.value); setAllowUnencrypted(false); }} placeholder="Enter a passphrase to encrypt" /></label>
      {exportPreview && exportPassphrase === "" && <div className="workspace-backup-consent">
        <label><input type="checkbox" checked={allowUnencrypted} disabled={busy !== ""} aria-describedby="backup-plaintext-risk" onChange={event => setAllowUnencrypted(event.target.checked)} /> Export without encryption</label>
        <p id="backup-plaintext-risk">Anyone with this file can read the selected contents.</p>
      </div>}
      <p className="workspace-backup-help workspace-backup-export-help" id="backup-export-requirement">
        {!selected.length ? "Choose at least one category." : !exportPreview ? "Preview the selected categories before exporting." : exportPassphrase && !exportIntent ? "Use 10 to 1,024 characters, not only whitespace and no control characters." : !exportIntent ? "Add a passphrase or confirm you want an unencrypted backup." : exportIntent === "encrypted" ? "Skai cannot recover a lost passphrase." : "The file will not be encrypted."}
      </p>
      <div className="workspace-backup-actions"><Button variant="secondary" type="button" disabled={selected.length === 0 || busy !== ""} onClick={() => void previewExport()}>{busy === "preview-export" ? "Preparing preview…" : "Preview export"}</Button><Button variant="primary" type="button" className="workspace-backup-export-button" aria-disabled={!exportPreview || busy !== "" || !exportIntent} aria-busy={busy === "export"} aria-describedby="backup-export-requirement" onClick={() => void exportBackup()}>{busy === "export" ? "Creating backup…" : "Export backup"}</Button></div>
      {exportFeedback && <p className={`workspace-backup-message workspace-backup-${exportFeedback.kind}`} role={exportFeedback.kind === "error" ? "alert" : "status"}>{exportFeedback.message}</p>}
    </div>
    <div className="workspace-backup-card">
      <div className="workspace-backup-card-heading"><div><h4>Restore a backup</h4><p>Skai checks the archive and previews incoming records and ID conflicts before it writes anything.</p></div></div>
      <label className="workspace-backup-field">Backup file <input type="file" accept=".skai-backup,.json,application/json" onChange={event => void chooseFile(event.target.files?.[0])} /></label>
      {fileName && <p className="workspace-backup-help">Selected: {fileName}</p>}
      <label className="workspace-backup-field">Passphrase <input type="password" autoComplete="current-password" value={restorePassphrase} onChange={event => { setRestorePassphrase(event.target.value); setRestorePreview(null); }} placeholder="Only needed for encrypted backups" /></label>
      {restorePreview && <div className="workspace-backup-preview"><strong>Integrity verified · {restorePreview.encrypted ? "Encrypted" : "Unencrypted"} · {new Date(restorePreview.createdAtUtc).toLocaleString()}</strong><p>Platform migration: {restorePreview.sourcePlatform} → {restorePreview.targetPlatform}. Machine-specific settings remain local.</p>{restorePreview.categories.map(category => <div className="workspace-restore-category" key={category.id}><label><input type="checkbox" checked={restoreCategories.includes(category.id)} onChange={() => setRestoreCategories(current => current.includes(category.id) ? current.filter(item => item !== category.id) : [...current, category.id])} /><span>{category.label}</span></label><span>{category.incoming} incoming · {category.collisions} matching IDs</span>{category.collisions > 0 && <select aria-label={`Conflict handling for ${category.label}`} value={policies[category.id] ?? "keep"} onChange={event => setPolicies(current => ({ ...current, [category.id]: event.target.value as "keep" | "replace" }))}><option value="keep">Keep current items</option><option value="replace">Replace matching items</option></select>}<small>{category.description}</small></div>)}<p>{restorePreview.portability}</p><p>Excluded from this archive: {restorePreview.excluded.join(", ")}.</p></div>}
      <div className="workspace-backup-actions"><Button variant="secondary" type="button" disabled={!archive || busy !== ""} onClick={() => void previewRestore()}>{busy === "preview-restore" ? "Checking backup…" : "Preview restore"}</Button><Button variant="primary" type="button" disabled={!restorePreview || restoreCategories.length === 0 || busy !== ""} onClick={() => void applyRestore()}>{busy === "restore" ? "Restoring…" : "Restore selected"}</Button></div>
      {restoreReport && <div className="workspace-backup-preview workspace-migration-report"><strong>Last migration report · {new Date(restoreReport.atUtc).toLocaleString()}</strong><p>{restoreReport.sourceFile} · {restoreReport.selected.length} categor{restoreReport.selected.length === 1 ? "y" : "ies"} selected.</p>{restoreReport.selected.map((category) => <div key={category}><span>{category}</span><span>{restoreReport.imported[category] ?? 0} restored · {restoreReport.skipped[category] ?? 0} kept</span></div>)}</div>}
      {reloadRequired && <Button variant="ghost" type="button" onClick={() => window.location.reload()}>Reload Skai to apply restored settings</Button>}
    </div>
    {error && <p className="workspace-backup-message workspace-backup-error" role="alert">{error}</p>}{notice && <p className="workspace-backup-message workspace-backup-notice" role="status">{notice}</p>}
    <div className="workspace-backup-card workspace-storage-card">
      <div className="workspace-backup-card-heading"><div><p className="section-kicker">LOCAL STORAGE</p><h4>Where Skai keeps data</h4><p>{storage?.localRoot ?? "Reading local app storage…"}</p></div><Button variant="secondary" type="button" disabled={busy !== ""} onClick={() => void refreshStorage()}>Refresh</Button></div>
      {storage && <><div className="workspace-storage-total"><strong>{formatBytes(storage.totalBytes + mediaHistoryBytes)}</strong><span>reported app-owned data · media estimate included</span></div><div className="workspace-storage-rows">{[...storage.rows, { label: "Generated media history (browser)", bytes: mediaHistoryBytes, exists: mediaHistoryCount > 0 }].map(row => <div key={row.label}><span>{row.label}</span><span>{formatBytes(row.bytes)}</span></div>)}</div><div className="workspace-backup-actions"><Button variant="secondary" type="button" disabled={!mediaHistoryCount || busy !== ""} onClick={() => void clearMediaHistory()}>{busy === "clear-media" ? "Clearing…" : `Clear generated media history (${mediaHistoryCount})`}</Button>{clearedMediaHistory.length > 0 && <Button variant="ghost" type="button" disabled={busy !== ""} onClick={() => void undoMediaCleanup()}>{busy === "undo-media" ? "Restoring…" : `Undo cleanup (${clearedMediaHistory.length})`}</Button>}</div><p className="workspace-backup-help">Media size is estimated from the saved browser-history previews. Clearing this index removes previews stored by Skai, not files you downloaded.</p><p className="workspace-backup-help">{mediaCleanupAt ? `Last explicit media cleanup: ${new Date(mediaCleanupAt).toLocaleString()}.` : "No explicit media cleanup has been run on this device."}</p><p className="workspace-backup-help">{storage.retention}</p><p className="workspace-backup-help">{storage.cleanup}</p><div className="workspace-data-flows"><h5>What leaves this device</h5>{storage.privacy.map(item => <div key={item.integration}><strong>{item.integration}</strong><span>{item.data}. {item.route}</span></div>)}</div></>}
    </div>
    <details className="workspace-media-cleanup-preview">
      <summary>Preview generated media cleanup</summary>
      <div>
        <strong>{mediaHistoryCount ? `${mediaHistoryCount} generated preview${mediaHistoryCount === 1 ? "" : "s"} · ${formatBytes(mediaHistoryBytes)}` : "No generated previews are indexed"}</strong>
        <p>Clear generated media history removes only Skai’s local preview index and browser-stored previews. It does not delete originals in project folders, downloaded files, ComfyUI outputs, or assets in other applications.</p>
        <p>Retention settings affect future cleanup checks; use the action above when you want to remove the indexed previews now.</p>
      </div>
    </details>
    <WorkspaceRetentionControls onMediaChange={() => void refreshStorage()} />
  </section>;
}
