import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { Model, Route } from "../../app/types";
import { Button, Card } from "../../components/ui/Primitives";
import { isLocalEndpoint } from "../../services/localOnly";
import { installedVoiceModels, refreshInstalledVoiceModels, saveVoiceSetting, selectedVoiceSettings } from "../../services/nativeTts";
import { request } from "./marketplaceRequest";
import { exactKokoroAudio, uncheckedInstall, voiceInstallEvidence, voiceSetupLinkKey, type VoiceSetupLink } from "./voiceSetup";
import { checkMic, refreshMic, type MicOperation, type MicState } from "./voiceMicCheck";

const preferenceKey = "skai.companion.preferences.v1";
const localProviders = new Set(["ollama", "lm studio", "local api", "local", "llama.cpp"]);
const keyOf = (model: Model) => [model.provider ?? model.runtime ?? "", model.endpoint ?? "", model.model].join("\u001f");
function readCompanionPrefs(): Record<string, unknown> {
  try { const data = JSON.parse(localStorage.getItem(preferenceKey) ?? "{}"); return data && typeof data === "object" && !Array.isArray(data) ? data : {}; } catch { return {}; }
}
export function VoiceSetupGuide({ models, onNavigate, companionName = "Skai Companion" }: { models: Model[]; companionName?: string; onNavigate: (route: Route) => void }) {
  const [modelKey, setModelKey] = useState(() => readCompanionPrefs().model);
  const [checkingRuntime, setCheckingRuntime] = useState(true);
  const [stt, setStt] = useState(uncheckedInstall);
  const [tts, setTts] = useState(uncheckedInstall);
  const [settings, setSettings] = useState(selectedVoiceSettings);
  const [mic, setMic] = useState<MicState>("not verified");
  const [checkingMic, setCheckingMic] = useState(false);
  const [micEvent, setMicEvent] = useState<{ text: string } | null>(null);
  const setMicAnnouncement = (text: string) => setMicEvent({ text });
  const nextSection = useRef<HTMLElement | null>(null);
  const setupHeading = useRef<HTMLHeadingElement | null>(null);
  const pendingFocus = useRef<HTMLElement | null>(null);
  useLayoutEffect(() => {
    const previous = pendingFocus.current;
    pendingFocus.current = null;
    if (previous && !previous.isConnected && document.activeElement === document.body) setupHeading.current?.focus();
  });
  const [sampleBusy, setSampleBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const modelPicker = useRef<HTMLSelectElement | null>(null);
  const sample = useRef<HTMLAudioElement | null>(null);
  const audioOperation = useRef(0);
  const refreshOperation = useRef(0);
  const micOperation = useRef<MicOperation>({ pending: false });
  const allowedModels = models.filter((model) => Boolean(model.model && model.endpoint) && localProviders.has((model.provider ?? model.runtime ?? "").trim().toLowerCase()) && isLocalEndpoint(model.endpoint!));
  const selectedModel = allowedModels.find((item) => keyOf(item) === modelKey);
  const selectedTts = settings.source === "local" && !settings.lowResourceMode && localStorage.getItem("skai.voice.primaryModel") === "kokoro-82m-onnx";
  const go = (target: VoiceSetupLink) => {
    try { sessionStorage.setItem(voiceSetupLinkKey, target); onNavigate("marketplace"); }
    catch { setNotice("Couldn’t open the exact package. Open Marketplace and select the model manually."); }
  };
  const refresh = async () => {
    const token = ++refreshOperation.current;
    const micSnapshot = micOperation.current;
    setCheckingRuntime(true);
    const [whisper, kokoro] = await Promise.all([
      request("voice.whisper.install.status").then(voiceInstallEvidence).catch(() => uncheckedInstall),
      request("voice.kokoro.install.status").then(voiceInstallEvidence).catch(() => uncheckedInstall),
    ]);
    if (token !== refreshOperation.current) return;
    setCheckingRuntime(false);
    setStt(whisper); setTts(kokoro); setSettings(selectedVoiceSettings());
    await refreshMic(micOperation, micSnapshot, () => token === refreshOperation.current, navigator.mediaDevices, navigator.permissions, setMic);
  };
  useEffect(() => {
    void refresh();
    const updateSettings = () => setSettings(selectedVoiceSettings());
    window.addEventListener("skai:voice-settings-updated", updateSettings);
    return () => { refreshOperation.current++; micOperation.current = { pending: false }; audioOperation.current++; sample.current?.pause(); window.removeEventListener("skai:voice-settings-updated", updateSettings); };
  }, []);
  const checkMicrophone = () => checkMic(micOperation, navigator.mediaDevices, value => {
    if (typeof value !== "string") return;
    if (value === "capture started and stopped" && nextSection.current && nextSection.current.querySelector("button") === document.activeElement)
      pendingFocus.current = document.activeElement as HTMLElement;
    setMic(value);
    setMicAnnouncement(value === "permission not granted"
      ? "Microphone permission not granted. Allow access in device privacy settings, then check again."
      : "Microphone: " + value + ".");
  }, busy => {
    setCheckingMic(busy);
    if (busy) setMicAnnouncement("Checking microphone access.");
  });
  const samplePlayback = async () => {
    if (!selectedTts || tts.state !== "installed" || sampleBusy) return;
    const token = ++audioOperation.current;
    setSampleBusy(true);
    setNotice("Requesting one short Kokoro sample. No fallback is allowed.");
    try {
      const response = await request("voice.speak", { modelId: "kokoro-82m-onnx", text: "Skai local playback check.", rate: 1 });
      if (token !== audioOperation.current) return;
      const dataUrl = response.ok ? exactKokoroAudio(response.result) : null;
      if (!dataUrl) throw new Error("The Host did not return exact Kokoro WAV audio.");
      sample.current?.pause();
      const audio = new Audio(dataUrl);
      sample.current = audio;
      await audio.play();
      if (token === audioOperation.current) setNotice("Kokoro playback started. Confirm you heard the sample. This does not verify a live call.");
    } catch { if (token === audioOperation.current) setNotice("Couldn’t play the exact Kokoro sample. No alternate voice was used."); }
    finally { if (token === audioOperation.current) setSampleBusy(false); }
  };
  const useKokoro = async () => {
    await refreshInstalledVoiceModels();
    if (!installedVoiceModels.some((voice) => voice.id === "kokoro-82m-onnx")) { setNotice("Kokoro is not exposed in the Host voice inventory yet. Check prerequisites again."); return; }
    saveVoiceSetting("source", "local"); saveVoiceSetting("primaryModelId", "kokoro-82m-onnx"); saveVoiceSetting("lowResourceMode", false);
    setSettings(selectedVoiceSettings()); setNotice("Kokoro selected as the local playback engine.");
  };
  const canCheckMic = typeof navigator.mediaDevices?.getUserMedia === "function";
  const next = checkingRuntime
    ? { step: 1, detail: "Checking the local speech runtime status.", label: "Checking local runtime…", action: () => {} }
    : stt.state === "not-verified" || tts.state === "not-verified"
    ? { step: 1, detail: "Skai could not verify local speech installer status. Check that the Agent Host is available, then try again.", label: "Recheck local runtime", action: () => void refresh() }
    : !selectedModel
      ? { step: 2, detail: allowedModels.length ? "Choose the installed model Companion should use." : "No installed local model is listed. Browse Marketplace for a compatible model, then return to select it after installation.", label: allowedModels.length ? "Choose a Companion model" : "Browse local models in Marketplace", action: () => allowedModels.length ? modelPicker.current?.focus() : go("llm") }
      : stt.state !== "installed"
        ? { step: 3, detail: stt.state === "installing" ? "An install is already in progress. Review its status without starting a new install." : stt.detail, label: "Open Whisper setup", action: () => go("whisper") }
        : tts.state !== "installed"
          ? { step: 4, detail: tts.state === "installing" ? "An install is already in progress. Review its status without starting a new install." : tts.detail, label: "Open Kokoro setup", action: () => go("kokoro") }
          : !selectedTts
            ? { step: 4, detail: "Kokoro is installed but is not selected for local speech.", label: "Select installed Kokoro", action: () => void useKokoro() }
            : mic !== "capture started and stopped"
              ? { step: 5, detail: canCheckMic ? "Confirm that Skai can open and close your microphone. If no device is detected, connect or enable it first. This does not record or transcribe." : "This window cannot request microphone access. Open Voice Setup in the desktop app, then recheck.", label: canCheckMic ? "Check access now" : "Recheck devices", action: () => canCheckMic ? void checkMicrophone() : void refresh() }
              : null;
  const stepText = next ? `Step ${next.step} of 5: ${next.detail}` : "Setup checks are complete. Conversation inference, transcription, and audio playback are not verified by these checks. Companion calls are unavailable in this build.";
  const complete = next === null;
  const [announcement, setAnnouncement] = useState(stepText);
  const previousStatus = useRef({ step: stepText, mic: micEvent, notice });
  useLayoutEffect(() => {
    const previous = previousStatus.current;
    previousStatus.current = { step: stepText, mic: micEvent, notice };
    const newMic = micEvent !== previous.mic;
    const messages: string[] = [];
    // Success already reports the check. Preserve concurrent errors, not old results.
    if (stepText !== previous.step && !(complete && newMic)) messages.push(stepText);
    if (micEvent && newMic) messages.push(micEvent.text);
    if (notice && notice !== previous.notice) messages.push(notice);
    if (messages.length) setAnnouncement(messages.join(" "));
  }, [stepText, complete, micEvent, notice]);
  return <Card className="voice-preflight-card">
    <div className="voice-preflight-heading"><div><p className="section-kicker">VOICE SETUP</p><h3 ref={setupHeading} tabIndex={-1}>Set up local voice</h3><p>Check setup prerequisites for <bdi>{companionName}</bdi> without starting a call. Live calls need a streaming adapter that this build does not include. Installing models here will not enable calls.</p></div><Button type="button" onClick={() => void refresh()}>Check prerequisites</Button></div>
    <section ref={nextSection} aria-label="Next voice setup step"><p>{stepText}</p>{next && <Button type="button" disabled={checkingRuntime} aria-disabled={checkingRuntime || (next.step === 5 && checkingMic)} onClick={next.action}>{next.label}</Button>}</section>
    <ol>
      <li><strong>Local speech runtime</strong><p>{checkingRuntime ? "Checking status…" : stt.state === "not-verified" || tts.state === "not-verified" ? "Exact runtime status unavailable." : "Local speech installer status received. Runtime execution not tested."}</p></li>
      <li><strong>Local conversation model</strong><p>{selectedModel ? selectedModel.model + " at " + selectedModel.endpoint + " is listed. Inference not tested." : modelKey ? "Saved model route not verified. Choose the exact installed route." : "No local conversation model selected."}</p>
        <label>Companion model <select ref={modelPicker} value={selectedModel ? keyOf(selectedModel) : ""} onChange={(event) => {
          const exact = allowedModels.find((model) => keyOf(model) === event.target.value);
          if (!exact) return;
          try { const key = keyOf(exact); localStorage.setItem(preferenceKey, JSON.stringify({ ...readCompanionPrefs(), model: key })); setModelKey(key); } catch { setNotice("Couldn’t save the chosen model. Your previous selection was not replaced."); }
        }}><option value="" disabled>Choose an installed local model</option>{allowedModels.map((item) => <option key={keyOf(item)} value={keyOf(item)}>{item.model} · {item.provider ?? item.runtime} · {item.endpoint}</option>)}</select></label> <Button type="button" onClick={() => go("llm")}>Browse local models</Button>
      </li>
      <li><strong>Whisper large-v3 recognition</strong><p>{stt.detail}</p><Button type="button" onClick={() => go("whisper")}>Review Whisper in Marketplace</Button></li>
      <li><strong>Kokoro 82M ONNX playback</strong><p>{tts.detail} {selectedTts ? "Selected for local speech." : "Not selected for local speech."}</p><Button type="button" onClick={() => go("kokoro")}>Review Kokoro in Marketplace</Button> {tts.state === "installed" && !selectedTts && <Button type="button" onClick={() => void useKokoro()}>Use Kokoro for local speech</Button>}
        {tts.state === "installed" && selectedTts && typeof Audio === "function" && <><Button type="button" disabled={sampleBusy} onClick={() => void samplePlayback()}>Play exact Kokoro sample</Button><Button type="button" onClick={() => { audioOperation.current++; sample.current?.pause(); setSampleBusy(false); setNotice("Playback stopped or discarded."); }}>Stop sample</Button></>}
      </li>
      <li><strong>Microphone</strong><p id="voice-microphone-status">{canCheckMic ? mic : "Microphone access unavailable in this window"}. This checks microphone access without recording or transcribing.</p>{mic === "permission not granted" && <p>If access was denied, allow microphone access for Skai in your device privacy settings, then check again.</p>}{typeof navigator.mediaDevices?.getUserMedia === "function" && <Button type="button" aria-disabled={checkingMic} aria-describedby="voice-microphone-status" onClick={() => void checkMicrophone()}>Check microphone access</Button>}</li>
    </ol>
    <span role="status" aria-atomic="true" style={{position:"absolute",width:1,height:1,overflow:"hidden",clipPath:"inset(50%)",whiteSpace:"nowrap"}}>{announcement}</span>
    {notice && <p>{notice}</p>}
  </Card>;
}
