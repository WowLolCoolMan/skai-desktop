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

## Linux AppImage rehearsal

On main, manually run **Linux AppImage packaging rehearsal (receipt only)**. It uses the same stock AppImage wrapper and checks the updater metadata against the generated image. The job summary records the commit and tree, image SHA-256, and metadata version, size and SHA-512. The image is not signed, uploaded, published or launched. This runs under a distinct check name and does not replace ordinary CI or release checks. Packaging evidence does not prove install or update behavior.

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
### Blocked-thread incoming call boundary (SKAI-201)

Run `node --no-warnings --experimental-loader ./scripts/companion-call-ts-loader.mjs --test scripts/test-companion-blocker-calls.ts`.
The injected coordinator only offers a genuine unresolved direction question
on the latest, recently progressing run of a granted thread. It requires a
fresh Host readback, explicit opt-in, verified local voice availability and
positive away-from-thread availability before offering, and respects DND and
quiet hours before and after Answer. Debounce, one expiring offer, cooldown and
duplicate-question suppression prevent ringing on routine events. The preview
has no names; only the accepted private session can use the display name
resolved from Companion settings. One accepted session may expose the exact question, takes at most
one repeat, and ends on same-question resolution, explicit Done, interruption,
context loss, silence or a hard deadline. Only explicit user choices produce
drafts and a reviewed, exact-scope answer-note descriptor. The coordinator does
not attach text, approve work, launch tasks or start any call.

The existing in-app card remains a private **text-only** notice. Its **Open
question** button opens Companion Chat after a local freshness check. The revealed question stays tied to the exact granted project, run and journal event. Revoking or switching the tracked grant hides it at render and discards the scoped activity; late reads cannot bring it back, and Companion history keeps only still-granted project summaries. It is not
the planned cross-app Discord-style call window. Never route its raw journal
event into a native popup or treat a well-shaped event as authentic.

The native next slice belongs in Electron main: a dedicated sandboxed, focusable
popup with non-activating initial show, one per active offer, and a narrow
sender-checked Answer/Decline channel. The pet window demonstrates a floating,
non-activating show path but cannot serve as the call UI. Do not leak project,
thread, task or question in the cross-app title, notification or preview. Do not
ring until the exact local path is genuinely available; Answer and pickup must
use the reviewed local session, not generic task execution. Validate Escape to
decline, visible keyboard focus, screen-reader names, no forced foreground
focus, placement, mute/DND and teardown across apps on isolation-approved
Windows and Linux. Dependencies: authenticated Host question+thread readback,
local leased two-way voice and a separate atomic reviewed-answer operation. The session-stopped event
is scoped to its ID for overlay/audio cleanup; it is not proof of a native
share session or hardware shutdown.
No native popup, ring, playback or permission was tested here.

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

### Companion synchronous termination fixture (SKAI-201)

Run `node --experimental-loader ./scripts/companion-call-ts-loader.mjs --test scripts/test-companion-sync-termination.ts`
with Node 24. End and Cancel from the initial voice event or the state
subscriber stop the attached call before ringing, warmup, or capture and
release its exact lease. In the shared Support engine, stop from ring
notifications without reviving pickup, emit one speech cancellation when
notifications re-enter termination, and allow retry only after teardown.
These fixtures use fake audio and leases. They do not enable live calls.

### Companion disposal fault fixture (SKAI-201)

With Node 24 run
`node --experimental-loader ./scripts/companion-call-ts-loader.mjs --test scripts/test-companion-dispose-fault.ts`.
When local audio disposal throws, still reconcile the exact model lease.
Keep redial blocked while release is unconfirmed and keep the same session
blocked if audio cleanup is also unconfirmed, even after a successful lease
retry. Check stale playback and recognizer events, hangup during an event
notification, and diagnostics that omit raw adapter/host errors. This is an
injected fixture, not evidence that live audio resources stopped.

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

### Companion greeting completion fixture (SKAI-201)

Run `node --experimental-loader ./scripts/companion-call-ts-loader.mjs --test scripts/test-support-voice-call-session.ts scripts/test-companion-call-session.ts`
with Node 24. Playback gets a separate deadline once it actually starts
(45 seconds by default). If it never finishes, cancel playback and fail
before starting the microphone. The exact Companion lease must be released
or redial stays blocked. A late output event or deadline cannot affect another
attempt, and normal completion clears the deadline before capture.
These fixtures do not enable or verify live Companion audio.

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
