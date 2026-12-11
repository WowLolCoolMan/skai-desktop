import type { ChatArtifact } from "../../app/types";

// Deterministic local mesh and binary serializers based on the independently
// validated Skai pawn prototypes. This path never invokes a shell, model, or provider.
const profile: ReadonlyArray<readonly [number, number]> = [
  [0, 0.64], [0.036, 0.69], [0.088, 0.73], [0.156, 0.73], [0.207, 0.70], [0.248, 0.62], [0.298, 0.59], [0.348, 0.60],
  [0.403, 0.58], [0.454, 0.52], [0.564, 0.47], [0.72, 0.40], [0.90, 0.34], [1.10, 0.28], [1.28, 0.245], [1.47, 0.225],
  [1.58, 0.24], [1.62, 0.33], [1.665, 0.36], [1.715, 0.36], [1.76, 0.33], [1.81, 0.24], [1.835, 0.22], [1.90, 0.286],
  [1.98, 0.332], [2.06, 0.35], [2.14, 0.35], [2.22, 0.332], [2.30, 0.294], [2.37, 0.225], [2.42, 0.151], [2.45, 0.082],
];

export type LocalArtifactFormat = "obj" | "glb" | "fbx" | "gltf";
export type LocalArtifactIntent = { kind: "generate"; format: "obj" | "glb" }
  | { kind: "unsupported"; format: LocalArtifactFormat | null; reason: "format" | "model" }
  | { kind: "clarify" } | null;

export function classifyLocalArtifactIntent(text: string): LocalArtifactIntent {
  const value = text.trim().toLowerCase();
  if (!value || /\b(how do i|what is|explain|teach me|describe)\b/.test(value)) return null;
  const asksCode = /\b(write|implement|code|exporter|script|fix|refactor)\b/.test(value);
  const creates = /\b(make|create|generate|build|design|model)\b/.test(value);
  const threeDimensional = /\b(3d|mesh|sculpt|chess piece|chess pawn|chess knight|chess king|chess queen|chess rook|chess bishop)\b/.test(value);
  if (asksCode || !creates || !threeDimensional) return null;
  const formatMatches = [...value.matchAll(/\b(obj|glb|gltf|fbx)\b/g)];
  const format = (formatMatches[0]?.[1] ?? null) as LocalArtifactFormat | null;
  const supportedPawnTarget = /\bchess (?:piece|pawn)\b/.test(value);
  if (!supportedPawnTarget && /\bchess (?:knight|king|queen|rook|bishop)\b/.test(value)) return { kind: "unsupported", format, reason: "model" };
  if (!supportedPawnTarget && format) return { kind: "unsupported", format, reason: "model" };
  if (!supportedPawnTarget) return null;
  if (!format) return { kind: "clarify" };
  if (format === "obj" || format === "glb") return { kind: "generate", format };
  return { kind: "unsupported", format, reason: "format" };
}

function buildPawnMesh() {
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
  return { points, triangles, baseFaceCount: segments };
}

function formatCoordinate(value: number) { return (Math.abs(value) < 0.0000005 ? 0 : value).toFixed(6); }
const paddedLength = (length: number) => Math.ceil(length / 4) * 4;

function encodeObj(mesh: ReturnType<typeof buildPawnMesh>) {
  const lines = ["# Skai Desktop procedural chess pawn", "o ChessPawn", ...mesh.points.map((point) => `v ${point.map(formatCoordinate).join(" ")}`), "s off"];
  mesh.triangles.forEach((face, index) => { if (index === mesh.baseFaceCount) lines.push("s 1"); lines.push(`f ${face.map((pointIndex) => pointIndex + 1).join(" ")}`); });
  return new TextEncoder().encode(`${lines.join("\n")}\n`);
}

function encodeGlb(mesh: ReturnType<typeof buildPawnMesh>) {
  const positionSize = mesh.points.length * 3 * Float32Array.BYTES_PER_ELEMENT;
  const indexCount = mesh.triangles.length * 3;
  const binarySize = positionSize + indexCount * Uint16Array.BYTES_PER_ELEMENT;
  const binary = new Uint8Array(paddedLength(binarySize));
  const view = new DataView(binary.buffer);
  const minimum = [Infinity, Infinity, Infinity], maximum = [-Infinity, -Infinity, -Infinity];
  let offset = 0;
  for (const point of mesh.points) {
    for (const [axis, coordinate] of point.entries()) {
      const value = Math.fround(Number(formatCoordinate(coordinate)));
      view.setFloat32(offset, value, true); offset += 4;
      minimum[axis] = Math.min(minimum[axis], value); maximum[axis] = Math.max(maximum[axis], value);
    }
  }
  for (const face of mesh.triangles) for (const index of face) { view.setUint16(offset, index, true); offset += 2; }
  const document = {
    asset: { version: "2.0" }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0 }],
    meshes: [{ name: "ChessPawn", primitives: [{ attributes: { POSITION: 0 }, indices: 1, mode: 4 }] }],
    buffers: [{ byteLength: binarySize }],
    bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: positionSize, target: 34962 }, { buffer: 0, byteOffset: positionSize, byteLength: binarySize - positionSize, target: 34963 }],
    accessors: [{ bufferView: 0, componentType: 5126, count: mesh.points.length, type: "VEC3", min: minimum, max: maximum }, { bufferView: 1, componentType: 5123, count: indexCount, type: "SCALAR" }],
  };
  const json = new TextEncoder().encode(JSON.stringify(document));
  const jsonSize = paddedLength(json.length);
  const glb = new Uint8Array(12 + 8 + jsonSize + 8 + binary.length);
  const header = new DataView(glb.buffer);
  header.setUint32(0, 0x46546c67, true); header.setUint32(4, 2, true); header.setUint32(8, glb.length, true);
  header.setUint32(12, jsonSize, true); header.setUint32(16, 0x4e4f534a, true); glb.fill(0x20, 20, 20 + jsonSize); glb.set(json, 20);
  const binaryHeader = 20 + jsonSize;
  header.setUint32(binaryHeader, binary.length, true); header.setUint32(binaryHeader + 4, 0x004e4942, true); glb.set(binary, binaryHeader + 8);
  return glb;
}

export function validateLocalGlb(bytes: Uint8Array): { vertexCount: number; triangleCount: number } {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes.length < 28 || view.getUint32(0, true) !== 0x46546c67 || view.getUint32(4, true) !== 2 || view.getUint32(8, true) !== bytes.length) throw new Error("Invalid GLB header");
  const jsonLength = view.getUint32(12, true), jsonType = view.getUint32(16, true), binHeader = 20 + jsonLength;
  if (jsonType !== 0x4e4f534a || jsonLength % 4 !== 0 || binHeader + 8 > bytes.length || view.getUint32(binHeader + 4, true) !== 0x004e4942) throw new Error("Invalid GLB chunks");
  const binLength = view.getUint32(binHeader, true), binStart = binHeader + 8;
  if (binLength % 4 !== 0 || binStart + binLength !== bytes.length) throw new Error("Invalid GLB binary length");
  let document: Record<string, any>;
  try { document = JSON.parse(new TextDecoder().decode(bytes.subarray(20, binHeader)).trim()); } catch { throw new Error("Invalid GLB JSON chunk"); }
  const bufferLength = document.buffers?.[0]?.byteLength;
  const positionAccessor = document.accessors?.[0], indexAccessor = document.accessors?.[1];
  const positionView = document.bufferViews?.[positionAccessor?.bufferView], indexView = document.bufferViews?.[indexAccessor?.bufferView];
  if (document.asset?.version !== "2.0" || document.meshes?.[0]?.primitives?.[0]?.attributes?.POSITION !== 0 || document.meshes?.[0]?.primitives?.[0]?.indices !== 1
    || positionAccessor?.componentType !== 5126 || positionAccessor.type !== "VEC3" || positionAccessor.count !== 1026
    || indexAccessor?.componentType !== 5123 || indexAccessor.type !== "SCALAR" || indexAccessor.count !== 6144
    || !Number.isInteger(bufferLength) || bufferLength < 1 || bufferLength > binLength || binLength - bufferLength > 3) throw new Error("Unsupported GLB mesh structure");
  const posStart = binStart + (positionView?.byteOffset ?? 0) + (positionAccessor.byteOffset ?? 0);
  const idxStart = binStart + (indexView?.byteOffset ?? 0) + (indexAccessor.byteOffset ?? 0);
  if (!positionView || !indexView || positionView.buffer !== 0 || indexView.buffer !== 0 || positionView.target !== 34962 || indexView.target !== 34963
    || positionView.byteLength < 1026 * 12 || indexView.byteLength < 6144 * 2 || posStart + 1026 * 12 > binStart + bufferLength || idxStart + 6144 * 2 > binStart + bufferLength) throw new Error("GLB accessor exceeds its buffer");
  const minimum = [Infinity, Infinity, Infinity], maximum = [-Infinity, -Infinity, -Infinity];
  for (let vertex = 0; vertex < 1026; vertex += 1) for (let axis = 0; axis < 3; axis += 1) {
    const value = view.getFloat32(posStart + vertex * 12 + axis * 4, true);
    if (!Number.isFinite(value)) throw new Error("GLB contains a non-finite vertex");
    minimum[axis] = Math.min(minimum[axis], value); maximum[axis] = Math.max(maximum[axis], value);
  }
  for (let index = 0; index < 6144; index += 1) if (view.getUint16(idxStart + index * 2, true) >= 1026) throw new Error("GLB index exceeds the vertex count");
  if (JSON.stringify(minimum) !== JSON.stringify(positionAccessor.min) || JSON.stringify(maximum) !== JSON.stringify(positionAccessor.max)) throw new Error("GLB position bounds do not match vertex data");
  return { vertexCount: 1026, triangleCount: 2048 };
}

export async function createLocalPawnArtifact(format: "obj" | "glb"): Promise<ChatArtifact> {
  const mesh = buildPawnMesh();
  const bytes = format === "obj" ? encodeObj(mesh) : encodeGlb(mesh);
  if (format === "glb") validateLocalGlb(bytes);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  const sha256 = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
  let binary = "";
  for (let index = 0; index < bytes.length; index += 0x8000) binary += String.fromCharCode(...bytes.subarray(index, index + 0x8000));
  return { kind: "download", fileName: `chess-pawn.${format}`, mediaType: format === "obj" ? "model/obj" : "model/gltf-binary", contentBase64: btoa(binary), sizeBytes: bytes.length, sha256 };
}

export const createLocalPawnObj = () => createLocalPawnArtifact("obj");
export const createLocalPawnGlb = () => createLocalPawnArtifact("glb");
