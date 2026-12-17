import { useId, useState } from "react";
import { DEFAULT_COMPANION_NAME, resetCompanionDisplayName, saveCompanionDisplayName } from "./companionIdentity";

export function CompanionNameEditor({ name }: { name: string }) {
  const id = useId();
  const [edit, setEdit] = useState<{ value: string; base: string } | null>(null);
  const [feedback, setFeedback] = useState<{ text: string; error: boolean } | null>(null);
  const stale = edit !== null && edit.base !== name;
  const problem = stale ? "The name changed elsewhere. Reload the current name to edit it." : feedback?.error ? feedback.text : "";
  const reloadName = () => { setEdit(null); setFeedback(null); };

  return <form className="companion-name-editor" onSubmit={(event) => {
    event.preventDefault();
    if (!edit || stale) return;
    const outcome = saveCompanionDisplayName(edit.value, edit.base);
    if (outcome.ok) { setEdit(null); setFeedback({ error: false, text: "Name saved on this device." }); }
    else setFeedback({ error: true, text: outcome.error });
  }}>
    <label className="companion-field">
      Display name
      <input type="text" autoComplete="off" maxLength={128} dir="auto" aria-invalid={problem ? true : undefined}
        aria-describedby={id + "-hint" + (problem ? " " + id + "-error" : "")}
        value={edit?.value ?? name} onChange={(event) => {
          const value = event.target.value;
          setEdit((current) => ({ value, base: current?.base ?? name }));
          setFeedback(null);
        }} />
    </label>
    <p id={id + "-hint"} className="companion-settings-hint">1 to 32 characters. Only changes how your Companion is named in Skai.</p>
    <div className="companion-name-actions">
      <button type="submit" className="companion-primary-button" disabled={!edit || stale || edit.value === name}>Save name</button>
      {edit && <button type="button" className="companion-secondary-button" onClick={reloadName}>{stale ? "Reload current name" : "Cancel edit"}</button>}
      <button type="button" className="companion-secondary-button" disabled={name === DEFAULT_COMPANION_NAME || stale} onClick={() => {
        const outcome = resetCompanionDisplayName(edit?.base ?? name);
        if (outcome.ok) { setEdit(null); setFeedback({ error: false, text: "Default name restored." }); }
        else setFeedback({ error: true, text: outcome.error });
      }}>Reset to default</button>
    </div>
    {problem ? <p id={id + "-error"} className="form-error" role="alert">{problem}</p> :
      feedback && <p className="companion-settings-hint" role="status">{feedback.text}</p>}
  </form>;
}
