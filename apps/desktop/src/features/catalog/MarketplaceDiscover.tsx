import type { Route } from "../../app/types";
import { Button, EmptyState } from "../../components/ui/Primitives";
import { NavIcon, type NavIconName } from "../../components/ui/NavIcon";
import type { MarketplaceSection } from "./MarketplacePage";
import type { LocalCapacitySnapshot } from "../../../shared/contracts";
import { buildMarketplaceStarterCards } from "./marketplaceStarter";

const starterTaskFilter: Record<string, string> = { Chat: "Chat", Image: "Image", Video: "Video", Audio: "Audio" };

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
  activeRuntimeAvailable: boolean | null;
  activeLocalRuntime: string;
  onNavigate?: (route: Route) => void;
  capacity: LocalCapacitySnapshot | null;
};

export function MarketplaceDiscover({ query, setQuery, setSection, onSectionChange, categories, modelError, modelLoading, activeRuntimeAvailable, activeLocalRuntime, onNavigate, capacity }: Props) {
  const starterCards = buildMarketplaceStarterCards(capacity);
  const navigateToSection = (section: MarketplaceSection) => {
    setSection(section);
    onSectionChange?.(section);
    setQuery("");
  };
  return <div className="marketplace-discover">
    <div className="marketplace-search-row"><label className="sr-only" htmlFor="marketplace-search">Search marketplace</label><input id="marketplace-search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search categories, skills, tools, and capabilities…" /><span>{categories.length} categories</span></div>
    <section className="marketplace-next-step" aria-labelledby="marketplace-next-step-title">
      <div><p className="section-kicker">START HERE</p><h3 id="marketplace-next-step-title">Build a useful local workspace</h3><p>Choose a model, confirm the runtime it needs, and keep the install reviewable. Skai will not claim an item is ready until the local path is actually available.</p></div>
      <div className="marketplace-next-step-status"><span><strong>Active runtime</strong>{activeRuntimeAvailable ? activeLocalRuntime : activeRuntimeAvailable === false ? "No runtime responding" : "Not checked yet"}</span><span><strong>Model search</strong>{modelError ? "Needs attention" : modelLoading ? "Checking providers" : "Ready when you search"}</span><span><strong>Install policy</strong>Review before anything changes</span></div>
      <div className="marketplace-next-step-actions"><Button variant="primary" type="button" onClick={() => navigateToSection("Models")}>Find a model</Button><Button variant="secondary" type="button" onClick={() => navigateToSection("Installed")}>Installed &amp; updates</Button>{onNavigate && <Button variant="ghost" type="button" onClick={() => onNavigate("settings")}>Runtime settings</Button>}</div>
    </section>
    <section className="marketplace-starter" aria-labelledby="marketplace-starter-title">
      <div className="panel-heading"><div><p className="section-kicker">START WITH A TASK</p><h3 id="marketplace-starter-title">Choose what you want to do</h3><p className="panel-subtitle">Capacity is advisory; each model’s own estimate appears when you browse. Nothing downloads automatically.</p></div><span className="catalog-discovery-status" role="status">{capacity ? "Local capacity measured" : "Capacity not measured"}</span></div>
      <div className="marketplace-starter-grid">
        {starterCards.map((card) => <article className="marketplace-starter-card" key={card.task}><div><p className="section-kicker">{card.task}</p><h4>{card.title}</h4><p>{card.description}</p></div><div className="marketplace-starter-fit"><span className={card.confidence === "measured" ? "is-measured" : "is-unknown"}>{card.fitLabel}</span><small>{card.confidence === "measured" ? "Based on local telemetry" : "Needs local telemetry"}</small>{card.nextAction === "Find a model" ? <Button variant="ghost" type="button" onClick={() => { navigateToSection("Models"); window.dispatchEvent(new CustomEvent("skai:marketplace-task-filter", { detail: starterTaskFilter[card.task] })); }}>Find {card.task.toLowerCase()} models</Button> : onNavigate ? <Button variant="ghost" type="button" onClick={() => onNavigate("settings")}>Review setup</Button> : <span>Review setup</span>}</div></article>)}
      </div>
    </section>
    <section className="marketplace-starter" aria-labelledby="marketplace-starter-title">
      <div className="panel-heading"><div><p className="section-kicker">RECOMMENDED FOR THIS PC</p><h3 id="marketplace-starter-title">Choose by what you want to do</h3><p className="panel-subtitle">These are conservative starting points from local telemetry. Skai never treats an estimate as a benchmark or downloads anything automatically.</p></div><span className="catalog-discovery-status" role="status">{capacity ? "Local capacity measured" : "Capacity not measured"}</span></div>
      <div className="marketplace-starter-grid">
        {starterCards.map((card) => <article className="marketplace-starter-card" key={card.task}><div><p className="section-kicker">{card.task}</p><h4>{card.title}</h4><p>{card.description}</p></div><div className="marketplace-starter-fit"><span className={card.fit === "fits" ? "is-fit" : "is-unknown"}>{card.fitLabel}</span><small>{card.confidence === "measured" ? "Based on local telemetry" : "Needs local telemetry"}</small>{card.nextAction === "Find a model" ? <Button variant="ghost" type="button" onClick={() => { navigateToSection("Models"); window.dispatchEvent(new CustomEvent("skai:marketplace-task-filter", { detail: starterTaskFilter[card.task] })); }}>Find {card.task.toLowerCase()} models</Button> : onNavigate ? <Button variant="ghost" type="button" onClick={() => onNavigate("settings")}>Review setup</Button> : <span>Review setup</span>}</div></article>)}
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
