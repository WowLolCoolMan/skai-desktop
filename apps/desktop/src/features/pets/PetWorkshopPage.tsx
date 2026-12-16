import { useEffect, useMemo, useState, type ChangeEvent, type CSSProperties } from "react";
import type { PetBehaviorSettings } from "../../../shared/contracts";
import { PetFrameEditor } from "./PetFrameEditor";
import { blobAsDataUrl, loadImage } from "./petWorkshopImageUtils";
import "./PetWorkshopOverview.css";
import { NavIcon } from "../../components/ui/NavIcon";
import { Button, PageHeader } from "../../components/ui/Primitives";
import { applyPetVisibilityPreference, readPetCharacterPreference, readPetVisibilityPreference } from "./petPreferences";
import { defaultPetBehavior, deletePetSpriteProfile, listPetSpriteProfiles, normalizePetBehavior, PET_ACTIONS, PET_ANIMATIONS, PET_BLINK_DURATION_DEFAULT_MS, PET_BLINK_DURATION_MAX_MS, PET_BLINK_DURATION_MIN_MS, PET_FRAME_COUNT, readPetBehavior, readPetBlinkDuration, savePetBehavior, savePetBlinkDuration, savePetSpriteProfile, validatePetProfileImport, validatePetStrip, type PetActionId, type PetAnimationId, type PetSpriteProfile, type PetStrip } from "../settings/petSprites";

const BUILTIN_NAMES = ["percy", "byte", "ember", "blaze", "nova", "rocky", "sprout"] as const;
const BUILTIN_LABELS: Record<(typeof BUILTIN_NAMES)[number], string> = { percy: "Percy", byte: "Byte", ember: "Ember", blaze: "Blaze", nova: "Nova", rocky: "Rocky", sprout: "Sprout" };
const BUILTIN_SOURCE_NAMES: Record<(typeof BUILTIN_NAMES)[number], string> = { percy: "percy", byte: "byte", ember: "ember", blaze: "blaze", nova: "nova", rocky: "rocky", sprout: "sprout" };
const BUILTIN_STATES: Partial<Record<PetAnimationId, string>> = { idle: "idle", walking: "walk", thinking: "thinking", working: "coding", stuck: "stuck", fail: "error", success: "success", "malicious-coding": "coding_malicious" };
const BUILTIN_ASSETS = import.meta.glob("../../../../../assets/pets/generated/*-frames.png", { eager: true, query: "?url", import: "default" }) as Record<string, string>;
const BUILTIN_PROFILES: PetSpriteProfile[] = BUILTIN_NAMES.map((name) => ({
  id: `builtin:${name}`, name: BUILTIN_LABELS[name], strips: Object.fromEntries(Object.entries(BUILTIN_STATES).map(([animation, state]) => [animation, { dataUrl: BUILTIN_ASSETS[`../../../../../assets/pets/generated/${BUILTIN_SOURCE_NAMES[name]}-${state}-frames.png`], frameWidth: 256, frameHeight: 256, frameCount: PET_FRAME_COUNT }])) as PetSpriteProfile["strips"],
  blink: { dataUrl: BUILTIN_ASSETS[`../../../../../assets/pets/generated/${BUILTIN_SOURCE_NAMES[name]}-blink-frames.png`], frameWidth: 256, frameHeight: 256, frameCount: 11 },
}));
BUILTIN_PROFILES.forEach((profile, index) => {
  profile.blink = { dataUrl: BUILTIN_ASSETS[`../../../../../assets/pets/generated/${BUILTIN_SOURCE_NAMES[BUILTIN_NAMES[index]]}-blink-frames.png`], frameWidth: 256, frameHeight: 256, frameCount: 11 };
});

function PetGenerationGuide({ onApprove }: { onApprove: (name: string, concept: string, forkFrom: string | null) => Promise<void> }) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [provider, setProvider] = useState(() => localStorage.getItem("skai.imageProvider") === "comfyui" ? "comfyui" : "diffusers");
  const [endpoint, setEndpoint] = useState(() => localStorage.getItem("skai.imageEndpoint") ?? "http://127.0.0.1:8188");
  const [workflow, setWorkflow] = useState(() => localStorage.getItem("skai.imageWorkflow") ?? "");
  const [forkFrom, setForkFrom] = useState("");
  const [concept, setConcept] = useState("");
  const [generating, setGenerating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const generate = async () => {
    if (generating || !name.trim() || description.trim().length < 8) return;
    setGenerating(true);
    setError(null);
    localStorage.setItem("skai.imageProvider", provider);
    localStorage.setItem("skai.imageEndpoint", endpoint);
    localStorage.setItem("skai.imageWorkflow", workflow);
    try {
      const prompt = "A single full-body desktop pet character concept: " + description.trim() + ". Cute readable pixel-art game sprite, facing right, centered with generous padding, plain simple background, no text, no watermark. This is a design reference, not a sprite sheet.";
      let sourceImage: string | undefined;
      let sourceImageMediaType: string | undefined;
      if (concept) {
        const image = await loadImage(concept);
        const normalized = document.createElement("canvas");
        normalized.width = image.naturalWidth;
        normalized.height = image.naturalHeight;
        normalized.getContext("2d")?.drawImage(image, 0, 0);
        sourceImage = normalized.toDataURL("image/png").split(",")[1];
        sourceImageMediaType = "image/png";
      }
      const response = await window.skaiAgent?.request("image.generate", {
        provider,
        prompt,
        ...(provider === "comfyui" ? { endpoint, workflow } : {}),
        ...(sourceImage && sourceImageMediaType ? { sourceImage, sourceImageMediaType } : {}),
      });
      if (!response?.ok) throw new Error(response?.error?.message ?? "The local image generator did not respond.");
      const images = (response.result as { images?: Array<{ url?: unknown }> }).images ?? [];
      const url = images.find((image) => typeof image.url === "string")?.url;
      if (typeof url !== "string") throw new Error("The local image generator returned no concept image.");
      const blob = await (await fetch(url)).blob();
      if (!/^image\/(png|jpeg|webp)$/i.test(blob.type)) throw new Error("The concept output must be a PNG, JPEG, or WebP image.");
      if (blob.size > 5 * 1024 * 1024) throw new Error("Keep the generated concept under 5 MB.");
      setConcept(await blobAsDataUrl(blob));
    } catch (generationError) {
      setError(generationError instanceof Error ? generationError.message : "Local concept generation failed.");
    } finally { setGenerating(false); }
  };

  const approve = async () => {
    if (!concept || !name.trim() || saving) return;
    setSaving(true);
    setError(null);
    try { await onApprove(name.trim().slice(0, 48), concept, forkFrom || null); setConcept(""); }
    catch (saveError) { setError(saveError instanceof Error ? saveError.message : "The companion draft could not be saved."); }
    finally { setSaving(false); }
  };

  return <section className="pet-generation-guide" aria-label="Guided local pet generation">
    <p className="section-kicker">LOCAL PET GENERATOR</p>
    <h3>Start with a character idea</h3>
    <p>Generate a concept locally, review it, then start with idle, walk, and blink. Add work and reaction animations when you need them. No hosted image service is used.</p>
    <label>Pet name<input value={name} onChange={(event) => setName(event.target.value)} maxLength={48} placeholder="Name your companion" /></label>
    <label>What should it look like?<textarea value={description} onChange={(event) => setDescription(event.target.value)} rows={3} placeholder="A tiny mossy dragon with rounded horns and a curled tail…" /></label>
    <label>Start from<select value={forkFrom} onChange={(event) => setForkFrom(event.target.value)}><option value="">A new blank pet</option>{BUILTIN_PROFILES.map((item) => <option key={item.id} value={item.id}>{item.name} · keep its animations</option>)}</select></label>
    <label>Local image engine<select value={provider} onChange={(event) => setProvider(event.target.value)}><option value="diffusers">Stable Diffusion Turbo</option><option value="comfyui">ComfyUI</option></select></label>
    {provider === "comfyui" && <><label>Local ComfyUI address<input value={endpoint} onChange={(event) => setEndpoint(event.target.value)} placeholder="http://127.0.0.1:8188" /></label><label>ComfyUI API workflow<textarea value={workflow} onChange={(event) => setWorkflow(event.target.value)} rows={3} placeholder="Paste or reuse the local API workflow from Image Studio" /></label><small>For image-conditioned refinements, the workflow must accept {"{{image}}"} and {"{{prompt}}"}. Animation-strip workflows must output the exact strip dimensions shown in the editor.</small></>}
    {concept && <div className="pet-generation-review"><img src={concept} alt={"Generated concept for " + (name || "your companion")} /><span>Review this concept. It is only a reference; no animation is saved until you draw or import strips.</span><div><Button variant="secondary" disabled={generating || (provider === "comfyui" && !workflow.includes("{{image}}"))} onClick={() => void generate()}>{generating ? "Generating…" : "Refine with this image"}</Button><Button variant="primary" disabled={saving} onClick={() => void approve()}>{saving ? "Saving…" : "Approve concept & create draft"}</Button></div></div>}
    {!concept && <><small>Stable Diffusion Turbo uses the local runtime configured in Image Studio. ComfyUI uses the local endpoint and workflow above.</small><Button variant="primary" disabled={generating || !name.trim() || description.trim().length < 8 || (provider === "comfyui" && (!endpoint.trim() || !workflow.trim() || workflow.includes("{{image}}")))} onClick={() => void generate()}>{generating ? "Generating locally…" : "Generate concept"}</Button></>}
    {error && <p className="form-error" role="alert">{error}</p>}
  </section>;
}

function stripPreviewStyle(strip: PetStrip, maxDimension = 72): CSSProperties {
  const scale = Math.min(maxDimension / strip.frameWidth, maxDimension / strip.frameHeight);
  const width = strip.frameWidth * scale;
  return {
    backgroundImage: `url(${strip.dataUrl})`,
    backgroundSize: `${width * (strip.frameCount ?? 6)}px ${strip.frameHeight * scale}px`,
    "--pet-preview-width": width + "px",
    "--pet-preview-height": strip.frameHeight * scale + "px",
    "--pet-preview-strip-end": `${-width * ((strip.frameCount ?? 6) - 1)}px`,
    "--pet-preview-steps": (strip.frameCount ?? 6) - 1,
  } as CSSProperties;
}

const PREVIEW_TRICKS = [
  { id: "walking", label: "Walk", icon: "activity", reply: "Going for a walk" },
  { id: "thinking", label: "Think", icon: "sparkle", reply: "Deep in thought" },
  { id: "working", label: "Work", icon: "code", reply: "Hard at work" },
] as const;

type PreviewTrick = typeof PREVIEW_TRICKS[number]["id"] | "success";

// Reactions belong to this preview, never to the desktop pet or its saved behavior.
function PetPlayground({ profile, idle, still, onToggleMotion }: {
  profile: PetSpriteProfile;
  idle: PetStrip;
  still: boolean;
  onToggleMotion: () => void;
}) {
  const [reaction, setReaction] = useState<{ id: PreviewTrick; take: number } | null>(null);
  const play = (id: PreviewTrick) => setReaction((previous) => ({ id, take: (previous?.take ?? 0) + 1 }));
  const tricks = PREVIEW_TRICKS.filter(({ id }) => profile.strips[id]?.dataUrl);
  const selected = reaction && profile.strips[reaction.id];
  const strip = selected?.dataUrl ? selected : idle;
  const frames = Math.max(2, strip.frameCount ?? 6);
  const duration = Math.round(frames * 1000 / (strip.fps || (reaction ? 10 : 12)));
  const happy = reaction?.id === "success";
  const reply = happy ? "Feeling loved" : tricks.find(({ id }) => id === reaction?.id)?.reply;

  // A replay replaces the old timeout. Keying the playground by profile also retires
  // a reaction immediately when the user switches pets or opens an incomplete draft.
  useEffect(() => {
    if (!reaction) return;
    const end = window.setTimeout(() => setReaction(null), Math.max(1100, duration));
    return () => window.clearTimeout(end);
  }, [reaction, duration]);

  return <div className="pet-playground" data-still={still}>
    <button type="button" className="pet-workshop-hero-sprite" data-trick={reaction?.id ?? "idle"} data-loop={idle.loop !== false}
      aria-label={`Pet ${profile.name}`} onClick={() => play("success")}>
      <i aria-hidden="true" key={reaction?.take ?? 0} style={{
        ...stripPreviewStyle(strip, 148),
        "--play-duration": `${duration}ms`,
        "--play-still": reaction ? Math.floor((frames - 1) / 2) / (frames - 1) * 100 + "%" : "0%",
      } as CSSProperties} />
      {happy && <span className="pet-affection" aria-hidden="true" key={`love-${reaction.take}`}>♥</span>}
      <span className="pet-play-caption" aria-hidden="true">
        {!reaction && <span>♡</span>}<span>{reply ?? `Pet ${profile.name}`}</span>
      </span>
    </button>
    <span role="status" className="pet-play-feedback">{reply && `${profile.name}: ${reply}`}</span>
    <div className="pet-play-controls" role="group" aria-label="Preview actions">
      {tricks.map(({ id, label, icon }) => <button type="button" key={id}
        data-active={reaction?.id === id} onClick={() => play(id)}>
        <NavIcon name={icon} />{label}
      </button>)}
      <button type="button" className="pet-motion-control" aria-label="Still poses" aria-pressed={still}
        title={still ? "Animate the preview" : "Show still poses"} onClick={onToggleMotion}>
        <svg viewBox="0 0 20 20" width="16" height="16" fill="currentColor" aria-hidden="true">
          <path d={still ? "M5 3 17 10 5 17Z" : "M5 3h3v14H5zm7 0h3v14h-3z"} />
        </svg>
      </button>
    </div>
  </div>;
}

export function PetWorkshopPage({ onReturnToWork }: { onReturnToWork: () => void }) {
  const [profiles, setProfiles] = useState<PetSpriteProfile[]>([]);
  const [selectedId, setSelectedId] = useState(() => {
    const saved = readPetCharacterPreference(localStorage);
    return saved.startsWith("custom:") ? "builtin:percy" : `builtin:${saved}`;
  });
  const [stillPreview, setStillPreview] = useState(false);
  const [desktopCharacter, setDesktopCharacter] = useState(() => readPetCharacterPreference(localStorage));
  const [listState, setListState] = useState<"loading" | "ready" | "error">("loading");
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [overlayNotice, setOverlayNotice] = useState<string | null>(null);
  const [newName, setNewName] = useState("");
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [selectedAnimation, setSelectedAnimation] = useState<PetAnimationId>("idle");
  const [editorOpen, setEditorOpen] = useState(false);
  const [petVisible, setPetVisible] = useState(() => readPetVisibilityPreference(localStorage));
  const profile = profiles.find((item) => item.id === selectedId) ?? null;
  const builtinProfile = BUILTIN_PROFILES.find((item) => item.id === selectedId) ?? null;
  const activeProfile = profile ?? builtinProfile;
  const isBuiltin = Boolean(builtinProfile);
  const previewCharacter = profile ? `custom:${profile.id}` : builtinProfile?.id.replace("builtin:", "") ?? "";
  const desktopProfile = desktopCharacter.startsWith("custom:")
    ? profiles.find((item) => `custom:${item.id}` === desktopCharacter)
    : BUILTIN_PROFILES.find((item) => item.id === `builtin:${desktopCharacter}`);
  const overlayAvailable = typeof window.skaiAgent?.pet?.setVisible === "function";
  const canAssign = Boolean(activeProfile?.strips.idle) && desktopCharacter !== previewCharacter;
  const previewPet = (id: string) => {
    setSelectedId(id);
    setSelectedAnimation("idle");
    setOverlayNotice(null);
  };
  const assignPreview = () => {
    if (!canAssign) return;
    try {
      localStorage.setItem("skai.pet.character", previewCharacter);
      setDesktopCharacter(previewCharacter);
      window.dispatchEvent(new StorageEvent("storage", { key: "skai.pet.character", newValue: previewCharacter }));
      setOverlayNotice(null);
    } catch {
      setOverlayNotice("Desktop selection was not saved. Try Use on desktop again.");
    }
  };
  const setCompanionVisible = (visible: boolean) => {
    if (!overlayAvailable || (visible && !desktopProfile?.strips.idle)) return;
    try {
      applyPetVisibilityPreference(visible, localStorage, setPetVisible, window.skaiAgent?.pet);
      window.dispatchEvent(new StorageEvent("storage", { key: "skai.pet.visible", newValue: String(visible) }));
      setOverlayNotice(null);
    } catch {
      setOverlayNotice("Could not set desktop visibility. Try changing it again.");
    }
  };
  const revealEditor = (targetId: string) => {
    setEditorOpen(true);
    window.requestAnimationFrame(() => document.getElementById(targetId)?.querySelector("input")?.focus());
  };
  const behavior = useMemo(() => profile ? normalizePetBehavior(profile.behavior, profile.name) : builtinProfile ? readPetBehavior(builtinProfile.name.toLocaleLowerCase(), builtinProfile.name) : null, [profile, builtinProfile]);
  const [behaviorPreview, setBehaviorPreview] = useState<PetBehaviorSettings | null>(null);
  const preferenceId = profile ? `custom:${profile.id}` : builtinProfile ? builtinProfile.name.toLocaleLowerCase() : "";
  const [blinkDuration, setBlinkDuration] = useState(PET_BLINK_DURATION_DEFAULT_MS);

  useEffect(() => {
    let active = true;
    void listPetSpriteProfiles().then((stored) => {
      if (!active) return;
      setProfiles(stored);
      setListState("ready");
    }).catch(() => {
      if (active) setListState("error");
    });
    return () => { active = false; };
  }, [loadAttempt]);
  useEffect(() => {
    const syncDesktopPet = (event: StorageEvent) => {
      if (event.key === "skai.pet.character") setDesktopCharacter(readPetCharacterPreference(localStorage));
      if (event.key === "skai.pet.visible") setPetVisible(event.newValue === "true");
    };
    window.addEventListener("storage", syncDesktopPet);
    return () => window.removeEventListener("storage", syncDesktopPet);
  }, []);
  useEffect(() => { setBehaviorPreview(behavior); }, [behavior]);
  useEffect(() => { if (preferenceId) setBlinkDuration(readPetBlinkDuration(preferenceId)); }, [preferenceId]);

  const updateProfile = async (updated: PetSpriteProfile) => {
    setSaving(true);
    try {
      await savePetSpriteProfile(updated);
      setProfiles((current) => current.map((item) => item.id === updated.id ? updated : item));
      setLoadError(null);
    } catch (error) { setLoadError(error instanceof Error ? error.message : "The companion could not be saved."); }
    finally { setSaving(false); }
  };
  const importAnimationStrip = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (!file || !profile) return;
    try {
      if (selectedAnimation === "blink") {
        const blink = await validatePetStrip(file, false, undefined, 4, false);
        await updateProfile({ ...profile, blink });
      } else {
        const strip = await validatePetStrip(file);
        await updateProfile({ ...profile, strips: { ...profile.strips, [selectedAnimation]: { ...strip, fps: 13, loop: true } } });
      }
    } catch (error) { setLoadError(error instanceof Error ? error.message : "This strip could not be imported."); }
  };
  const createProfile = async () => {
    const name = newName.trim().slice(0, 48);
    if (!name) { setLoadError("Name the companion first."); return; }
    const created: PetSpriteProfile = { id: crypto.randomUUID(), name, strips: {}, behavior: defaultPetBehavior(name) };
    try {
      await savePetSpriteProfile(created);
      setProfiles((current) => [...current, created]);
      setSelectedId(created.id);
      setNewName("");
      setSelectedAnimation("idle");
      setLoadError(null);

    } catch (error) { setLoadError(error instanceof Error ? error.message : "The companion could not be created."); }
  };
  const createGeneratedProfile = async (name: string, concept: string, forkFrom: string | null) => {
    const source = forkFrom ? BUILTIN_PROFILES.find((item) => item.id === forkFrom) : null;
    const copiedStrips = source
      ? Object.fromEntries(await Promise.all(Object.entries(source.strips).map(async ([animation, strip]) => [animation, { ...strip!, dataUrl: await blobAsDataUrl(await (await fetch(strip!.dataUrl)).blob()) }] as const))) as PetSpriteProfile["strips"]
      : {};
    const created: PetSpriteProfile = { id: crypto.randomUUID(), name, strips: copiedStrips, ...(concept ? { referenceImageDataUrl: concept } : {}), behavior: defaultPetBehavior(name, source?.name === "Blaze") };
    if (source?.blink) created.blink = { ...source.blink, dataUrl: await blobAsDataUrl(await (await fetch(source.blink.dataUrl)).blob()) };
    await savePetSpriteProfile(created);
    setProfiles((current) => [...current, created]);
    setSelectedId(created.id);
    setSelectedAnimation("idle");

  };
  const importProfile = async (file?: File) => {
    if (!file) return;
    try {
      const imported = await validatePetProfileImport(file);
      await savePetSpriteProfile(imported);
      setProfiles((current) => [...current, imported]);
      previewPet(imported.id);
      setLoadError(null);
    } catch (error) { setLoadError(error instanceof Error ? error.message : "The profile could not be imported."); }
  };
  const updateBehavior = (next: PetBehaviorSettings) => {
    setBehaviorPreview(next);
    if (profile) void updateProfile({ ...profile, behavior: next });
    else if (builtinProfile) savePetBehavior(preferenceId, next);
  };
  const updateBlinkDuration = (nextDuration: number) => {
    setBlinkDuration(savePetBlinkDuration(preferenceId, nextDuration));
  };
  const routineSteps: PetActionId[] = (behaviorPreview?.actions ?? []).filter((action) => action !== "approach-cursor");
  const saveRoutineSteps = (actions: PetBehaviorSettings["actions"]) => {
    if (!behaviorPreview) return;
    // Cursor approach is an automatic setup step for pounce/fire actions, not
    // a user-authored step. Existing profiles with that legacy entry still load.
    updateBehavior({ ...behaviorPreview, actions, orderedActions: true, enabled: actions.length > 0 && behaviorPreview.enabled });
  };
  const addAction = (action: PetBehaviorSettings["actions"][number]) => {
    if (!behaviorPreview || routineSteps.includes(action)) return;
    saveRoutineSteps([...routineSteps, action]);
  };
  const moveAction = (index: number, direction: -1 | 1) => {
    if (!behaviorPreview) return;
    const actions = [...routineSteps];
    const next = index + direction;
    if (next < 0 || next >= actions.length) return;
    [actions[index], actions[next]] = [actions[next], actions[index]];
    saveRoutineSteps(actions);
  };
  const removeAction = (index: number) => saveRoutineSteps(routineSteps.filter((_, actionIndex) => actionIndex !== index));
  const removeProfile = async () => {
    if (!profile || !window.confirm(`Delete ${profile.name} and its custom animations?`)) return;
    try {
      if (desktopCharacter === `custom:${profile.id}`) {
        localStorage.setItem("skai.pet.character", "percy");
        setDesktopCharacter("percy");
        window.dispatchEvent(new StorageEvent("storage", { key: "skai.pet.character", newValue: "percy" }));
      }
      await deletePetSpriteProfile(profile.id);
      const next = profiles.filter((item) => item.id !== profile.id);
      setProfiles(next);
      previewPet(next[0]?.id ?? "builtin:percy");
      setLoadError(null);
    } catch {
      setLoadError("Could not remove this profile. Try again.");
    }
  };
  const exportProfile = () => {
    if (!profile) return;
    const url = URL.createObjectURL(new Blob([JSON.stringify(profile, null, 2)], { type: "application/json" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `${profile.name.replace(/[^a-z0-9-_]+/gi, "-").toLowerCase() || "skai-pet"}.json`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return <section className="pet-workshop-page">
    <PageHeader eyebrow="OPTIONAL DESKTOP PET" title="Pets Workshop" description="Pet a companion, try its moves, or give it a spot on your desktop." />
    {loadError && <p className="form-error" role="alert">{loadError}</p>}
    <div className="pet-workshop-overview pet-workshop-overview-v2">
      <section className="pet-workshop-overview-preview" aria-labelledby="pet-preview-heading">
        <div className="pet-workshop-preview-heading">
          <label className="section-kicker" htmlFor="pet-preview-select" id="pet-preview-heading">PREVIEW</label>
          <select id="pet-preview-select" value={selectedId} onChange={(event) => previewPet(event.target.value)}>
            <optgroup label="Skai originals">
              {BUILTIN_PROFILES.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
            </optgroup>
            {profiles.length > 0 && <optgroup label="Custom profiles">
              {profiles.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
            </optgroup>}
          </select>
        </div>
        {activeProfile?.strips.idle
          ? <PetPlayground key={activeProfile.id} profile={activeProfile} idle={activeProfile.strips.idle}
            still={stillPreview} onToggleMotion={() => setStillPreview((value) => !value)} />
          : <div className="pet-workshop-hero-sprite">No idle artwork</div>}
        <p>{profile ? (activeProfile?.strips.idle ? "Custom profile" : "Add an idle animation before using this draft on the desktop.") : "Built-in pet"} · Preview only</p>
        {listState === "loading" && <p role="status">Loading custom profiles…</p>}
        {listState === "ready" && profiles.length === 0 && <p>No custom profiles yet. Create one in the Pet editor.</p>}
        {listState === "error" && <div className="pet-workshop-retry"><span role="alert">Custom profiles couldn’t load. Built-in pets still work.</span><Button variant="secondary" onClick={() => { setListState("loading"); setLoadAttempt((attempt) => attempt + 1); }}>Retry loading</Button></div>}
      </section>
      <section className="pet-workshop-overview-actions" aria-labelledby="pet-desktop-heading">
        <div className="pet-desktop-heading"><p className="section-kicker">DESKTOP OVERLAY</p>
          <div className="pet-assigned-identity">
            {desktopProfile?.strips.idle && <i aria-hidden="true" style={stripPreviewStyle(desktopProfile.strips.idle, 56)} />}
            <h2 id="pet-desktop-heading">{desktopProfile?.name ?? "Saved pet not available"}</h2>
          </div>
          <p>Previewing here doesn’t change your desktop pet.</p></div>
        <Button variant="primary" disabled={!canAssign} onClick={assignPreview}>{desktopCharacter === previewCharacter ? "Selected for desktop" : "Use on desktop"}</Button>
        <label className="pet-workshop-show-toggle"><span><strong>Show on desktop</strong><small>{!overlayAvailable ? "Desktop controls are unavailable here." : !desktopProfile?.strips.idle ? "Assign a pet with idle artwork first." : "You can turn it off at any time."}</small></span><input type="checkbox" checked={petVisible} disabled={!overlayAvailable || (!petVisible && !desktopProfile?.strips.idle)} onChange={(event) => setCompanionVisible(event.target.checked)} /></label>
        {overlayNotice && <p className="form-error" role="alert">{overlayNotice}</p>}
        <div className="pet-workshop-overview-shortcuts"><Button variant="secondary" onClick={() => revealEditor("pet-workshop-library")}>Open Pet editor</Button><Button variant="ghost" onClick={onReturnToWork}>Return to work</Button></div>
      </section>
    </div>
    <details className="pet-workshop-full-editor" open={editorOpen} onToggle={(event) => setEditorOpen(event.currentTarget.open)}>
      <summary><span><strong>Pet editor</strong><small>Sprite frames, behavior, and custom profiles</small></span><span aria-hidden="true">⌄</span></summary>
      <div className="pet-workshop-layout">
      <aside className="pet-workshop-library" id="pet-workshop-library">
        <div className="pet-workshop-create"><label htmlFor="pet-workshop-name">New companion</label><input id="pet-workshop-name" value={newName} onChange={(event) => setNewName(event.target.value)} maxLength={48} placeholder="Name your pet" /><Button variant="primary" onClick={() => void createProfile()}>Create pet</Button><label className="ui-button ui-button-secondary pet-workshop-import"><span>Import profile</span><input type="file" accept="application/json,.json" onChange={(event) => { void importProfile(event.target.files?.[0]); event.currentTarget.value = ""; }} /></label></div>
        <p className="section-kicker pet-workshop-library-label">SKAI ORIGINALS</p><div className="pet-workshop-profile-list" role="group" aria-label="Built-in companions">{BUILTIN_PROFILES.map((item) => <button key={item.id} type="button" className={item.id === selectedId ? "is-active" : ""} aria-pressed={item.id === selectedId} onClick={() => previewPet(item.id)}><span className="pet-workshop-profile-avatar"><i style={stripPreviewStyle(item.strips.idle!)} /></span><span><strong>{item.name}</strong><small>Built-in · 8 states + blink</small></span><b>›</b></button>)}</div>
        <PetGenerationGuide onApprove={createGeneratedProfile} />
        {profiles.length > 0 && <><p className="section-kicker pet-workshop-library-label">YOUR COMPANIONS</p><div className="pet-workshop-profile-list" role="group" aria-label="Custom companions">{profiles.map((item) => <button key={item.id} type="button" className={item.id === selectedId ? "is-active" : ""} aria-pressed={item.id === selectedId} onClick={() => previewPet(item.id)}><span className="pet-workshop-profile-avatar">{item.strips.idle ? <i style={stripPreviewStyle(item.strips.idle)} /> : "✦"}</span><span><strong>{item.name}</strong><small>{Object.keys(item.strips).length} animations · custom pet</small></span><b>›</b></button>)}</div></>}
      </aside>
      <main className="pet-workshop-main">
        {activeProfile && (isBuiltin || behaviorPreview) ? <>
          <header className="pet-workshop-profile-heading"><div><p className="section-kicker">{isBuiltin ? "SKAI ORIGINAL · BUILT-IN REFERENCE" : "COMPANION PROFILE"}</p>{isBuiltin ? <h2>{activeProfile.name}</h2> : <input aria-label="Companion name" value={profile!.name} maxLength={48} onChange={(event) => setProfiles((current) => current.map((item) => item.id === profile!.id ? { ...item, name: event.target.value } : item))} onBlur={() => { const next = profiles.find((item) => item.id === profile!.id); if (next?.name.trim()) void updateProfile({ ...next, name: next.name.trim() }); }} />}<p>{isBuiltin ? "Production sprite strips, frame by frame. This is the artwork shipped with Skai Desktop." : profile?.strips.idle ? "Custom artwork and behavior stay with this profile." : "Draft pet · create its idle strip before using it on the desktop."}</p></div><div>{isBuiltin ? <Button variant="secondary" disabled={saving} onClick={() => void createGeneratedProfile(activeProfile.name + " copy", "", activeProfile.id)}>Fork this pet</Button> : <><Button variant="secondary" onClick={exportProfile}>Export profile</Button><Button variant="ghost" onClick={() => void removeProfile()}>Delete</Button></>}</div></header>
          {!isBuiltin && profile?.referenceImageDataUrl && <div className="pet-generation-reference"><div><strong>Approved concept reference</strong><span>Use this local image while drawing the companion’s animation strips below.</span></div><img src={profile.referenceImageDataUrl} alt={`${profile.name} concept reference`} /></div>}
          {behaviorPreview && <>
          <section className="pet-workshop-behavior">
            <div className="pet-workshop-section-heading"><div><p className="section-kicker">{isBuiltin ? `${activeProfile.name.toLocaleUpperCase()}’S PERSONALITY` : "COMPANION PERSONALITY"}</p><h2>Signature behavior</h2><p>{isBuiltin ? "This pet has its own little routine while resting or wandering." : "Build an ordered routine for this companion using its existing animations."}</p></div><label className="pet-workshop-switch"><input type="checkbox" checked={behaviorPreview.enabled} onChange={(event) => updateBehavior({ ...behaviorPreview, enabled: event.target.checked })} /><span>{behaviorPreview.enabled ? "Enabled" : "Disabled"}</span></label></div>
            {isBuiltin ? <div className="pet-workshop-personality-chip"><strong>{behaviorPreview.actions.map((action) => PET_ACTIONS.find((item) => item.id === action)?.label ?? action).join(" + ") || "No routine selected"}</strong><span>{activeProfile.name === "Blaze" ? "Locks onto a stationary cursor, approaches, then commits to a pounce or a large fire-breath attack." : "Runs occasionally while idle or walking; it pauses during active work, dragging, or reduced motion."}</span></div> : <div className="pet-workshop-routine">
              <div className="pet-workshop-routine-heading"><div><strong>Routine steps</strong><small>Steps play in order. Cursor approach is added automatically before an attack.</small></div></div>
              {routineSteps.length > 0 ? <ol className="pet-workshop-routine-list">{routineSteps.map((action, index) => <li key={action}><span className="pet-workshop-action-number">{String(index + 1).padStart(2, "0")}</span><span>{PET_ACTIONS.find((item) => item.id === action)?.label ?? action}</span><div><button type="button" aria-label={`Move ${action} earlier`} disabled={index === 0} onClick={() => moveAction(index, -1)}>↑</button><button type="button" aria-label={`Move ${action} later`} disabled={index === routineSteps.length - 1} onClick={() => moveAction(index, 1)}>↓</button><button type="button" aria-label={`Remove ${action}`} onClick={() => removeAction(index)}>Remove</button></div></li>)}</ol> : <p className="pet-workshop-routine-empty">No steps yet. Add one below to give this pet a routine.</p>}
              <div className="pet-workshop-routine-add"><span>Add a step</span>{PET_ACTIONS.filter((item) => item.id !== "approach-cursor" && (!item.needsCursor || profile?.name.trim().toLocaleLowerCase() === "blaze") && !routineSteps.includes(item.id)).map((item) => <button key={item.id} type="button" onClick={() => addAction(item.id)}>+ {item.label}</button>)}</div>
            </div>}
            <div className="pet-workshop-behavior-options"><label><input type="checkbox" checked={behaviorPreview.triggerDuringIdle} onChange={(event) => updateBehavior({ ...behaviorPreview, triggerDuringIdle: event.target.checked })} /> While idle</label><label><input type="checkbox" checked={behaviorPreview.triggerDuringWalk} onChange={(event) => updateBehavior({ ...behaviorPreview, triggerDuringWalk: event.target.checked })} /> While walking</label><label className="pet-workshop-interval">Random wait<input type="number" min="10" max="480" value={behaviorPreview.minimumIntervalSeconds} onChange={(event) => { const minimum = Math.max(10, Number(event.target.value)); updateBehavior({ ...behaviorPreview, minimumIntervalSeconds: minimum, maximumIntervalSeconds: Math.max(minimum, behaviorPreview.maximumIntervalSeconds) }); }} /><span>to</span><input type="number" min="10" max="480" value={behaviorPreview.maximumIntervalSeconds} onChange={(event) => { const maximum = Math.max(10, Number(event.target.value)); updateBehavior({ ...behaviorPreview, minimumIntervalSeconds: Math.min(behaviorPreview.minimumIntervalSeconds, maximum), maximumIntervalSeconds: maximum }); }} /><span>seconds · default 30–60</span></label></div>
            {activeProfile.name === "Blaze" && <p className="pet-workshop-safety-note">The fight scene only reads a steady cursor position. It never moves or clicks it, and the expanded effect window passes clicks through.</p>}
          </section>
          <section className="pet-workshop-blink-control"><div><p className="section-kicker">BLINK TIMING · {activeProfile.name.toLocaleUpperCase()}</p><strong>How long should {activeProfile.name} blink?</strong><span>Adjust the timing live. This setting is saved separately for each pet.</span></div><label><input aria-label={`${activeProfile.name} blink duration`} type="range" min={PET_BLINK_DURATION_MIN_MS} max={PET_BLINK_DURATION_MAX_MS} step="10" value={blinkDuration} onChange={(event) => updateBlinkDuration(Number(event.target.value))} /><output>{blinkDuration} ms</output></label></section>
          </>}
          <section className="pet-workshop-animation-section">
            <div className="pet-workshop-section-heading"><div><p className="section-kicker">{isBuiltin ? "SHIPPED ANIMATION CELLS" : "ANIMATION STUDIO"}</p><h2>{isBuiltin ? "How this pet is built" : "Draw every moment"}</h2><p>{isBuiltin ? "Source art at native 256 × 256 resolution · 11 frames · frame 0 and 10 close the loop." : "4–32 cels per strip · transparent background · choose looping or one-shot playback."}</p></div>{!isBuiltin && <label className="ui-button ui-button-secondary pet-workshop-import-strip"><span>Import sprite strip</span><input type="file" accept="image/png,image/webp" onChange={importAnimationStrip} /></label>}</div>
            <div className="pet-workshop-animation-tabs" role="tablist" aria-label="Animations">{(isBuiltin ? PET_ANIMATIONS.filter((item) => BUILTIN_STATES[item.id] || item.id === "blink") : PET_ANIMATIONS).map((animation) => { const strip = animation.id === "blink" ? activeProfile.blink : activeProfile.strips[animation.id]; return <button key={animation.id} type="button" role="tab" aria-selected={selectedAnimation === animation.id} className={selectedAnimation === animation.id ? "is-active" : ""} onClick={() => setSelectedAnimation(animation.id)}>{animation.label}<small>{strip ? `${strip.frameCount ?? (animation.id === "blink" ? 4 : PET_FRAME_COUNT)} frames` : "Empty"}</small></button>; })}</div>
            {!isBuiltin && profile && selectedAnimation !== "blink" && profile.strips[selectedAnimation] && <div className="pet-workshop-playback-controls"><label>Playback speed <input type="range" min="6" max="30" step="1" value={profile.strips[selectedAnimation]!.fps ?? 13} onChange={(event) => { const strip = profile.strips[selectedAnimation]!; void updateProfile({ ...profile, strips: { ...profile.strips, [selectedAnimation]: { ...strip, fps: Number(event.target.value) } } }); }} /><output>{profile.strips[selectedAnimation]!.fps ?? 13} fps</output></label><label className="pet-workshop-loop-toggle"><input type="checkbox" checked={profile.strips[selectedAnimation]!.loop !== false} onChange={(event) => { const strip = profile.strips[selectedAnimation]!; void updateProfile({ ...profile, strips: { ...profile.strips, [selectedAnimation]: { ...strip, loop: event.target.checked } } }); }} /> Loop animation</label></div>}
            <PetFrameEditor key={`${activeProfile.id}-${selectedAnimation}`} strip={selectedAnimation === "blink" ? activeProfile.blink : activeProfile.strips[selectedAnimation]} animation={selectedAnimation} loop={selectedAnimation !== "blink" && profile?.strips[selectedAnimation]?.loop !== false} busy={saving} readOnly={isBuiltin} referenceImage={profile?.referenceImageDataUrl} onSave={(strip) => profile ? selectedAnimation === "blink" ? updateProfile({ ...profile, blink: strip }) : updateProfile({ ...profile, strips: { ...profile.strips, [selectedAnimation]: { ...strip, fps: profile.strips[selectedAnimation]?.fps ?? 13, loop: profile.strips[selectedAnimation]?.loop !== false } } }) : Promise.resolve()} />
          </section>
        </> : <div className="pet-workshop-welcome"><div className="pet-workshop-welcome-mark">✦</div><p className="section-kicker">MAKE IT YOURS</p><h2>Start with a blank canvas</h2><p>Create a custom pet profile or import one to begin drawing 4–32-frame animations and designing its behavior.</p></div>}
      </main>
      </div>
    </details>
  </section>;
}
