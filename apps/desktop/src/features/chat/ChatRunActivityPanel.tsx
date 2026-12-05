import { useEffect, useState } from "react";
import type { ChatRunActivity } from "./chatRunActivity";

export function ChatRunActivityPanel({ activity }: { activity: ChatRunActivity }) {
  const active = activity.status === "waiting" || activity.status === "streaming";
  const [expanded, setExpanded] = useState(active);
  useEffect(() => setExpanded(active), [activity.operationId, active]);
  const label = activity.status === "waiting" ? "Waiting for the model" : activity.status === "streaming" ? "Generating reply" : activity.status === "completed" ? "Response complete" : activity.status === "stopped" ? "Response stopped" : "Response failed";
  return <details className={`chat-run-activity is-${activity.status}`} open={active || expanded} onToggle={(event) => setExpanded(event.currentTarget.open)}>
    <summary aria-live={active ? "polite" : undefined}>
      <span className="chat-run-activity-indicator" aria-hidden="true" />
      <strong>{label}</strong>
      <span>{activity.provider} · {activity.model}</span>
      <span className="chat-run-activity-chevron" aria-hidden="true">⌄</span>
    </summary>
    <div className="chat-run-activity-body">
      {activity.events.length > 0
        ? <ol aria-label="Response activity">{activity.events.map((event) => <li key={event.id} className={`is-${event.kind}`}>
          {event.kind === "summary" && <strong>Public summary</strong>}
          {event.kind === "tool" && <strong>Tool activity</strong>}
          <span>{event.text}</span>
        </li>)}</ol>
        : <p>{active ? "Waiting for the model to return an event or reply." : label}</p>}
      {activity.error && <p className="chat-run-activity-error" role="alert">{activity.error}</p>}
    </div>
  </details>;
}
