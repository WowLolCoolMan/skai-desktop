import type { CodingPanePage, CodingPanePanel, CodingPanePreset } from "./useCodingPaneWorkspace";
import { canRestoreCodingSplit, codingPanePageTitle } from "./useCodingPaneWorkspace";
import { OverflowMenu } from "../../components/ui/OverflowMenu";
import { NavIcon } from "../../components/ui/NavIcon";

type CodingPaneTabsProps = {
  pages: CodingPanePage[];
  activePageId: string;
  changeCount: number;
  contextLabel: string;
  isSplitOpen: boolean;
  activePreset?: CodingPanePreset | null;
  onSelect: (page: CodingPanePage) => void;
  onClose: (pageId: string) => void;
  onReorder: (sourceId: string, targetId: string) => void;
  onOpenPanel: (panel: CodingPanePanel, filePath?: string) => void;
  onApplyPreset: (preset: CodingPanePreset) => void;
  onRestoreSplit: () => void;
  onCloseSplit: () => void;
};

export function CodingPaneTabs({ pages, activePageId, changeCount, contextLabel, isSplitOpen, onSelect, onClose, onReorder, onOpenPanel, onApplyPreset, onCloseSplit }: CodingPaneTabsProps) {
  const closePage = (pageId: string) => {
    const isLastPage = pages.length === 1;
    if (isLastPage) onCloseSplit();
    else onClose(pageId);
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        const focusTarget = isLastPage
          ? '.coding-split-launcher button[aria-label="Add to split"]'
          : '.coding-pane-tab-strip button.workspace-tab-select[aria-current="page"]';
        Array.from(document.querySelectorAll<HTMLButtonElement>(focusTarget))
          .find((button) => button.getClientRects().length > 0)?.focus({ preventScroll: true });
      });
    });
  };
  const actions = [
    { label: "Activity", onSelect: () => onOpenPanel("activity") },
    { label: "Editor", onSelect: () => onOpenPanel("editor") },
    { label: "Side chat", onSelect: () => onOpenPanel("side-chat") },
    { label: "Files & Changes", onSelect: () => onOpenPanel("files-changes") },
    { label: "Terminal", onSelect: () => onOpenPanel("terminal") },
    { label: "Review", onSelect: () => onOpenPanel("review") },
    { label: "Scratchpad", onSelect: () => onOpenPanel("scratchpad") },
    { label: "Preview", onSelect: () => onOpenPanel("preview") },
  ];
  const presets: Array<{ id: CodingPanePreset; label: string; onSelect: () => void }> = [
    { id: "single", label: "Single pane", onSelect: () => onApplyPreset("single") },
    { id: "chat-files", label: "Chat + files", onSelect: () => onApplyPreset("chat-files") },
    { id: "chat-terminal", label: "Chat + terminal", onSelect: () => onApplyPreset("chat-terminal") },
    { id: "review", label: "Review changes", onSelect: () => onApplyPreset("review") },
    { id: "research", label: "Research notes", onSelect: () => onApplyPreset("research") },
  ];

  if (!isSplitOpen) {
    return <div className="coding-split-launcher"><OverflowMenu label="Add to split" icon={<NavIcon name="plus" />} portalMenu items={actions} /></div>;
  }

  return <div className="workspace-tab-strip coding-pane-tab-strip is-split-open" role="group" aria-label={contextLabel}>
    <div className="workspace-tab-list">{pages.map((page) => {
      const title = codingPanePageTitle(page);
      const icon = page.panel === "activity" ? "activity" : page.panel === "terminal" ? "terminal" : page.panel === "review" ? "compare" : page.panel === "side-chat" ? "chat" : page.panel === "files-changes" ? "project" : page.panel === "scratchpad" ? "document" : page.panel === "preview" ? "image" : "code";
      const pinnedPanel = !page.filePath && ["activity", "editor", "side-chat", "files-changes", "terminal", "review"].includes(page.panel);
      return <div className={`workspace-tab${page.id === activePageId ? " is-active" : ""}${pinnedPanel ? " coding-pane-tab-pinned" : ""}`} key={page.id} draggable
        onDragStart={(event) => { event.dataTransfer.setData("text/skai-coding-pane", page.id); event.dataTransfer.effectAllowed = "move"; }}
        onDragOver={(event) => event.preventDefault()}
        onDrop={(event) => { event.preventDefault(); const sourceId = event.dataTransfer.getData("text/skai-coding-pane"); if (sourceId) onReorder(sourceId, page.id); }}
        onAuxClick={(event) => { if (event.button === 1) closePage(page.id); }}>
        <button className="workspace-tab-select" type="button" aria-current={page.id === activePageId ? "page" : undefined} title={title} onKeyDown={(event) => { if (event.key !== "Enter" && event.key !== " ") return; event.preventDefault(); onSelect(page); }} onClick={() => onSelect(page)}>
          <NavIcon name={icon} />
          <span>{page.panel === "files-changes" && changeCount ? `Files & Changes · ${changeCount}` : title}</span>
        </button>
        <button className="workspace-tab-close" type="button" aria-label={`Close ${title}`} title="Close page" onKeyDown={(event) => { if (event.key !== "Enter" && event.key !== " ") return; event.preventDefault(); closePage(page.id); }} onClick={() => closePage(page.id)}><NavIcon name="close" /></button>
      </div>;
    })}</div>
    <OverflowMenu label="Workspace options" icon={<NavIcon name="more" />} portalMenu items={[...presets, { label: "Close split view", onSelect: onCloseSplit }]} /><OverflowMenu label="Add to split" icon={<NavIcon name="plus" />} portalMenu items={actions} />
  </div>;
}
