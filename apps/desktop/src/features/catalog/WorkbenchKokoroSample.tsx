import { useLayoutEffect, useRef, useState } from "react";
import { Button } from "../../components/ui/Primitives";
import { selectedVoiceSettings } from "../../services/nativeTts";
import { request } from "./marketplaceRequest";
import { createLocalSampleController, type LocalSampleState } from "./localSampleController";
import { exactKokoroAudio, voiceInstallEvidence } from "./voiceSetup";

export function WorkbenchKokoroSample({ enabled, visible }: { enabled: boolean; visible: boolean }) {
  const container = useRef<HTMLDivElement>(null);
  const routeIsOpen = () => {
    const measured = selectedVoiceSettings();
    return !!container.current?.isConnected && !!container.current.closest("details[open]")
      && measured.source === "local" && !measured.lowResourceMode
      && localStorage.getItem("skai.voice.primaryModel") === "kokoro-82m-onnx";
  };
  const playControl = useRef<HTMLButtonElement>(null);
  const focusAfterStop = useRef(false);
  const [state, setState] = useState<LocalSampleState>({ status: "idle", detail: "" });
  const sample = useState(() => createLocalSampleController({
    load: async (signal) => {
      if (!routeIsOpen()) return null;
      const status = await request("voice.kokoro.install.status");
      if (signal.aborted || !routeIsOpen() || voiceInstallEvidence(status).state !== "installed") return null;
      const result = await request("voice.speak", { modelId: "kokoro-82m-onnx", text: "Skai local voice quality sample.", rate: 1 });
      return !signal.aborted && routeIsOpen() && result.ok ? exactKokoroAudio(result.result) : null;
    },
    audio: (data) => new Audio(data),
    report: setState,
    clock: () => performance.now(),
  }))[0];

  useLayoutEffect(() => {
    if (!enabled || !visible) {
      sample.stop(false);
      setState((current) => current.status === "checking" || current.status === "playing"
        ? { status: "stopped", detail: "The playback check closed or its selected route changed. Nothing will resume." }
        : current);
    }
    return () => sample.stop(false);
  }, [enabled, visible, sample]);

  const active = state.status === "checking" || state.status === "playing";
  useLayoutEffect(() => {
    if (active || !focusAfterStop.current) return;
    focusAfterStop.current = false;
    if (enabled && visible) playControl.current?.focus();
  }, [active, enabled, visible]);
  return <div className="voice-quality-test" ref={container}>
    <div><strong>Exact Kokoro playback check</strong><small>Test one local clip through the current audio output. No microphone or call.</small></div>
    <button ref={playControl} className="ui-button ui-button-secondary" type="button" disabled={!visible || !enabled || active}
      onClick={() => void sample.start()}>Run quality sample</button>
    {active && <Button type="button" onClick={() => { focusAfterStop.current = true; sample.stop(); }}>Stop quality sample</Button>}
    {!enabled ? <span>Select installed Kokoro in Voice Setup to test this route. No other engine will be used.</span>
      : <span role="status">{state.detail}</span>}
  </div>;
}
