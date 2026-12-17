# Development & QA

This guide is the working entry point for contributors and coding agents. Read
[Architecture](ARCHITECTURE.md) before changing bridge, provider, persistence,
or command-isolation boundaries. Use [Roadmap & Status](ROADMAP_AND_STATUS.md)
for the current product snapshot, and keep completed claims tied to evidence.

## Required first and last checks

Read [AGENTS.md](../AGENTS.md), then choose an active [TODO task](../todo.md) and honor its work gate. Run `node scripts/check-project-docs.cjs` and `git diff --check` at handoff. The docs check validates canonical entry points, local links and task IDs, not feature claims; record command, exit status, artifact and evidence grade in the TODO and PR. Test live work only in an approved isolated environment. On Windows, if the npm wrapper cannot find the compiler, run `node apps/desktop/node_modules/typescript/bin/tsc --project apps/desktop/tsconfig.json --noEmit` after dependencies are present.

## Prerequisites

- Windows 10/11 x64 or Ubuntu 24.04 x64 for the checked desktop workflows.
- Node.js 24, the CI baseline used by the Electron workflow.
- .NET 10 SDK for Agent Host and Core build/test commands.
- A local model runtime only when a workflow test needs model responses. Most
  protocol and UI fixture tests use synthetic local data.

Native macOS packaging and Coding command isolation are not currently verified.
See [Release Readiness](operations/RELEASE_READINESS.md) before treating a
platform as supported.

## Install and run the desktop app

From the repository root:

```sh
npm ci --prefix apps/desktop
npm run desktop:dev
```

The desktop CI workflow uses the same locked dependency install. To build the
renderer and open the built Electron shell:

```sh
npm run desktop:build
npm run open:desktop
```

Do not commit generated output from `dist/`, `node_modules/`, or `.tmp/`.

## Common checks

Run focused checks for the change, then add broader gates when its risk
requires them. Commands below are defined by the root `package.json`.

```sh
npm run check:syntax
npm run check:hygiene
npm run audit:electron-runtime
npm run audit:local-only
npm test
npm run agent-host:build
npm run desktop:typecheck
npm run desktop:build
```

`npm test` runs the .NET Core test project. For a focused app-host smoke:

```sh
npm run smoke:agent-host
npm run smoke:project-editor
npm run smoke:project-terminal
npm run smoke:chat-queue
npm run smoke:personas
```

The packaged UI and release checks cover different boundaries:

```sh
npm run smoke:electron:ui-matrix
npm run smoke:electron:overflow
npm run smoke:electron:accessibility
npm run smoke:electron:themes
npm run smoke:electron:artifact
npm run check:acceptance-evidence
npm run check:release-readiness
```

For the model-backed Coding split, the UI matrix accepts
`UI_MATRIX_EXERCISE_CODING=1` and `UI_MATRIX_EXERCISE_SIDE_CHAT=1`. Check the
script comments and existing CI invocation before using optional flags; a
fixture-only route smoke does not exercise a live local model.
`npm run smoke:windows` is the staged Windows suite; it requires its documented
Windows toolchain and fixtures. Release and update tests must use a disposable
profile and exact staged artifacts.

## Choose evidence for the behavior

| Change | Starting checks |
|---|---|
| Renderer UI or responsive layout | `npm run desktop:typecheck`, `npm run desktop:build`, relevant UI matrix routes and viewport sizes, keyboard/accessibility smoke |
| Agent Host or protocol | `npm run agent-host:build`, `npm run smoke:agent-host`, focused protocol tests |
| Core safety or persistence | `npm test` and the focused Core or host fixture |
| Electron IPC or runtime | `npm run check:syntax`, `npm run audit:electron-runtime`, bridge/runtime tests |
| Local-only or provider behavior | `npm run audit:local-only` plus a fail-closed synthetic provider test |
| Packaging, installer, or update | exact artifact fingerprint, artifact smoke, isolated install/update lifecycle, and release-readiness gate |
| Documentation only | relative-link and heading-anchor audit, repository hygiene, `git diff --check` |

## Acceptance rules

- Record the exact source commit and, for packaged claims, the package or
  renderer fingerprint. A source build does not prove a packaged release.
- Label fixture, local-provider, hosted-service, and native-platform evidence
  separately. Never describe a synthetic fixture as a live provider pass.
- Use a disposable profile and synthetic project for UI, persistence, update,
  and failure-injection work. Do not overwrite a user's profile or data.
- Exercise both expected success and failure/recovery paths for behavior that
  can fail, including retry, cancellation, unavailable providers, and restart.
- For UI changes, record viewport, theme, navigation route, keyboard state, and
  screenshot names. A DOM assertion alone does not prove a control is visible
  or reachable.
- Do not claim release readiness from typecheck, a development launch, or a
  renderer-only smoke. Use [Release Readiness](operations/RELEASE_READINESS.md)
  and the actual release workflow for release claims.

Settings -> Advanced -> Local health snapshot -> **View build evidence** shows the
renderer-declared desktop package version. It does not read the installed package,
prove an exact source commit or artifact digest, or convert a Host health response
into installed-build evidence. Compare exact build and signed release receipts
outside this screen before attributing an installed build to a tested artifact.
## Evidence sources

- [Capability Matrix](planning/CAPABILITY_MATRIX.md) — status and linked
  evidence by user-facing area.
- [Acceptance Evidence](operations/ACCEPTANCE_EVIDENCE.md) — required evidence
  shape and preserved test records.
- [Release Readiness](operations/RELEASE_READINESS.md) — exact-artifact gaps.
- [Release Guide](operations/RELEASING.md) — versioning, packaging, update, and
  publication checks.
- [Contributing](../CONTRIBUTING.md) — license and pull-request requirements.

### Coding split regression (SKAI-101)

Use an inert project in the renderer at 1024×768 and 1440×900. Simulate an active task and
a rejected send with the draft preserved. Open Editor from Add to split. Verify the message list
has at least 130 CSS pixels of height and the composer stays on screen without horizontal page
overflow. Scroll Thread work independently, focus Stop without activating it, then close Editor
and verify the same draft. With an already-loaded disposable file and a dirty synthetic Monaco buffer, close the last Editor both with X and via Editor options → Close editor, then reopen. Verify the file draft, separate chat draft, focused Add to split control, and logical message position. This fixture tests layout and in-memory editor state, not native typing, real file writes or task execution.

### Companion capture-loss fixture (SKAI-201)

With Node 24 run
`node --experimental-loader ./scripts/companion-call-ts-loader.mjs --test scripts/test-companion-capture-loss.ts`.
The shared native adapter and Companion call session run against invented
tracks, recognition callbacks and model leases. An ended or removed track or
terminal recognizer loss must fail the current call and stop capture. A brief
mute must not end the call. A stale callback cannot affect redial, and an
unconfirmed lease release must block it. This does not enable Companion calls
or verify a live engine. Test physical unplug, recovery and device teardown
only on the approved disposable build.

### Chat-to-project handoff regression (SKAI-101)

Run `node --test scripts/test-chat-project-handoff.mjs scripts/test-navigation-ownership.mjs`
using Node 24. The fixture executes the workspace hook and navigation with
synthetic storage and history. Delay the passive tab update, open Coding from
an existing Chat, then return using Back and the original tab. Confirm the same
tab ID and verified conversation ID, including when Coding opens a saved or
fresh project. A missing or mismatched owner must not replace the prior Chat
entry, and a non-Chat entry must not be relabeled.

This fixes which draft owner is restored, not how draft contents are stored.
On the pinned disposable Windows candidate, repeat with two synthetic Chat
drafts and an attachment. Check exact text and attachment after Back, tab
selection and restart; confirm neither appears in the other Chat or Coding.
The deterministic fixture does not verify Electron, IndexedDB, or live files.

### Marketplace search recovery checks

Run `node --test scripts/test-marketplace-curated-preview.cjs` and
`node --test scripts/test-marketplace-install-receipt.cjs` with Node 24.
The fixtures cover stale search ownership, clear, re-entry, cancellation and
reviewed-package disclosure. Download consent is explicit. These checks do not
download models or verify installed digests or live Ollama compatibility.

### SkaiFall geometry fixture

The isolated SkaiFall coordinate helper maps validated inert window snapshots
to logical drawing coordinates. Run `node --test scripts/test-skaifall-geometry.mjs`.
The helper does not capture a window or enable sharing. Native consent, target
ownership and display changes require separate acceptance.
