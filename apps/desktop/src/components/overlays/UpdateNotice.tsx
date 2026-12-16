import { useEffect, useRef, useState } from "react";
import type { UpdateCheckResult } from "../../../shared/contracts";
import { Button } from "../ui/Primitives";

type Action = "download" | "cancel" | "retry" | "install";
type NoticeStatus = "available" | "downloading" | "downloaded" | "blocked" | "unavailable" | "checking";
type Notice = { status: NoticeStatus; version: string | null; percent: number; installBlocked?: boolean };

function toNotice(result: UpdateCheckResult, previous: Notice | null, hasOpenNotice: boolean): Notice | null {
  const { status } = result;
  const version = result.version ?? previous?.version ?? null;
  const percent = typeof result.percent === "number" && Number.isFinite(result.percent)
    ? Math.round(Math.min(100, Math.max(0, result.percent))) : 0;

  if (status === "downloaded" && result.error) return { status: "blocked", version, percent, installBlocked: true };
  if (status === "error") {
    return { status: result.version || (previous?.status === "downloading" || previous?.status === "blocked") ? "blocked" : "unavailable", version, percent };
  }
  if (status === "checking" && hasOpenNotice) return { status, version, percent };
  if (status === "downloading" || status === "downloaded" || status === "available") {
    return result.available ? { status, version, percent } : { status: "unavailable", version, percent };
  }
  if (result.available && !status) return { status: "available", version, percent };
  return !status && hasOpenNotice ? { status: "unavailable", version, percent } : null;
}

const titles: Record<NoticeStatus, string> = {
  available: "Update available",
  downloading: "Downloading update",
  downloaded: "Update ready to install",
  blocked: "Update blocked",
  unavailable: "Update check unavailable",
  checking: "Checking for updates",
};

const descriptions: Record<NoticeStatus, string> = {
  available: "Choose Download update to start downloading this release.",
  downloading: "You can keep working while the download runs.",
  downloaded: "The updater reports the download is ready. Choose Restart to update when you're ready.",
  blocked: "The updater could not finish this step. Your current version is still running.",
  unavailable: "Skai couldn't determine whether a new release is available. You can check again.",
  checking: "Looking for a new Skai Desktop release.",
};

const actionErrors: Record<Action, string> = {
  download: "The download did not start. Your current version is still running.",
  cancel: "The updater could not cancel the download.",
  retry: "Skai could not check for updates. Try again.",
  install: "The updater could not start the restart. Your current version is still running.",
};

export function UpdateNotice() {
  const [notice, setNotice] = useState<Notice | null>(null);
  const [pending, setPending] = useState<Action | null>(null);
  const [error, setError] = useState<string | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const lastNotice = useRef<Notice | null>(null);
  const lastTimestamp = useRef<number | null>(null);
  const dismissedVersion = useRef<string | null | undefined>(undefined);
  const visible = useRef(false);
  const active = useRef(false);
  const inFlight = useRef<Action | null>(null);
  const actionGeneration = useRef(0);
  const eventGeneration = useRef(0);

  function hide(dismiss = false) {
    if (dismiss) {
      dismissedVersion.current = lastNotice.current?.version ?? null;
      // An operation can finish in the background; it cannot reopen or edit a dismissed notice.
      actionGeneration.current += 1;
      inFlight.current = null;
      setPending(null);
    }
    visible.current = false;
    setNotice(null);
    setError(null);
  }

  function accept(result: UpdateCheckResult, explicit = false) {
    const timestamp = Date.parse(result.checkedAt ?? "");
    if (Number.isFinite(timestamp)) {
      if (lastTimestamp.current !== null && timestamp < lastTimestamp.current) return false;
      lastTimestamp.current = timestamp;
    }
    eventGeneration.current += 1;
    const next = toNotice(result, lastNotice.current, visible.current);
    lastNotice.current = next;
    if (!next) {
      hide();
      return true;
    }
    if (dismissedVersion.current !== undefined) {
      // Missing version is not evidence that a newer release has arrived.
      if (!result.version || result.version === dismissedVersion.current) return true;
      dismissedVersion.current = undefined;
    }
    if (visible.current || explicit || next.status === "available" || next.status === "downloaded") {
      visible.current = true;
      setNotice(next);
      setError(null);
    }
    return true;
  }

  useEffect(() => {
    const updates = window.skaiAgent?.updates;
    if (!updates) return;
    active.current = true;
    const startedAt = eventGeneration.current;
    const remove = updates.onState((result) => { if (active.current) accept(result); });
    void updates.state().then((result) => {
      if (active.current && eventGeneration.current === startedAt && result) accept(result);
    }).catch(() => { /* Background failures do not interrupt the user. */ });
    return () => {
      active.current = false;
      actionGeneration.current += 1;
      eventGeneration.current += 1;
      remove();
    };
  }, []);

  const isOpen = notice !== null;
  useEffect(() => {
    const element = dialog.current;
    if (!isOpen || !element) return;
    const previousFocus = document.activeElement;
    element.showModal();
    heading.current?.focus();
    return () => {
      element.close();
      if (previousFocus instanceof HTMLElement && previousFocus.isConnected) previousFocus.focus();
    };
  }, [isOpen]);

  useEffect(() => {
    if (isOpen && !dialog.current?.contains(document.activeElement)) heading.current?.focus();
  }, [isOpen, notice?.status]);

  async function run(action: Action) {
    const updates = window.skaiAgent?.updates;
    if (!updates || !visible.current || inFlight.current) return;
    const expectedStatus = lastNotice.current?.status;
    if ((action === "download" && expectedStatus !== "available") ||
        (action === "cancel" && expectedStatus !== "downloading") ||
        (action === "install" && expectedStatus !== "downloaded" && !lastNotice.current?.installBlocked) ||
        (action === "retry" && (lastNotice.current?.installBlocked || (expectedStatus !== "blocked" && expectedStatus !== "unavailable")))) return;

    const invokedAt = eventGeneration.current;
    const generation = ++actionGeneration.current;
    inFlight.current = action;
    setPending(action);
    setError(null);
    const current = () => active.current && actionGeneration.current === generation;
    const unchanged = () => current() && eventGeneration.current === invokedAt;
    try {
      if (action === "retry") {
        const result = await updates.retry();
        if (unchanged()) accept(result, true);
      } else {
        const accepted = await (action === "download" ? updates.download() : action === "cancel" ? updates.cancelDownload() : updates.install());
        if (unchanged() && !accepted) {
          if (action === "install" && lastNotice.current) {
            const next = { ...lastNotice.current, status: "blocked" as const, installBlocked: true };
            lastNotice.current = next;
            setNotice(next);
          }
          setError(actionErrors[action]);
        }
        else if (unchanged() && action === "install") hide();
      }
    } catch {
      if (unchanged()) {
        if (action === "retry" && lastNotice.current) {
          const next = { ...lastNotice.current, status: "unavailable" as const };
          lastNotice.current = next;
          setNotice(next);
        } else setError(actionErrors[action]);
      }
    } finally {
      if (current()) { inFlight.current = null; setPending(null); }
    }
  }

  return <dialog ref={dialog} className="update-card" aria-labelledby="update-title" aria-describedby="update-description"
    onCancel={(event) => { event.preventDefault(); hide(true); }}>
    {notice && <>
      <button className="update-close" type="button" onClick={() => hide(true)} aria-label="Dismiss update notification">×</button>
      <h2 id="update-title" ref={heading} tabIndex={-1}>{titles[notice.status]}</h2>
      <p id="update-description" role="status">{descriptions[notice.status]}</p>
      {notice.version && <p className="update-version">Version {notice.version}</p>}
      {error && <p className="update-error" role="alert">{error}</p>}
      {notice.status === "downloading" && <div className="update-progress-copy">
        <progress aria-label="Update download progress" value={notice.percent} max={100} /><span>{notice.percent}%</span>
      </div>}
      <div className="update-actions">
        <Button variant="ghost" onClick={() => hide(true)}>Later</Button>
        {notice.status === "downloading" && <Button variant="secondary" aria-disabled={pending !== null} onClick={() => void run("cancel")}>{pending === "cancel" ? "Canceling…" : "Cancel download"}</Button>}
        {(notice.status === "downloaded" || notice.installBlocked) && <Button variant="primary" aria-disabled={pending !== null} onClick={() => void run("install")}>{pending === "install" ? "Restarting…" : notice.installBlocked ? "Retry restart" : "Restart to update"}</Button>}
        {(!notice.installBlocked && (notice.status === "blocked" || notice.status === "unavailable")) && <Button variant="primary" aria-disabled={pending !== null} onClick={() => void run("retry")}>{pending === "retry" ? "Checking…" : "Check again"}</Button>}
        {notice.status === "available" && <Button variant="primary" aria-disabled={pending !== null} onClick={() => void run("download")}>{pending === "download" ? "Starting…" : "Download update"}</Button>}
      </div>
    </>}
  </dialog>;
}
