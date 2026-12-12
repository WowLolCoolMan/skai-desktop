# FBX feasibility handoff

## Read-only result

No verified installed FBX exporter or validator was found in the inspected project declarations or explicitly available command names. No converter was invoked and no user folders were searched.

Therefore FBX must be presented as **unsupported locally**, not as a successful export capability.

## Safe fallback

Offer the user a choice:

1. Export OBJ for broad mesh compatibility.
2. Export GLB/glTF for a modern textured asset path.
3. Configure a reviewed FBX converter later, with an explicit path, fixed arguments, bounded input/output directories, and a roundtrip validation step.

Do not silently relabel OBJ or GLB as FBX. A pasted filename or file content must not grant permission to run a converter or choose an output format.

## Required verification if FBX is added

- Record converter name, version, executable path, and license.
- Restrict input/output to the user-selected artifact workspace.
- Reject path traversal and arbitrary extra arguments.
- Export a fixture mesh and import it again.
- Compare vertex/face counts, transforms, material slots, UV presence, and unit scale within documented tolerances.
- Report missing textures/materials as a warning, not a silent success.
- Keep conversion behind explicit user confirmation.
