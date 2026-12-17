import { useId, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import {
  companionPlanCopy, deskActivityLabels, deskThreadIsAllowed, DESK_TEXT_LIMIT, workNoteCopy,
  type CompanionThreadRef, type DeskAction, type DeskLesson,
  type DeskPlan, type DeskResult, type LessonKind, type createCompanionDeskStore,
} from "./companionDeskStore";
import type { CompanionThreadChoice } from "./companionDeskThreadChoices";
import "./companion-desk.css";

const views = ["Diary", "Activity", "Plans", "Lessons"] as const;
type View = (typeof views)[number];
type ProjectChoice = Readonly<{ id: string; name: string }>;

const resultMessages: Record<DeskResult, string> = {
  ok: "Done.",
  unchanged: "Already set.",
  "not-allowed": "This action is no longer available. Choose a currently granted project thread.",
  "review-required": "Review the exact text and scope before saving.",
  "invalid-text": "Fill in each field with a short, plain-text note.",
  "possible-secret": "That text may contain a credential. Remove it before saving.",
  limit: "This notebook section is full. Delete an entry before adding another.",
  "already-drafted": "There’s already a proposal for this lesson.",
  "not-found": "This entry is no longer available.",
};
const projectRefEmpty: CompanionThreadRef = { projectId: "", threadId: "" };
const timeLabel = (value: string) => new Date(value).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });

export function CompanionDesk({ companionName, projects, threadsFor, store, onChooseProject }: {
  companionName: string;
  projects: readonly ProjectChoice[];
  threadsFor: (projectId: string) => readonly CompanionThreadChoice[];
  store: ReturnType<typeof createCompanionDeskStore>;
  onChooseProject: () => void;
}) {
  const state = useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot);
  const [view, setView] = useState<View>("Diary");
  const [note, setNote] = useState("");
  const [source, setSource] = useState<CompanionThreadRef>(projectRefEmpty);
  const [kind, setKind] = useState<LessonKind>("worked");
  const [prompt, setPrompt] = useState("");
  const [outcome, setOutcome] = useState("");
  const [lesson, setLesson] = useState("");
  const [reviewed, setReviewed] = useState(false);
  const [feedback, setFeedback] = useState<{ text: string; error: boolean } | null>(null);
  const heading = useId();
  const modeDescription = useId();
  const panelHeading = useRef<HTMLHeadingElement>(null);
  const focusPanel = useRef(false);
  useLayoutEffect(() => {
    if (!focusPanel.current) return;
    focusPanel.current = false;
    const target = panelHeading.current;
    if (target && !target.closest("[inert]")) target.focus();
  }, [view, state]);

  // Memoize only the project menus needed by the active form or existing entries for this render.
  const projectIds = new Set(projects.map((project) => project.id));
  const choiceCache = new Map<string, readonly CompanionThreadChoice[]>();
  function choices(projectId: string) {
    if (!projectIds.has(projectId)) return [];
    if (!choiceCache.has(projectId)) choiceCache.set(projectId, threadsFor(projectId));
    return choiceCache.get(projectId) ?? [];
  }
  const hasThread = (ref: CompanionThreadRef) => choices(ref.projectId).some((item) => item.id === ref.threadId);
  const activeLessons = state.lessons.filter((item) => deskThreadIsAllowed(item.source, hasThread));
  const visibleLessonById = new Map(activeLessons.map((item) => [item.id, item]));
  const activePlans = state.plans.filter((item) => visibleLessonById.has(item.lessonId));
  const firstDraft = activePlans.find((item) => item.decision === "draft");
  const visibleWorkNotes = state.workNotes.filter((item) => projectIds.has(item.projectId));
  const usefulLesson = activeLessons.find((item) => item.kind === "mistake") ?? activeLessons[0];
  const activeProjectId = projectIds.has(source.projectId) ? source.projectId : "";
  const threadChoices = choices(activeProjectId);
  const selectedThreadId = threadChoices.some((thread) => thread.id === source.threadId) ? source.threadId : "";
  // An unavailable scope must not retain hidden excerpts or a review checkbox
  // that can reappear if the same thread comes back during this session.
  useLayoutEffect(() => {
    if (!source.projectId || (activeProjectId && (!source.threadId || selectedThreadId))) return;
    changeSource({ projectId: activeProjectId, threadId: "" });
  }, [source.projectId, source.threadId, activeProjectId, selectedThreadId]);
  const sourceLabel = (ref: CompanionThreadRef) => [
    projects.find((project) => project.id === ref.projectId)?.name,
    choices(ref.projectId).find((thread) => thread.id === ref.threadId)?.title,
  ].filter(Boolean).join(" · ");

  function go(next: View, moveFocus = false) {
    if (moveFocus && next !== view) focusPanel.current = true;
    setView(next); setFeedback(null);
  }
  function perform(action: DeskAction, success: string) {
    // Revalidate current grant and the exact source at the point of accepting a mutation.
    const moveFocus = ["delete-note", "delete-work-note", "delete-lesson", "delete-plan", "decide-plan", "clear-activity"].includes(action.type);
    if (moveFocus) focusPanel.current = true;
    const result = store.dispatch(action, (ref) => projectIds.has(ref.projectId) && threadsFor(ref.projectId).some((item) => item.id === ref.threadId));
    if (moveFocus && result !== "ok") focusPanel.current = false;
    setFeedback({ text: result === "ok" ? success : resultMessages[result], error: result !== "ok" && result !== "unchanged" });
    return result === "ok";
  }
  function changeSource(next: CompanionThreadRef) {
    setSource(next); setReviewed(false); setPrompt(""); setOutcome(""); setLesson(""); setFeedback(null);
  }
  function createPlan(from: DeskLesson) {
    if (!perform({ type: "draft-plan", lessonId: from.id }, "Draft added. Nothing was started.")) return;
    focusPanel.current = true; setView("Plans");
  }
  const focus = firstDraft
    ? { text: "One proposal needs your decision.", view: "Plans" as const, action: "Review proposal" }
    : usefulLesson
      ? { text: usefulLesson.kind === "mistake" ? "Turn a reported mistake into one clear verification check." : "Keep one thing that worked, and decide how you’ll check it next time.", view: "Lessons" as const, action: "Review lessons" }
      : { text: projects.length ? "Choose one outcome from a granted project. What should you repeat or change?" : "Give Companion access to a project in Settings before sharing a thread.", view: "Lessons" as const, action: "See how to share" };

  return <section className="companion-desk" aria-labelledby={heading}>
    <header className="companion-desk-header">
      <div><p className="companion-eyebrow">LOCAL · THIS SESSION</p><h2 id={heading}><bdi>{companionName}</bdi> workspace</h2>
        <p>A place to keep useful notes, look back on the work, and decide what’s worth doing next.</p></div>
      <p className="companion-desk-state" data-mode={state.mode}>{state.mode === "ready" ? "Suggestions on" : state.mode === "paused" ? "Suggestions paused" : "Suggestions off"}</p>
    </header>
    <section className="companion-desk-controls" aria-label="Workspace suggestions">
      <div><label><input type="checkbox" checked={state.mode !== "off"} aria-describedby={modeDescription} onChange={(event) => perform({ type: "set-mode", mode: event.target.checked ? "ready" : "off" }, event.target.checked ? "Suggestions enabled for this session." : "Suggestions turned off.")} /> <strong>Suggestions while open</strong></label>
      <p id={modeDescription}>Off by default. Shows one next step here and keeps short work notes for actions in this workspace. Nothing runs in the background. This notebook is session-only. Reload the Skai window or quit Skai to clear it and turn suggestions off. Hiding the window does not clear it.</p></div>
      {state.mode !== "off" && <button type="button" className="companion-secondary-button" onClick={() => perform({ type: "set-mode", mode: state.mode === "paused" ? "ready" : "paused" }, state.mode === "paused" ? "Suggestions resumed." : "Suggestions paused.")}>{state.mode === "paused" ? "Resume suggestions" : "Pause suggestions"}</button>}
    </section>
    <p className="companion-desk-hint">{visibleWorkNotes[0] ? <>Last notebook work: <time dateTime={visibleWorkNotes[0].at}>{timeLabel(visibleWorkNotes[0].at)}</time></> : "No Companion work notes yet."}</p>
    {state.mode === "ready" && <aside className="companion-desk-focus" aria-label="Suggested next step"><div><p className="companion-eyebrow">CURRENT FOCUS</p><p>{focus.text}</p></div>
      <button type="button" className="companion-secondary-button" onClick={() => go(focus.view, true)}>{focus.action}</button></aside>}
    <nav className="companion-tabs companion-desk-tabs" aria-label="Workspace views">
      {views.map((item) => <button key={item} type="button" aria-current={view === item ? "page" : undefined} onClick={() => go(item)}>{item}{item === "Plans" && firstDraft ? " · needs review" : ""}</button>)}
    </nav>
    <p className="companion-desk-feedback" role="status" data-error={feedback?.error || undefined}>{feedback?.text}</p>

    {view === "Diary" && <section aria-label="Diary">
      <h3 ref={panelHeading} tabIndex={-1}>Diary</h3><p className="companion-desk-hint">Short work notes from Companion and any personal reminders you write here. These are visible to you and are not copied into chat.</p>
      {visibleWorkNotes.length > 0 && <ul className="companion-desk-list" aria-label="Companion work notes">{visibleWorkNotes.map((item) => {
        const copy = workNoteCopy[item.kind];
        return <li className="companion-desk-card" key={item.id}><p className="companion-eyebrow">Companion work note · this workspace only</p><time dateTime={item.at}>{timeLabel(item.at)}</time>
          <dl><dt>What I tried</dt><dd>{copy.tried}</dd><dt>Result</dt><dd>{copy.result}</dd><dt>Likely next step</dt><dd>{copy.next}</dd></dl>
          <button type="button" className="companion-secondary-button" onClick={() => perform({ type: "delete-work-note", id: item.id }, "Companion work note deleted.")}>Delete work note</button>
        </li>;
      })}</ul>}
      <form className="companion-desk-form" onSubmit={(event) => { event.preventDefault(); if (perform({ type: "add-note", text: note }, "Diary note saved for this session.")) setNote(""); }}>
        <label className="companion-field">Your note<textarea value={note} onChange={(event) => setNote(event.target.value)} maxLength={DESK_TEXT_LIMIT} rows={3} placeholder="What would be useful to remember later today?" required /></label>
        <button type="submit" className="companion-primary-button" disabled={!note.trim()}>Save diary note</button>
      </form>
      {state.notes.length === 0 && visibleWorkNotes.length === 0 ? <p className="companion-desk-empty">No diary notes yet.</p> : state.notes.length > 0 && <ul className="companion-desk-list" aria-label="Your diary notes">
        {state.notes.map((item) => <li className="companion-desk-card" key={item.id}><time dateTime={item.at}>{timeLabel(item.at)}</time><p>{item.text}</p><button type="button" className="companion-secondary-button" onClick={() => perform({ type: "delete-note", id: item.id }, "Diary note deleted.")}>Delete note</button></li>)}
      </ul>}
      <details className="companion-desk-clear"><summary>Notebook data controls</summary>
        <p>Clear the diary, activity log, lesson text and proposals from this workspace and turn off suggestions. Original project threads are not changed.</p>
        <button type="button" className="companion-secondary-button" onClick={(event) => {
          if (!perform({ type: "reset" }, "The Companion notebook was cleared.")) return;
          setNote(""); changeSource(projectRefEmpty); setKind("worked"); setFeedback({ text: "The Companion notebook was cleared.", error: false });
          const control = event.currentTarget.closest("details"); if (control) { control.open = false; control.querySelector("summary")?.focus(); }
        }}>Clear this notebook</button>
      </details>
    </section>}

    {view === "Activity" && <section aria-label="Companion activity">
      <h3 ref={panelHeading} tabIndex={-1}>What happened here</h3><p className="companion-desk-hint">The 40 most recent notebook actions. No prompts, project titles, commands, or claimed task results are logged here.</p>
      {state.activity.length === 0 ? <p className="companion-desk-empty">No notebook activity yet.</p> : <>
        <ol className="companion-desk-list">{state.activity.map((item) => <li className="companion-desk-event" key={item.id}><span>{deskActivityLabels[item.kind]}</span><time dateTime={item.at}>{timeLabel(item.at)}</time></li>)}</ol>
        <button type="button" className="companion-secondary-button" onClick={() => perform({ type: "clear-activity" }, "Activity log cleared.")}>Clear activity</button>
      </>}
    </section>}

    {view === "Plans" && <section aria-label="Plans">
      <h3 ref={panelHeading} tabIndex={-1}>Proposed next steps</h3><p className="companion-desk-hint">A plan is a written suggestion. Approving it records your decision about that exact draft. It does not grant access, start an agent, run a task, or change a file.</p>
      {activePlans.length === 0
        ? <div className="companion-desk-empty"><p>No plans to review yet.</p><button type="button" className="companion-secondary-button" onClick={() => go("Lessons", true)}>Review project lessons</button></div>
        : <ul className="companion-desk-list">{activePlans.map((plan) => {
          const sharedLesson = visibleLessonById.get(plan.lessonId);
          return sharedLesson ? <PlanCard key={plan.id} plan={plan} source={sourceLabel(sharedLesson.source)} perform={perform} /> : null;
        })}</ul>}
    </section>}

    {view === "Lessons" && <section aria-label="Lessons">
      <h3 ref={panelHeading} tabIndex={-1}>What to repeat or change</h3><p className="companion-desk-hint">Choose an exact thread in a granted project and share only the short excerpts you review. Companion doesn’t fetch messages, attachments, files, or private and persona conversations. Leave credentials and sensitive material out.</p>
      {projects.length === 0 ? <div className="companion-desk-empty"><p>No granted projects. Choose which project Companion may use.</p><button type="button" className="companion-secondary-button" onClick={onChooseProject}>Open project access settings</button></div> : <form className="companion-desk-form" onSubmit={(event) => {
        event.preventDefault();
        if (perform({ type: "share-lesson", source, kind, prompt, outcome, lesson, explicitlyReviewed: reviewed }, "Reviewed lesson saved for this session.")) {
          setPrompt(""); setOutcome(""); setLesson(""); setReviewed(false);
        }
      }}>
        <div className="companion-desk-source">
          <label className="companion-field">Granted project<select value={activeProjectId} onChange={(event) => changeSource({ projectId: event.target.value, threadId: "" })} required><option value="">Choose a project</option>{projects.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}</select></label>
          <label className="companion-field">Exact project thread<select value={selectedThreadId} disabled={!activeProjectId || !threadChoices.length} onChange={(event) => changeSource({ projectId: activeProjectId, threadId: event.target.value })} required><option value="">{activeProjectId && !threadChoices.length ? "No eligible threads" : "Choose a thread"}</option>{threadChoices.map((thread) => <option key={thread.id} value={thread.id}>{thread.title}</option>)}</select></label>
        </div>
        {selectedThreadId && <>
          <label className="companion-field">Outcome type<select value={kind} onChange={(event) => { setKind(event.target.value === "mistake" ? "mistake" : "worked"); setReviewed(false); }}><option value="worked">What worked</option><option value="mistake">Mistake or unresolved result</option></select></label>
          <label className="companion-field">Prompt excerpt<textarea value={prompt} onChange={(event) => { setPrompt(event.target.value); setReviewed(false); }} maxLength={DESK_TEXT_LIMIT} rows={2} required /></label>
          <label className="companion-field">Reported outcome excerpt<textarea value={outcome} onChange={(event) => { setOutcome(event.target.value); setReviewed(false); }} maxLength={DESK_TEXT_LIMIT} rows={2} required /></label>
          <label className="companion-field">What should we learn from this?<textarea value={lesson} onChange={(event) => { setLesson(event.target.value); setReviewed(false); }} maxLength={DESK_TEXT_LIMIT} rows={2} required /></label>
          <label className="companion-desk-check"><input type="checkbox" checked={reviewed} onChange={(event) => setReviewed(event.target.checked)} /> I’ve reviewed these excerpts and want to share them with Companion for this session.</label>
          <button type="submit" className="companion-primary-button" disabled={!reviewed || !prompt.trim() || !outcome.trim() || !lesson.trim()}>Share reviewed lesson</button>
        </>}
      </form>}
      {activeLessons.length === 0 ? <p className="companion-desk-empty">No reviewed lessons yet.</p> : <ul className="companion-desk-list">
        {activeLessons.map((item) => <li key={item.id} className="companion-desk-card"><p className="companion-eyebrow">{item.kind === "mistake" ? "Mistake or unresolved result" : "What worked"} · User-reported, not verified</p>
          <h4>{sourceLabel(item.source)}</h4><dl><dt>Prompt excerpt</dt><dd>{item.prompt}</dd><dt>Reported outcome</dt><dd>{item.outcome}</dd><dt>Lesson to carry forward</dt><dd>{item.lesson}</dd></dl>
          <div className="companion-desk-card-actions"><button type="button" className="companion-secondary-button" disabled={activePlans.some((plan) => plan.lessonId === item.id)} onClick={() => createPlan(item)}>Draft follow-up</button>
          <details><summary>Delete lesson</summary><button type="button" className="companion-secondary-button" onClick={() => perform({ type: "delete-lesson", id: item.id }, "Lesson and any matching proposals deleted.")}>Delete lesson and its proposals</button></details></div>
        </li>)}
      </ul>}
    </section>}
  </section>;
}

function PlanCard({ plan, source, perform }: { plan: DeskPlan; source: string; perform: (action: DeskAction, success: string) => boolean }) {
  const [reviewed, setReviewed] = useState(false);
  const copy = companionPlanCopy(plan.kind);
  return <li className="companion-desk-card"><p className="companion-eyebrow">{plan.decision === "draft" ? "Draft · needs review" : plan.decision === "approved" ? "Approved · not run" : "Declined · not run"}</p>
    <h4>{copy.title}</h4><p>{copy.scope}</p><p className="companion-desk-hint">Basis: {source} · a user-reported lesson.</p>
    {plan.decision === "draft" && <fieldset className="companion-desk-decision">
      <legend>Decision on this draft</legend>
      <label className="companion-desk-check"><input type="checkbox" checked={reviewed} onChange={(event) => setReviewed(event.target.checked)} /> I’ve reviewed this exact scope.</label>
      <div className="companion-desk-card-actions"><button type="button" className="companion-primary-button" disabled={!reviewed} onClick={() => perform({ type: "decide-plan", id: plan.id, decision: "approved", reviewedExactPlan: reviewed }, "Approval recorded. Nothing was started.")}>Approve draft</button>
      <button type="button" className="companion-secondary-button" onClick={() => perform({ type: "decide-plan", id: plan.id, decision: "declined", reviewedExactPlan: false }, "Decline recorded. Nothing was started.")}>Decline draft</button></div>
    </fieldset>}
    <button type="button" className="companion-quiet-button" onClick={() => perform({ type: "delete-plan", id: plan.id }, "Proposal deleted.")}>Delete proposal</button>
  </li>;
}
