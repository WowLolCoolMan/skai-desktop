export type MicState = "not verified" | "permission not granted" | "permission granted, untested" | "device unavailable" | "capture started and stopped";
export type MicOperation = { pending: boolean };
type Ref = { current: MicOperation };
type SetMic = (value: MicState | ((current: MicState) => MicState)) => void;

export async function refreshMic(ref: Ref, operation: MicOperation, current: () => boolean, media: Pick<MediaDevices, "getUserMedia" | "enumerateDevices"> | undefined, permissions: Pick<Permissions, "query"> | undefined, setMic: SetMic) {
  const valid = () => current() && ref.current === operation && !operation.pending;
  const commit: SetMic = value => { if (valid()) setMic(value); };
  if (!valid()) return;
  if (!media?.getUserMedia) { commit("device unavailable"); return; }
  try {
    const permission = await permissions?.query({ name: "microphone" as PermissionName });
    if (!valid()) return;
    if (!permission) commit("not verified");
    else if (permission.state !== "granted") commit("permission not granted");
    else {
      const devices = await media.enumerateDevices();
      commit(previous => devices.some(device => device.kind === "audioinput") ? previous === "capture started and stopped" ? previous : "permission granted, untested" : "device unavailable");
    }
  } catch { commit("not verified"); }
}

export async function checkMic(ref: Ref, media: Pick<MediaDevices, "getUserMedia">, setMic: SetMic, setBusy: (busy: boolean) => void) {
  if (ref.current.pending) return;
  const operation = { pending: true };
  ref.current = operation;
  setBusy(true);
  try {
    const stream = await media.getUserMedia({ audio: true });
    const captured = stream.getAudioTracks().some(track => track.readyState === "live");
    stream.getTracks().forEach(track => track.stop());
    if (ref.current === operation) setMic(captured ? "capture started and stopped" : "device unavailable");
  } catch (e) {
    const error = e instanceof Error ? e.name : "";
    if (ref.current === operation) setMic(error === "NotAllowedError" || error === "SecurityError" ? "permission not granted" : error === "NotFoundError" || error === "NotReadableError" || error === "OverconstrainedError" ? "device unavailable" : "not verified");
  } finally {
    if (ref.current === operation) { ref.current = { pending: false }; setBusy(false); }
  }
}
