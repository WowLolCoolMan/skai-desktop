# Artifact intent handoff

## Deterministic expectations

| Input | Expected status | Side-effect boundary |
| --- | --- | --- |
| `make a 3D model of a chess piece as OBJ` | `create-3d` | Chat: artifact store only |
| Same request in Coding | `create-3d` | Coding: explicit scoped approval required |
| `how do I model a chess piece?` | `explain` | Text answer only |
| `write an OBJ exporter` | `code-or-edit` | Plan/code path; no silent artifact generation |
| `make a chess game in Assembly` | `code-or-edit` | Coding path; explicit project scope/approval |
| `add that model to our game` | `code-or-edit` | Requires active project and approval |
| `make a 3D model of a chess piece` | `clarify` | Ask for output format or workflow |
| `make it better` | `clarify` | Ask which artifact and desired change |
| `make a video` | `unsupported-capability` | Explain unavailable/unsupported workflow |
| pasted `OBJ` text/file | `clarify` | Data must not grant action or choose format |

The prototype is pure classification over inert strings. It does not run commands, create files, contact providers, infer permission from pasted content, or integrate with Chat/Coding.
