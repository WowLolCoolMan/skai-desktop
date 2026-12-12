# Support reflection prototype

Standalone, in-memory prototype for the Support Persona event timeline. It is intentionally not imported by the app and does not write storage, call models, or open popups.

Files:

- `supportReflectionModel.ts` — typed event model and correction/forget validation.
- `SupportReflectionTimeline.tsx` — inline disclosure, editable rows, explicit Forget confirmation, keyboard shortcuts, compact prop, and encrypted-store gate.
- `supportReflectionModel.test.ts` — focused model tests (Vitest syntax).

Integration notes:

1. Mount below the Support Persona response with `events` held by the parent; keep the parent responsible for any future encrypted persistence.
2. Pass `encryptedStoreAvailable={false}` until the encrypted memory capability is real. Do not replace this with localStorage.
3. Keep chat scroll anchoring in the parent and preserve focus on the disclosure after closing.
4. Replace inline styles with the owning Support surface tokens when the builder integrates it; do not copy this prototype into shared CSS.

Acceptance targets: three field labels remain distinct, Correct edits one row, Forget requires inline Keep/Forget confirmation, Escape cancels edits, Ctrl/Cmd+Enter applies, and 1024px compact mode has no horizontal overflow.

Verification in this isolated folder:

- `apps/desktop/node_modules/.bin/tsc.cmd -p .tmp/support-persona-prototype/tsconfig.prototype.json` — PASS for the model and component.
- Node `--experimental-strip-types` model smoke — PASS for diagnosis-language rejection, single-row correction with timestamp retention, and explicit forget.
- A browser/RTL keyboard fixture is not installed in this checkout, so focus traversal, scroll anchoring, and 1024px rendering remain acceptance checks for the eventual owner integration rather than claims from this prototype.
