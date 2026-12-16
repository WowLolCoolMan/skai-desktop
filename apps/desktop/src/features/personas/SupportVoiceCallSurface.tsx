import { useEffect, useRef, useState } from "react";
import type { AgentResponse } from "../../../shared/contracts";
import { StatusBadge } from "../../components/ui/Primitives";
import type { SupportVoiceCallState } from "./supportVoiceCallController";
import { createSupportVoiceCallSession, type SupportVoiceCallSession } from "./supportVoiceCallSession";
import { createSupportVoiceNativeAdapter, probeSupportVoiceReadiness } from "./supportVoiceCallNativeAdapter";

type SupportVoiceRequest = (method: string, params?: Record<string, unknown>) => Promise<AgentResponse>;
type ReadinessState = { status: "checking" | "ready" | "unavailable"; modelId?: string; message: string };

const terminalStates = new Set(["cancelled", "failed", "ended"]);

export function SupportVoiceCallSurface({ request }: { request: SupportVoiceRequest }) {
  const [readiness, setReadiness] = useState<ReadinessState>({ status: "checking", message: "Checking local microphone, Moonshine Streaming, speech model, and speaker…" });
  const [callState, setCallState] = useState<SupportVoiceCallState>("idle");
  const [callSoundsEnabled, setCallSoundsEnabled] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const sessionRef = useRef<SupportVoiceCallSession | null>(null);
  const callButtonRef = useRef<HTMLButtonElement>(null);
  const actionButtonRef = useRef<HTMLButtonElement>(null);
  const muteButtonRef = useRef<HTMLButtonElement>(null);
  const transferCallFocus = useRef(false);

  const checkReadiness = () => {
    setReadiness({ status: "checking", message: "Checking local microphone, Moonshine Streaming, speech model, and speaker…" });
    void probeSupportVoiceReadiness(request).then(result => setReadiness({ status: "ready", modelId: result.modelId, message: result.message })).catch(reason => {
      setReadiness({ status: "unavailable", message: reason instanceof Error ? reason.message : "Local Support voice is unavailable." });
    });
  };

  useEffect(() => {
    checkReadiness();
    return () => { sessionRef.current?.dispose(); sessionRef.current = null; };
  }, [request]);


  useEffect(() => {
    if (!transferCallFocus.current) return;
    transferCallFocus.current = false;
    const target = terminalStates.has(callState) || callState === "idle" ? callButtonRef.current : actionButtonRef.current;
    target?.focus();
  }, [callState]);

  const start = () => {
    if (readiness.status !== "ready" || !readiness.modelId || sessionRef.current) return;
    setError(null);
    const session = createSupportVoiceCallSession({
      adapter: createSupportVoiceNativeAdapter({ request, modelId: readiness.modelId }),
      callSoundsEnabled,
      onEvent: event => {
        if (event.type === "state") {
          // The live region handles background updates. Move focus only when
          // the current call control is being replaced.
          const focused = document.activeElement;
          transferCallFocus.current = focused !== null
            && (focused === callButtonRef.current || focused === actionButtonRef.current
              || (terminalStates.has(event.state) && focused === muteButtonRef.current));
          setCallState(event.state);
          if (terminalStates.has(event.state)) {
            const completed = sessionRef.current;
            sessionRef.current = null;
            completed?.dispose();
          }
        }
        if (event.type === "error") setError(event.message);
        if (event.type === "timeout") setError("Local voice setup timed out. Try again, or check Voice settings if it keeps happening.");
      },
    });
    sessionRef.current = session;
    session.start();
  };

  const cancel = () => sessionRef.current?.cancel();
  const end = () => sessionRef.current?.end();
  const toggleSounds = () => {
    const next = !callSoundsEnabled;
    setCallSoundsEnabled(next);
    sessionRef.current?.setCallSoundsEnabled(next);
  };

  const active = callState === "connecting" || callState === "picked-up" || callState === "greeting" || callState === "starting-capture" || callState === "listening";
  const statusText = callState === "connecting"
    ? "Connecting… Preparing local microphone, Moonshine Streaming, model, and speaker."
    : callState === "picked-up"
      ? "Connected · Skai Support is joining."
      : callState === "greeting"
        ? "Skai Support is speaking."
        : callState === "starting-capture"
          ? "Starting the local microphone and speech recognition."
          : callState === "listening"
          ? "Listening · microphone is active after the greeting."
          : callState === "failed"
            ? error ?? "Couldn’t connect to the local voice adapter."
            : callState === "cancelled"
              ? "Call cancelled."
              : callState === "ended"
                ? "Call ended."
    : readiness.message;

  return <section className="persona-support-voice-call" data-support-voice-prototype data-call-state={callState} aria-label="Local Support voice call">
    <div className="persona-support-voice-heading"><div><p className="section-kicker">LOCAL VOICE PROTOTYPE</p><h3>Call Skai Support</h3><p>Uses only verified on-device speech and microphone paths. No browser or cloud fallback.</p></div><StatusBadge tone={readiness.status === "ready" ? "success" : readiness.status === "checking" ? "neutral" : "warning"}>{readiness.status === "ready" ? "Local voice ready" : readiness.status === "checking" ? "Checking" : "Unavailable"}</StatusBadge></div>
    <p className="persona-support-voice-status" role="status" aria-live="polite">{statusText}</p>
    {readiness.status === "unavailable" && <div className="persona-support-voice-unavailable"><strong>Voice call unavailable</strong><span>{readiness.message}</span><button type="button" className="ui-button ui-button-secondary" onClick={checkReadiness}>Check again</button></div>}
    <div className="persona-support-voice-actions">
      {!active && callState !== "failed" && callState !== "cancelled" && callState !== "ended" && <button ref={callButtonRef} type="button" className="ui-button ui-button-primary" disabled={readiness.status !== "ready"} onClick={start}>Call support persona</button>}
      {active && <button ref={actionButtonRef} type="button" className="ui-button ui-button-secondary" onClick={callState === "connecting" ? cancel : end}>{callState === "connecting" ? "Cancel" : "End call"}</button>}
      {(callState === "failed" || callState === "cancelled" || callState === "ended") && <button ref={callButtonRef} type="button" className="ui-button ui-button-primary" disabled={readiness.status !== "ready"} onClick={start}>Try again</button>}
      {active && <button ref={muteButtonRef} type="button" className="ui-button ui-button-ghost" aria-pressed={!callSoundsEnabled} onClick={toggleSounds}>{callSoundsEnabled ? "Mute call sounds" : "Unmute call sounds"}</button>}
    </div>
    <small className="persona-support-voice-footnote">Selected local speech model: {readiness.modelId ?? "none verified"}. Microphone capture begins only after the Support greeting finishes.</small>
  </section>;
}
