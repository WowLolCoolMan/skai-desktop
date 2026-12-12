import assert from "node:assert/strict";
import { classifyLocalImageIntent, inspectLocalTextToImageWorkflow } from "../apps/desktop/src/features/chat/localImageIntent.ts";

assert.deepEqual(classifyLocalImageIntent("Make an image of a glass observatory under northern lights"), { prompt: "Make an image of a glass observatory under northern lights" });
assert.deepEqual(classifyLocalImageIntent("Please create a picture showing a red fox in a snowy forest"), { prompt: "Please create a picture showing a red fox in a snowy forest" });
for (const text of [
  "How do I generate an image of a glass observatory?",
  "Write code to generate an image of a glass observatory",
  "Explain how to make an image of a glass observatory",
  "Create a prompt to generate an image of a glass observatory",
  "Make a 3D model of a chess pawn",
  "Generate a landscape image prompt",
]) assert.equal(classifyLocalImageIntent(text), null, `${text} must not be rerouted to ComfyUI`);

const workflow = {
  "1": { class_type: "CheckpointLoaderSimple", inputs: { ckpt_name: "fixture-sdxl.safetensors" } },
  "2": { class_type: "CLIPTextEncode", inputs: { text: "{{prompt}}", clip: ["1", 1] } },
  "3": { class_type: "CLIPTextEncode", inputs: { text: "", clip: ["1", 1] } },
  "4": { class_type: "EmptyLatentImage", inputs: { width: 512, height: 512, batch_size: 1 } },
  "5": { class_type: "KSampler", inputs: { model: ["1", 0], positive: ["2", 0], negative: ["3", 0], latent_image: ["4", 0], steps: 24, cfg: 6, denoise: 1 } },
  "6": { class_type: "VAEDecode", inputs: { samples: ["5", 0], vae: ["1", 2] } },
  "7": { class_type: "SaveImage", inputs: { filename_prefix: "Skai", images: ["6", 0] } },
};
assert.deepEqual(inspectLocalTextToImageWorkflow(JSON.stringify(workflow)), { model: "fixture-sdxl.safetensors" });
assert.equal(inspectLocalTextToImageWorkflow("not json"), null);
assert.equal(inspectLocalTextToImageWorkflow(JSON.stringify({ ...workflow, "8": { class_type: "CustomShellNode", inputs: {} } })), null);
assert.equal(inspectLocalTextToImageWorkflow(JSON.stringify({ ...workflow, "2": { ...workflow["2"], inputs: { text: "without placeholder", clip: ["1", 1] } } })), null);
assert.equal(inspectLocalTextToImageWorkflow(JSON.stringify({ ...workflow, "4": { class_type: "LoadImage", inputs: { image: "{{image}}" } } })), null);
assert.equal(inspectLocalTextToImageWorkflow(JSON.stringify({ ...workflow, "8": workflow["7"] })), null);
assert.equal(inspectLocalTextToImageWorkflow(JSON.stringify({ ...workflow, "4": { ...workflow["4"], inputs: { ...workflow["4"].inputs, width: 4096, height: 4096 } } })), null);
assert.equal(inspectLocalTextToImageWorkflow(JSON.stringify({ ...workflow, "4": { ...workflow["4"], inputs: { ...workflow["4"].inputs, batch_size: 8 } } })), null);
assert.equal(inspectLocalTextToImageWorkflow(JSON.stringify({ ...workflow, "5": { ...workflow["5"], inputs: { ...workflow["5"].inputs, steps: 10_000 } } })), null);
assert.equal(inspectLocalTextToImageWorkflow(JSON.stringify({ ...workflow, "5": { ...workflow["5"], inputs: { ...workflow["5"].inputs, positive: ["6", 0] } } })), null);
console.log("Local image request intent and built-in Comfy workflow capability checks passed.");
