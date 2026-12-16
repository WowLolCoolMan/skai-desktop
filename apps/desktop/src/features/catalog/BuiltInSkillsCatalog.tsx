import { useState } from "react";
import { Button, StatusBadge } from "../../components/ui/Primitives";
import { builtInSkillDraft, builtInSkills, builtInSkillTiers, findBuiltInSkills, type BuiltInSkillTier } from "./curatedSkillsData";
import "./BuiltInSkillsCatalog.css";

const size = 12;
type Filter = BuiltInSkillTier | "All";

export function BuiltInSkillsCatalog({ query, onClear }: { query: string; onClear: () => void }) {
  const [tier, setTier] = useState<Filter>("All");
  const [pageState, setPageState] = useState({ scope: "", index: 0 });
  const [failedSource, setFailedSource] = useState<string | null>(null);
  const [copied, setCopied] = useState<{ skill: string; copied: boolean } | null>(null);
  const matching = findBuiltInSkills(query, tier);
  const scope = `${tier}:${query.trim().toLowerCase()}`;
  const pages = Math.max(1, Math.ceil(matching.length / size));
  const page = Math.min(pages - 1, pageState.scope === scope ? pageState.index : 0);
  const visible = matching.slice(page * size, (page + 1) * size);

  async function copy(name: string, draft: string) {
    try {
      const bridge = window.skaiAgent?.clipboard;
      const ok = bridge ? await bridge.writeText(draft) : (await navigator.clipboard.writeText(draft), true);
      setCopied({ skill: name, copied: ok });
    } catch {
      setCopied({ skill: name, copied: false });
    }
  }

  return <section className="builtin-skill-directory" aria-labelledby="builtin-skill-title">
    <header>
      <p className="section-kicker">INCLUDED WITH SKAI</p>
      <h2 id="builtin-skill-title">Built-in skills</h2>
      <p>Browse {builtInSkills.length} workflows without installing anything. Offline text can be copied into a conversation you choose. Tool entries show requirements only; viewing them does not enable or run anything.</p>
    </header>
    <div className="builtin-skill-controls">
      <label>Requirements <select value={tier} onChange={(event) => {
        setTier(event.target.value as Filter);
        setPageState({ scope: "", index: 0 });
      }}>
        <option value="All">All workflows</option>
        {builtInSkillTiers.map((item) => <option key={item} value={item}>{item}</option>)}
      </select></label>
      <p role="status">{matching.length ? `${page * size + 1}–${page * size + visible.length} of ${matching.length} workflows` : "No matching built-in skills"}</p>
    </div>
    {!visible.length ? <div className="builtin-skill-empty">
      <p>Try a different search or show all workflows.</p>
      <Button type="button" variant="secondary" onClick={() => { setTier("All"); onClear(); setPageState({ scope: "", index: 0 }); }}>Clear skill filters</Button>
    </div> : <ul className="builtin-skill-list">
      {visible.map((skill) => {
        const draft = builtInSkillDraft(skill);
        const state = draft ? "Text preview" : skill.tier === "Local tools" ? "Local setup required" : "Online permission required";
        return <li key={skill.name}><details>
          <summary><span><strong>{skill.name}</strong><small>{skill.why}</small></span><StatusBadge tone={draft ? "neutral" : "warning"}>{state}</StatusBadge></summary>
          <div className="builtin-skill-detail">
            {draft ? <>
              <label>Skai-written workflow<textarea value={draft} readOnly rows={5} /></label>
              <p>Copying only writes to your clipboard. You decide where to paste it and which model receives it.</p>
              <div className="builtin-skill-copy">
                <Button type="button" variant="secondary" onClick={() => void copy(skill.name, draft)}>Copy workflow</Button>
                {copied?.skill === skill.name && <span role="status">{copied.copied ? "Copied." : "Could not copy. Select the text above to copy manually."}</span>}
              </div>
            </> : <p>{skill.tier === "Local tools"
              ? "Reference only. It needs a compatible local tool, a reviewed Skai integration, and permission for the selected workspace. This catalog does not run it."
              : "Reference only. It needs a reviewed online integration, explicit permission, and an approved destination. Local inference does not make an online tool work offline. This catalog does not connect to it."}</p>}
            <a href={skill.url} target="_blank" rel="noopener noreferrer" onClick={(event) => {
              const opener = window.skaiAgent?.updates;
              if (!opener) return;
              event.preventDefault();
              setFailedSource(null);
              void opener.open(skill.url).then((opened) => { if (!opened) setFailedSource(skill.name); }).catch(() => setFailedSource(skill.name));
            }}>View source on GitHub (opens online)</a>
            {failedSource === skill.name && <p role="status">Could not open the source. Copy the link to open in your browser.</p>}
            <small className="builtin-skill-source">{skill.repo} · {skill.revision.slice(0, 8)} · Reference only; no upstream package included.</small>
          </div>
        </details></li>;
      })}
    </ul>}
    {pages > 1 && <nav className="builtin-skill-pagination" aria-label="Built-in skills pagination">
      <Button type="button" variant="secondary" aria-disabled={page === 0} onClick={() => { if (page > 0) setPageState({ scope, index: page - 1 }); }}>Previous</Button>
      <span>Page {page + 1} of {pages}</span>
      <Button type="button" variant="secondary" aria-disabled={page === pages - 1} onClick={() => { if (page < pages - 1) setPageState({ scope, index: page + 1 }); }}>Next</Button>
    </nav>}
  </section>;
}
