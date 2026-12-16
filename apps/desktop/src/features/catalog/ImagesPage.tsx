import { useEffect, useMemo, useRef, useState } from "react";
import { Button, StatusBadge } from "../../components/ui/Primitives";
import type { AgentResponse, ChatAttachment } from "../../../shared/contracts";
import { NavIcon, type NavIconName } from "../../components/ui/NavIcon";
import { createShortcut } from "../../app/viewShortcut";
import { checkWorkflowFormat, checkWorkflowInputs } from "./visualWorkflowPreflight";
import "./ImagesGenerationBrief.css";
import "./ImagesContactSheet.css";
import "./VisualsWorkshopReference.css";

type ImageResult = { id?: string; url: string; fileName: string; mediaType?: "image" | "video" | "audio" | "model"; provider?: ImageProvider; prompt?: string; createdAt?: string; model?: string; seed?: number; width?: number; height?: number; workflow?: string; origin?: "generated" | "edited" | "imported" | "user-authored"; operationId?: string; sha256?: string; availability?: "available" | "unavailable"; unavailableReason?: string };
const imageIdentity = (image: ImageResult) => image.id ?? `${image.operationId ?? image.createdAt ?? "media"}:${image.fileName}`;
type Workflow = { name: string; workflow: string };
type VisualPreset = { id: string; name: string; tool: VisualTool; prompt: string; provider: ImageProvider; workflow: string };
type VisualJob = { id: string; prompt: string; source?: ChatAttachment; options: { provider: ImageProvider; prompt: string; workflow?: string; model?: string; seed?: number; width?: number; height?: number }; status: "queued" | "running" | "completed" | "failed" | "cancelled"; attempts?: number; error?: string };
type VisualCollection = { id: string; name: string; description: string; tags: string[]; projectLink: string; coverUrl?: string; assetUrls: string[]; createdAt: string };
type VisualComment = { id: string; mediaUrl: string; text: string; annotation?: string; createdAt: string };
type WorkflowMode = "generate" | "edit";
type VisualGenerationResult = { status: "completed" } | { status: "cancelled" } | { status: "failed"; error?: string };
type VisualTool = "image" | "edit" | "cutout" | "enhance" | "erase" | "video" | "threeD" | "texture" | "animate" | "character" | "lipsync" | "music" | "extend" | "motion";
type GalleryFilter = "all" | "image" | "video" | "audio" | "model";
const visualTools: Array<{ id: VisualTool; label: string; icon: NavIconName; prompt: string; note: string; comingSoon?: boolean }> = [
  { id: "image", label: "Image", icon: "image", prompt: "Describe the image you want to create…", note: "Create a still image with the local Diffusers engine or a ComfyUI workflow." },
  { id: "video", label: "Video", icon: "video", prompt: "Describe a scene to animate…", note: "Run a local ComfyUI video workflow and review the resulting clips in the Visuals Workshop." },
  { id: "threeD", label: "3D", icon: "model", prompt: "Describe the 3D asset you want to create…", note: "Run a local ComfyUI or connected 3D workflow and organize the resulting assets here." },
  { id: "texture", label: "Texture", icon: "image", prompt: "Describe the texture or material you want to create…", note: "Run a local texture workflow and keep maps together with the source visual." },
  { id: "edit", label: "Edit", icon: "sparkle", prompt: "Describe how to change this image…", note: "Edit a chosen image with local Diffusers or a ComfyUI image workflow." },
  { id: "cutout", label: "Cutout", icon: "close", prompt: "Describe the subject to isolate…", note: "Use a ComfyUI segmentation workflow with an optional source image." },
  { id: "enhance", label: "Enhance", icon: "activity", prompt: "Describe the details to improve…", note: "Use an image restoration or upscaling workflow from your local ComfyUI install." },
  { id: "erase", label: "Erase", icon: "close", prompt: "Describe what to remove…", note: "Use a local inpainting workflow; choose the source image it should edit." },
  { id: "animate", label: "Animate", icon: "activity", prompt: "Describe the motion…", note: "Use a local ComfyUI animation workflow; image-conditioned workflows can use a source image." },
  { id: "character", label: "Character", icon: "model", prompt: "Describe the character and scene…", note: "Use a character generation workflow installed in local ComfyUI." },
  { id: "lipsync", label: "Lipsync", icon: "audio", prompt: "Describe the performance…", note: "Use a local lipsync workflow; its required audio or video inputs must be available to ComfyUI." },
  { id: "music", label: "Music", icon: "audio", prompt: "Describe the music you want to hear…", note: "Music creation is planned for a future Visuals Workshop update.", comingSoon: true },
  { id: "extend", label: "Extend", icon: "arrow-right", prompt: "Describe how the scene should continue…", note: "Use a local ComfyUI video continuation workflow." },
  { id: "motion", label: "Motion", icon: "activity", prompt: "Describe the motion path…", note: "Use a local ComfyUI motion-control workflow." },
];

function checkpointWorkflow(checkpoint: string, mode: WorkflowMode) {
  const base = {
    "1": { class_type: "CheckpointLoaderSimple", inputs: { ckpt_name: checkpoint } },
    "2": { class_type: "CLIPTextEncode", inputs: { text: "{{prompt}}", clip: ["1", 1] } },
    "3": { class_type: "CLIPTextEncode", inputs: { text: "", clip: ["1", 1] } },
  };
  const graph = mode === "generate"
    ? {
      ...base,
      "4": { class_type: "EmptyLatentImage", inputs: { width: 512, height: 512, batch_size: 1 } },
      "5": { class_type: "KSampler", inputs: { seed: "{{seed}}", steps: 20, cfg: 7, sampler_name: "euler", scheduler: "normal", denoise: 1, model: ["1", 0], positive: ["2", 0], negative: ["3", 0], latent_image: ["4", 0] } },
      "6": { class_type: "VAEDecode", inputs: { samples: ["5", 0], vae: ["1", 2] } },
      "7": { class_type: "SaveImage", inputs: { filename_prefix: "Skai", images: ["6", 0] } },
    }
    : {
      ...base,
      "4": { class_type: "LoadImage", inputs: { image: "{{image}}" } },
      "5": { class_type: "VAEEncode", inputs: { pixels: ["4", 0], vae: ["1", 2] } },
      "6": { class_type: "KSampler", inputs: { seed: "{{seed}}", steps: 20, cfg: 7, sampler_name: "euler", scheduler: "normal", denoise: 0.55, model: ["1", 0], positive: ["2", 0], negative: ["3", 0], latent_image: ["5", 0] } },
      "7": { class_type: "VAEDecode", inputs: { samples: ["6", 0], vae: ["1", 2] } },
      "8": { class_type: "SaveImage", inputs: { filename_prefix: "Skai-edit", images: ["7", 0] } },
    };
  return JSON.stringify(graph, null, 2);
}

const maxReopenedImageBytes = 6 * 1024 * 1024;
const visualPresetsKey = "skai.visuals.presets.v1";
const visualJobsKey = "skai.visuals.jobs.v1";
const visualCollectionsKey = "skai.visuals.collections.v1";
const visualCommentsKey = "skai.visuals.comments.v1";

function readVisualPresets(): VisualPreset[] {
  try {
    const value = JSON.parse(localStorage.getItem(visualPresetsKey) ?? "[]") as unknown;
    if (!Array.isArray(value)) return [];
    return value.filter((item): item is VisualPreset => Boolean(item && typeof item === "object"
      && typeof (item as VisualPreset).id === "string" && typeof (item as VisualPreset).name === "string"
      && visualTools.some((tool) => tool.id === (item as VisualPreset).tool && !tool.comingSoon)
      && typeof (item as VisualPreset).prompt === "string" && typeof (item as VisualPreset).workflow === "string"
      && (item as VisualPreset).workflow.length <= 100_000
      && ["comfyui", "diffusers"].includes((item as VisualPreset).provider))).slice(0, 12);
  } catch { return []; }
}

function workflowModelAndSize(workflow: string) {
  let model: string | undefined;
  let width: number | undefined;
  let height: number | undefined;
  let seed: number | undefined;
  try {
    const graph = JSON.parse(workflow) as Record<string, { inputs?: Record<string, unknown> }>;
    for (const node of Object.values(graph)) {
      const inputs = node?.inputs;
      if (!inputs) continue;
      if (!model && typeof inputs.ckpt_name === "string") model = inputs.ckpt_name;
      if (!width && typeof inputs.width === "number") width = inputs.width;
      if (!height && typeof inputs.height === "number") height = inputs.height;
      if (seed === undefined && typeof inputs.seed === "number") seed = inputs.seed;
    }
  } catch { /* Keep metadata optional for a custom workflow that is not plain JSON. */ }
  return { model, width, height, seed };
}

async function imageHistorySource(image: ImageResult): Promise<ChatAttachment> {
  if (image.url.startsWith("data:image/png;base64,") || image.url.startsWith("data:image/jpeg;base64,")) {
    const [, content = ""] = image.url.split(",", 2);
    if (!content || content.length > maxReopenedImageBytes * 2) throw new Error("This saved image is too large to reopen for local editing.");
    return { fileName: image.fileName, mediaType: image.url.slice(5, image.url.indexOf(";")), content };
  }

  let parsed: URL;
  try { parsed = new URL(image.url); } catch { throw new Error("This saved image has an invalid local output URL."); }
  if (!["127.0.0.1", "localhost", "[::1]"].includes(parsed.hostname)) throw new Error("Only images still available from a local runtime can be reopened for editing.");
  const response = await fetch(parsed);
  if (!response.ok) throw new Error(`The local image output is no longer available (${response.status}).`);
  const blob = await response.blob();
  if (blob.size <= 0 || blob.size > maxReopenedImageBytes) throw new Error("The local image output is too large to reopen for editing.");
  if (blob.type !== "image/png" && blob.type !== "image/jpeg") throw new Error("The local image output is not a supported PNG or JPEG.");
  return { fileName: image.fileName, mediaType: blob.type, content: await blobToBase64(blob) };
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => { const value = String(reader.result ?? ""); resolve(value.slice(value.indexOf(",") + 1)); };
    reader.onerror = () => reject(reader.error ?? new Error("The local image output could not be read."));
    reader.readAsDataURL(blob);
  });
}

function isLoopbackOutput(url: string) {
  try {
    const parsed = new URL(url);
    return ["127.0.0.1", "localhost", "[::1]"].includes(parsed.hostname);
  } catch { return false; }
}

function SavedMediaPreview({ image, inGallery, endpoint, onCheckComfy, onAvailabilityChange }: { image: ImageResult; inGallery: boolean; endpoint: string; onCheckComfy: () => void; onAvailabilityChange?: (available: boolean) => void }) {
  const localComfyOutput = image.mediaType !== "model" && image.provider === "comfyui" && isLoopbackOutput(image.url);
  const [unavailable, setUnavailable] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const timeoutRef = useRef<number | null>(null);
  useEffect(() => {
    if (image.availability === "unavailable") { setUnavailable(true); onAvailabilityChange?.(false); return; }
    setUnavailable(false);
    if (!localComfyOutput) return;
    timeoutRef.current = window.setTimeout(() => { setUnavailable(true); onAvailabilityChange?.(false); }, 15_000);
    return () => { if (timeoutRef.current !== null) window.clearTimeout(timeoutRef.current); };
  }, [image.url, image.availability, localComfyOutput, attempt]);

  const ready = () => {
    if (timeoutRef.current !== null) window.clearTimeout(timeoutRef.current);
    timeoutRef.current = null;
    setUnavailable(false);
    onAvailabilityChange?.(true);
  };
  const failed = () => {
    if (timeoutRef.current !== null) window.clearTimeout(timeoutRef.current);
    timeoutRef.current = null;
    setUnavailable(true);
    onAvailabilityChange?.(false);
  };

  if (image.availability === "unavailable" || unavailable) return <div className={`visuals-offline-preview${inGallery ? " is-gallery" : ""}`} role="status" aria-live="polite">
    <strong>{image.availability === "unavailable" ? "Saved output unavailable" : localComfyOutput ? "Saved preview unavailable" : "Saved media unavailable"}</strong>
    <span>{image.availability === "unavailable" ? image.unavailableReason ?? "This saved output is retained without a preview." : localComfyOutput ? `Start ComfyUI at ${endpoint || "the configured local endpoint"} to load this output.` : "This saved media file could not be decoded on this device."}</span>
    {!inGallery && localComfyOutput && <Button variant="secondary" type="button" onClick={() => { setAttempt((value) => value + 1); onCheckComfy(); }}>Check ComfyUI</Button>}
  </div>;

  const className = inGallery ? "visuals-gallery-media" : "visuals-output-media";
  if (image.mediaType === "video") return <video key={attempt} className={className} src={image.url} muted={inGallery} controls={!inGallery} playsInline preload={inGallery ? "metadata" : "auto"} aria-label={image.fileName} onLoadedMetadata={ready} onCanPlay={ready} onError={failed} />;
  if (image.mediaType === "audio") return inGallery
    ? <span className="visuals-gallery-audio"><NavIcon name="audio" /></span>
    : <div className="visuals-audio-output"><NavIcon name="audio" /><strong>{image.fileName}</strong><audio key={attempt} src={image.url} controls preload="metadata" aria-label={`Play ${image.fileName}`} onLoadedMetadata={ready} onError={failed} /></div>;
  if (image.mediaType === "model") return inGallery
    ? <span className="visuals-gallery-audio"><NavIcon name="model" /></span>
    : <div className="visuals-model-output"><NavIcon name="model" /><strong>3D model ready</strong><span>{image.fileName}</span></div>;
  return <img key={attempt} className={className} src={image.url} alt={image.fileName} onLoad={ready} onError={failed} />;
}

type ImageProvider = "comfyui" | "diffusers";
type ImageRuntime = { workerAvailable: boolean; dependenciesAvailable: boolean; backgroundRemovalAvailable?: boolean; pythonCommand: string; status: string; message: string };
type ImageRuntimeInstall = { id: string; status: string; progress: string[]; error?: string | null };
type GenerationBrief = { subject: string; composition: string; style: string; motion: string; exclusions: string; constraints: string };

function readVisualJobs(): VisualJob[] {
  try {
    const value = JSON.parse(localStorage.getItem(visualJobsKey) ?? "[]") as unknown;
    if (!Array.isArray(value)) return [];
    return value.filter((item): item is VisualJob => {
      if (!item || typeof item !== "object") return false;
      const job = item as VisualJob;
      const options = job.options;
      return typeof job.id === "string" && job.id.length <= 100
        && typeof job.prompt === "string" && job.prompt.length <= 8_000
        && ["queued", "running", "completed", "failed", "cancelled"].includes(job.status)
        && Boolean(options && typeof options === "object" && ["comfyui", "diffusers"].includes(options.provider)
          && typeof options.prompt === "string" && options.prompt.length <= 8_000
          && (options.workflow === undefined || (typeof options.workflow === "string" && options.workflow.length <= 100_000)));
    }).slice(-12).map((job) => job.status === "running"
      ? { ...job, status: "failed" as const, error: "Skai closed before this generation finished. Review the job and retry." }
      : job);
  } catch { return []; }
}

function readVisualCollections(): VisualCollection[] {
  try {
    const value = JSON.parse(localStorage.getItem(visualCollectionsKey) ?? "[]") as unknown;
    if (!Array.isArray(value)) return [];
    return value.filter((item): item is VisualCollection => Boolean(item && typeof item === "object"
      && typeof (item as VisualCollection).id === "string" && typeof (item as VisualCollection).name === "string"
      && typeof (item as VisualCollection).description === "string" && Array.isArray((item as VisualCollection).tags)
      && (item as VisualCollection).tags.every((tag) => typeof tag === "string")
      && typeof (item as VisualCollection).projectLink === "string" && Array.isArray((item as VisualCollection).assetUrls)
      && (item as VisualCollection).assetUrls.every((url) => typeof url === "string") && typeof (item as VisualCollection).createdAt === "string"))
      .slice(0, 24);
  } catch { return []; }
}

function readVisualComments(): VisualComment[] {
  try {
    const value = JSON.parse(localStorage.getItem(visualCommentsKey) ?? "[]") as unknown;
    if (!Array.isArray(value)) return [];
    return value.filter((item): item is VisualComment => Boolean(item && typeof item === "object"
      && typeof (item as VisualComment).id === "string" && typeof (item as VisualComment).mediaUrl === "string"
      && typeof (item as VisualComment).text === "string" && (item as VisualComment).text.length <= 1_000
      && ((item as VisualComment).annotation === undefined || typeof (item as VisualComment).annotation === "string")
      && typeof (item as VisualComment).createdAt === "string")).slice(-120);
  } catch { return []; }
}

export function ImagesPage({ provider, endpoint, prompt, workflow, threeDWorkflow = "", busy, cancelRequested, progress, images, historySaveErrors, onRetryHistorySave, onChange, onGenerate, onGenerate3D, onCancel, onImportWorkflow, onPickSourceImage }: { provider: string; endpoint: string; prompt: string; workflow: string; threeDWorkflow?: string; busy: boolean; cancelRequested: boolean; progress: string[]; images: ImageResult[]; historySaveErrors: Record<string, string>; onRetryHistorySave: (operationId: string) => Promise<boolean>; onChange: (key: "endpoint" | "prompt" | "workflow" | "threeDWorkflow" | "provider", value: string) => void; onGenerate: (source?: ChatAttachment, options?: { provider: ImageProvider; prompt: string; workflow?: string; model?: string; seed?: number; width?: number; height?: number }) => Promise<VisualGenerationResult>; onGenerate3D: (source: ChatAttachment | undefined, prompt: string, workflow: string) => Promise<boolean>; onCancel: () => Promise<boolean>; onImportWorkflow: () => Promise<Workflow | null>; onPickSourceImage: () => Promise<ChatAttachment | null> }) {
  const selectedProvider: ImageProvider = provider === "diffusers" ? "diffusers" : "comfyui";
  const [activeTool, setActiveTool] = useState<VisualTool>(() => {
    const stored = localStorage.getItem("skai.visuals.tool");
    return visualTools.some((item) => item.id === stored && !item.comingSoon) ? stored as VisualTool : "image";
  });
  const [gallerySearch, setGallerySearch] = useState("");
  const [workflowSettingsOpen, setWorkflowSettingsOpen] = useState(false);
  const workflowSummaryRef = useRef<HTMLElement>(null);
  const [toolsMenuOpen, setToolsMenuOpen] = useState(false);
  const [toolWorkflows, setToolWorkflows] = useState<Record<string, string>>(() => {
    try {
      const value = JSON.parse(localStorage.getItem("skai.visuals.workflows") ?? "{}") as unknown;
      return value && typeof value === "object" && !Array.isArray(value)
        ? Object.fromEntries(Object.entries(value).filter((item): item is [string, string] => typeof item[1] === "string").slice(0, visualTools.length))
        : {};
    } catch { return {}; }
  });
  const activeToolDetails = visualTools.find((item) => item.id === activeTool) ?? visualTools[0];
  const usesBuiltInImageEngine = activeTool === "image" || activeTool === "edit";
  const generationProvider: ImageProvider = usesBuiltInImageEngine ? selectedProvider : "comfyui";
  const [selectedImage, setSelectedImage] = useState<ImageResult | null>(null);
  const [selectedImageDecode, setSelectedImageDecode] = useState<{ identity: string; available: boolean } | null>(null);
  const [localMedia, setLocalMedia] = useState<ImageResult[]>([]);
  const localMediaInputRef = useRef<HTMLInputElement>(null);
  const [galleryFilter, setGalleryFilter] = useState<GalleryFilter>("all");
  const preserveImageSelectionRef = useRef(false);
  const [workflowName, setWorkflowName] = useState("");
  const [selectedWorkflowName, setSelectedWorkflowName] = useState("");
  const [importingWorkflow, setImportingWorkflow] = useState(false);
  const [workflowError, setWorkflowError] = useState<string | null>(null);
  const [checkpoints, setCheckpoints] = useState<string[]>([]);
  const [checkpoint, setCheckpoint] = useState("");
  const [discoveringCheckpoints, setDiscoveringCheckpoints] = useState(false);
  const [threeDProbe, setThreeDProbe] = useState<{ endpoint: string; phase: "checking" | "ready" | "failed"; missing?: number; error?: string } | null>(null);
  const threeDProbeVersion = useRef(0);
  const threeDEndpoint = endpoint.trim();
  const threeDEndpointValid = (() => {
    try {
      const url = new URL(threeDEndpoint);
      return ["http:", "https:"].includes(url.protocol) && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname) && !url.username && !url.password;
    } catch { return false; }
  })();
  const threeDStatus = threeDProbe?.endpoint === threeDEndpoint ? threeDProbe : null;
  const [importing3DWorkflow, setImporting3DWorkflow] = useState(false);
  const [sourceImage, setSourceImage] = useState<ChatAttachment | null>(null);
  const [selectingImage, setSelectingImage] = useState(false);
  const [reopeningImage, setReopeningImage] = useState(false);
  const [comparisonOpen, setComparisonOpen] = useState(false);
  const [contactSheetOpen, setContactSheetOpen] = useState(false);
  const [contactSelection, setContactSelection] = useState<string[]>([]);
  const [collections, setCollections] = useState<VisualCollection[]>(readVisualCollections);
  const [selectedCollectionId, setSelectedCollectionId] = useState("");
  const [collectionName, setCollectionName] = useState("");
  const [collectionDescription, setCollectionDescription] = useState("");
  const [collectionTags, setCollectionTags] = useState("");
  const [collectionProjectLink, setCollectionProjectLink] = useState("");
  const [visualComments, setVisualComments] = useState<VisualComment[]>(readVisualComments);
  const [commentText, setCommentText] = useState("");
  const [commentAnnotation, setCommentAnnotation] = useState("");
  const [savedPresets, setSavedPresets] = useState<VisualPreset[]>(readVisualPresets);
  const [batchSize, setBatchSize] = useState(1);
  const [seedLocked, setSeedLocked] = useState(() => localStorage.getItem("skai.visuals.seedLocked") === "true");
  const [lockedSeed, setLockedSeed] = useState(() => {
    const parsed = Number(localStorage.getItem("skai.visuals.lockedSeed"));
    return Number.isSafeInteger(parsed) && parsed >= 0 ? parsed : 42;
  });
  const [variation, setVariation] = useState(() => {
    const parsed = Number(localStorage.getItem("skai.visuals.variation"));
    return Number.isFinite(parsed) ? Math.min(100, Math.max(0, parsed)) : 0;
  });
  const [generationBrief, setGenerationBrief] = useState<GenerationBrief>({ subject: "", composition: "", style: "", motion: "", exclusions: "", constraints: "" });
  const [generationBriefOpen, setGenerationBriefOpen] = useState(false);
  const [visualJobs, setVisualJobs] = useState<VisualJob[]>(readVisualJobs);
  const visualJobsRef = useRef<VisualJob[]>(visualJobs);
  const queueRunnerRef = useRef(false);
  const [activeVisualJobId, setActiveVisualJobId] = useState<string | null>(null);
  const [presetName, setPresetName] = useState("");
  const [selectedPresetId, setSelectedPresetId] = useState("");
  const [imageRuntime, setImageRuntime] = useState<ImageRuntime | null>(null);
  const [imageRuntimeProbe, setImageRuntimeProbe] = useState<"checking" | "verified" | "unavailable">("checking");
  const imageRuntimeProbeBusy = useRef(false);
  const [imageRuntimeInstall, setImageRuntimeInstall] = useState<ImageRuntimeInstall | null>(null);
  const [imageRuntimeBusy, setImageRuntimeBusy] = useState(false);
  const [storageEstimate, setStorageEstimate] = useState<{ usage?: number; quota?: number }>({});
  const [savedWorkflows, setSavedWorkflows] = useState<Workflow[]>(() => {
    try {
      const value = JSON.parse(localStorage.getItem("skai.image.workflows") ?? "[]") as unknown;
      return Array.isArray(value) ? value.filter((item): item is Workflow => Boolean(item && typeof item === "object" && typeof (item as { name?: unknown }).name === "string" && typeof (item as { workflow?: unknown }).workflow === "string")).slice(0, 12) : [];
    } catch { return []; }
  });
  useEffect(() => { localStorage.setItem("skai.image.workflows", JSON.stringify(savedWorkflows)); }, [savedWorkflows]);
  useEffect(() => { localStorage.setItem(visualPresetsKey, JSON.stringify(savedPresets)); }, [savedPresets]);
  useEffect(() => { localStorage.setItem(visualJobsKey, JSON.stringify(visualJobs)); }, [visualJobs]);
  useEffect(() => { localStorage.setItem(visualCollectionsKey, JSON.stringify(collections)); }, [collections]);
  useEffect(() => { localStorage.setItem(visualCommentsKey, JSON.stringify(visualComments)); }, [visualComments]);
  useEffect(() => { localStorage.setItem("skai.visuals.seedLocked", String(seedLocked)); }, [seedLocked]);
  useEffect(() => { localStorage.setItem("skai.visuals.lockedSeed", String(lockedSeed)); }, [lockedSeed]);
  useEffect(() => { localStorage.setItem("skai.visuals.variation", String(variation)); }, [variation]);
  useEffect(() => { void refreshImageRuntime(); }, []);
  useEffect(() => { void navigator.storage?.estimate().then((estimate) => setStorageEstimate({ usage: estimate.usage, quota: estimate.quota })).catch(() => undefined); }, [localMedia.length, images.length, visualComments.length]);
  useEffect(() => {
    setToolWorkflows((current) => {
      if (current[activeTool] === workflow) return current;
      const next = { ...current, [activeTool]: workflow };
      localStorage.setItem("skai.visuals.workflows", JSON.stringify(next));
      return next;
    });
  }, [activeTool, workflow]);
  const promptRecipes = [
    { title: "Product scene", prompt: "A clean studio product photograph with soft directional light, subtle shadows, and a refined editorial backdrop." },
    { title: "Character portrait", prompt: "A cinematic character portrait with expressive lighting, detailed materials, and a calm atmospheric background." },
    { title: "Concept landscape", prompt: "A wide concept-art landscape with layered depth, dramatic natural light, and a strong visual focal point." },
  ];
  const refreshImageRuntime = async () => {
    if (imageRuntimeProbeBusy.current) return;
    imageRuntimeProbeBusy.current = true;
    setImageRuntimeProbe("checking");
    setImageRuntime(null);
    try {
      const response: AgentResponse | undefined = await window.skaiAgent?.request("image.runtime.status");
      const result = response?.result as ImageRuntime | undefined;
      if (!response?.ok || typeof result?.dependenciesAvailable !== "boolean" || typeof result.workerAvailable !== "boolean") {
        setImageRuntimeProbe("unavailable");
        return;
      }
      setImageRuntime(result);
      setImageRuntimeProbe("verified");
    } catch {
      setImageRuntimeProbe("unavailable");
    } finally {
      imageRuntimeProbeBusy.current = false;
    }
  };
  const imageRuntimeReady = imageRuntimeProbe === "verified" && !!imageRuntime?.workerAvailable && !!imageRuntime.dependenciesAvailable;
  const imageRuntimeNeedsSetup = imageRuntimeProbe === "verified" && !!imageRuntime?.workerAvailable && !imageRuntime.dependenciesAvailable;
  const imageRuntimeLabel = imageRuntimeReady ? "Local runtime ready" : imageRuntimeNeedsSetup ? "Runtime setup needed" : imageRuntimeProbe === "verified" ? "Image worker missing" : imageRuntimeProbe === "checking" ? "Checking local runtime" : "Runtime status unavailable";
  const imageRuntimeDetail = imageRuntimeProbe === "verified" && imageRuntime?.message ? imageRuntime.message : imageRuntimeProbe === "checking" ? "Checking the optional image runtime." : "Skai could not verify the local image runtime. Check again before installing or generating.";
  const refresh3DModels = async () => {
    if (!threeDEndpointValid) return;
    const version = ++threeDProbeVersion.current;
    setThreeDProbe({ endpoint: threeDEndpoint, phase: "checking" });
    try {
      const response: AgentResponse | undefined = await window.skaiAgent?.request("image.3d.models.list", { endpoint: threeDEndpoint });
      const result = response?.result as { comfyUiReachable?: boolean; missing?: unknown[] } | undefined;
      if (!response?.ok || result?.comfyUiReachable !== true || !Array.isArray(result.missing)) {
        throw new Error(response?.error?.message ?? "ComfyUI model inventory is unavailable.");
      }
      if (version === threeDProbeVersion.current) setThreeDProbe({ endpoint: threeDEndpoint, phase: "ready", missing: result.missing.length });
    } catch (error) {
      if (version === threeDProbeVersion.current) setThreeDProbe({ endpoint: threeDEndpoint, phase: "failed", error: error instanceof Error ? error.message : "ComfyUI is unavailable." });
    }
  };
  useEffect(() => {
    if (activeTool !== "threeD") { setThreeDProbe(null); return; }
    if (threeDEndpointValid) void refresh3DModels();
    else setThreeDProbe(null);
    return () => { threeDProbeVersion.current += 1; };
  }, [activeTool, threeDEndpoint]);
  const import3DWorkflow = async () => {
    setImporting3DWorkflow(true); setWorkflowError(null);
    try { const imported = await onImportWorkflow(); if (imported) onChange("threeDWorkflow", imported.workflow); }
    catch (error) { setWorkflowError(error instanceof Error ? error.message : "The 3D ComfyUI API workflow could not be imported."); }
    finally { setImporting3DWorkflow(false); }
  };
  const openComfySetup = () => {
    try {
      const parsed = new URL(endpoint.trim());
      if (!["127.0.0.1", "localhost", "[::1]"].includes(parsed.hostname) || !["http:", "https:"].includes(parsed.protocol)) throw new Error("Use your local ComfyUI address in the settings.");
      window.open(parsed.toString(), "_blank", "noopener,noreferrer");
    } catch (error) { setWorkflowError(error instanceof Error ? error.message : "Enter a valid local ComfyUI address first."); }
  };
  const installImageRuntime = async () => { if (!imageRuntimeNeedsSetup || imageRuntimeBusy || imageRuntimeInstall?.status === "running") return; setImageRuntimeBusy(true); setWorkflowError(null); try { const response = await window.skaiAgent?.request("image.runtime.install.start"); if (!response?.ok) throw new Error(response?.error?.message ?? "Local image runtime setup could not start."); let session = response.result as ImageRuntimeInstall; setImageRuntimeInstall(session); for (let attempt = 0; attempt < 1800 && session.status === "running"; attempt += 1) { await new Promise((resolve) => window.setTimeout(resolve, 1000)); const status = await window.skaiAgent?.request("image.runtime.install.status", { id: session.id }); if (!status?.ok) throw new Error(status?.error?.message ?? "Local image runtime setup status was unavailable."); session = status.result as ImageRuntimeInstall; setImageRuntimeInstall(session); } if (session.status === "failed") throw new Error(session.error ?? "Local image runtime setup failed."); await refreshImageRuntime(); } catch (error) { setWorkflowError(error instanceof Error ? error.message : "Local image runtime setup failed."); } finally { setImageRuntimeBusy(false); } };
  const cancelImageRuntimeInstall = async () => { if (!imageRuntimeInstall?.id) return; const response = await window.skaiAgent?.request("image.runtime.install.cancel", { id: imageRuntimeInstall.id }); if (response?.ok) setImageRuntimeInstall(response.result as ImageRuntimeInstall); };
  const briefPrompt = [prompt.trim(), generationBrief.subject && `Subject: ${generationBrief.subject.trim()}`, generationBrief.composition && `Composition: ${generationBrief.composition.trim()}`, generationBrief.style && `Style and lighting: ${generationBrief.style.trim()}`, generationBrief.motion && `Motion: ${generationBrief.motion.trim()}`, generationBrief.exclusions && `Avoid: ${generationBrief.exclusions.trim()}`, generationBrief.constraints && `Output constraints: ${generationBrief.constraints.trim()}`].filter(Boolean).join("\n");
  const selectedComfyGraph = activeTool === "threeD" ? threeDWorkflow : workflow;
  const formatIssue = useMemo(
    () => generationProvider === "comfyui" ? checkWorkflowFormat(selectedComfyGraph) : null,
    [generationProvider, selectedComfyGraph],
  );
  const graphIssue = generationProvider === "comfyui"
    ? formatIssue ?? checkWorkflowInputs(selectedComfyGraph, Boolean(sourceImage), activeTool !== "threeD")
    : null;
  const readiness = busy ? { label: "Generating", tone: "warning" as const, detail: "Processing the selected workflow." }
    : activeTool === "threeD"
      ? !threeDEndpointValid ? { label: "Local endpoint required", tone: "warning" as const, detail: "Set a valid local ComfyUI address in Settings." }
        : threeDStatus?.phase === "failed" ? { label: "ComfyUI unavailable", tone: "warning" as const, detail: threeDStatus.error }
          : threeDStatus?.phase !== "ready" ? { label: "Checking ComfyUI", tone: "neutral" as const, detail: "Checking this local endpoint before enabling generation." }
            : graphIssue ? { ...graphIssue, tone: "warning" as const }
              : { label: "Endpoint reachable", tone: "neutral" as const, detail: "ComfyUI still needs to check the models and nodes in this workflow when you submit it." }
      : generationProvider === "comfyui" && formatIssue && selectedComfyGraph.trim() ? { ...formatIssue, tone: "warning" as const }
        : !briefPrompt ? { label: "Prompt required", tone: "warning" as const, detail: "Describe what you want to create." }
          : generationProvider === "diffusers"
            ? imageRuntimeReady ? { label: "Ready", tone: "success" as const, detail: sourceImage ? "Stable Diffusion Turbo will edit this image locally." : "Stable Diffusion Turbo will run on this computer." }
              : { label: imageRuntimeLabel, tone: "warning" as const, detail: imageRuntimeDetail }
            : !endpoint.trim() ? { label: "Endpoint required", tone: "warning" as const, detail: "Add the address of your local ComfyUI instance." }
              : graphIssue ? { ...graphIssue, tone: "warning" as const }
                : { label: "Inputs checked", tone: "neutral" as const, detail: "ComfyUI still needs to check the models and nodes in this workflow when you submit it." };
  const saveWorkflow = () => { const name = workflowName.trim(); if (!name || !workflow.trim()) return; const savedName = name.slice(0, 80); setSavedWorkflows((current) => [{ name: savedName, workflow }, ...current.filter((item) => item.name !== savedName)].slice(0, 12)); setSelectedWorkflowName(savedName); setWorkflowName(""); };
  const discoverCheckpoints = async () => { if (discoveringCheckpoints) return; setDiscoveringCheckpoints(true); setWorkflowError(null); try { const response: AgentResponse | undefined = await window.skaiAgent?.request("image.models.list", { endpoint }); if (!response?.ok) throw new Error(response?.error?.message ?? "The local ComfyUI checkpoint list is unavailable."); const checkpointValue = (response.result as { checkpoints?: unknown }).checkpoints; const discovered = Array.isArray(checkpointValue) ? checkpointValue.filter((value: unknown): value is string => typeof value === "string") : []; setCheckpoints(discovered); setCheckpoint((current) => discovered.includes(current) ? current : discovered[0] ?? ""); if (discovered.length === 0) setWorkflowError("ComfyUI is reachable, but it reported no installed checkpoints."); } catch (error) { setCheckpoints([]); setCheckpoint(""); setWorkflowError(error instanceof Error ? error.message : "Local checkpoints could not be discovered."); } finally { setDiscoveringCheckpoints(false); } };
  const buildWorkflow = (mode: WorkflowMode) => { if (!checkpoint) { setWorkflowError("Discover and select a local checkpoint first."); return; } const kind = mode === "edit" ? "Image edit" : "Text to image"; const name = `${kind} · ${checkpoint}`.slice(0, 80); const built = checkpointWorkflow(checkpoint, mode); setSavedWorkflows((current) => [{ name, workflow: built }, ...current.filter((item) => item.name !== name)].slice(0, 12)); setSelectedWorkflowName(name); setWorkflowName(name); setWorkflowError(null); onChange("workflow", built); };
  const importWorkflow = async () => { setWorkflowError(null); setImportingWorkflow(true); try { const imported = await onImportWorkflow(); if (!imported) return; setSavedWorkflows((current) => [{ name: imported.name, workflow: imported.workflow }, ...current.filter((item) => item.name !== imported.name)].slice(0, 12)); setSelectedWorkflowName(imported.name); setWorkflowName(imported.name); onChange("workflow", imported.workflow); } catch (error) { setWorkflowError(error instanceof Error ? error.message : "The workflow could not be imported."); } finally { setImportingWorkflow(false); } };
  const useHistoryImageForEdit = async () => {
    if (!selectedImage || reopeningImage) return;
    preserveImageSelectionRef.current = true;
    setReopeningImage(true);
    setWorkflowError(null);
    try {
      setSourceImage(await imageHistorySource(selectedImage));
      setSelectedImage(null);
      chooseTool("edit");
    } catch (error) {
      setWorkflowError(error instanceof Error ? error.message : "The saved local image could not be reopened for editing.");
    } finally { setReopeningImage(false); }
  };
  const chooseTool = (tool: VisualTool) => {
    if (tool !== "edit") preserveImageSelectionRef.current = false;
    const nextWorkflow = toolWorkflows[tool] ?? ((tool === "image" || tool === "edit") ? workflow : "");
    setActiveTool(tool);
    localStorage.setItem("skai.visuals.tool", tool);
    onChange("workflow", nextWorkflow);
    const selected = savedWorkflows.find((item) => item.workflow === nextWorkflow);
    setSelectedWorkflowName(selected?.name ?? "");
    setWorkflowName(selected?.name ?? "");
    setWorkflowSettingsOpen(tool !== "image" && tool !== "edit");
  };
  useEffect(() => createShortcut.listen((tool) => {
    if (tool === "plannedMusic") setToolsMenuOpen(true);
    else {
      setToolsMenuOpen(false);
      chooseTool(tool);
    }
  }));
  const setToolWorkflow = (value: string) => {
    setWorkflowError(null);
    setSelectedWorkflowName("");
    onChange("workflow", value);
  };
  const saveVisualPreset = () => {
    const name = presetName.trim().slice(0, 80);
    if (!name || workflow.length > 100_000) return;
    const preset: VisualPreset = { id: crypto.randomUUID(), name, tool: activeTool, prompt, provider: selectedProvider, workflow };
    setSavedPresets((current) => [preset, ...current.filter((item) => item.name.toLocaleLowerCase() !== name.toLocaleLowerCase())].slice(0, 12));
    setSelectedPresetId(preset.id);
    setPresetName("");
  };
  const applyVisualPreset = (preset: VisualPreset) => {
    setSelectedPresetId(preset.id);
    setActiveTool(preset.tool);
    localStorage.setItem("skai.visuals.tool", preset.tool);
    onChange("provider", preset.provider);
    onChange("workflow", preset.workflow);
    onChange("prompt", preset.prompt);
    const saved = savedWorkflows.find((item) => item.workflow === preset.workflow);
    setSelectedWorkflowName(saved?.name ?? "");
    setWorkflowName(saved?.name ?? "");
    setWorkflowSettingsOpen(preset.provider === "comfyui" && Boolean(preset.workflow.trim()));
  };
  const mediaTypeOf = (image: ImageResult) => image.mediaType ?? "image";
  const provenanceOf = (image: ImageResult) => image.origin ?? (localMedia.includes(image) ? "imported" : image.provider ? "generated" : "user-authored");
  const allGalleryImages = [...localMedia, ...images];
  const collectionSource = selectedCollectionId ? allGalleryImages.filter((image) => collections.find((collection) => collection.id === selectedCollectionId)?.assetUrls.includes(image.url)) : allGalleryImages;
  const galleryImages = galleryFilter === "all" ? collectionSource : collectionSource.filter((image) => mediaTypeOf(image) === galleryFilter);
  const contactSheetImages = galleryImages.filter((image) => contactSelection.includes(image.url));
  const toggleContactSelection = (image: ImageResult) => setContactSelection((current) => current.includes(image.url) ? current.filter((url) => url !== image.url) : [...current, image.url].slice(-6));
  const saveCollection = () => {
    if (!collectionName.trim() || contactSheetImages.length === 0) return;
    const normalizedName = collectionName.trim().replace(/\s+/g, " ").slice(0, 80);
    const collection: VisualCollection = { id: crypto.randomUUID(), name: normalizedName, description: collectionDescription.trim().slice(0, 400), tags: collectionTags.split(",").map((tag) => tag.trim()).filter(Boolean).slice(0, 12), projectLink: collectionProjectLink.trim().slice(0, 240), coverUrl: contactSheetImages[0]?.url, assetUrls: contactSheetImages.map((image) => image.url), createdAt: new Date().toISOString() };
    setCollections((current) => [collection, ...current.filter((item) => item.name.toLocaleLowerCase() !== normalizedName.toLocaleLowerCase())].slice(0, 24));
    setSelectedCollectionId(collection.id); setCollectionName(""); setCollectionDescription(""); setCollectionTags(""); setCollectionProjectLink("");
  };
  const selectedMediaComments = selectedImage ? visualComments.filter((comment) => comment.mediaUrl === selectedImage.url) : [];
  const saveVisualComment = () => {
    if (!selectedImage || !commentText.trim()) return;
    const comment: VisualComment = { id: crypto.randomUUID(), mediaUrl: selectedImage.url, text: commentText.trim().slice(0, 1_000), annotation: commentAnnotation.trim().slice(0, 120) || undefined, createdAt: new Date().toISOString() };
    setVisualComments((current) => [...current, comment].slice(-120));
    setCommentText("");
    setCommentAnnotation("");
  };
  const removeVisualComment = (id: string) => setVisualComments((current) => current.filter((comment) => comment.id !== id));
  const importLocalMedia = async (files: FileList | null) => {
    if (!files?.length) return;
    const supported = [...files].filter((file) => /^(image|video|audio)\//.test(file.type)).slice(0, 6);
    const imported: ImageResult[] = [];
    for (const file of supported) {
      if (file.size > 12 * 1024 * 1024) continue;
      const url = await new Promise<string>((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(String(reader.result ?? "")); reader.onerror = () => reject(reader.error ?? new Error("The media file could not be read.")); reader.readAsDataURL(file); });
      if (!url) continue;
      imported.push({ url, fileName: file.name, mediaType: file.type.startsWith("video/") ? "video" : file.type.startsWith("audio/") ? "audio" : "image", createdAt: new Date().toISOString(), provider: selectedProvider, origin: "imported" });
    }
    if (imported.length) { setLocalMedia((current) => [...imported, ...current].slice(0, 12)); setSelectedImage(imported[0]); preserveImageSelectionRef.current = true; }
  };
  const checkComfyFromPreview = () => { setWorkflowSettingsOpen(true); void discoverCheckpoints(); };
  const renderMedia = (image: ImageResult, inGallery = false, onAvailabilityChange?: (available: boolean) => void) => <SavedMediaPreview key={`${imageIdentity(image)}:${image.url}:${inGallery ? "gallery" : "detail"}`} image={image} inGallery={inGallery} endpoint={endpoint} onCheckComfy={checkComfyFromPreview} onAvailabilityChange={onAvailabilityChange} />;
  const selectedImageAvailable = Boolean(selectedImage && selectedImage.availability !== "unavailable" && selectedImageDecode?.identity === imageIdentity(selectedImage) && selectedImageDecode.available);
  const sourceImageUrl = sourceImage?.mediaType && sourceImage.content
    ? `data:${sourceImage.mediaType};base64,${sourceImage.content}`
    : null;
  const pendingVisualJobs = visualJobs.filter((job) => job.status === "queued" || job.status === "running").length;
  const availableVisualJobSlots = Math.max(0, 8 - pendingVisualJobs);
  const workflowValidation = (() => {
    const issues: string[] = [];
    if (!briefPrompt) issues.push("Add a prompt before queueing.");
    if (generationProvider === "diffusers") {
      if (!imageRuntimeReady) issues.push(imageRuntimeDetail);
    } else {
      if (!endpoint.trim()) issues.push("Add the local ComfyUI endpoint.");
      if (graphIssue) issues.push(graphIssue.detail);
    }
    if (storageEstimate.usage && storageEstimate.quota && storageEstimate.usage / storageEstimate.quota > 0.95) issues.push("Local storage is nearly full; clear media history before queueing.");
    return issues;
  })();
  const canGenerate = activeTool !== "threeD" && workflowValidation.length === 0;
  const canGenerate3D = Boolean(threeDStatus?.phase === "ready" && threeDEndpointValid && !graphIssue);
  useEffect(() => { if (!preserveImageSelectionRef.current) setSelectedImage(images[0] ?? null); }, [images]);
  const updateVisualJobs = (update: (current: VisualJob[]) => VisualJob[]) => {
    const next = update(visualJobsRef.current);
    while (next.length > 12) {
      const removable = next.findIndex((job) => job.status !== "queued" && job.status !== "running");
      if (removable < 0) break;
      next.splice(removable, 1);
    }
    visualJobsRef.current = next;
    setVisualJobs(next);
  };
  const runVisualQueue = async () => {
    if (queueRunnerRef.current) return;
    queueRunnerRef.current = true;
    try {
      while (true) {
        const next = visualJobsRef.current.find((job) => job.status === "queued");
        if (!next) break;
        setActiveVisualJobId(next.id);
        updateVisualJobs((current) => current.map((job) => job.id === next.id ? { ...job, status: "running", attempts: (job.attempts ?? 0) + 1, error: undefined } : job));
        preserveImageSelectionRef.current = false;
        let result: VisualGenerationResult;
        try { result = await onGenerate(next.source, next.options); }
        catch (error) { result = { status: "failed", error: error instanceof Error ? error.message : "Generation failed." }; }
        if (visualJobsRef.current.find((job) => job.id === next.id)?.status === "running") {
          if (result.status === "completed") updateVisualJobs((current) => current.map((job) => job.id === next.id ? { ...job, status: "completed" } : job));
          else if (result.status === "cancelled") updateVisualJobs((current) => current.map((job) => job.id === next.id ? { ...job, status: "cancelled", error: undefined } : job));
          else updateVisualJobs((current) => current.map((job) => job.id === next.id ? { ...job, status: "failed", error: result.error ?? "The local generation did not complete. Review the runtime message, then retry." } : job));
        }
        setActiveVisualJobId(null);
      }
    } finally { queueRunnerRef.current = false; }
  };
  const queueGeneration = (count = 1, retry?: VisualJob) => {
    if (retry) {
      if (visualJobsRef.current.filter((job) => job.status === "queued" || job.status === "running").length >= 8) return;
      const item = { ...retry, id: crypto.randomUUID(), status: "queued" as const, error: undefined };
      updateVisualJobs((current) => [...current, item]);
      void runVisualQueue();
      return;
    }
    if (!canGenerate) return;
    const pendingCount = visualJobsRef.current.filter((job) => job.status === "queued" || job.status === "running").length;
    const allowedCount = Math.min(Math.max(1, count), 4, Math.max(0, 8 - pendingCount));
    if (!allowedCount) return;
    const generationWorkflow = workflow;
    const composedPrompt = briefPrompt;
    const metadata = workflowModelAndSize(generationWorkflow);
    const jobs = Array.from({ length: allowedCount }, (_, index): VisualJob => {
      const variationOffset = Math.round(variation * 10_000) + index * 1_009;
      const generationSeed = generationProvider === "comfyui" && generationWorkflow.includes("{{seed}}")
        ? ((seedLocked ? lockedSeed : Math.floor(Math.random() * 2_147_483_647)) + variationOffset) % 2_147_483_647
        : metadata.seed;
      const jobPrompt = composedPrompt;
      return {
        id: crypto.randomUUID(), prompt: jobPrompt, source: sourceImage ?? undefined, status: "queued", attempts: 0,
        options: { provider: generationProvider, prompt: jobPrompt, workflow: generationWorkflow, model: generationProvider === "diffusers" ? "Stable Diffusion Turbo" : metadata.model ?? "ComfyUI workflow", seed: generationSeed, width: metadata.width ?? (generationProvider === "diffusers" ? 512 : undefined), height: metadata.height ?? (generationProvider === "diffusers" ? 512 : undefined) },
      };
    });
    updateVisualJobs((current) => [...current, ...jobs]);
    void runVisualQueue();
  };
  useEffect(() => {
    if (visualJobsRef.current.some((job) => job.status === "queued")) void runVisualQueue();
  }, []);
  const cancelVisualJob = async (job: VisualJob) => {
    if (job.status === "queued") {
      updateVisualJobs((current) => current.map((item) => item.id === job.id ? { ...item, status: "cancelled" } : item));
      return;
    }
    if (job.status === "running") await onCancel();
  };
  return <div className={`feature-page image-studio-page visuals-workshop-page${activeTool === "edit" ? " is-editing" : ""}${activeTool === "image" && images.length === 0 ? " is-generate-empty" : ""}`}>
    <div className="visuals-page-heading"><div><h1 className="visuals-page-title">Create</h1><p className="visuals-page-subtitle">Visuals Workshop · Edit and animate under More tools</p></div><div className="visuals-page-actions"><Button variant="primary" type="button" onClick={() => { setSelectedImage(null); setSourceImage(null); setComparisonOpen(false); chooseTool("image"); }}>＋ New canvas</Button><Button variant="secondary" type="button" onClick={() => localMediaInputRef.current?.click()}>Import</Button></div></div>
    <nav className="visuals-toolstrip" aria-label="Visuals Workshop tools">
      <div className="visuals-toolstrip-scroll">{visualTools.slice(0, 4).map((tool) => <button key={tool.id} type="button" className={`visuals-tool-tab${activeTool === tool.id ? " is-active" : ""}`} aria-pressed={activeTool === tool.id} onClick={() => chooseTool(tool.id)}><NavIcon name={tool.icon} /><span>{tool.label}</span></button>)}</div>
      <details className="visuals-more-tools" open={toolsMenuOpen} onToggle={(event) => setToolsMenuOpen(event.currentTarget.open)}><summary>More tools{!visualTools.slice(0, 4).some((tool) => tool.id === activeTool) ? ` · ${activeToolDetails.label}` : ""}</summary><div className="visuals-more-tools-menu" role="group" aria-label="Additional visual tools">{visualTools.slice(4).map((tool) => <button key={tool.id} type="button" className={`visuals-tool-tab${activeTool === tool.id ? " is-active" : ""}${tool.comingSoon ? " is-coming-soon" : ""}`} disabled={tool.comingSoon} aria-pressed={activeTool === tool.id} title={tool.comingSoon ? `${tool.label} generation is coming soon` : undefined} onClick={() => { chooseTool(tool.id); setToolsMenuOpen(false); }}><NavIcon name={tool.icon} /><span>{tool.label}</span>{tool.comingSoon && <small>Soon</small>}</button>)}</div></details>
    </nav>
    <div className="visuals-main">
      <main className="visuals-stage" aria-label={`${activeToolDetails.label} workspace`}>
        <header className="visuals-stage-header"><div><p className="section-kicker">{activeToolDetails.label.toUpperCase()} PREVIEW</p><strong>{selectedImage?.fileName ?? (busy ? "In progress" : "Canvas")}</strong></div><StatusBadge tone={readiness.tone}>{readiness.label}</StatusBadge></header>{(activeTool === "threeD" || (!busy && generationProvider === "comfyui" && (selectedComfyGraph.trim() || readiness.label === "Workflow required"))) &&
          <div className="visuals-preflight">
            <span role="status">{readiness.detail}</span>
            {activeTool === "threeD" && threeDStatus?.phase === "failed"
              ? <Button variant="secondary" type="button" onClick={() => void refresh3DModels()}>Retry check</Button>
              : graphIssue && readiness.label === graphIssue.label && graphIssue.label !== "Source image required"
                ? <Button variant="secondary" type="button" onClick={() => { setWorkflowSettingsOpen(true); workflowSummaryRef.current?.focus(); }}>Open workflow settings</Button>
                : null}
          </div>}
        <section className={`visuals-canvas${selectedImage ? " has-output" : ""}`} aria-live="polite">
          {selectedImage && <small className="visuals-provenance-badge" aria-label={`Provenance: ${provenanceOf(selectedImage)}`}>{provenanceOf(selectedImage)}</small>}
          {selectedImage ? <div className={`visuals-output visuals-output-${mediaTypeOf(selectedImage)}`}>{comparisonOpen && sourceImageUrl && mediaTypeOf(selectedImage) === "image" ? <div className="visuals-before-after" aria-label="Before and after comparison"><figure><img src={sourceImageUrl} alt={`Before: ${sourceImage?.fileName ?? "source image"}`} /><figcaption>Before · {sourceImage?.fileName}</figcaption></figure><figure>{renderMedia(selectedImage, false, (available) => setSelectedImageDecode({ identity: imageIdentity(selectedImage), available }))}<figcaption>After · {selectedImage.fileName}</figcaption></figure></div> : renderMedia(selectedImage, false, (available) => setSelectedImageDecode({ identity: imageIdentity(selectedImage), available }))}<div className="visuals-output-caption"><span>{selectedImage.prompt || selectedImage.fileName}</span>{selectedImage.operationId && historySaveErrors[selectedImage.operationId] && <div className="visuals-history-save-error" role="alert"><span>Could not save this generated file to local history. {historySaveErrors[selectedImage.operationId]}</span><Button variant="secondary" type="button" onClick={() => void onRetryHistorySave(selectedImage.operationId!)}>Retry save</Button></div>}<div>{mediaTypeOf(selectedImage) === "image" && sourceImageUrl && <Button variant="secondary" type="button" onClick={() => setComparisonOpen((open) => !open)}>{comparisonOpen ? "Show result" : "Compare before/after"}</Button>}{selectedImage.availability === "unavailable" ? <Button variant="secondary" type="button" disabled title={selectedImage.unavailableReason}>Download unavailable</Button> : <a className="ui-button ui-button-secondary" href={selectedImage.url} download={selectedImage.fileName}>Download</a>}{mediaTypeOf(selectedImage) === "image" && <Button variant="secondary" type="button" disabled={reopeningImage || selectedImage.availability === "unavailable" || !selectedImageAvailable} title={selectedImageAvailable ? undefined : "Wait for the saved image to load before editing."} onClick={() => void useHistoryImageForEdit()}>{reopeningImage ? "Opening…" : "Use for edit"}</Button>}</div><details className="visuals-result-details"><summary>Generation details</summary><dl><div><dt>Model</dt><dd>{selectedImage.model ?? (selectedImage.provider === "diffusers" ? "Stable Diffusion Turbo" : "Local ComfyUI workflow")}</dd></div>{selectedImage.width && selectedImage.height && <div><dt>Size</dt><dd>{selectedImage.width} × {selectedImage.height}</dd></div>}{selectedImage.seed !== undefined && <div><dt>Seed</dt><dd>{selectedImage.seed}</dd></div>}{selectedImage.createdAt && <div><dt>Created</dt><dd>{new Date(selectedImage.createdAt).toLocaleString()}</dd></div>}</dl></details></div></div> : busy ? <div className="visuals-generation-state" role="status" aria-live="polite"><span className="visuals-generation-spinner" aria-hidden="true" /><h2>{cancelRequested ? "Stopping safely" : `Creating ${activeToolDetails.label.toLowerCase()}`}</h2><p>{progress.at(-1) ?? "Waiting for the local runtime…"}</p>{progress.length > 1 && <small>{progress.at(-2)}</small>}</div> : activeTool === "edit" && sourceImageUrl ? <div className="visuals-edit-source-preview"><img src={sourceImageUrl} alt={`Source image: ${sourceImage?.fileName ?? "selected image"}`} /><span>Source image</span></div> : <div className="visuals-empty-state"><span className="visuals-empty-mark"><NavIcon name={activeToolDetails.icon} /></span><h2>{activeTool === "video" ? "Describe a scene to animate" : activeTool === "threeD" ? "Describe a 3D asset" : activeTool === "music" ? "Describe the sound you want to make" : activeTool === "image" ? "Start with a prompt" : activeToolDetails.prompt.replace(/[.…]+$/, "")}</h2><p>{activeToolDetails.note}</p><div className="visuals-suggestions">{(activeTool === "video" ? ["a wave breaking on rocks in slow motion, cinematic", "timelapse of clouds over a mountain range"] : activeTool === "threeD" ? ["A stylized stone lantern with carved floral details and a flat base", "A low-poly explorer backpack with side pockets and rolled straps"] : activeTool === "music" ? ["warm ambient piano with soft tape texture", "upbeat electronic track with a deep bass line"] : promptRecipes.map((recipe) => recipe.prompt)).map((suggestion) => <button type="button" key={suggestion} onClick={() => onChange("prompt", suggestion)}>{suggestion}</button>)}</div></div>}
        </section>
        {selectedImage && <section className="visuals-media-comments-panel" aria-label="Comments and annotations"><header><div><p className="section-kicker">MEDIA REVIEW</p><strong>Comments and annotations</strong></div><span>{selectedMediaComments.length} saved</span></header><div className="visuals-media-comments-list">{selectedMediaComments.length ? selectedMediaComments.map((comment) => <article key={comment.id}><div><small>{new Date(comment.createdAt).toLocaleString()}{comment.annotation ? ` · ${comment.annotation}` : ""}</small><Button variant="ghost" type="button" onClick={() => removeVisualComment(comment.id)} aria-label={`Delete comment from ${new Date(comment.createdAt).toLocaleString()}`}>Delete</Button></div><p>{comment.text}</p></article>) : <p className="visuals-media-comments-empty">Keep review notes separate from the source file.</p>}</div><div className="visuals-media-comment-form"><label>Annotation (optional)<input value={commentAnnotation} maxLength={120} onChange={(event) => setCommentAnnotation(event.target.value)} placeholder="e.g. focal point, crop, color note" /></label><label>Comment<textarea value={commentText} maxLength={1_000} rows={2} onChange={(event) => setCommentText(event.target.value)} placeholder="Add feedback or context for this asset…" /></label><Button variant="secondary" type="button" disabled={!commentText.trim()} onClick={saveVisualComment}>Add comment</Button></div></section>}
      </main>
      <aside className="visuals-gallery" aria-label="Generated media gallery"><div className="visuals-gallery-heading"><NavIcon name="image" /><strong>Gallery</strong><span>{galleryImages.length}{galleryFilter !== "all" ? ` / ${allGalleryImages.length}` : ""}</span><label className="sr-only" htmlFor="visuals-gallery-filter">Filter gallery</label><select id="visuals-gallery-filter" value={galleryFilter} onChange={(event) => setGalleryFilter(event.target.value as GalleryFilter)} aria-label="Filter gallery"><option value="all">All media</option><option value="image">Images</option><option value="video">Video</option><option value="audio">Audio</option></select><select aria-label="Media collection" value={selectedCollectionId} onChange={(event) => { setSelectedCollectionId(event.target.value); setContactSelection([]); }}><option value="">All collections</option>{collections.map((collection) => <option key={collection.id} value={collection.id}>{collection.name}</option>)}</select><input ref={localMediaInputRef} className="sr-only" type="file" accept="image/*,video/*,audio/*" aria-label="Import local media files" multiple onChange={(event) => { void importLocalMedia(event.target.files); event.currentTarget.value = ""; }} /><div className="visuals-gallery-actions"><Button variant="secondary" type="button" onClick={() => localMediaInputRef.current?.click()}>Browse media</Button><Button variant="ghost" type="button" disabled={!galleryImages.length} onClick={() => { setContactSelection([]); setContactSheetOpen(true); }}>Contact sheet</Button></div></div><div className="visuals-gallery-items">{galleryImages.length ? galleryImages.map((image) => <button key={imageIdentity(image)} type="button" className={`visuals-gallery-item${Boolean(selectedImage && imageIdentity(selectedImage) === imageIdentity(image)) ? " is-selected" : ""}`} aria-label={`Open ${mediaTypeOf(image)} ${image.fileName}`} aria-pressed={Boolean(selectedImage && imageIdentity(selectedImage) === imageIdentity(image))} onClick={() => { preserveImageSelectionRef.current = true; setSelectedImage(image); }}>{renderMedia(image, true)}<small>{mediaTypeOf(image)}{localMedia.includes(image) ? " · local" : ""}</small></button>) : <p className="visuals-gallery-empty">{allGalleryImages.length ? "No media matches this filter." : "Your generated work appears here."}</p>}</div></aside>
      {contactSheetOpen && <div className="visuals-contact-sheet-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setContactSheetOpen(false); }}><section className="visuals-contact-sheet" role="dialog" aria-modal="true" aria-labelledby="visuals-contact-sheet-title"><header><div><p className="section-kicker">MEDIA REVIEW</p><h2 id="visuals-contact-sheet-title">Contact sheet</h2><p>Select up to six candidates to compare, then promote one into the main canvas.</p></div><Button variant="ghost" type="button" onClick={() => setContactSheetOpen(false)}>Close</Button></header><div className="visuals-contact-sheet-grid">{galleryImages.map((image) => { const selected = contactSelection.includes(image.url); return <button key={`contact:${image.createdAt ?? ""}:${image.url}`} type="button" className={`visuals-contact-sheet-item${selected ? " is-selected" : ""}`} aria-pressed={selected} onClick={() => toggleContactSelection(image)}>{renderMedia(image, true)}<span>{selected ? "Selected" : "Select"}</span><small>{image.fileName}</small></button>; })}</div>{contactSheetImages.length > 1 && <div className="visuals-contact-sheet-compare" aria-label="Selected media comparison">{contactSheetImages.map((image) => <figure key={`compare:${image.url}`}>{renderMedia(image, true)}<figcaption>{image.fileName}</figcaption></figure>)}</div>}{contactSheetImages.length > 0 && <details className="visuals-collection-create"><summary>Save selected as collection</summary><div><label>Name<input value={collectionName} maxLength={80} onChange={(event) => setCollectionName(event.target.value)} placeholder="e.g. Spring campaign" /></label><label>Description<textarea value={collectionDescription} maxLength={400} rows={2} onChange={(event) => setCollectionDescription(event.target.value)} placeholder="What belongs in this set?" /></label><label>Tags<input value={collectionTags} maxLength={240} onChange={(event) => setCollectionTags(event.target.value)} placeholder="portrait, review, approved" /></label><label>Project link<input value={collectionProjectLink} maxLength={240} onChange={(event) => setCollectionProjectLink(event.target.value)} placeholder="Optional project or folder reference" /></label><Button variant="secondary" type="button" disabled={!collectionName.trim()} onClick={saveCollection}>Save collection</Button></div></details>}<footer><span>{contactSheetImages.length}/6 selected</span><div><Button variant="ghost" type="button" onClick={() => setContactSelection([])} disabled={!contactSelection.length}>Clear</Button><Button variant="secondary" type="button" disabled={!contactSheetImages.length} onClick={() => { const image = contactSheetImages[0]; if (image) { preserveImageSelectionRef.current = true; setSelectedImage(image); setContactSheetOpen(false); } }}>Promote selected</Button><Button variant="primary" type="button" disabled={contactSheetImages.length < 2} onClick={() => { const image = contactSheetImages[0]; if (image) { preserveImageSelectionRef.current = true; setSelectedImage(image); setContactSheetOpen(false); } }}>Compare in canvas</Button></div></footer></section></div>}
    </div>
    <section className="visuals-controls" aria-label="Generation controls">
      <div className="visuals-control-summary"><label className="visuals-prompt-label" htmlFor="visuals-prompt">{activeToolDetails.label} prompt</label>{usesBuiltInImageEngine ? <><StatusBadge tone={selectedProvider === "comfyui" ? "neutral" : imageRuntimeReady ? "success" : "warning"}>{selectedProvider === "comfyui" ? "Local ComfyUI workflow" : imageRuntimeLabel}</StatusBadge><label>Image engine<select value={selectedProvider} onChange={(event) => onChange("provider", event.target.value)}><option value="diffusers">Stable Diffusion Turbo</option><option value="comfyui">ComfyUI workflow</option></select></label></> : <StatusBadge tone="neutral">Local ComfyUI workflow</StatusBadge>}</div>
      {sourceImage && <div className="visuals-source-image">{sourceImageUrl && <img src={sourceImageUrl} alt="" />}<span>Source image: {sourceImage.fileName}</span><Button variant="ghost" type="button" disabled={busy} onClick={() => setSourceImage(null)}>Remove source</Button></div>}
      <textarea id="visuals-prompt" value={prompt} onChange={(event) => onChange("prompt", event.target.value)} maxLength={8000} rows={2} placeholder={activeToolDetails.prompt} disabled={busy} />
      <details className="visuals-generation-brief" open={generationBriefOpen} onToggle={(event) => setGenerationBriefOpen(event.currentTarget.open)}><summary>Generation brief{Object.values(generationBrief).some(Boolean) ? " · configured" : " · optional"}</summary><div className="visuals-generation-brief-grid">{(["subject", "composition", "style", "motion", "exclusions", "constraints"] as const).map((key) => { const labels: Record<keyof GenerationBrief, string> = { subject: "Subject", composition: "Composition", style: "Style and lighting", motion: "Motion", exclusions: "Exclusions", constraints: "Output constraints" }; const placeholders: Record<keyof GenerationBrief, string> = { subject: "Who or what is in frame?", composition: "Framing, camera, depth, layout…", style: "Medium, palette, lighting, mood…", motion: "Movement, timing, camera motion…", exclusions: "What should the result avoid?", constraints: "Aspect ratio, size, duration, format…" }; return <label key={key}>{labels[key]}<textarea value={generationBrief[key]} maxLength={1200} rows={2} placeholder={placeholders[key]} disabled={busy} onChange={(event) => setGenerationBrief((current) => ({ ...current, [key]: event.target.value }))} /></label>; })}</div><p className="visuals-generation-brief-help">These fields become a labeled, reproducible prompt in each queued job. Leave them blank to use the freeform prompt only.</p></details>
      <div className="visuals-composer-footer"><div className="visuals-composer-options"><Button variant="secondary" type="button" disabled={selectingImage || busy} onClick={() => { setSelectingImage(true); void onPickSourceImage().then((next) => { setSourceImage(next); setComparisonOpen(false); }).catch((error) => setWorkflowError(error instanceof Error ? error.message : "Image selection failed.")).finally(() => setSelectingImage(false)); }}>{selectingImage ? "Selecting…" : sourceImage ? "Replace source" : "Add source image"}</Button><details className="visuals-presets"><summary>Presets{savedPresets.length ? ` · ${savedPresets.length}` : ""}</summary><div className="visuals-presets-panel"><label>Saved generation<select aria-label="Saved generation presets" value={selectedPresetId} onChange={(event) => { const preset = savedPresets.find((item) => item.id === event.target.value); if (preset) applyVisualPreset(preset); }}><option value="">Choose a preset…</option>{savedPresets.map((preset) => <option key={preset.id} value={preset.id}>{preset.name}</option>)}</select></label><label>Preset name<input value={presetName} onChange={(event) => setPresetName(event.target.value)} maxLength={80} placeholder="Name this setup" /></label><div><Button variant="secondary" type="button" disabled={!presetName.trim() || !prompt.trim() || workflow.length > 100_000 || busy} onClick={saveVisualPreset}>Save preset</Button>{selectedPresetId && <Button variant="ghost" type="button" disabled={busy} onClick={() => { setSavedPresets((current) => current.filter((item) => item.id !== selectedPresetId)); setSelectedPresetId(""); }}>Delete preset</Button>}</div>{workflow.length > 100_000 && <small>This workflow is too large to save as a preset.</small>}</div></details><div className="visuals-seed-controls" role="group" aria-label="Seed and variation controls"><label><input type="checkbox" checked={seedLocked} disabled={busy} onChange={(event) => setSeedLocked(event.target.checked)} /> Lock seed</label><input aria-label="Locked seed" type="number" min="0" max="2147483646" step="1" value={lockedSeed} disabled={busy || !seedLocked} onChange={(event) => { const next = Number(event.target.value); if (Number.isSafeInteger(next)) setLockedSeed(Math.min(2147483646, Math.max(0, next))); }} /><label className="visuals-variation-control">Variation <output>{variation}%</output><input aria-label="Variation" type="range" min="0" max="100" step="5" value={variation} disabled={busy} onChange={(event) => setVariation(Number(event.target.value))} /></label></div></div><div className="visuals-composer-action">{activeTool !== "threeD" && <label className="visuals-batch-select">Batch<select aria-label="Batch generation size" value={batchSize} onChange={(event) => setBatchSize(Number(event.target.value))}><option value={1}>1</option><option value={2}>2</option><option value={3}>3</option><option value={4}>4</option></select></label>}{busy ? <Button variant="secondary" type="button" disabled={cancelRequested} onClick={() => void onCancel()}>{cancelRequested ? "Stopping…" : "Cancel"}</Button> : <Button variant="primary" type="button" disabled={activeTool === "threeD" ? !canGenerate3D : !canGenerate || availableVisualJobSlots === 0} onClick={() => { if (activeTool === "threeD") { preserveImageSelectionRef.current = false; void onGenerate3D(sourceImage ?? undefined, prompt, threeDWorkflow); } else void queueGeneration(batchSize); }}>{activeTool === "threeD" ? "Create 3D model" : batchSize > 1 ? `Queue ${Math.min(batchSize, availableVisualJobSlots)} images` : generationProvider === "diffusers" ? activeTool === "edit" ? "Edit image" : "Create image" : `Create ${activeToolDetails.label.toLowerCase()}`}<NavIcon name="sparkle" /></Button>}</div></div>

      {visualJobs.length > 0 && <section className="visuals-job-queue" aria-label="Generation queue"><div className="visuals-job-queue-heading"><div><strong>Generation queue</strong><span>{pendingVisualJobs} pending; runs one at a time</span></div><div className="visuals-job-queue-actions">{visualJobs.some((job) => job.status === "queued") && <Button variant="secondary" type="button" onClick={() => void runVisualQueue()}>Resume queue</Button>}<Button variant="secondary" type="button" disabled={!canGenerate || availableVisualJobSlots === 0} onClick={() => queueGeneration(batchSize)}>Queue batch</Button></div></div><ol>{visualJobs.slice().reverse().map((job) => <li key={job.id} className={`visuals-job visuals-job-${job.status}`}><span className="visuals-job-status">{job.status === "running" ? cancelRequested ? "Stopping" : "Running" : job.status}</span><span className="visuals-job-prompt" title={job.prompt}>{job.prompt}</span>{job.status === "running" && <small>{progress.at(-1) ?? "Waiting for local runtime..."}</small>}{job.error && <small role="status">{job.error}</small>}<div>{job.status === "queued" && <Button variant="ghost" type="button" onClick={() => void cancelVisualJob(job)}>Remove</Button>}{job.status === "running" && <Button variant="ghost" type="button" disabled={cancelRequested} onClick={() => void cancelVisualJob(job)}>Cancel</Button>}{(job.status === "failed" || job.status === "cancelled") && <Button variant="secondary" type="button" disabled={!canGenerate || availableVisualJobSlots === 0} onClick={() => queueGeneration(1, job)}>Retry</Button>}{job.status === "completed" && images.some((image) => image.prompt === job.prompt && (image.createdAt ?? "") >= new Date(Date.now() - 10 * 60_000).toISOString()) && <Button variant="ghost" type="button" disabled={reopeningImage} onClick={() => { const result = images.find((image) => image.prompt === job.prompt); if (result) { setSelectedImage(result); preserveImageSelectionRef.current = true; void imageHistorySource(result).then(setSourceImage).then(() => chooseTool("edit")).catch((error) => setWorkflowError(error instanceof Error ? error.message : "The generated image could not be reopened.")); } }}>Open in edit</Button>}</div></li>)}</ol></section>}
      <details className="visuals-workflow-settings" open={workflowSettingsOpen} onToggle={(event) => setWorkflowSettingsOpen(event.currentTarget.open)}><summary ref={workflowSummaryRef}>Workflow settings</summary><div className="visuals-workflow-panel">
        {activeTool === "threeD" ? <div className="visuals-runtime-settings"><p><strong>TRELLIS.2 · ComfyUI template</strong></p><p>Skai checks the local ComfyUI model folders and hands installation to ComfyUI’s official workflow template, which downloads each file to its required location.</p><div className="settings-model-actions"><StatusBadge tone={threeDStatus?.phase === "failed" ? "warning" : threeDStatus?.phase === "ready" ? "success" : "neutral"}>{threeDStatus?.phase === "failed" ? "ComfyUI unavailable" : threeDStatus?.phase === "ready" ? "Endpoint reachable" : threeDStatus?.phase === "checking" ? "Checking ComfyUI" : "Not checked"}</StatusBadge><Button variant="secondary" type="button" disabled={!threeDEndpointValid || threeDStatus?.phase === "checking"} onClick={() => void refresh3DModels()}>{threeDStatus?.phase === "failed" ? "Retry check" : "Check models"}</Button><Button variant="secondary" type="button" disabled={!threeDEndpointValid} onClick={openComfySetup}>Open ComfyUI</Button><Button variant="secondary" type="button" disabled={importing3DWorkflow} onClick={() => void import3DWorkflow()}>{importing3DWorkflow ? "Importing…" : "Import API workflow"}</Button></div>{threeDStatus?.phase === "ready" && Boolean(threeDStatus.missing) && <small>{threeDStatus.missing} recommended template file(s) not found. The combined template inventory does not validate or block your imported workflow.</small>}<label>ComfyUI 3D API workflow<textarea value={threeDWorkflow} onChange={(event) => onChange("threeDWorkflow", event.target.value)} placeholder="Import a ComfyUI API workflow containing {{prompt}}." rows={6} /><small>Use a workflow that saves a GLB file. TRELLIS.2 image-to-3D workflows also require a source image. Model downloads are started and managed by ComfyUI.</small></label><details className="visuals-requirements"><summary>Recommended models and install steps</summary><p>Start with ComfyUI’s <strong>Pixal3D &amp; TRELLIS.2: Image to Model</strong> template. It checks dependencies and offers its native “Download models &amp; open” action. Review its download sizes, disk space, hardware compatibility, and upstream licenses before installing.</p><p>Other popular image-to-3D models may be available in ComfyUI templates; Skai does not install unverified model files or custom nodes.</p></details>{workflowError && <p className="form-error" role="alert">{workflowError}</p>}</div> : generationProvider === "diffusers" ? <div className="visuals-runtime-settings"><p><strong>Stable Diffusion Turbo · local inference</strong></p><p>{imageRuntimeDetail} The first generation downloads model weights (about 5.2 GB); CPU generation is supported but may be slow.</p><details className="visuals-requirements" open><summary>Before activation</summary><ul><li><strong>Model:</strong> Stable Diffusion Turbo weights, downloaded locally.</li><li><strong>Disk:</strong> reserve about 5.2 GB plus temporary model/cache space.</li><li><strong>License:</strong> review the upstream model terms before installing.</li><li><strong>Network:</strong> setup downloads once; generation stays on this device.</li></ul></details><div className="settings-model-actions"><StatusBadge tone={imageRuntimeInstall?.status === "running" ? "warning" : imageRuntimeReady ? "success" : imageRuntimeProbe === "checking" ? "neutral" : "warning"}>{imageRuntimeInstall?.status === "running" ? "Installing" : imageRuntimeLabel}</StatusBadge><Button variant="secondary" type="button" aria-busy={imageRuntimeProbe === "checking"} disabled={imageRuntimeBusy} onClick={() => void refreshImageRuntime()}>Check runtime</Button>{imageRuntimeNeedsSetup && <Button variant="primary" type="button" disabled={imageRuntimeBusy || imageRuntimeInstall?.status === "running"} onClick={() => void installImageRuntime()}>{imageRuntimeBusy ? "Installing…" : "Install local image runtime"}</Button>}{imageRuntimeInstall?.status === "running" && <Button variant="ghost" type="button" onClick={() => void cancelImageRuntimeInstall()}>Cancel setup</Button>}</div></div> : <>
          <details className="visuals-requirements" open><summary>Before activation</summary><ul><li><strong>Runtime:</strong> a local ComfyUI endpoint and a reachable API port.</li><li><strong>Models:</strong> the workflow’s checkpoint, VAE, and any referenced custom nodes must already be installed.</li><li><strong>Disk:</strong> Skai cannot estimate arbitrary ComfyUI model sizes; check the local runtime before importing large workflows.</li><li><strong>License:</strong> checkpoints and custom nodes keep their upstream terms; Skai does not relicense them.</li></ul></details>
          <label>Local ComfyUI endpoint<input value={endpoint} onChange={(event) => { setCheckpoints([]); setCheckpoint(""); onChange("endpoint", event.target.value); }} placeholder="http://127.0.0.1:8188" /></label>
          {(activeTool === "image" || activeTool === "edit") && <div className="image-checkpoint-builder"><div className="workflow-source-row"><label>Installed checkpoint<select value={checkpoint} onChange={(event) => setCheckpoint(event.target.value)} disabled={checkpoints.length === 0}><option value="">{checkpoints.length ? "Choose a local checkpoint…" : "Discover local checkpoints first"}</option>{checkpoints.map((name) => <option key={name} value={name}>{name}</option>)}</select></label><Button variant="secondary" type="button" disabled={discoveringCheckpoints || !endpoint.trim()} onClick={() => void discoverCheckpoints()}>{discoveringCheckpoints ? "Discovering…" : "Discover checkpoints"}</Button></div><div className="workflow-source-row"><Button variant="secondary" type="button" disabled={!checkpoint} onClick={() => buildWorkflow("generate")}>Create image workflow</Button><Button variant="secondary" type="button" disabled={!checkpoint} onClick={() => buildWorkflow("edit")}>Create edit workflow</Button></div></div>}
          <div className="workflow-source-row"><label>Saved workflow<select value={selectedWorkflowName} onChange={(event) => { const selected = savedWorkflows.find((item) => item.name === event.target.value); setSelectedWorkflowName(event.target.value); if (selected) { setWorkflowName(selected.name); setToolWorkflow(selected.workflow); } }}><option value="">{savedWorkflows.length ? "Choose a saved workflow…" : "No saved workflows yet"}</option>{savedWorkflows.map((item) => <option key={item.name} value={item.name}>{item.name}</option>)}</select></label><Button variant="secondary" type="button" disabled={importingWorkflow} onClick={() => void importWorkflow()}>{importingWorkflow ? "Importing…" : "Import workflow"}</Button></div>
          <details className="visuals-queue-validation" open={workflowValidation.length > 0}><summary>Queue validation · {workflowValidation.length ? `${workflowValidation.length} issue${workflowValidation.length === 1 ? "" : "s"}` : "ready"}</summary>{workflowValidation.length ? <ul>{workflowValidation.map((issue) => <li key={issue}>{issue}</li>)}</ul> : <p>Local queue checks passed. ComfyUI validates its own runtime, models and nodes on submission.</p>}</details>
          {workflowError && <p className="form-error" role="alert">{workflowError}</p>}
          <label>ComfyUI API workflow<textarea value={workflow} onChange={(event) => setToolWorkflow(event.target.value)} placeholder="Import a local ComfyUI API workflow containing {{prompt}}." rows={5} /><small>ComfyUI video and audio workflows work when their output nodes save supported files. Video and music model packs or custom nodes must be installed in your local ComfyUI first. Source-image workflows use {"{{image}}"}.</small><div className="workflow-save-row"><input value={workflowName} onChange={(event) => setWorkflowName(event.target.value)} placeholder="Workflow name" maxLength={80} aria-label="Workflow name" /><Button variant="secondary" type="button" disabled={!workflow.trim() || !workflowName.trim()} onClick={saveWorkflow}>Save workflow</Button></div></label>
        </>}
      </div></details>
    </section>
  </div>;
}
