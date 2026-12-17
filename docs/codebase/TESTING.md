# Testing Patterns

> Current checks exclude the retired AirLLM integration. Dated historical results remain in [Acceptance Evidence](../operations/ACCEPTANCE_EVIDENCE.md).

## 1) Test Stack and Commands

- Primary test framework: .NET Core test executable/project (`native/SkaiDesktop.Core.Tests`) plus Node.js black-box smoke scripts.
- Assertion/mocking tools: explicit assertions in C# and Node; disposable loopback HTTP servers, isolated profiles, Electron CDP, and fixture files rather than a renderer mocking framework.
- Commands:

```bash
npm test
npm run desktop:typecheck
npm run desktop:build
npm run check:renderer-bundle
npm run package:electron
npm run check:protocol-contract
npm run smoke:electron:artifact
npm run smoke:electron:accessibility
npm run smoke:electron:ui-matrix
npm run smoke:electron:release-loop
npm run smoke:agent-host
```

## 2) Test Layout

- C# unit/domain tests live in `native/SkaiDesktop.Core.Tests`.
- Protocol and workflow acceptance lives in root `scripts/smoke-*.cjs` and related `scripts/test-*.cjs` files.
- Packaged renderer tests launch the built Electron artifact and communicate through CDP; they are not co-located React unit tests.
- CI orchestration is in `.github/workflows/electron-ci.yml` and `.github/workflows/release.yml`.

## 3) Test Scope Matrix

| Scope | Covered? | Typical target | Notes |
|---|---|---|---|
| Unit/domain | yes | Core stores, policies, sandbox, update logic | `native/SkaiDesktop.Core.Tests`, focused Node tests |
| Protocol/integration | yes | Agent Host requests, loopback runtimes, MCP, project/Git flows | disposable profile and local fixtures |
| Packaged E2E | yes | Electron startup, routes, settings, chat, coding, media, accessibility | `smoke-electron-artifact.cjs`, `smoke-electron-ui-matrix.cjs` |
| Live external services | partial | real Ollama, ComfyUI, GitHub, voice packs, hardware | acceptance is environment-dependent and clearly marked in docs |
| Manual accessibility/visual | partial | keyboard, screen readers, pet timing, native Linux compositor | automated checks do not replace human acceptance |

## 4) Mocking and Isolation Strategy

- Tests redirect profile paths (`SRAI_*`, `APPDATA`, XDG paths) to disposable temporary directories.
- Local model/MCP/HTTP fixtures use loopback servers; destructive project actions point at generated temporary projects.
- Packaged Electron smoke uses a disposable user-data directory and cleans child processes in `finally` blocks.
- The Coding panel smoke waits for delayed `project.files` hydration before
  selecting `README.md`; this avoids asserting against a transient empty
  Files & Changes DOM. It then verifies the safe Markdown preview contains
  readable content, returns to Monaco, and completes the existing save/undo
  persistence path. The wait is bounded (60 × 100 ms) and failure diagnostics
  report only visible panel state.
- Common failure mode: stale build artifacts, missing platform runtime/speech packs, or concurrent .NET output contention; rebuild/stage the artifact and isolate profiles before diagnosing product behavior.

## 5) Coverage and Quality Signals

- No coverage tool or percentage threshold is configured (`[TODO]`).
- Strong signals are typecheck, build, syntax/audit gates, Core tests, Agent Host protocol smoke, packaged artifact smoke, accessibility, overflow, and the UI matrix.
- `check:protocol-contract` compares the TypeScript protocol version with the
  Agent Host version, rejects duplicate method names, and fails when
  `runtime.health` advertises a method without a dispatcher. It also fails if
  a dispatcher method is omitted from the advertised capability surface. The
  current surface includes GitHub status, device-flow auth, repository-listing,
  and guarded clone-operation seams.
- `smoke:agent-host` also verifies that GitHub status never returns a token and
  that device-flow begin, repository cloning, and repository listing stay
  explicitly gated when the isolated profile has no connection.
- The packaged UI matrix can exercise the user-visible Settings → Integrations
  readiness row with `UI_MATRIX_ROUTE=settings
  UI_MATRIX_EXERCISE_GITHUB_STATUS=1`; it verifies the Open Coding and Refresh
  actions and calls `github.status` through the real renderer bridge. The
  Permission Center check polls the panel rendered by its own
  `security.overview` request before asserting disclosure text. Because the
  matrix visits every Settings category in one session, the poll allows one
  normal bridge-request deadline when an earlier Advanced diagnostics check is
  still draining; it never issues a duplicate request that could race the
  component.
- The same matrix can exercise the Projects repository browser with
  `UI_MATRIX_ROUTE=projects UI_MATRIX_EXERCISE_GITHUB_REPOSITORIES=1`; it
  verifies the panel, connection-gated empty state, clone guidance, retry
  action, and safe `github.repositories.list` response without requiring a
  live GitHub token.
- The Settings exercise also verifies the no-client-ID auth guard with
  `UI_MATRIX_ROUTE=settings UI_MATRIX_EXERCISE_GITHUB_STATUS=1`; it does not
  contact GitHub or create a credential in the isolated profile.
- The packaged Coding smoke now covers the Monaco acceptance path: project selection, delayed file-index hydration, README open, edit, Review diff, return to Editor, save, and undo. It establishes the README through `project.file.read` before editing, verifies the working-copy marker in Monaco, reads the saved content back through Agent Host, and confirms Undo restores the exact baseline. It runs against the staged Electron artifact with `UI_MATRIX_QUICK=1 UI_MATRIX_ROUTE=coding UI_MATRIX_EXERCISE_CODING=1 npm run smoke:electron:ui-matrix` and passed across five window sizes on 2026-12-03. `SKAI_RELEASE_LOOP_RUNS=5 npm run smoke:electron:release-loop` then passed five consecutive fresh launches, each including the artifact smoke and Coding-enabled 22-route matrix. Remaining gaps are real microphone/voice quality, native Linux compositor, signed release lifecycle, manual/live project acceptance, and some external integrations (`docs/planning/SKAI_PREMIUM_UI_PROGRESS.md`, `docs/operations/RELEASE_READINESS.md`).
- The release workflow's Windows job runs the exact packaged artifact through the quick UI matrix, overflow, and theme gates after accessibility. This is a CI contract, not a claim that the published release has passed; attach the workflow run and artifact metadata before promotion.
- The same focused Coding path records `[monaco-first-use]` and
  `[monaco-language-load]` performance entries after the first editor import
  and seeded README selection. It asserts non-negative durations, a visible
  editor, and a completed markdown tokenizer load, but deliberately does not
  enforce a machine-dependent threshold; use the recorded values to guide
  regressions and future language-level splitting.
- The Chat composer context-preview acceptance path uses `UI_MATRIX_QUICK=1 UI_MATRIX_ROUTE=chat UI_MATRIX_EXERCISE_CONTEXT_BUDGET=1 npm run smoke:electron:ui-matrix`. It seeds a disposable conversation, fills an oversized draft, verifies the opt-in newest-first omission preview, and clears the draft before exit. The estimate is intentionally guidance rather than a provider-tokenization guarantee.
- The packaged Coding split acceptance path uses `UI_MATRIX_ROUTE=coding UI_MATRIX_VIEWPORT=1440x900 UI_MATRIX_VARIANT=dark,false UI_MATRIX_EXERCISE_CODING=1 UI_MATRIX_EXERCISE_CODING_PANELS=1 UI_MATRIX_EXERCISE_SIDE_CHAT=1 npm run smoke:electron:ui-matrix`. It reloads the app, restores the project and Coding Agent thread, runs a two-request loopback model-backed Side chat task, and asserts the main-thread/right-pane split and project-scoped tabs.
- The same Coding path also asserts that the Monaco editor header is a bounded two-row control group at compact split widths. The smoke matrix ignores Monaco's internal hidden input textarea when checking visible-control overlap, then verifies the user-facing editor, Preview, Review diff, Undo, Save edit, and Reveal in tree controls remain reachable at `1280x720` and `1920x1080`.
- The packaged Persona continuity path uses `UI_MATRIX_QUICK=1 UI_MATRIX_ROUTE=persona-workshop UI_MATRIX_EXERCISE_PERSONA=1 npm run smoke:electron:ui-matrix`. After opening the seeded persona thread and returning to the library, it asserts the same persona remains selected before exercising duplicate/create workflows. Selection persistence is device-local UI state and is not sent to the Agent Host.
- The same Persona path seeds an archived thread and asserts it is omitted from the active Workshop list, so “Remove from Workshop” remains durable after reload while backup/export can still request archived records explicitly.
- The packaged overflow gate (`npm run smoke:electron:overflow`) treats compact numeric status controls as tabular data. The composer context meter therefore declares `font-variant-numeric: tabular-nums`; this keeps its estimate width stable at every tested viewport and prevents a false non-tabular overflow finding. The artifact gate passed 11 routes × five widths on 2026-12-02.
- The packaged accessibility gate (`npm run smoke:electron:accessibility`) now verifies the context meter's ARIA name as part of its 16-route WCAG scan; the current packaged artifact reports zero WCAG violations. Settings marks its Chat underlay `aria-hidden` and inert while the modal is open, so the scan no longer treats background controls as actionable overlap findings. Its remaining incomplete contrast checks are classified as `decorative-heuristic` (for `aria-hidden`/non-text icon targets); neither classification suppresses a WCAG violation, and manual review remains required.
- The same accessibility gate now exercises the Settings modal's keyboard boundary on the packaged artifact: Tab and Shift+Tab wrap within the dialog, and Escape closes it. The report exposes `settingsModal.forwardWrap`, `settingsModal.reverseWrap`, and `settingsModal.escapeCloses`; the current run reports all three true.
- The same artifact smoke records a disposable sub-100 ms WebM and probes its local metadata before the normal frame-extraction path. The boundary accepts Chromium's zero/near-zero duration output only when the EBML signature and non-negative bounded duration are valid, preventing negative timestamp regressions from being hidden by the longer clip.
- Marketplace model cards expose a compact license badge: published terms are visible before expansion, while missing metadata is labeled `License review` and repeated in the detail/review copy instead of looking install-ready by default. The Marketplace UI matrix asserts this card-level signal before opening details; see Acceptance Evidence Slice 77.
- The Chat composer media preflight is covered by the same UI matrix's `UI_MATRIX_EXERCISE_OMNIMODAL=1` path. It opens Add → Files and folders and requires the rendered menu to include a Vision capability hint, so users receive provider guidance before attaching images without making unsupported media a hard blocker.
- Chat provider failure handling is exercised through the normal packaged Chat matrix and compile gates. Send, retry, and edit paths share the redacted formatter; edit failure recovery is covered by the code contract that restores the previous message list and clears the busy state before surfacing the actionable provider/model guidance.
- The packaged Settings matrix settles the five-card Local health snapshot and requires Refresh checks, Copy summary, Download report, and setup/retry actions. The report schema is `skai-diagnostics.v1`; the renderer redacts credential-shaped values before creating the local JSON download.
- The focused Marketplace voice matrix uses `UI_MATRIX_QUICK=1 UI_MATRIX_ROUTE=marketplace UI_MATRIX_VIEWPORT=1440x900 UI_MATRIX_EXERCISE_VOICE_MARKETPLACE=1 npm run smoke:electron:ui-matrix`. It opens Marketplace → Voices, requires the supported voice rows to render, and verifies the selected detail exposes a `LOCAL VOICE SETUP` readiness state before any voice selectors are shown. It is intentionally a rendered-flow check; pack download quality, platform speech-service behavior, and cancellation remain covered by the voice adapter acceptance scripts.
- Pet wander normalizes negative-zero screen coordinates before calling Electron `setPosition`; this is covered indirectly by the packaged multi-monitor/window matrix and directly by `node scripts/test-pet-wander.cjs`.

## 6) Evidence

- `native/SkaiDesktop.Core.Tests`
- `scripts/smoke-agent-host.cjs`
- `scripts/check-agent-protocol-contract.cjs`
- `scripts/smoke-electron-artifact.cjs`
- `scripts/smoke-electron-accessibility.cjs`
- `scripts/smoke-electron-ui-matrix.cjs`
- `.github/workflows/electron-ci.yml`
- `docs/operations/ACCEPTANCE_EVIDENCE.md`
