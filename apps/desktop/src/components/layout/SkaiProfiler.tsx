import { useEffect, useId, useRef, useState } from "react";
import { NavIcon } from "../ui/NavIcon";
import { companionIdentityEvent, isolateCompanionDisplayName } from "../../features/companion/companionIdentity";
import { useCompanionDisplayName } from "../../features/companion/useCompanionDisplayName";
import "./SkaiProfiler.css";

export { companionIdentityEvent };
const profileKey = "skai.local-profile.v1";

function readObject(key: string): Record<string, unknown> {
  try {
    const value: unknown = JSON.parse(window.localStorage.getItem(key) ?? "null");
    return value && typeof value === "object" ? value as Record<string, unknown> : {};
  } catch { return {}; }
}

const label = (value: unknown, max = 60) => typeof value === "string" ? value.trim().slice(0, max) : "";

function readIdentity() {
  const profile = readObject(profileKey);
  const real = [label(profile.first), label(profile.last)].filter(Boolean).join(" ");
  const alias = label(profile.username);
  return {
    name: (profile.address === "real" ? real : alias) || alias || real || "Your profile",
    avatar: typeof profile.avatar === "string" && profile.avatar.length < 200_000 && /^data:image\/webp;base64,[a-z\d+/=]+$/i.test(profile.avatar) ? profile.avatar : "",
    presence: ["DND", "Do not disturb", "Invisible"].includes(String(profile.status)) ? "Do not disturb"
      : ["IDLE", "Idle"].includes(String(profile.status)) ? "Idle" : "Available",
  };
}

export type ProfilerCall =
  | { state: "unavailable"; reason: string }
  | { state: "ready"; start(): void }
  | { state: "active"; hangUp(): void };
const notWired: ProfilerCall = { state: "unavailable", reason: "Live local Companion calls are not available in this build." };

export function SkaiProfiler({ onSettings, onVoiceSetup, compact = false, call = notWired }: {
  onSettings(): void; onVoiceSetup(): void; compact?: boolean; call?: ProfilerCall;
}) {
  const [identity, setIdentity] = useState(readIdentity);
  const companionName = useCompanionDisplayName();
  const [showReason, setShowReason] = useState(false);
  const reasonId = useId();
  const callButton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const sync = () => setIdentity(readIdentity());
    window.addEventListener("storage", sync);
    window.addEventListener(companionIdentityEvent, sync);
    return () => {
      window.removeEventListener("storage", sync);
      window.removeEventListener(companionIdentityEvent, sync);
    };
  }, []);
  const unavailable = call.state === "unavailable";
  const callLabel = (call.state === "active" ? "Hang up with " : unavailable ? "Why calling is unavailable: " : "Call ") + isolateCompanionDisplayName(companionName);
  const expandedReason = unavailable && showReason;
  return <section className={`skai-profiler${compact ? " skai-profiler--compact" : ""}`} aria-label="Skai Profiler"
    onKeyDown={(event) => {
      if (event.key !== "Escape" || !expandedReason) return;
      event.stopPropagation();
      setShowReason(false);
      callButton.current?.focus();
    }}>
    <button type="button" onClick={onSettings} aria-label="Settings" title="Settings"><NavIcon name="settings" /></button>
    <span className="skai-profiler-identity" data-presence={identity.presence} title={`${identity.name} · ${identity.presence}`}>
      <span className="skai-profiler-avatar" aria-hidden="true">{identity.avatar ? <img src={identity.avatar} alt="" /> : Array.from(identity.name)[0]?.toUpperCase()}</span>
      <span className="skai-profiler-copy"><strong>{identity.name}</strong><small>{identity.presence}</small></span>
    </span>
    <button ref={callButton} data-call-state={call.state} type="button" aria-label={callLabel} title={unavailable ? call.reason : callLabel}
      aria-expanded={unavailable ? expandedReason : undefined}
      aria-controls={unavailable ? reasonId : undefined}
      onClick={() => { if (call.state === "unavailable") setShowReason((value) => !value); else if (call.state === "active") call.hangUp(); else call.start(); }}>
      <NavIcon name={call.state === "active" ? "stop" : "headset"} />
    </button>
    {unavailable && <span id={reasonId} hidden={!expandedReason} className="skai-profiler-call-reason" role="status">{call.reason} <button type="button" onClick={() => { setShowReason(false); onVoiceSetup(); }}>Voice Setup</button></span>}
  </section>;
}
