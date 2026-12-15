export type LocalImageIntent = { prompt: string } | null;

const NON_CREATION = /\b(?:how do i|how can i|what is|what does|explain|describe|teach me|write|code|implement|debug|fix|refactor|script|function|prompt)\b/i;
const GENERATE_IMAGE = /\b(?:generate|create|make|draw|paint|render)\b[\s\S]{0,80}\b(?:image|picture|illustration|artwork|photo)\b/i;

/** Routes only explicit image-making requests; questions and coding asks remain chat/model work. */
export function classifyLocalImageIntent(text: string): LocalImageIntent {
  const prompt = text.trim();
  if (!prompt || prompt.length > 8_000 || NON_CREATION.test(prompt) || !GENERATE_IMAGE.test(prompt)) return null;
  if (!/\b(?:of|showing|depicting|with|for)\b/i.test(prompt)) return null;
  return { prompt };
}

const SAFE_IMAGE_NODES = new Set([
  "CheckpointLoaderSimple", "CLIPTextEncode", "EmptyLatentImage", "KSampler", "VAEDecode", "SaveImage",
]);

/** Chat's quick action runs only the built-in, text-to-image Comfy graph. Imported/custom-node workflows stay in Visuals. */
export function inspectLocalTextToImageWorkflow(source: string): { model: string } | null {
  if (!source || source.length > 100_000 || source.includes("{{image}}")) return null;
  let value: unknown;
  try { value = JSON.parse(source); } catch { return null; }
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const entries = Object.entries(value as Record<string, unknown>);
  if (entries.length !== 7) return null;
  const typedEntries: Array<[string, { class_type: string; inputs: Record<string, unknown> }]> = [];
  for (const [id, node] of entries) {
    if (!node || typeof node !== "object" || typeof (node as { class_type?: unknown }).class_type !== "string"
      || !(node as { inputs?: unknown }).inputs || typeof (node as { inputs: unknown }).inputs !== "object") return null;
    const typedNode = node as { class_type: string; inputs: Record<string, unknown> };
    if (!SAFE_IMAGE_NODES.has(typedNode.class_type)) return null;
    typedEntries.push([id, typedNode]);
  }
  const typed = typedEntries.map(([, node]) => node);
  const classTypes = typed.map((node) => node.class_type);
  for (const required of SAFE_IMAGE_NODES) if (!classTypes.includes(required)) return null;
  for (const required of ["CheckpointLoaderSimple", "EmptyLatentImage", "KSampler", "VAEDecode", "SaveImage"])
    if (classTypes.filter((type) => type === required).length !== 1) return null;
  if (classTypes.filter((type) => type === "CLIPTextEncode").length !== 2) return null;
  const entryFor = (classType: string) => typedEntries.find(([, node]) => node.class_type === classType)!;
  const linksTo = (node: { inputs: Record<string, unknown> }, input: string, targetId: string, output: number) => {
    const link = node.inputs[input];
    return Array.isArray(link) && link.length === 2 && link[0] === targetId && link[1] === output;
  };
  const [checkpointId, checkpoint] = entryFor("CheckpointLoaderSimple");
  const promptEntries = typedEntries.filter(([, node]) => node.class_type === "CLIPTextEncode" && typeof node.inputs.text === "string" && node.inputs.text.includes("{{prompt}}"));
  if (promptEntries.length !== 1) return null;
  const [positiveId, positive] = promptEntries[0];
  const [negativeId, negative] = typedEntries.find(([id, node]) => node.class_type === "CLIPTextEncode" && id !== positiveId)!;
  const [latentId, latentNode] = entryFor("EmptyLatentImage");
  const [samplerId, samplerNode] = entryFor("KSampler");
  const [decodeId, decodeNode] = entryFor("VAEDecode");
  const [, saveNode] = entryFor("SaveImage");
  if (!linksTo(positive, "clip", checkpointId, 1) || !linksTo(negative, "clip", checkpointId, 1)
    || !linksTo(samplerNode, "model", checkpointId, 0) || !linksTo(samplerNode, "positive", positiveId, 0)
    || !linksTo(samplerNode, "negative", negativeId, 0) || !linksTo(samplerNode, "latent_image", latentId, 0)
    || !linksTo(decodeNode, "samples", samplerId, 0) || !linksTo(decodeNode, "vae", checkpointId, 2)
    || !linksTo(saveNode, "images", decodeId, 0)) return null;
  const latent = latentNode.inputs;
  const width = latent.width;
  const height = latent.height;
  if (typeof width !== "number" || !Number.isSafeInteger(width) || width < 256 || width > 2048 || width % 8 !== 0
    || typeof height !== "number" || !Number.isSafeInteger(height) || height < 256 || height > 2048 || height % 8 !== 0
    || width * height > 2_097_152 || latent.batch_size !== 1) return null;
  const sampler = samplerNode.inputs;
  if (typeof sampler.steps !== "number" || !Number.isSafeInteger(sampler.steps) || sampler.steps < 1 || sampler.steps > 50) return null;
  if (typeof sampler.cfg !== "number" || !Number.isFinite(sampler.cfg) || sampler.cfg < 0 || sampler.cfg > 20) return null;
  if (typeof sampler.denoise !== "number" || !Number.isFinite(sampler.denoise) || sampler.denoise < 0 || sampler.denoise > 1) return null;
  const model = checkpoint.inputs.ckpt_name;
  return typeof model === "string" && model.trim() && model.length <= 512 ? { model: model.trim() } : null;
}
