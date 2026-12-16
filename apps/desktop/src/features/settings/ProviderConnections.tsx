import { useEffect, useId, useRef, useState } from "react";
import type { Model, Route } from "../../app/types";
import { NavIcon } from "../../components/ui/NavIcon";
import { Button, StatusBadge } from "../../components/ui/Primitives";
import { isLocalEndpoint } from "../../services/localOnly";
import "./ProviderConnections.css";
import { RoutingReadiness } from "./RoutingReadiness";

type ProviderChoice = { id: string; label: string; detail: string };
type ConnectionProps = {
  choices: ProviderChoice[];
  selected: string;
  active: string;
  endpoint: string;
  model: string;
  models: Model[];
  onSetProvider: (provider: string) => void;
  onSetEndpoint: (endpoint: string) => void;
  onCheck: () => void | boolean | Promise<boolean>;
  onNavigate: (route: Route) => void;
  onOpenVoiceSettings: () => void;
};

const hostedOptions = [
  { key: "chatgpt", name: "ChatGPT plan", type: "Account sign-in", text: "The official Sign in with ChatGPT flow requires separate permission to use an eligible plan. It does not share your ChatGPT conversations. Skai has not enabled this connector.", docs: "https://developers.openai.com/siwc/token-sharing-open-source", link: "Open ChatGPT setup docs" },
  { key: "openai", name: "OpenAI API", type: "API key", text: "API access is billed separately from a ChatGPT plan. This build has no OpenAI API credential setup or connection.", docs: "https://platform.openai.com/docs/api-reference/authentication", link: "Open OpenAI API setup docs" },
  { key: "anthropic", name: "Anthropic API", type: "API key", text: "A supported integration uses a Claude Console API key or a supported cloud provider, not a Claude.ai login or session token. This build has no Anthropic API connection.", docs: "https://code.claude.com/docs/en/legal-and-compliance#authentication-and-credential-use", link: "Open Anthropic setup docs" },
] as const;

function validLoopbackSetting(endpoint: string) {
  if (!isLocalEndpoint(endpoint)) return false;
  const parsed = new URL(endpoint.trim());
  return !parsed.username && !parsed.password && !parsed.search && !parsed.hash;
}

export function ProviderConnections({ choices, selected, active, endpoint, model, models, onSetProvider, onSetEndpoint, onCheck, onNavigate, onOpenVoiceSettings }: ConnectionProps) {
  const id = useId();
  const choice = choices.find((item) => item.id === selected);
  const [address, setAddress] = useState(() => validLoopbackSetting(endpoint) ? endpoint : "");
  const valid = validLoopbackSetting(address);
  const pendingAddress = address !== endpoint;
  const routeKey = JSON.stringify([selected, active, endpoint]);
  const token = useRef<object | null>(null);
  const [check, setCheck] = useState<{ route: string; result: "checking" | "ready" | "failed" | "unknown" } | null>(null);
  const [docsError, setDocsError] = useState("");
  useEffect(() => {
    setCheck(null);
    setAddress(validLoopbackSetting(endpoint) ? endpoint : "");
    return () => { token.current = null; };
  }, [routeKey, endpoint]);
  const phase = check?.route === routeKey ? check.result : "idle";
  const testConnection = async () => {
    if (!valid || pendingAddress || selected !== active || token.current) return;
    const run = {};
    token.current = run;
    setCheck({ route: routeKey, result: "checking" });
    try {
      const ok = await onCheck();
      if (token.current === run) setCheck({ route: routeKey, result: ok === true ? "ready" : ok === false ? "failed" : "unknown" });
    } catch {
      if (token.current === run) setCheck({ route: routeKey, result: "failed" });
    } finally {
      if (token.current === run) token.current = null;
    }
  };

  const providerMatches = models.filter((item) => item.provider === active && item.endpoint === endpoint);
  const matches = new Set(providerMatches.map((item) => item.model)).size;
  const selectedModelFound = providerMatches.some((item) => item.model === model);
  const readyLine = matches > 0
    ? `Found ${matches.toLocaleString()} ${matches === 1 ? "model" : "models"} at this endpoint.`
    : active === "Ollama" ? "No models found here. Browse Marketplace or load a model and check again."
    : "No models found here. Load a model in your server and check again.";
  // The last check covers the applied route, never an address being edited.
  const status = !valid ? "Invalid address"
    : pendingAddress ? "Not applied"
    : selected !== active ? "Unavailable"
    : phase === "checking" ? "Checking"
    : phase === "ready" ? "Responding"
    : phase === "failed" ? "Check failed"
    : phase === "unknown" ? "Unverified"
    : "Not checked";
  const statusTone = !valid || selected !== active ? "warning"
    : pendingAddress ? "neutral"
    : phase === "ready" ? "success"
    : phase === "failed" ? "warning"
    : "neutral";
  const docs = async (url: string) => {
    setDocsError("");
    try {
      const result = await window.skaiAgent?.updates?.open(url);
      if (result !== true) setDocsError("Could not open the setup guide.");
    } catch {
      setDocsError("Could not open the setup guide.");
    }
  };
  return <div className="provider-connections" aria-label="Model connections">
    <section className="provider-connection-card provider-local" aria-labelledby={id + "-local"}>
      <div className="provider-card-title">
        <span className="provider-icon"><NavIcon name="terminal" /></span>
        <div><h2 id={id + "-local"}>Local connection</h2><p>Choose your server and check which models it offers.</p></div>
        <StatusBadge tone={statusTone}>{status}</StatusBadge>
      </div>
      <div className="provider-local-fields">
        <label>Provider<select value={selected} disabled={phase === "checking"} onChange={(event) => onSetProvider(event.target.value)}>{choices.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}</select></label>
        <label>Model endpoint<input type="text" value={address} disabled={phase === "checking"} spellCheck={false} autoComplete="off" aria-invalid={!valid} aria-describedby={id + "-endpoint"} placeholder="http://localhost:11434/v1" onChange={(event) => setAddress(event.target.value)} /></label>
      </div>
      <p className="provider-note" id={id + "-endpoint"}>{valid ? pendingAddress ? "Apply this address before checking it." : choice?.detail : "Use localhost, 127.0.0.1 or ::1. Do not put credentials, query strings or fragments in the endpoint."}</p>
      <div className="provider-local-check">
        <div className="provider-status" role="status">
          {!valid ? "Enter a valid local address to continue."
            : pendingAddress ? "Your active connection has not changed."
            : selected !== active ? "Choose an available local runtime before checking."
            : phase === "checking" ? "Looking for models on this computer."
            : phase === "ready" ? <>{readyLine} {matches > 0 && (selectedModelFound ? "Your selected model is available." : "Choose an available model in Chat.")}</>
            : phase === "failed" ? "Start the runtime or correct its endpoint, then try again."
            : phase === "unknown" ? "The connection could not be verified."
            : "Check the connection before choosing a model."}
        </div>
        {phase === "ready" && valid && !pendingAddress && selected === active && active === "Ollama" && matches === 0 && (
          <Button type="button" variant="secondary" onClick={() => onNavigate("marketplace")}>Open Marketplace<NavIcon name="arrow-right" /></Button>
        )}
        {pendingAddress && <Button type="button" variant="primary" disabled={!valid || phase === "checking"} onClick={() => onSetEndpoint(address.trim())}>Apply address</Button>}
        <Button type="button" variant={phase === "ready" || pendingAddress ? "secondary" : "primary"} disabled={phase === "checking" || !valid || pendingAddress || selected !== active} onClick={() => void testConnection()}>{phase === "checking" ? "Checking…" : phase === "failed" ? "Try again" : "Check connection"}</Button>
      </div>
    </section>
    <RoutingReadiness onNavigate={onNavigate} onOpenVoiceSettings={onOpenVoiceSettings} />
    <section className="provider-hosted" aria-labelledby={id + "-hosted"}>
      <div className="provider-card-title"><div><h2 id={id + "-hosted"} tabIndex={-1}>Hosted model connections</h2><p>Setup guides only. This build does not connect accounts, import credentials or send prompts to these providers.</p></div></div>
      {hostedOptions.map((option) => <details key={option.key} className="provider-connection-card provider-hosted-row">
        <summary>
          <span className="provider-hosted-name"><strong>{option.name}</strong><small>{option.type}</small></span>
          <StatusBadge>Not available</StatusBadge><NavIcon name="chevron-right" />
        </summary>
        <div className="provider-hosted-details">
          <p>{option.text}</p><Button type="button" variant="ghost" onClick={() => void docs(option.docs)}>{option.link}<NavIcon name="arrow-up-right" /></Button>
        </div>
      </details>)}
      {docsError && <p className="form-error" role="alert">{docsError}</p>}
    </section>
    <section className="provider-connection-card provider-usage" aria-labelledby={id + "-usage"}>
      <div className="provider-card-title"><span className="provider-icon"><NavIcon name="activity" /></span><div><h2 id={id + "-usage"}>Usage and limits</h2><p>Local capacity and saved activity are available now. No hosted plan limits, API quotas or costs are connected.</p></div></div>
      <Button type="button" variant="secondary" onClick={() => onNavigate("usage")}>Open local usage<NavIcon name="arrow-right" /></Button>
    </section>
  </div>;
}
