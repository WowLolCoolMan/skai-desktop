import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { classifyLocalArtifactIntent, createLocalPawnObj } from "../apps/desktop/src/features/chat/localPawnArtifact.ts";

assert.deepEqual(classifyLocalArtifactIntent("make a 3D model of a chess piece as OBJ or FBX"), { kind: "generate", format: "obj" });
assert.deepEqual(classifyLocalArtifactIntent("make a 3D model of a chess pawn as FBX"), { kind: "unsupported", format: "fbx", reason: "format" });
assert.deepEqual(classifyLocalArtifactIntent("make a 3D model of a dog as OBJ"), { kind: "unsupported", format: "obj", reason: "model" });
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
console.log(JSON.stringify({ ok: true, intentRouting: "pass", independentObjParse: "pass", vertices: vertices.length, triangles: faces.length, closedEdges: edgeUse.size, bytes: bytes.length, sha256: artifact.sha256 }, null, 2));
