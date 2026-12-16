import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { TaskEnvironment } from "../../../shared/contracts";
import { EnvironmentPicker } from "../../components/ui/EnvironmentPicker";
import { NavIcon } from "../../components/ui/NavIcon";
import { Button } from "../../components/ui/Primitives";
import { consumeTaskPrefill, SCOPE_OPTIONS, TASK_TEMPLATES } from "../chat/ChatTaskComposer";
import "./CodingPlanComposer.css";

type PlanDraft = {
  title: string;
  brief: string;
  checks: string;
  issue: string;
  environment: TaskEnvironment;
  scope: string[];
  template: string;
};
type Props = {
  scopeKey: string;
  projectName: string;
  canSave: boolean;
  busy: boolean;
  open: boolean;
  worktreeAvailable: boolean;
  message: string;
  onOpen: () => void;
  onClose: () => void;
  onSave: (title: string, instruction: string, environment: TaskEnvironment, issue: string, checks: string) => Promise<boolean>;
};

// In-memory only, like the unsent message recovery in ChatPage. Never restore
// a plan to a different tab, project or conversation, including an untitled one.
const drafts = new Map<string, PlanDraft>();
const pending = new Map<string, Promise<boolean>>();
const uncertain = new Set<string>();
const emptyDraft = (): PlanDraft => ({
  title: "", brief: "", checks: "", issue: "", environment: "local", scope: ["workspace"], template: "",
});

export function CodingPlanComposer({ scopeKey, projectName, canSave, busy, open, worktreeAvailable, message, onOpen, onClose, onSave }: Props) {
  const [plan, setPlan] = useState(() => (canSave && drafts.get(scopeKey)) || emptyDraft());
  const [step, setStep] = useState<"edit" | "review" | "saved">("edit");
  const [saving, setSaving] = useState(() => pending.has(scopeKey));
  const [issueError, setIssueError] = useState(false);
  const [saveError, setSaveError] = useState("");
  const titleField = useRef<HTMLInputElement>(null);
  const issueField = useRef<HTMLInputElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const options = useRef<HTMLDetailsElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const seed = useRef(true);
  const labels = SCOPE_OPTIONS.filter(([id]) => plan.scope.includes(id)).map(([, label]) => label);
  const boundary = labels.length ? labels.join(", ") : "No extra scope selected; ask before expanding access";
  const unavailable = plan.environment === "worktree" && !worktreeAvailable;
  const valid = canSave && !unavailable && plan.title.trim() && plan.brief.trim() && plan.brief.length <= 5600;
  const locked = saving || busy || pending.has(scopeKey) || uncertain.has(scopeKey);
  const update = (patch: Partial<PlanDraft>) => setPlan(current => ({ ...current, ...patch }));

  useEffect(() => {
    if (!canSave || saving || step === "saved") return;
    if (plan.title || plan.brief || plan.issue || plan.checks || plan.environment !== "local" || plan.scope.join() !== "workspace") {
      drafts.set(scopeKey, plan);
      if (drafts.size > 30) drafts.delete(drafts.keys().next().value!);
    } else drafts.delete(scopeKey);
  }, [canSave, plan, scopeKey, step, saving]);

  useEffect(() => {
    const prefill = () => {
      if (pending.has(scopeKey) || uncertain.has(scopeKey) || drafts.has(scopeKey)) return;
      const value = consumeTaskPrefill();
      if (!value) return;
      seed.current = false;
      setPlan({ ...emptyDraft(), title: value.title, brief: value.instruction, environment: value.environment });
      setStep("edit");
      onOpen();
    };
    const storage = (event: StorageEvent) => { if (event.key === "skai.chat.taskPrefill") prefill(); };
    prefill();
    window.addEventListener("skai:task-prefill", prefill);
    window.addEventListener("hashchange", prefill);
    window.addEventListener("storage", storage);
    return () => {
      window.removeEventListener("skai:task-prefill", prefill);
      window.removeEventListener("hashchange", prefill);
      window.removeEventListener("storage", storage);
    };
  }, [onOpen, scopeKey]);

  useLayoutEffect(() => {
    if (!open) {
      if (!saving) setStep("edit");
      return;
    }
    if (step === "edit" && seed.current) {
      seed.current = false;
      if (message.trim() && !message.trimStart().startsWith("/") && message.length <= 5600) {
        setPlan(current => current.brief || current.title ? current : { ...current, brief: message });
      }
    }
    if (content.current) content.current.scrollTop = 0;
    (step === "edit" ? titleField.current : heading.current)?.focus();
  }, [open, step, saving]);

  // A tab switch can remount this leaf mid-request. Rejoin the same save;
  // do not send another one, drop unsaved edits or focus a different tab.
  useLayoutEffect(() => {
    if (!saving) return;
    const request = pending.get(scopeKey);
    if (!request) { setSaving(false); return; }
    let mounted = true;
    setStep("review");
    void request.then(ok => {
      if (!mounted) return;
      if (ok) { setPlan(emptyDraft()); setStep("saved"); }
      else setSaveError("Save was not confirmed. Check the thread before trying again.");
    }, () => {
      if (mounted) setSaveError("Save was interrupted. Check the thread before reloading.");
    }).finally(() => { if (mounted) setSaving(false); });
    return () => { mounted = false; };
  }, [scopeKey, saving]);

  if (!open) return null;
  const review = () => {
    if (!valid || locked) return;
    if (plan.issue.trim() && !/^https:\/\/github\.com\/[A-Za-z0-9_.-]{1,100}\/[A-Za-z0-9_.-]{1,100}\/issues\/[1-9][0-9]{0,15}\/?$/i.test(plan.issue.trim())) {
      setIssueError(true);
      if (options.current) options.current.open = true;
      issueField.current?.focus();
      return;
    }
    setSaveError("");
    setStep("review");
  };
  const save = () => {
    if (step !== "review" || !valid || locked || pending.has(scopeKey)) return;
    const request = Promise.resolve().then(() => onSave(plan.title.trim(),
      plan.brief.trim() + "\n\nExecution scope: " + boundary + ".", plan.environment, plan.issue.trim(), plan.checks.trim()));
    pending.set(scopeKey, request);
    setSaving(true);
    void request.then(ok => { if (ok) drafts.delete(scopeKey); }, () => uncertain.add(scopeKey))
      .finally(() => pending.delete(scopeKey));
  };
  const editing = step === "edit";
  const saved = step === "saved";
  const warning = saveError || (uncertain.has(scopeKey) ? "Save unconfirmed. Check the thread before reloading."
    : !canSave ? "Open a saved project thread to save this plan."
    : unavailable ? "Worktree unavailable. Choose Local in options."
    : plan.brief.length > 5600 ? "Shorten the brief to 5,600 characters." : "");

  return <section className="coding-plan composer-card" aria-label="Plan a local task" aria-busy={saving}
    onKeyDown={event => {
      if ((event.ctrlKey || event.metaKey) && event.altKey && event.key.toLowerCase() === "v") event.stopPropagation();
      if (event.key !== "Escape" || event.nativeEvent.isComposing) return;
      event.stopPropagation();
      event.preventDefault();
      if (!saving) onClose();
    }}>
    <div className="coding-plan-top">
      <NavIcon name="document" />
      <h3 ref={heading} tabIndex={-1}>{editing ? "Plan mode" : saved ? "Plan saved" : "Review plan"}</h3>
      <span title={projectName}>{projectName}</span>
      {editing && <select aria-label="Start from a template" value={plan.template} onChange={event => {
        const template = TASK_TEMPLATES.find(item => item.id === event.target.value);
        if (!template) return update({ template: "" });
        update({ title: template.title, brief: template.instruction, checks: template.acceptance, template: template.id,
          environment: template.environment === "worktree" && !worktreeAvailable ? "local" : template.environment });
      }}>
        <option value="">Templates</option>
        {TASK_TEMPLATES.map(template => <option key={template.id} value={template.id}>{template.label}</option>)}
      </select>}
    </div>
    <form id="chat-task-composer-fields" onSubmit={event => event.preventDefault()}>
      <div className="coding-plan-body" ref={content}>
        {editing ? <>
          <label><span className="coding-plan-label">Task title</span><input ref={titleField} value={plan.title} maxLength={200} placeholder="Name the task" required
            onChange={event => update({ title: event.target.value, template: "" })} /></label>
          <label><span className="coding-plan-label">Task brief</span><textarea rows={2} required value={plan.brief} maxLength={5600} placeholder="What should change? Include any constraints."
            onChange={event => update({ brief: event.target.value, template: "" })} /></label>
          <details ref={options} className="coding-plan-options">
            <summary>Options <span>{plan.environment === "worktree" ? "Worktree" : "Local"} · {labels.join(", ") || "No extra scope"}</span></summary>
            <label>Acceptance criteria<textarea rows={2} maxLength={4000} value={plan.checks} placeholder="What would prove it works?"
              onChange={event => update({ checks: event.target.value })} /></label>
            <label>GitHub issue link<input ref={issueField} type="url" value={plan.issue} maxLength={512} aria-invalid={issueError}
              placeholder="https://github.com/owner/repository/issues/123" onChange={event => { setIssueError(false); update({ issue: event.target.value }); }} /></label>
            {issueError && <p role="alert">Enter a GitHub issue URL or leave it blank.</p>}
            <fieldset className="task-scope-picker"><legend>Requested scope</legend><div className="task-scope-options">
              {SCOPE_OPTIONS.map(([id, label, detail]) => <label key={id} className="task-scope-option">
                <input type="checkbox" checked={plan.scope.includes(id)} onChange={() => update({ scope: plan.scope.includes(id) ? plan.scope.filter(value => value !== id) : [...plan.scope, id] })} />
                <span><strong>{label}</strong><small>{detail}</small></span>
              </label>)}
            </div></fieldset>
            <EnvironmentPicker value={plan.environment} worktreeAvailable={worktreeAvailable} onChange={environment => update({ environment })} />
          </details>
        </> : saved ? <p role="status">Plan saved to this conversation for review. Nothing has started.</p> :
          <div className="coding-plan-preview" aria-label="Plan preview">
            <strong>{plan.title.trim()}</strong>
            <p>{plan.brief.trim()}</p>
            {plan.checks.trim() && <p><b>Acceptance criteria</b><br />{plan.checks.trim()}</p>}
            {plan.issue.trim() && <p>{plan.issue.trim()}</p>}
            <p><b>{plan.environment === "worktree" ? "Isolated worktree" : "Local"}</b> · {boundary}</p>
          </div>}
      </div>
      {warning && !saved && <p className="coding-plan-warning" role="alert">{warning}</p>}
      <div className="coding-plan-footer">
        {!saved && <span>{editing ? "No code runs" : "Approval required before run"}</span>}
        {step === "review" ? <>
          <Button type="button" variant="ghost" disabled={saving} onClick={() => setStep("edit")}>Revise</Button>
          <Button type="button" variant="primary" disabled={locked || !valid} onClick={save}>{saving ? "Saving…" : "Save plan in thread"}</Button>
        </> : <>
          <Button type="button" variant={saved ? "primary" : "ghost"} onClick={onClose}>{saved ? "Back to thread" : "Cancel"}</Button>
          {editing && <Button type="button" variant="primary" disabled={locked || !valid} onClick={review}>Review plan</Button>}
        </>}
      </div>
    </form>
  </section>;
}
