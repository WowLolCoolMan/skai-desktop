import type { Route } from "../../app/types";
import { Button, EmptyState } from "../../components/ui/Primitives";
import { NavIcon, type NavIconName } from "../../components/ui/NavIcon";
import type { MarketplaceSection } from "./MarketplacePage";
import { marketplaceTasks } from "./marketplaceStarter";

type Category = {
  title: string;
  description: string;
  section: MarketplaceSection;
  icon: NavIconName;
  status: string;
  availability: "ready" | "setup" | "limited";
};

type Props = {
  query: string;
  setQuery: (query: string) => void;
  setSection: (section: MarketplaceSection) => void;
  onSectionChange?: (section: MarketplaceSection) => void;
  categories: Category[];
  modelError: string | null;
  modelLoading: boolean;
  onNavigate?: (route: Route) => void;
  onTask: (task: string) => void;
};

export function MarketplaceDiscover({ query, setQuery, setSection, onSectionChange, categories, modelError, modelLoading, onNavigate, onTask }: Props) {
  const navigateToSection = (section: MarketplaceSection) => {
    setSection(section);
    onSectionChange?.(section);
    setQuery("");
  };
  return <div className="marketplace-discover">
    <div className="marketplace-search-row"><label className="sr-only" htmlFor="marketplace-search">Search marketplace</label><input id="marketplace-search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search categories, skills, tools, and capabilities…" /><span>{categories.length} categories</span></div>
    <section className="marketplace-starter" aria-labelledby="marketplace-starter-title">
      <div className="panel-heading">
        <div>
          <h3 id="marketplace-starter-title">Browse by task</h3>
          <p className="panel-subtitle">Estimates are not benchmarks. Review each download before installing.</p>
        </div>
      </div>
      <div className="marketplace-starter-grid">
        {marketplaceTasks.map(({ task, title, description }) => (
          <button key={task} type="button" className="marketplace-task-link"
            aria-label={`Find ${title.toLowerCase()} models`}
            onClick={() => { onTask(task); navigateToSection("Models"); }}>
            <span><strong>{title}</strong><small>{description}</small></span>
            <NavIcon name="arrow-right" />
          </button>
        ))}
      </div>
      <div className="marketplace-task-actions">
        <Button variant="primary" type="button" onClick={() => navigateToSection("Models")}>Find a model</Button>
        <Button variant="secondary" type="button" onClick={() => navigateToSection("Installed")}>Installed &amp; updates</Button>
        {onNavigate && <Button variant="ghost" type="button" onClick={() => onNavigate("settings")}>Review setup</Button>}
        {modelError ? <span role="alert">{modelError}</span> : modelLoading && <span role="status">Checking providers…</span>}
      </div>
    </section>
    {categories.length === 0 ? <EmptyState title="No matching categories" description="Try a different search term." action={<Button variant="ghost" onClick={() => setQuery("")}>Clear search</Button>} /> : (
      <div className="marketplace-category-grid" aria-label="Marketplace categories">
        {categories.map((category) => (
          <button key={category.section} type="button" className="marketplace-category-card" onClick={() => navigateToSection(category.section)}>
            <span className="marketplace-category-icon"><NavIcon name={category.icon} /></span>
            <span className="marketplace-category-copy"><strong>{category.title}</strong><small>{category.description}</small><em className={`marketplace-category-status is-${category.availability}`}>{category.status}</em></span><NavIcon name="arrow-right" className="marketplace-category-arrow" />
          </button>
        ))}
      </div>
    )}
    <p className="marketplace-discover-note">Downloads stay local. Each install shows its source, runtime, size, and next action before anything changes on this device.</p>
  </div>;
}
