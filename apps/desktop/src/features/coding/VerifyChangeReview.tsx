import { useEffect, useId, useMemo, useRef, useState } from "react";
import type { DesktopGitDiff, DesktopGitStatus, DesktopTask } from "../../../shared/contracts";
import { Button } from "../../components/ui/Primitives";

const reviewKinds = {
  Bug: "Record the same failing case before and after the change. Keep the input and expected result fixed.",
  Performance: "Record comparable before-and-after measurements on the same device and input. Include the workload and units.",
  Resume: "Confirm the previous checkpoint, current diff and unverified steps before resuming the task.",
} as const;
type ReviewKind = keyof typeof reviewKinds;
type DiffSnapshot = { branch: string; repository: string; text: string; paths: string };
type Props = { projectId: string; tasks: DesktopTask[]; gitStatus: DesktopGitStatus | null; gitDiff: DesktopGitDiff | null; busy: boolean; selectedPaths: string[]; loadedDiffPaths: string[] };

function matchesSnapshot(first: DiffSnapshot, second: DiffSnapshot | null) {
  return !!second && first.branch === second.branch && first.repository === second.repository
    && first.text === second.text && first.paths === second.paths;
}

export function VerifyChangeReview({ projectId, tasks, gitStatus, gitDiff, busy, selectedPaths, loadedDiffPaths }: Props) {
  const [kind, setKind] = useState<ReviewKind>("Bug");
  const [preview, setPreview] = useState<DiffSnapshot | null>(null);
  const [invalidated, setInvalidated] = useState(false);
  const disclosure = useRef<HTMLDetailsElement>(null);
  const title = useId();
  const snapshot = useMemo(() => !busy && gitStatus && !gitStatus.hasConflicts && gitStatus.branch && gitDiff
    && gitStatus.repository === gitDiff.repository && gitDiff.text.trim().length > 0
    && !gitDiff.truncated && gitDiff.redactedFiles === 0 && selectedPaths.length > 0
    && loadedDiffPaths.length === selectedPaths.length && loadedDiffPaths.every((path) => selectedPaths.includes(path))
    ? { branch: gitStatus.branch, repository: gitDiff.repository, text: gitDiff.text, paths: JSON.stringify(gitStatus.changes.filter(({ path }) => selectedPaths.includes(path)).map(({ path, status }) => [path, status]).sort()) }
    : null, [busy, gitStatus, gitDiff, selectedPaths, loadedDiffPaths]);
  const previous = preview !== null && (invalidated || (!busy && !matchesSnapshot(preview, snapshot)));
  useEffect(() => {
    if (preview && !busy && !matchesSnapshot(preview, snapshot)) setInvalidated(true);
  }, [preview, snapshot, busy]);

  const evidence = tasks.reduce<NonNullable<DesktopTask["verificationEvidence"]> | null>((latest, task) => {
    const check = task.verificationEvidence;
    if (task.projectId !== projectId || !check?.checkId || !check.checkLabel?.trim()) return latest;
    const time = Date.parse(check.completedAtUtc);
    return Number.isFinite(time) && (!latest || time > Date.parse(latest.completedAtUtc)) ? check : latest;
  }, null);
  const simulated = evidence && /^(fixture|simulated)(?:$|[ :_-])/i.test(evidence.source);
  const outcome = evidence?.timedOut ? "timed out" : evidence?.exitCode === 0 ? "reported pass" : "reported failure";
  const state = busy ? "Waiting for current diff."
    : previous ? "Previous review is out of date. Review the changed diff again."
    : !snapshot ? "Evidence needed: load a current, complete diff for the selected files in this project."
    : preview ? "Review snapshot captured. A named check tied to this revision is still needed."
    : "Evidence needed: review this diff and confirm a named check for this revision.";

  return <details ref={disclosure} className="coding-verify-change" onKeyDown={(event) => {
    if (event.key !== "Escape" || !disclosure.current?.open) return;
    event.stopPropagation();
    event.preventDefault();
    disclosure.current.open = false;
    disclosure.current.querySelector("summary")?.focus();
  }}>
    <summary>Verify change</summary>
    <section aria-labelledby={title}>
      <p id={title}>Evidence review only. Nothing runs here.</p>
      <label>Review goal
        <select value={kind} onChange={(event) => setKind(event.target.value as ReviewKind)}>{Object.keys(reviewKinds).map((item) => <option key={item}>{item}</option>)}</select>
      </label>
      <p>{reviewKinds[kind]}</p>
      <p role="status">{state}</p>
      {evidence && <p className="coding-verify-receipt">
        <strong>{simulated ? "Simulated receipt" : "Recorded named check"}:</strong> {evidence.checkLabel} · {outcome}.{" "}
        {simulated ? "Not live verification." : "No revision identity was recorded; this is not proof for this diff."}
      </p>}
      {snapshot && <Button type="button" variant="secondary" onClick={() => { setPreview(snapshot); setInvalidated(false); }}>{previous ? "Review updated diff" : "Review loaded diff"}</Button>}
    </section>
  </details>;
}
