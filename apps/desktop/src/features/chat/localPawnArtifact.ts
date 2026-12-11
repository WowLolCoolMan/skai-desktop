import type { ChatArtifact } from "../../app/types";

// Small deterministic local artifact path based on the independently verified
// Skai pawn OBJ fixture. It never invokes a shell, model, provider, or project tool.
const profile: ReadonlyArray<readonly [number, number]> = [
  [0, 0.64], [0.036, 0.69], [0.088, 0.73], [0.156, 0.73], [0.207, 0.70], [0.248, 0.62], [0.298, 0.59], [0.348, 0.60],
  [0.403, 0.58], [0.454, 0.52], [0.564, 0.47], [0.72, 0.40], [0.90, 0.34], [1.10, 0.28], [1.28, 0.245], [1.47, 0.225],
  [1.58, 0.24], [1.62, 0.33], [1.665, 0.36], [1.715, 0.36], [1.76, 0.33], [1.81, 0.24], [1.835, 0.22], [1.90, 0.286],
  [1.98, 0.332], [2.06, 0.35], [2.14, 0.35], [2.22, 0.332], [2.30, 0.294], [2.37, 0.225], [2.42, 0.151], [2.45, 0.082],
];

export type LocalArtifactIntent = { kind: "generate"; format: "obj" } | { kind: "unsupported"; format: "fbx" | "obj"; reason: "format" | "model" } | { kind: "clarify" } | null;

export function classifyLocalArtifactIntent(text: string): LocalArtifactIntent {
  const value = text.trim().toLowerCase();
  if (!value || /\b(how do i|what is|explain|teach me|describe)\b/.test(value)) return null;
  const asksCode = /\b(write|implement|code|exporter|script|fix|refactor)\b/.test(value);
  const creates = /\b(make|create|generate|build|design|model)\b/.test(value);
  const threeDimensional = /\b(3d|mesh|sculpt|model|chess piece|chess pawn)\b/.test(value);
  if (asksCode || !creates || !threeDimensional) return null;
  const mentionsFbx = /\bfbx\b/.test(value);
  const mentionsObj = /\bobj\b/.test(value);
  const supportedPawnTarget = /\bchess (?:piece|pawn)\b/.test(value);
  if (!supportedPawnTarget && (mentionsObj || mentionsFbx)) return { kind: "unsupported", format: mentionsObj ? "obj" : "fbx", reason: "model" };
  if (mentionsObj) return { kind: "generate", format: "obj" };
  if (mentionsFbx) return { kind: "unsupported", format: "fbx", reason: "format" };
  return { kind: "clarify" };
}

export async function createLocalPawnObj(): Promise<ChatArtifact> {
  const segments = 32;
  const points: Array<readonly [number, number, number]> = [[0, 0, 0]];
  const triangles: Array<readonly [number, number, number]> = [];
  for (const [height, radius] of profile) {
    for (let segment = 0; segment < segments; segment += 1) {
      const angle = segment * (2 * Math.PI / segments);
      points.push([radius * Math.cos(angle), height, radius * Math.sin(angle)]);
    }
  }
  const top = points.length;
  points.push([0, 2.46, 0]);
  const ringPoint = (ring: number, segment: number) => 1 + ring * segments + segment % segments;
  for (let segment = 0; segment < segments; segment += 1) triangles.push([0, ringPoint(0, segment), ringPoint(0, segment + 1)]);
  for (let ring = 0; ring < profile.length - 1; ring += 1) {
    for (let segment = 0; segment < segments; segment += 1) {
      const lower = ringPoint(ring, segment), lowerNext = ringPoint(ring, segment + 1);
      const upper = ringPoint(ring + 1, segment), upperNext = ringPoint(ring + 1, segment + 1);
      triangles.push([lower, upper, lowerNext], [lowerNext, upper, upperNext]);
    }
  }
  for (let segment = 0; segment < segments; segment += 1) triangles.push([ringPoint(profile.length - 1, segment), top, ringPoint(profile.length - 1, segment + 1)]);
  const coordinate = (value: number) => (Math.abs(value) < 0.0000005 ? 0 : value).toFixed(6);
  const lines = ["# Skai Desktop procedural chess pawn", "o ChessPawn", ...points.map((point) => `v ${point.map(coordinate).join(" ")}`), "s off"];
  triangles.forEach((face, index) => {
    if (index === segments) lines.push("s 1");
    lines.push(`f ${face.map((pointIndex) => pointIndex + 1).join(" ")}`);
  });
  const bytes = new TextEncoder().encode(`${lines.join("\n")}\n`);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  const sha256 = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
  let binary = "";
  for (let index = 0; index < bytes.length; index += 0x8000) binary += String.fromCharCode(...bytes.subarray(index, index + 0x8000));
  return { kind: "download", fileName: "chess-pawn.obj", mediaType: "model/obj", contentBase64: btoa(binary), sizeBytes: bytes.length, sha256 };
}
