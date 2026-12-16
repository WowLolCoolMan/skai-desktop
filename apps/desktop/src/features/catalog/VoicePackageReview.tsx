import { useEffect, useId, useRef, useState } from "react";
import { ModalDialog } from "../../components/ui/ModalDialog";
import { Button, Card } from "../../components/ui/Primitives";
import { request } from "./marketplaceRequest";
import { catalogConfirmsVoiceInstall, uncheckedInstall, voiceInstallEvidence, voiceSetupPackages, type VoicePackage, type InstallEvidence } from "./voiceSetup";

const pendingStarts = new Set<VoicePackage>();
type Installer = "checking" | "verified" | "unavailable";

function blockedReason(installer: Installer, monitoring: boolean, unknownStart: boolean, evidence: InstallEvidence) {
  if (installer !== "verified") return installer === "checking" ? "Checking Marketplace for this exact installer." : "Marketplace did not verify an installer for this exact package.";
  if (!monitoring) return "Status checks paused. Any running install continues on the Host.";
  if (unknownStart) return "An earlier start may still be running. Check its status before attempting another install.";
  if (evidence.state === "installed") return "This exact package is already installed.";
  if (evidence.state === "installing") return "An install is already running.";
  if (evidence.state === "not-verified") return "The Host did not verify that this package needs an install.";
  return "";
}

export function VoicePackageReview({ pkg, onReturn }: { pkg: VoicePackage; onReturn: () => void }) {
  const info = voiceSetupPackages[pkg];
  const titleId = useId();
  const dialogTitle = useRef<HTMLHeadingElement>(null);
  const [evidence, setEvidence] = useState(uncheckedInstall);
  const [effectiveInstaller, setLatestInstaller] = useState<Installer>("checking");
  const [monitoring, setMonitoring] = useState(true);
  const [checkRevision, setCheckRevision] = useState(0);
  const [review, setReview] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [starting, setStarting] = useState(false);
  const [unknownStart, setUnknownStart] = useState(() => pendingStarts.has(pkg));
  const generation = useRef(0);
  const verification = useRef(0);
  const startLatch = useRef(false);
  const checkLatch = useRef(false);
  const denial = blockedReason(effectiveInstaller, monitoring, unknownStart, evidence);
  useEffect(() => () => { verification.current++; }, []);
  useEffect(() => {
    if (!monitoring || starting) return;
    let timer: number | undefined;
    const current = ++generation.current;
    const check = async () => {
      const [response, catalog] = await Promise.all([
        request("voice." + pkg + ".install.status").catch(() => ({ ok: false })),
        request("marketplace.catalog").catch(() => ({ ok: false })),
      ]);
      if (current !== generation.current) return;
      if (!startLatch.current && !checkLatch.current) {
        const status = voiceInstallEvidence(response);
        if (catalog) setLatestInstaller(catalogConfirmsVoiceInstall(pkg, catalog) ? "verified" : "unavailable");
        setEvidence(status);
        if (["installed", "failed"].includes(status.state)) { pendingStarts.delete(pkg); setUnknownStart(false); }
        if (review || status.state === "installing") timer = window.setTimeout(() => void check(), 1200);
      } else if (review) timer = window.setTimeout(() => void check(), 1200);
    };
    void check();
    return () => { generation.current++; window.clearTimeout(timer); };
  }, [monitoring, pkg, review, starting, checkRevision]);
  const close = () => { verification.current++; checkLatch.current = false; setVerifying(false); setReview(false); };
  const confirm = async () => {
    if (!review || denial || checkLatch.current || startLatch.current) return;
    const token = ++verification.current;
    checkLatch.current = true; setVerifying(true);
    const [response, catalog] = await Promise.all([
      request("voice." + pkg + ".install.status").catch(() => ({ ok: false })),
      request("marketplace.catalog").catch(() => ({ ok: false })),
    ]);
    if (token !== verification.current) return;
    const updated = voiceInstallEvidence(response);
    setEvidence(updated);
    const confirmed = catalogConfirmsVoiceInstall(pkg, catalog) ? "verified" : "unavailable";
    setLatestInstaller(confirmed);
    checkLatch.current = false; setVerifying(false);
    if (blockedReason(confirmed, monitoring, pendingStarts.has(pkg), updated)) return;
    startLatch.current = true;
    pendingStarts.add(pkg);
    setStarting(true); setReview(false);
    try {
      const status = voiceInstallEvidence(await request("voice." + pkg + ".install.start"));
      setEvidence(status);
      if (["installed", "failed"].includes(status.state)) pendingStarts.delete(pkg);
      else if (status.state !== "installing") setUnknownStart(true);
    } catch { setUnknownStart(true); setEvidence(uncheckedInstall); }
    finally { startLatch.current = false; setStarting(false); }
  };

  return <Card className="voice-preflight-card">
    <div className="voice-preflight-heading"><div><p className="section-kicker">MARKETPLACE · EXACT VOICE PACKAGE</p><h3>{info.label}</h3><p>{info.role} · {info.size}</p></div><Button type="button" variant="ghost" onClick={onReturn}>Return to Voice setup</Button></div>
    <p role="status">{starting ? "Waiting for the Host to acknowledge the install." : !monitoring || effectiveInstaller !== "verified" || unknownStart && evidence.state !== "installing" ? denial : evidence.detail}</p>
    {effectiveInstaller === "unavailable" && monitoring && <Button type="button" variant="secondary" onClick={() => { setLatestInstaller("checking"); setCheckRevision((current) => current + 1); }}>Check installer again</Button>}
    <Button type="button" aria-disabled={starting} onClick={() => { if (!starting) setMonitoring((current) => !current); }}>{!monitoring ? "Resume status checks" : evidence.state === "installing" ? "Stop checking status" : "Pause status checks"}</Button>
    <Button type="button" aria-disabled={Boolean(denial) || starting} onClick={(event) => {
      if (denial || starting) return;
      event.currentTarget.focus();
      setReview(true);
    }}>{evidence.state === "failed" ? "Review retry" : "Review installation"}</Button>
    <ModalDialog open={review} onClose={close} titleId={titleId} initialFocusRef={dialogTitle}>
      <div className="dialog-heading"><h3 id={titleId} ref={dialogTitle} tabIndex={-1}>Review {info.label} installation</h3></div>
      <p>This downloads the listed local package to this device. It won’t activate a voice, open your microphone, or start a call.</p>
      <p role="status">{verifying ? "Confirming the exact package status before starting." : denial || "No installation starts until confirmed."}</p>
      <div className="dialog-actions"><Button type="button" onClick={close}>Cancel review</Button><Button type="button" variant="primary" aria-disabled={Boolean(denial) || verifying} onClick={() => void confirm()}>Install {info.label}</Button></div>
    </ModalDialog>
  </Card>;
}
