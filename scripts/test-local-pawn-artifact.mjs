import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { classifyLocalArtifactIntent, createLocalPawnArtifact, createLocalPawnObj, validateLocalGlb } from "../apps/desktop/src/features/chat/localPawnArtifact.ts";

assert.deepEqual(classifyLocalArtifactIntent("make a 3D model of a chess piece as OBJ or FBX"), { kind: "generate", format: "obj" });
assert.deepEqual(classifyLocalArtifactIntent("make a 3D model of a chess pawn as FBX"), { kind: "unsupported", format: "fbx", reason: "format" });
assert.deepEqual(classifyLocalArtifactIntent("make a 3D model of a chess piece as GLB"), { kind: "generate", format: "glb" });
assert.deepEqual(classifyLocalArtifactIntent("make a 3D model of a chess pawn as glTF"), { kind: "unsupported", format: "gltf", reason: "format" });
assert.deepEqual(classifyLocalArtifactIntent("make a 3D model of a dog as OBJ"), { kind: "unsupported", format: "obj", reason: "model" });
assert.deepEqual(classifyLocalArtifactIntent("make a 3D model of a chess knight as GLB"), { kind: "unsupported", format: "glb", reason: "model" });
assert.deepEqual(classifyLocalArtifactIntent("make a 3D model of a chess piece"), { kind: "clarify" });
assert.equal(classifyLocalArtifactIntent("how do I model a chess piece?"), null);
assert.equal(classifyLocalArtifactIntent("write an OBJ exporter"), null);

const artifact = await createLocalPawnObj();
const bytes = Buffer.from(artifact.contentBase64, "base64");
assert.equal(artifact.fileName, "chess-pawn.obj");
assert.equal(artifact.mediaType, "model/obj");
assert.equal(bytes.length, artifact.sizeBytes);
assert.equal(createHash("sha256").update(bytes).digest("hex"), artifact.sha256);
assert.equal(artifact.sha256, "f3bdee5e94251c675de395e358233634ad271cd0dd238ca21bd38d2ef86db2e7");

// Independent consumer-side parse and topology check, separate from the generator.
const vertices = [], faces = [], edgeUse = new Map();
for (const line of bytes.toString("ascii").trimEnd().split("\n")) {
  const [kind, ...values] = line.trim().split(/\s+/);
  if (kind === "v") { const point = values.map(Number); assert.equal(point.length, 3); assert.ok(point.every(Number.isFinite)); vertices.push(point); }
  if (kind === "f") {
    const face = values.map((index) => Number(index) - 1);
    assert.equal(face.length, 3); assert.ok(face.every((index) => Number.isInteger(index) && index >= 0 && index < vertices.length)); faces.push(face);
    for (let i = 0; i < 3; i += 1) { const a = face[i], b = face[(i + 1) % 3], key = `${Math.min(a, b)}:${Math.max(a, b)}`; edgeUse.set(key, (edgeUse.get(key) ?? 0) + 1); }
  }
}
assert.equal(vertices.length, 1026);
assert.equal(faces.length, 2048);
assert.ok([...edgeUse.values()].every((uses) => uses === 2), "the generated surface is closed and two-manifold by edge count");

const glbArtifact = await createLocalPawnArtifact("glb");
const glbBytes = Buffer.from(glbArtifact.contentBase64, "base64");
assert.equal(glbArtifact.fileName, "chess-pawn.glb");
assert.equal(glbArtifact.mediaType, "model/gltf-binary");
assert.equal(glbBytes.length, 25248);
assert.equal(createHash("sha256").update(glbBytes).digest("hex"), "1143a03e8305f7fbaa8bd20949d45540257c6938d7270d82fce2935ab92ca418");
assert.deepEqual(validateLocalGlb(glbBytes), { vertexCount: 1026, triangleCount: 2048 });
for (const mutate of [
  (copy) => new DataView(copy.buffer).setUint32(8, copy.length - 4, true),
  (copy) => new DataView(copy.buffer).setUint32(4, 1, true),
  (copy) => new DataView(copy.buffer).setUint32(16, 0, true),
  (copy) => new DataView(copy.buffer).setUint32(20, 0, true),
]) {
  const invalid = glbBytes.slice(); mutate(invalid); assert.throws(() => validateLocalGlb(invalid), /Invalid|Unsupported|GLB/);
}
console.log(JSON.stringify({ ok: true, intentRouting: "pass", independentObjParse: "pass", obj: { vertices: vertices.length, triangles: faces.length, closedEdges: edgeUse.size, bytes: bytes.length, sha256: artifact.sha256 }, glb: { vertices: 1026, triangles: 2048, bytes: glbBytes.length, sha256: glbArtifact.sha256, invalidCasesRejected: 4 } }, null, 2));
