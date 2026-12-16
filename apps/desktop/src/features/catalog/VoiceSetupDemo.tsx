import { useId, useLayoutEffect, useRef, useState } from "react";
import { Button, Card } from "../../components/ui/Primitives";
import { guideStep, steps } from "./voiceSetupDemoState";

type OpenGuide = { index: number; source: "manual" } | { index: number; source: "sample"; requestKey: string };

export function VoiceSetupDemo({ inSampleCall, requestKey, isGuideContextCurrent, onDismiss }: { inSampleCall: boolean; requestKey: string; isGuideContextCurrent: () => boolean; onDismiss: () => void }) {
  const [guide, setGuide] = useState<OpenGuide | null>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const restore = useRef(false);
  const returnFocus = useRef<HTMLElement | null>(null);
  const headingId = useId();
  const panelId = useId();
  // Expiry never restores focus into a hidden tab, ended call, or modal underlay.
  const expired = guide?.source === "sample" && (!inSampleCall || requestKey !== guide.requestKey);
  const pendingConsent = !!requestKey && inSampleCall && !guide;
  const currentGuide = expired ? null : guide;
  const index = currentGuide?.index ?? -1;
  const step = steps[index];

  useLayoutEffect(() => {
    if (!expired) return;
    returnFocus.current = null;
    restore.current = false;
    setGuide(null);
  }, [expired]);

  useLayoutEffect(() => {
    if (index >= 0) heading.current?.focus();
    else if (restore.current) {
      restore.current = false;
      const previous = returnFocus.current;
      returnFocus.current = null;
      // The fixture button may now be hidden under collapsed preview controls.
      (previous?.isConnected && previous.getClientRects().length ? previous : opener.current)?.focus();
    }
  }, [index]);

  const allowSampleGuide = () => {
    if (!pendingConsent || !isGuideContextCurrent()) return;
    // The requesting voice event could only open this prompt; a separate
    // on-screen choice approves this synthetic document for this request only.
    returnFocus.current = opener.current;
    setGuide({ index: guideStep(-1, "open"), source: "sample", requestKey });
  };

  const close = () => {
    onDismiss();
    restore.current = true;
    setGuide(null);
  };
  const dismissConsent = () => {
    onDismiss();
    if (isGuideContextCurrent()) opener.current?.focus();
  };
  const move = (action: "back" | "next") => {
    if (guide?.source === "sample" && (!inSampleCall || guide.requestKey !== requestKey || !isGuideContextCurrent())) return;
    setGuide((current) => current ? { ...current, index: guideStep(current.index, action) } : null);
  };

  return <Card className="voice-mode-entry-card">
    <p className="voice-mode-entry-label">GUIDED ASSISTANCE</p>
    <h3>SkaiFall</h3>
    <p className="voice-mode-entry-state" role="status">Guide {step ? "active" : "inactive"}</p>
    {inSampleCall && <p>The sample call stays open. This preview does not listen for voice commands.</p>}
    <p>Preview Voice Setup step by step. SkaiFall won't use your microphone, read your screen, or change settings.</p>
    <button className="ui-button ui-button-secondary" ref={opener} type="button" aria-expanded={!!step} aria-controls={panelId}
      onClick={() => {
        if (step) return close();
        onDismiss();
        setGuide({ index: guideStep(-1, "open"), source: "manual" });
      }}>
      {step ? "Close guide" : "Try SkaiFall guide"}
    </button>
    {pendingConsent && <section className="voice-mode-entry-guide" aria-label="SkaiFall sample consent" onKeyDown={(event) => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      event.preventDefault();
      event.stopPropagation();
      dismissConsent();
    }}>
      <p role="status">The sample call asked to use SkaiFall. Allow the sample Voice Setup guide for this call?</p>
      <p>This does not share a screen, a microphone, or documents.</p>
      <div className="voice-mode-entry-actions">
        <Button type="button" onClick={dismissConsent}>Not now</Button>
        <Button type="button" variant="primary" onClick={allowSampleGuide}>Allow sample guide</Button>
      </div>
    </section>}
    <section className="voice-mode-entry-guide" hidden={!step} id={panelId} aria-labelledby={headingId} onKeyDown={(event) => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      event.preventDefault();
      event.stopPropagation();
      close();
    }}>
      {step && <>
        <h3 id={headingId} tabIndex={-1} ref={heading}>Step {index + 1} of {steps.length}: {step.title}</h3>
        {currentGuide?.source === "sample" && <p className="voice-mode-entry-destination">Opened from the sample call. Hanging up closes this guide.</p>}
        <p>{step.action}</p>
        <p><strong>Expected result:</strong> {step.result}</p>
        <div className="voice-mode-entry-actions"><Button type="button" disabled={index === 0} onClick={() => move("back")}>Previous step</Button>
        {index < steps.length - 1
          ? <Button type="button" variant="primary" onClick={() => move("next")}>Next step</Button>
          : <Button type="button" variant="primary" onClick={close}>Finish guide</Button>}</div>
      </>}
    </section>
  </Card>;
}
