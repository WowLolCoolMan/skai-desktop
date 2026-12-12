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

export function CodingPaneTabs({ pages, activePageId, changeCount, contextLabel, isSplitOpen, activePreset, onSelect, onClose, onReorder, onOpenPanel, onApplyPreset, onRestoreSplit, onCloseSplit }: CodingPaneTabsProps) {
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
    const savedPaneNames = pages.map(codingPanePageTitle).join(" · ");
    return <div className="coding-split-launcher">{canRestoreCodingSplit(pages, isSplitOpen) && <button className="coding-split-restore" type="button" title={`Restore saved panes: ${savedPaneNames}`} onClick={onRestoreSplit}><NavIcon name="sidebar" />Restore split<span className="coding-split-restore-detail">{savedPaneNames}</span></button>}<OverflowMenu label="Add to split" icon={<NavIcon name="plus" />} portalMenu items={actions} /></div>;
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
        onAuxClick={(event) => { if (event.button === 1) onClose(page.id); }}>
        <button className="workspace-tab-select" type="button" aria-current={page.id === activePageId ? "page" : undefined} title={title} onClick={() => onSelect(page)}>
          <NavIcon name={icon} />
          <span>{page.panel === "files-changes" && changeCount ? `Files & Changes · ${changeCount}` : title}</span>
        </button>
        <button className="workspace-tab-close" type="button" aria-label={`Close ${title}`} title="Close page" disabled={pages.length <= 1} onClick={() => onClose(page.id)}><NavIcon name="close" /></button>
      </div>;
    })}</div>
    <span className="coding-pane-preset-status" role="status">{activePreset ? `${presets.find((preset) => preset.id === activePreset)?.label ?? "Saved layout"} layout` : "Custom layout"}</span><OverflowMenu label="Workspace options" icon={<NavIcon name="more" />} portalMenu items={[...presets, { label: "Close split view", onSelect: onCloseSplit }]} /><OverflowMenu label="Add to split" icon={<NavIcon name="plus" />} portalMenu items={actions} />
  </div>;
}
