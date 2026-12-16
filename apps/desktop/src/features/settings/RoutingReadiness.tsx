import { useId, useRef } from "react";
import type { Route } from "../../app/types";
import { Button, StatusBadge } from "../../components/ui/Primitives";
import { NavIcon } from "../../components/ui/NavIcon";
import "./RoutingReadiness.css";

type WorkloadRoute = {
  name: string;
  status: string;
  tone: "neutral" | "success" | "warning";
  detail: string;
  action?: { route: Route; title: string };
  voiceSettings?: true;
};
const workloads: readonly WorkloadRoute[] = [
  { name: "Chat and coding", status: "Local endpoint", tone: "success", detail: "Configure an Ollama, LM Studio or another loopback server. A custom server can have its own data policies.", action: { route: "models", title: "Open My models" } },
  { name: "Voice", status: "Separate setup", tone: "neutral", detail: "Microphone, speech recognition and speech output are separate. Hosted speech, if explicitly configured, is not covered by the local model rule.", voiceSettings: true },
  { name: "Image, video and 3D", status: "Local workflow required", tone: "neutral", detail: "Connect the relevant local runtime and check that the workflow and model are installed.", action: { route: "images", title: "Open Create" } },
  { name: "Skai Support", status: "Local only", tone: "success", detail: "An optional local reflection workspace. Its messages are not automatically included in other requests." },
];

export function RoutingReadiness({ onNavigate, onOpenVoiceSettings }: { onNavigate: (route: Route) => void; onOpenVoiceSettings: () => void }) {
  const id = useId();
  const details = useRef<HTMLDetailsElement>(null);
  const showAdapters = () => {
    const heading = details.current?.closest(".provider-connections")?.querySelector<HTMLElement>(".provider-hosted h2");
    heading?.scrollIntoView({ block: "start", behavior: "instant" });
    heading?.focus({ preventScroll: true });
  };
  return <section className="provider-route" aria-labelledby={id}>
    <div className="provider-card-title"><div>
      <h2 id={id}>Inference routing</h2>
      <p>Where requests run, not where chats are stored or who can access a project.</p>
    </div></div>
    <dl className="provider-route-list">
      <div><dt>Local only <StatusBadge tone="success">Chat and coding</StatusBadge></dt><dd>Model requests stay on configured loopback endpoints. Voice and other services have separate setup.</dd></div>
      <div><dt>Cloud only <StatusBadge>Not available</StatusBadge></dt><dd>Needs a verified hosted connection and a model authorized for the task.</dd></div>
      <div><dt>Hybrid <StatusBadge>Not available</StatusBadge></dt><dd>Would use an explicit local or hosted model for each kind of work. No automatic switch.</dd></div>
    </dl>
    <details className="routing-readiness" ref={details}>
      <summary>Check routing by feature<NavIcon name="chevron-right" /></summary>
      <div className="routing-readiness-body">
        <dl>{workloads.map((row) => <div key={row.name} className="routing-workload">
          <dt><strong>{row.name}</strong><StatusBadge tone={row.tone}>{row.status}</StatusBadge></dt>
          <dd><p>{row.detail}</p>{row.voiceSettings && <Button type="button" variant="ghost" onClick={onOpenVoiceSettings}>Open Voice &amp; Audio settings<NavIcon name="arrow-right" /></Button>}{row.action && <Button type="button" variant="ghost" onClick={() => onNavigate(row.action!.route)}>{row.action.title}<NavIcon name="arrow-right" /></Button>}</dd>
        </div>)}</dl>
        <div className="routing-readiness-footer">
          <p>Hosted routing also needs your approval before sending text. Account sign-in does not give Skai access to your history, files or microphone. No hosted model adapter is connected in this build.</p>
          <Button type="button" variant="secondary" onClick={showAdapters}>See hosted setup options</Button>
        </div>
      </div>
    </details>
  </section>;
}
