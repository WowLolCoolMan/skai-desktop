import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Button } from "../../components/ui/Primitives";
import { NavIcon } from "../../components/ui/NavIcon";
import "./ProjectGitHubCatalog.css";

export type GitHubRepositorySummary = {
  id: number;
  fullName: string;
  name: string;
  isPrivate: boolean;
  defaultBranch: string;
  description?: string | null;
  updatedAt?: string | null;
  cloneUrl: string;
};

export type GitHubRepositorySnapshot = {
  account?: { login?: string; displayName?: string | null };
  repositories?: GitHubRepositorySummary[];
};

type CatalogProps = {
  id: string;
  snapshot: GitHubRepositorySnapshot | null;
  busy: boolean;
  error: string | null;
  cloneBusy: boolean;
  cloneStatus: ReactNode;
  onClose: () => void;
  onRefresh: () => void;
  onOpenSettings: () => void;
  onOpenRepository: (repository: GitHubRepositorySummary) => void;
  onCloneRepository: (repository: GitHubRepositorySummary) => void;
};

const EMPTY_REPOSITORIES: GitHubRepositorySummary[] = [];
const PAGE_SIZE = 24;

function errorHeading(error: string) {
  if (error === "Connect GitHub before browsing repositories.") return "GitHub is not connected";
  if (/\bHTTP 401\b/.test(error)) return "GitHub sign-in expired or was rejected";
  if (/\bHTTP 403\b/.test(error)) return "GitHub denied repository access";
  return "Could not load GitHub repositories";
}

export function ProjectGitHubCatalog({ id, snapshot, busy, error, cloneBusy, cloneStatus, onClose, onRefresh, onOpenSettings, onOpenRepository, onCloneRepository }: CatalogProps) {
  const heading = useRef<HTMLHeadingElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const focusAfterReveal = useRef<number | null>(null);
  const [query, setQuery] = useState("");
  const [limit, setLimit] = useState(PAGE_SIZE);
  const normalizedQuery = query.trim().toLowerCase();
  const repositories = snapshot?.repositories ?? EMPTY_REPOSITORIES;
  const filtered = useMemo(() => normalizedQuery ? repositories.filter((repository) => `${repository.fullName} ${repository.description ?? ""}`.toLowerCase().includes(normalizedQuery)) : repositories, [normalizedQuery, repositories]);

  useEffect(() => { heading.current?.focus(); }, []);
  useEffect(() => {
    const index = focusAfterReveal.current;
    if (index === null) return;
    focusAfterReveal.current = null;
    list.current?.children[index]?.querySelector<HTMLButtonElement>("button")?.focus();
  }, [limit]);

  const updateQuery = (value: string) => { setQuery(value); setLimit(PAGE_SIZE); };
  const clearFilter = () => { updateQuery(""); search.current?.focus(); };
  const refresh = () => { heading.current?.focus({ preventScroll: true }); onRefresh(); };

  return <section id={id} className="project-directory-github project-github-catalog" aria-labelledby={`${id}-title`}>
    <header className="project-directory-github-heading">
      <div>
        <p className="section-kicker">IMPORT A PROJECT</p>
        <h2 id={`${id}-title`} ref={heading} tabIndex={-1}>GitHub repositories</h2>
        <p>{!busy && !error && snapshot?.account?.login ? <>Signed in as <strong>{snapshot.account.login}</strong>. </> : null}Choose a repository to open on GitHub or clone as a local project.</p>
      </div>
      <div className="project-directory-github-actions">
        <Button variant="ghost" type="button" onClick={onClose} aria-label="Close GitHub repositories">Close</Button>
        <Button variant="secondary" type="button" disabled={busy} onClick={refresh}>{busy ? "Loading…" : "Refresh"}</Button>
      </div>
    </header>
    {cloneStatus}
    {busy ? <div className="project-directory-github-empty" role="status"><strong>Loading repositories…</strong><span>Checking repository access for your connected GitHub account.</span></div>
      : error ? <div className="project-directory-github-empty">
        <div className="project-github-error-detail" role="alert"><strong>{errorHeading(error)}</strong><span>{error}</span></div>
        <span>To check your connection, open Settings and select Integrations.</span>
        <div><Button variant="secondary" type="button" onClick={onOpenSettings}>Open Settings</Button><Button variant="ghost" type="button" onClick={refresh}>Try again</Button></div>
      </div>
      : !repositories.length ? <div className="project-directory-github-empty" role="status"><strong>No repositories were returned</strong><span>Check that your GitHub App can access the repositories you want to use, then refresh.</span></div>
      : <>
        <div className="project-github-catalog-toolbar">
          <label className="project-directory-search project-directory-github-search"><span className="sr-only">Filter GitHub repositories</span><NavIcon name="search" /><input ref={search} value={query} onChange={(event) => updateQuery(event.target.value)} placeholder="Filter by name or description" /></label>
          {query && <Button variant="ghost" type="button" onClick={clearFilter} aria-label="Clear repository filter">Clear</Button>}
          <span className="project-github-result-count" role="status">{normalizedQuery ? `${filtered.length} of ${repositories.length} repositories` : `${repositories.length} ${repositories.length === 1 ? "repository" : "repositories"} loaded`}</span>
        </div>
        {filtered.length > 0 ? <>
          <ul className="project-directory-github-list" ref={list} role="list">
            {filtered.slice(0, limit).map((repository) => <li className="project-directory-github-row" key={repository.id}>
              <div className="project-github-repo-details"><strong>{repository.fullName}</strong><span>{repository.isPrivate ? "Private" : "Public"} <span aria-hidden="true">·</span> {repository.defaultBranch || "Default branch not reported"}</span>{repository.description && <small>{repository.description}</small>}</div>
              <div className="project-directory-github-row-actions">
                <Button variant="ghost" type="button" aria-label={`Open on GitHub: ${repository.fullName}`} onClick={() => onOpenRepository(repository)}>Open on GitHub</Button>
                <Button variant="secondary" type="button" aria-label={`Clone as project: ${repository.fullName}`} disabled={cloneBusy} onClick={() => onCloneRepository(repository)}>Clone as project</Button>
              </div>
            </li>)}
          </ul>
          {filtered.length > PAGE_SIZE && <div className="project-github-result-footer">
            <span>Showing {Math.min(limit, filtered.length)} of {filtered.length} matches</span>
            {filtered.length > limit && <Button variant="secondary" type="button" onClick={() => { focusAfterReveal.current = limit; setLimit(limit + PAGE_SIZE); }}>Show {Math.min(PAGE_SIZE, filtered.length - limit)} more</Button>}
          </div>}
        </> : <p className="project-directory-github-empty">No repositories match this filter.</p>}
      </>}
  </section>;
}
