import { NavIcon } from "../../components/ui/NavIcon";
import { Button, PageHeader, StatusBadge } from "../../components/ui/Primitives";
import { navigate } from "../../app/navigation";

const plannedTools = [
  { icon: "image" as const, title: "Edit a timeline", detail: "Arrange clips, audio, and titles in one view." },
  { icon: "arrow-up-right" as const, title: "Export your work", detail: "Choose an export format for a timeline edit." },
];

export function VideoPage() {
  return <div className="feature-page video-page">
    <PageHeader eyebrow="CREATIVE TOOLS" title="Video" description="Use Create → Video for local ComfyUI workflows. Timeline editing and export are planned." actions={<><StatusBadge tone="warning">Timeline planned</StatusBadge><Button type="button" variant="primary" onClick={() => navigate("images")}>Open Create</Button></>} />
    <section className="video-preview" aria-label="Planned video workspace preview">
      <div className="video-preview-toolbar"><span><NavIcon name="video" /> Untitled video</span><span className="video-preview-status">Preview · not available yet</span></div>
      <div className="video-preview-stage"><div className="video-preview-frame"><NavIcon name="video" /><span>Video workspace preview</span></div><aside><p className="section-kicker">WORKSPACE PREVIEW</p><h2>One place for clips and edits</h2><p>This timeline is a preview and does not generate, edit, or export video. Open Create and select Video to use a saved or imported local ComfyUI workflow.</p></aside></div>
      <div className="video-preview-timeline" aria-hidden="true"><span>Timeline</span><div><i /><i /><i /></div></div>
    </section>
    <section className="video-planned-tools" aria-label="Planned video capabilities">{plannedTools.map((tool) => <article key={tool.title}><span className="video-planned-icon"><NavIcon name={tool.icon} /></span><div><h3>{tool.title}</h3><p>{tool.detail}</p></div><span className="video-planned-label">Planned</span></article>)}</section>
  </div>;
}
