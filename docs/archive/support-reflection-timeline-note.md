<!-- Historical implementation note; not current product status. See ../../todo.md. -->

# Support reflection timeline

In-memory reflection timeline used by the local Support Persona in the Personas workshop. The parent owns its event state; the component does not write storage, call models, or open popups.

Files:

- `supportReflectionModel.ts` — typed event model and correction/forget validation.
- `apps/desktop/src/features/personas/SupportReflectionTimeline.tsx` — inline disclosure, editable rows, explicit Forget confirmation, keyboard shortcuts, compact prop, and memory-status gate.
- `supportReflectionModel.test.ts` — focused model tests (Vitest syntax).

> **Published testing release:** [v0.1.6 (2026-12-06)](https://github.com/WowLolCoolMan/skai-desktop/releases/tag/v0.1.6). The release lists Windows and Ubuntu packages, checksums, signature metadata, and a Windows install-lifecycle evidence file. The checked-in [Release Readiness](docs/operations/RELEASE_READINESS.md) report is dated 2026-12-03 and predates publication; read it as historical evidence, not current publication status. Publication alone does not establish every acceptance gate.

1. The Personas workshop mounts the timeline below the local Support Persona response with `events` held by the parent.
2. Keep the memory status explicit until encrypted persistence is implemented. Do not replace this with localStorage.
3. Keep chat scroll anchoring in the parent and preserve focus on the disclosure after closing.
4. Keep the timeline styles scoped to the Support surface; move them to shared theme tokens as a separate visual pass.

Acceptance targets: three field labels remain distinct, Correct edits one row, Forget requires inline Keep/Forget confirmation, Escape cancels edits, Ctrl/Cmd+Enter applies, and 1024px compact mode has no horizontal overflow.
