import type { DesktopTask } from "../../../shared/contracts";

export function formatTaskElapsed(task: Pick<DesktopTask, "status" | "elapsedMilliseconds" | "timingBasis" | "completionMilliseconds">): string | null {
  if (!Number.isFinite(task.elapsedMilliseconds) || (task.elapsedMilliseconds ?? 0) < 0) return null;
  const seconds = Math.max(0, Math.round((task.elapsedMilliseconds ?? 0) / 1000));
  const value = seconds < 60 ? `${seconds}s` : `${Math.floor(seconds / 60)}m ${seconds % 60}s`;
  const label = task.status === "running" || task.status === "verifying"
    ? task.timingBasis === "execution" ? "Active" : "Active since planned"
    : task.timingBasis === "execution" ? "Elapsed" : "Elapsed since planned";
  return `${label} ${value}`;
}

export function formatTaskCompletion(task: Pick<DesktopTask, "completionMilliseconds">): string | null {
  if (!Number.isFinite(task.completionMilliseconds) || (task.completionMilliseconds ?? 0) < 0) return null;
  const seconds = Math.max(0, Math.round((task.completionMilliseconds ?? 0) / 1000));
  return `Completed in ${seconds < 60 ? `${seconds}s` : `${Math.floor(seconds / 60)}m ${seconds % 60}s`}`;
}
