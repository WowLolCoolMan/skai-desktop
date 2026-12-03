# Testing Patterns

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
- AirLLM removal tests use a temporary `Skai/AirLLM`-shaped directory and the
  internal managed-root guard; they never create or delete the user's real
  LocalAppData runtime.
- The Coding project model profile follows the same optional-runtime boundary
  as Chat and specialist delegation: renderer checks keep AirLLM out of the
  Project default picker and ignore stored profiles until `airLlmReady` is true.
- Settings → Agents applies the same guard to the subagent picker and clears a
  stale unavailable AirLLM choice before saving; the forced-clean Settings
  matrix covers the route's five supported window sizes.
- A/B Compare receives the readiness flag explicitly and filters its two model
  selectors before resolving a comparison target; a clean packaged route must
  show the normal no-model handoff when AirLLM is unavailable. The focused
  matrix emits `[compare-airllm-boundary]` and fails if either selector contains
  an AirLLM option.
- Historical assistant replies use the same readiness boundary for their
  “Retry with model” control; the Chat fixture emits
  `[chat-retry-airllm-boundary]` in a forced-clean run.
- Workspace search filters and local model results use the same boundary, with
  `[workspace-search-airllm-boundary]` covering the packaged Search route.
- The Chat composer’s persisted vision-model preference also respects the
  boundary, so an unavailable AirLLM vision choice cannot be selected for
  image or computer-use planning.
- User-facing context labels follow the same fail-closed rule: onboarding,
  Chat context/capacity summaries, and Coding project context replace stale
  unavailable AirLLM metadata with a neutral unavailable label. The forced
  clean UI matrix emits `[onboarding-airllm-boundary]` and
  `[coding-airllm-boundary]` and fails on visible AirLLM text in those surfaces.
- The primary `ModelPicker` and Chat vision preflight also inspect the raw
  model inventory, not only the normalized provider state. This prevents a
  stale AirLLM model from returning through the picker trigger or persisted
  vision preference after startup fallback; the Chat matrix guard checks those
  controls alongside retry options.
- The shared provider boundary also classifies legacy provider-less Hugging
  Face repository IDs (for example `Qwen/Qwen3-32B`) as optional AirLLM model
  IDs. Models, Compare, historical retry, Coding, Settings, and the shared
  picker all use that rule while preserving explicit `hf.co/` Ollama proxy
  IDs. The focused packaged Coding smoke advertises
  `legacy/airllm-fixture` from its loopback `/models` response and emits
  `[coding-airllm-legacy-id-boundary]` when the ID stays hidden.
- The Coding panel smoke waits for delayed `project.files` hydration before
  selecting `README.md`; this avoids asserting against a transient empty
  Files & Changes DOM. It then verifies the safe Markdown preview contains
  readable content, returns to Monaco, and completes the existing save/undo
  persistence path. The wait is bounded (60 × 100 ms) and failure diagnostics
  report only visible panel state.
- Coding task history applies the same fail-closed display rule: task model
  context, delegated child-agent labels, and the active project-agent roster
  replace stale unavailable AirLLM metadata with `Optional runtime unavailable`.
  The forced-clean Coding matrix includes those selectors in
  `[coding-airllm-boundary]`, so a historical task cannot silently make AirLLM
  look like a built-in model after the runtime is removed or becomes missing.
- Settings → General → Preferred models also filters stale AirLLM inventory
  rows with the same readiness signal. The packaged artifact smoke emits an
  `AirLLM preferred-model boundary` result and fails if any preferred-model
  option mentions AirLLM in a clean profile.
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
- AirLLM is intentionally not part of the default provider surface. The packaged artifact keeps only the small worker/manifest seam needed by Marketplace installation, while Settings hides the provider until `airllm.status` reports installed dependencies. Marketplace → Tools exposes the optional runtime install flow; the artifact smoke still verifies the seam and model review gate without downloading Python dependencies or model weights.
- `smoke:agent-host` also asserts that `marketplace.catalog` contains no AirLLM tool entry (built-in or otherwise). This keeps the optional runtime out of the host's pushed/built-in catalog; the renderer owns the explicit Marketplace install row and only adds AirLLM to installed inventory after readiness.
- The packaged artifact smoke walks the staged AirLLM seam against an explicit two-file allowlist (`requirements.txt` and `skai_airllm.py`) and fails if a README, direct installer script, virtual environment, Python package tree, or common model-weight file is bundled. This keeps the default installer payload small and optional while preserving the Marketplace setup path.
- AirLLM model review actions stay inside Marketplace: unavailable model cards and the review dialog route to the Tools setup row rather than Settings. The focused Marketplace matrix verifies the clean profile's Tools install action; installed-runtime model selection remains a separate hardware-dependent acceptance path.
- `npm run smoke:airllm` complements the clean artifact branch with an installed-worker preflight: the sidecar returns a structured CUDA/NVIDIA capability error when no compatible GPU runtime is present and does not download model weights. It is an adapter readiness check, not proof of full model inference.
- The packaged artifact smoke now checks this AirLLM boundary in a clean profile: the Settings provider selector mirrors the runtime's installed-dependency state, while Marketplace → Tools still exposes an `AirLLM runtime` row with a state-matched `Installed` or `Install optional runtime` action and optional-runtime copy. This prevents an installer payload from silently becoming a default user-facing provider.
- Marketplace is the only AirLLM setup handoff: the optional-runtime detail keeps its install/readiness action in Tools and does not offer a redundant Settings shortcut. The packaged artifact smoke asserts the removed `Open runtime settings` handoff stays absent.
- Installed & updates now exposes a guarded `Remove` action for a ready AirLLM runtime. Agent Host blocks removal during setup, while any chat/coding/subagent setting still selects AirLLM, or while automatic fallback is enabled; the managed-folder remover refuses reparse points and deletes only Skai's isolated Python environment. Model weights, cache files, and settings are retained. Slice 83 does not invoke removal against the user's profile.
- The same artifact smoke records a disposable sub-100 ms WebM and probes its local metadata before the normal frame-extraction path. The boundary accepts Chromium's zero/near-zero duration output only when the EBML signature and non-negative bounded duration are valid, preventing negative timestamp regressions from being hidden by the longer clip.
- When the optional dependencies are absent, Settings hides the AirLLM runtime callout/help and Integrations lists only the ordinary local services; the only exception is a recovery warning for an older profile that still has AirLLM selected. This keeps Marketplace → Tools as the discovery/install surface rather than advertising an unavailable built-in.
- The packaged artifact smoke explicitly visits Settings → Integrations in both runtime states: clean profiles must contain no AirLLM integrations copy, while an installed runtime may disclose the local AirLLM service.
- The same artifact smoke visits Marketplace → Installed & updates and asserts
  the optional AirLLM runtime record is present only when `airllm.status` reports
  ready dependencies. The record is health-checkable and has no fabricated
  uninstall action; clean profiles must not show it.
- The same packaged gate can force that clean-install branch deterministically with `SKAI_ARTIFACT_AIRLLM_UNAVAILABLE=1 npm run smoke:electron:artifact`; the 2026-12-03 run reported `dependenciesAvailable: false`, no AirLLM provider option, and an `Install optional runtime` Marketplace action.
- The clean artifact gate explicitly selects the top-level Marketplace **Discover** tab before checking the body text, so a persisted or previously visited Tools view cannot make the Discoverability assertion pass accidentally; it requires `discoverActive: true` and no AirLLM text, then separately verifies the Tools row and install action.
- The Model Library applies the same boundary: cached AirLLM rows and AirLLM guidance are omitted until the dependency probe is ready, so a clean install does not turn an optional runtime into a default model-page recommendation.
- The Chat model picker and capacity disclosure apply the same boundary: a clean profile does not list cached AirLLM models or advertise an unavailable AirLLM readiness state; the optional route becomes eligible only when the runtime reports dependencies ready.
- Coding Activity applies the same boundary to delegated specialist-model selection: cached AirLLM models stay out of the dropdown until the shared runtime readiness signal is true, without adding a blocking status request to the Coding page.
- Automatic AirLLM capacity fallback is opt-in: new settings default to `false`, the Settings toggle is rendered only after the optional runtime reports installed dependencies, and the host honors a persisted `true` value only for a local capacity/compatibility failure. Native coverage asserts the new-profile default and the packaged boundary smoke covers both runtime states.
- Settings also normalizes a stale persisted `AirLLM` selection when the optional environment is missing: the hidden provider is replaced by the first available local provider in the selector and a warning links back to Marketplace → Tools. This keeps older profiles usable without silently installing or invoking AirLLM.
- The Agent Host applies the same boundary on explicit AirLLM chat requests: it checks readiness before compaction or worker startup and returns the Marketplace guidance when the optional environment is unavailable.
- Missing-runtime guidance is Marketplace-only as well: the readiness message and the direct stream guard no longer expose the repository's scripted `services/airllm` installer path or the developer `SKAI_AIRLLM_SCRIPT` override. Native Core coverage asserts that user-facing recovery text contains Marketplace guidance without development bootstrap details.
- Workspace startup also normalizes a stale persisted AirLLM provider to an ordinary local provider before the chat surface renders. The original requested provider is retained only for the Settings recovery warning; a readiness check restores AirLLM only when its optional dependencies are actually available.
- Workspace startup also holds a stale persisted AirLLM model ID out of the active chat state until the optional dependency probe is ready. Conversation restore, provider changes, and explicit model selection clear or replace that pending value; the packaged clean-profile smoke records the primary model label and fails if the known AirLLM fixture survives.
- The Chat picker and composer independently fail closed for a Hugging Face-style repository ID when AirLLM readiness is not true (while preserving explicit `hf.co/` Ollama proxy IDs). This protects the first-render/restore race even if a legacy conversation reintroduces the model after workspace settings hydrate.
- Native coverage also asserts that `AirLlmProvider.IsInstalled` tracks dependency readiness rather than the presence of the packaged worker file.
- The Agent Host Marketplace search applies the same boundary server-side: AirLLM full-weight model catalogs are not queried or returned for `All providers` until the isolated dependencies are ready. This keeps an optional runtime from appearing as a built-in model source; after installation, the normal All providers search includes the AirLLM route and the explicit AirLLM filter is available.
- `npm run smoke:agent-host` uses a disposable profile with a deliberately missing AirLLM Python path and asserts an explicit AirLLM model search returns zero models while the packaged worker remains available for Marketplace installation.
- The Marketplace renderer canonicalizes persisted provider filters before local filtering, so a stale lower-/mixed-case `airllm` value cannot produce an empty or misleading client-side result while the host readiness probe is still settling; see Acceptance Evidence Slice 76.
- Marketplace model cards expose a compact license badge: published terms are visible before expansion, while missing metadata is labeled `License review` and repeated in the detail/review copy instead of looking install-ready by default. The Marketplace UI matrix asserts this card-level signal before opening details; see Acceptance Evidence Slice 77.
- The Agent Host `models.list` boundary is server-side as well: ordinary provider inventories remain available, while an explicit-but-unready AirLLM request returns an empty inventory instead of falling back to ordinary endpoint models. Cache-backed rows are returned only when AirLLM is explicitly selected and its dependency probe is ready, so a stale local cache cannot masquerade as an installed runtime.
- Cache-backed AirLLM rows use the formatted repository identity and the user-facing runtime label `AirLLM runtime`; the implementation detail `PyTorch sidecar` remains reserved for generic PyTorch artifacts. This keeps an optional model understandable without promoting the worker implementation as a separate provider.
- Optional-runtime provider checks are case-insensitive across the stack: the
  Chat picker, Models and Coding renderers normalize provider labels before
  filtering, workspace selection canonicalizes the chosen route, and the Agent
  Host normalizes the model-inventory decision. This keeps cached
  `airllm`/`AirLLM` labels behind the same clean-install boundary.
- Persisted local profiles are canonicalized before that boundary is applied;
  the packaged AirLLM fixture uses lowercase `airllm` to verify stale profiles
  still reach the optional-runtime recovery path rather than silently falling
  back to another provider.
- Marketplace Models also derives its Install path filter from readiness, so
  clean profiles do not see an AirLLM filter option. The focused UI matrix can
  seed a missing optional Python path with
  `SKAI_ARTIFACT_AIRLLM_UNAVAILABLE=1` and verifies the Tools install action
  remains available while the Models filter stays hidden.
- The replacement-shell host smoke seeds one disposable Qwen-shaped cache snapshot and asserts both the default Ollama inventory and unavailable AirLLM inventory omit it. Native `ModelLibraryService` coverage continues to verify that an explicitly enabled cache scan still discovers a valid text-generation snapshot and excludes diffusion/audio assets.
- The focused Marketplace visual matrix can exercise the same optional-runtime route with `UI_MATRIX_QUICK=1 UI_MATRIX_ROUTE=marketplace UI_MATRIX_EXERCISE_AIRLLM=1 UI_MATRIX_CAPTURE=1 npm run smoke:electron:ui-matrix`. At the 1440×900 reference size it opens Models → Tools, selects the AirLLM row, verifies the stateful install control and optional-runtime disclosure, and captures `docs/design-review/workflow-collection/revision-4/evidence-marketplace-airllm-1440.png`. Runtime dependency parity remains owned by the artifact smoke because the visual matrix intentionally checks rendered behavior only.
- The Chat composer media preflight is covered by the same UI matrix's `UI_MATRIX_EXERCISE_OMNIMODAL=1` path. It opens Add → Files and folders and requires the rendered menu to include a Vision capability hint, so users receive provider guidance before attaching images without making unsupported media a hard blocker.
- Chat provider failure handling is exercised through the normal packaged Chat matrix and compile gates. Send, retry, and edit paths share the redacted formatter; edit failure recovery is covered by the code contract that restores the previous message list and clears the busy state before surfacing the actionable provider/model guidance.
- The packaged Settings matrix settles the five-card Local health snapshot and requires Refresh checks, Copy summary, Download report, and setup/retry actions. The report schema is `skai-diagnostics.v1`; the renderer redacts credential-shaped values before creating the local JSON download.
- The focused Marketplace voice matrix uses `UI_MATRIX_QUICK=1 UI_MATRIX_ROUTE=marketplace UI_MATRIX_VIEWPORT=1440x900 UI_MATRIX_EXERCISE_VOICE_MARKETPLACE=1 npm run smoke:electron:ui-matrix`. It opens Marketplace → Voices, requires the supported voice rows to render, and verifies the selected detail exposes a `LOCAL VOICE SETUP` readiness state before any voice selectors are shown. It is intentionally a rendered-flow check; pack download quality, platform speech-service behavior, and cancellation remain covered by the voice adapter acceptance scripts.
- The optional AirLLM install flow publishes a renderer-only `skai:airllm-status-updated` event after its readiness probe succeeds. Settings, Model Library, and Marketplace model search subscribe with unmount cleanup, so the packaged artifact can be smoke-tested without closing and reopening the route; the artifact branches still prove the clean profile keeps AirLLM hidden.
- Marketplace and Models route mounts share identical in-flight read requests so rapid Codex-style navigation or the multi-viewport UI matrix does not queue duplicate Agent Host work. The native AirLLM dependency probe caches its bounded result and is explicitly invalidated after a completed install. The full quick matrix (`UI_MATRIX_QUICK=1 npm run smoke:electron:ui-matrix`) remains green across all 22 routes and five window sizes; the Marketplace exercise also compares its headline model count with the filtered visible-card count so hidden optional rows cannot inflate the result summary.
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
