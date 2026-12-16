import { useEffect, useRef, useState } from "react";
import type { Model, Route } from "../../app/types";
import { Button, Card } from "../../components/ui/Primitives";
import { isLocalEndpoint } from "../../services/localOnly";
import { installedVoiceModels, refreshInstalledVoiceModels, saveVoiceSetting, selectedVoiceSettings } from "../../services/nativeTts";
import { request } from "./marketplaceRequest";
import { exactKokoroAudio, uncheckedInstall, voiceInstallEvidence, voiceSetupLinkKey, type VoiceSetupLink } from "./voiceSetup";

const preferenceKey = "skai.companion.preferences.v1";
const localProviders = new Set(["ollama", "lm studio", "local api", "local", "llama.cpp"]);
const keyOf = (model: Model) => [model.provider ?? model.runtime ?? "", model.endpoint ?? "", model.model].join("\u001f");
function readCompanionPrefs(): Record<string, unknown> {
  try { const data = JSON.parse(localStorage.getItem(preferenceKey) ?? "{}"); return data && typeof data === "object" && !Array.isArray(data) ? data : {}; } catch { return {}; }
}
type MicState = "not verified" | "permission not granted" | "permission granted, untested" | "device unavailable" | "capture started and stopped";
export function VoiceSetupGuide({ models, onNavigate }: { models: Model[]; onNavigate: (route: Route) => void }) {
  const [modelKey, setModelKey] = useState(() => readCompanionPrefs().model);
  const [checkingRuntime, setCheckingRuntime] = useState(true);
  const [stt, setStt] = useState(uncheckedInstall);
  const [tts, setTts] = useState(uncheckedInstall);
  const [settings, setSettings] = useState(selectedVoiceSettings);
  const [mic, setMic] = useState<MicState>("not verified");
  const [checkingMic, setCheckingMic] = useState(false);
  const [sampleBusy, setSampleBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const modelPicker = useRef<HTMLSelectElement | null>(null);
  const sample = useRef<HTMLAudioElement | null>(null);
  const audioOperation = useRef(0);
  const refreshOperation = useRef(0);
  const allowedModels = models.filter((model) => Boolean(model.model && model.endpoint) && localProviders.has((model.provider ?? model.runtime ?? "").trim().toLowerCase()) && isLocalEndpoint(model.endpoint!));
  const selectedModel = allowedModels.find((item) => keyOf(item) === modelKey);
  const selectedTts = settings.source === "local" && !settings.lowResourceMode && localStorage.getItem("skai.voice.primaryModel") === "kokoro-82m-onnx";
  const go = (target: VoiceSetupLink) => {
    try { sessionStorage.setItem(voiceSetupLinkKey, target); onNavigate("marketplace"); }
    catch { setNotice("Couldn’t open the exact package. Open Marketplace and select the model manually."); }
  };
  const refresh = async () => {
    const token = ++refreshOperation.current;
    setCheckingRuntime(true);
    const [whisper, kokoro] = await Promise.all([
      request("voice.whisper.install.status").then(voiceInstallEvidence).catch(() => uncheckedInstall),
      request("voice.kokoro.install.status").then(voiceInstallEvidence).catch(() => uncheckedInstall),
    ]);
    if (token !== refreshOperation.current) return;
    setCheckingRuntime(false);
    setStt(whisper); setTts(kokoro); setSettings(selectedVoiceSettings());
    if (!navigator.mediaDevices?.getUserMedia) { setMic("device unavailable"); return; }
    try {
      const permission = await navigator.permissions?.query({ name: "microphone" as PermissionName });
      if (token !== refreshOperation.current) return;
      if (!permission) setMic("not verified");
      else if (permission.state !== "granted") setMic("permission not granted");
      else {
        const devices = await navigator.mediaDevices.enumerateDevices();
        if (token === refreshOperation.current) setMic((current) => devices.some((device) => device.kind === "audioinput") ? current === "capture started and stopped" ? current : "permission granted, untested" : "device unavailable");
      }
    } catch { if (token === refreshOperation.current) setMic("not verified"); }
  };
  useEffect(() => {
    void refresh();
    const updateSettings = () => setSettings(selectedVoiceSettings());
    window.addEventListener("skai:voice-settings-updated", updateSettings);
    return () => { refreshOperation.current++; audioOperation.current++; sample.current?.pause(); window.removeEventListener("skai:voice-settings-updated", updateSettings); };
  }, []);
  const checkMicrophone = async () => {
    if (checkingMic) return;
    setCheckingMic(true);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const captured = stream.getAudioTracks().some((track) => track.readyState === "live");
      stream.getTracks().forEach((track) => track.stop());
      setMic(captured ? "capture started and stopped" : "device unavailable");
    } catch (e) {
      const error = e instanceof Error ? e.name : "";
      setMic(error === "NotAllowedError" || error === "SecurityError" ? "permission not granted" : error === "NotFoundError" || error === "NotReadableError" || error === "OverconstrainedError" ? "device unavailable" : "not verified");
    } finally { setCheckingMic(false); }
  };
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
  return <Card className="voice-preflight-card">
    <div className="voice-preflight-heading"><div><p className="section-kicker">VOICE SETUP</p><h3>Set up local voice</h3><p>This guide checks setup prerequisites without starting a call. Companion calls need a streaming adapter that this build does not include. Installing models here will not enable calls.</p></div><Button type="button" onClick={() => void refresh()}>Check prerequisites</Button></div>
    <section aria-label="Next voice setup step"><p role="status">{next ? `Step ${next.step} of 5: ${next.detail}` : "Setup checks are complete. Conversation inference, transcription, and audio playback are not verified by these checks. Companion calls are unavailable in this build."}</p>{next && <Button type="button" disabled={checkingRuntime || (next.step === 5 && checkingMic)} onClick={next.action}>{next.label}</Button>}</section>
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
      <li><strong>Microphone</strong><p>{canCheckMic ? mic : "Microphone access unavailable in this window"}. This checks microphone access without recording or transcribing.</p>{mic === "permission not granted" && <p>If access was denied, allow microphone access for Skai in your device privacy settings, then check again.</p>}{typeof navigator.mediaDevices?.getUserMedia === "function" && <Button type="button" disabled={checkingMic} onClick={() => void checkMicrophone()}>Check microphone access</Button>}</li>
    </ol>
    {notice && <p role="status">{notice}</p>}
  </Card>;
}
