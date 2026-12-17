import { createPortal } from "react-dom";
import { receive } from "./freefall-display/receiver.mjs";
import { useCallback, useLayoutEffect, useRef, useState } from "react";
import { Button, Card } from "../../components/ui/Primitives";
import { VoiceSetupDemo } from "./VoiceSetupDemo";
import { createCompanionGuideIntent, type PreviewCallIntent } from "./companion-guide-intent.mjs";
import { DEFAULT_COMPANION_NAME } from "../companion/companionIdentity";
import "./VoiceModePreview.css";

type Turn = "idle" | "replying" | "paused" | "ended";

export function VoiceModePreview({ railMount, restoreFocus, guideTabActive, companionName = DEFAULT_COMPANION_NAME }: { railMount?: HTMLElement | null; restoreFocus?: () => void; guideTabActive: boolean; companionName?: string }) {
  const [formatSample, setFormatSample] = useState("");
  const [turn, setTurn] = useState<Turn>("idle");
  const [guideRequest, setGuideRequest] = useState("");
  const intent = useRef(createCompanionGuideIntent());
  const call = useRef<PreviewCallIntent | null>(null);
  const panel = useRef<HTMLDivElement>(null);
  const startControl = useRef<HTMLButtonElement>(null);
  const replyControl = useRef<HTMLButtonElement>(null);
  const epoch = useRef(0);
  const utterance = useRef(0);
  const inCall = turn === "replying" || turn === "paused";
  const message = {
    idle: "Try the controls without placing a call.",
    replying: "Sample reply in progress. No audio is playing.",
    paused: "Reply stopped. The sample call is still open.",
    ended: "Sample call ended. Nothing was saved.",
  }[turn];

  // Opening the rail can push the Start control out of sight on a compact display.
  useLayoutEffect(() => {
    if (inCall) replyControl.current?.focus();
  }, [inCall]);

  // The only shareable scope is this mounted synthetic Voice Setup walkthrough.
  // Neither a sample utterance nor a visible call rail grants access elsewhere.
  const guideContextCurrent = () => guideTabActive && !!panel.current?.isConnected && !panel.current.closest("[inert], [hidden]");
  const revokeGuide = useCallback(() => {
    call.current?.guideDismissed();
    setGuideRequest("");
  }, []);

  useLayoutEffect(() => {
    if (!guideTabActive) {
      revokeGuide();
      return;
    }
    const content = panel.current?.closest("#main-content");
    if (!content) return;
    if (content.hasAttribute("inert")) revokeGuide();
    const context = new MutationObserver(() => {
      // Either edge revokes. Opening and closing an overlay in one turn
      // cannot restore a grant made before the overlay opened.
      revokeGuide();
    });
    context.observe(content, { attributes: true, attributeFilter: ["inert"] });
    return () => context.disconnect();
  }, [guideTabActive, revokeGuide]);

  function showFormatSample(input: unknown) {
    if (!inCall || !call.current) return;
    const event = receive(input);
    setFormatSample(event?.type === "live.transcript" && event.data.role === "agent" && typeof event.data.text === "string"
      ? event.data.text
      : "Sample ignored: malformed or unsupported display event.");
  }

  function startReply() {
    if (inCall) return;
    call.current ??= intent.current.begin(`preview-${++epoch.current}`);
    setTurn("replying");
  }
  function sampleGuideRequest() {
    if (!inCall || !guideContextCurrent()) return;
    const result = call.current?.consume({
      callEpoch: `preview-${epoch.current}`, origin: "user-local-capture",
      final: true, text: "use SkaiFall", utteranceId: ++utterance.current,
    });
    if (result?.observation) setGuideRequest(result.observation.key);
  }
  function hangUp() {
    if (!inCall) return;
    call.current?.end();
    call.current = null;
    setTurn("ended");
    setFormatSample("");
    setGuideRequest("");
    const start = startControl.current;
    if (start?.closest("details[open]") && start.getClientRects().length) start.focus();
    else restoreFocus?.();
  }

  const rail = inCall ? <div className="voice-mode-call-rail" role="group" aria-label="Sample call controls">
      <div role="status" aria-atomic="true">
        <span>Sample call · No audio</span><span className="voice-preview-companion-label">With <bdi>{companionName}</bdi></span>
        <strong>{turn === "paused" ? "Reply stopped" : "Reply in progress"}</strong>
      </div>
      <button type="button" ref={replyControl} className="ui-button ui-button-secondary" onClick={() => setTurn((current) => current === "replying" ? "paused" : current === "paused" ? "replying" : current)}>{turn === "paused" ? "Resume reply" : "Stop reply"}</button>
      <Button type="button" variant="danger" onClick={hangUp}>Hang up sample</Button>
    </div> : null;
  return <div ref={panel} className="voice-mode-entry">
    {rail && (railMount ? createPortal(rail, railMount) : rail)}
    <Card className="voice-mode-entry-card">
      <p className="voice-mode-entry-label">CONVERSATION</p>
      <h3>Voice Mode</h3>
      <p className="voice-mode-entry-state">Live calling unavailable</p>
      <p>This version can't stream live audio. Choose <strong>Open Voice Setup</strong> to check your local models and microphone permissions.</p>
      <details>
        <summary>Preview call controls</summary>
        <div className="voice-mode-entry-preview">
          <p className="voice-mode-entry-label">SAMPLE CALL · NO AUDIO</p>
          <p role="status" aria-live={inCall ? "off" : "polite"}>{message}</p>
          <div className="voice-mode-entry-actions">
            <button className="ui-button ui-button-secondary" ref={startControl} type="button" aria-disabled={inCall} onClick={startReply}>Start sample reply</button>
          </div>
          <Button type="button" aria-disabled={!inCall} onClick={sampleGuideRequest}>Simulate “use SkaiFall”</Button>
          {inCall && <div className="voice-mode-format-samples">
            <p>Freefall display examples · sample data only.</p>
            <Button type="button" onClick={() => showFormatSample({type:"live.transcript",data:{role:"agent",text:"Model settings are in Companion.",final:true}})}>Show format sample</Button>
            <Button type="button" onClick={() => showFormatSample({type:"live.transcript",data:{role:"agent",text:42}})}>Test invalid sample</Button>
            <Button type="button" onClick={() => showFormatSample({type:"computer.commands",data:{commands:[]}})}>Test unsupported sample</Button>
            <p role="status" aria-label="Freefall format sample result">{formatSample}</p>
          </div>}
          <p className="voice-mode-entry-destination"><strong>Transcript:</strong> Sample only, in this panel. No messages go to Chat.</p>
        </div>
      </details>
    </Card>
    <VoiceSetupDemo inSampleCall={inCall} requestKey={guideTabActive ? guideRequest : ""} isGuideContextCurrent={guideContextCurrent} onDismiss={revokeGuide} />
  </div>;
}
