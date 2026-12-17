# To Do Next

> Historical queue snapshot. The active backlog and work gate are in [todo.md](../../todo.md). Old runtime setup and routing entries below are historical and must not be followed.

Historical contributor queue: the current execution backlog is [todo.md](../../todo.md).
Each entry records the next step and agreed constraints at the time. Use the [capability matrix](CAPABILITY_MATRIX.md) for current
status, focused guides for workflows, and [implementation plans](implementation-plans/README.md)
for technical detail. Keep this file short; link to canonical detail instead
of repeating it.

## Contributor notes

- Add substantial work here with an owner, status, next step, and acceptance
evidence. Use `Unclaimed` when nobody owns it.
- Record decisions that change provider routing, permissions, or stored data in
the relevant plan before implementation.
- Move finished work to [the archive](../archive/README.md) or the changelog;
keep this queue focused on unfinished work.

## Finish the current work

Ordered around open acceptance blockers and the user's explicit priorities.

### Active queue — 2026-12-04 (UI loop first; release paused)

1. **P1 — Codex-style UI loop / Fit29** — **Owner:** Seth + UI lead. **Status:** In progress; Fit28 is only a dirty before-build and Fit29 is waiting for a distinct package. **Next:** record the exact Fit29 candidate in `.tmp/skai-ui-loop/build.md`, then review one isolated packaged pass at 1440×900 and 1024×768 for the redundant-plus removal, compact Side chat spacing, real pane destinations, and draft/focus/scroll restoration. **Acceptance evidence:** one primary plus in the default project view; Add to split still opens the requested pane; Model and truthful Local-only remain visible; new-thread and keyboard/context actions work; the same EXE/renderer fingerprints are present in `qa.md` and `visuals.md`. **Dependency:** owner-provided Fit29 package and isolated test slot; no release action.
2. **P1 — 0.1.6 release evidence** — **Owner:** Release owner. **Status:** Paused / NO-GO. **Next:** after the UI loop lands in a clean commit, build Windows and Ubuntu artifacts from that exact SHA and run the hosted/protected gates, exact-package identity, installer/updater lifecycle, and native Ubuntu compositor/input checks. **Acceptance evidence:** provenance is `dirty:false`, source/EXE/renderer/package hashes reconcile, hosted checks are archived, Linux evidence is on the intended target, and unsigned artifacts are explicitly labeled as testing builds; signing remains deferred hardening per release readiness. **Dependency:** clean successor commit and UI-loop acceptance; do not publish yet.
3. **P2 — ARTEX integration discovery** — **Owner:** Unclaimed (Product/Integrations). **Status:** Future / unstarted. **Next:** write a reviewed scope covering loopback-only access, authentication/authorization, Docker/PostgreSQL install/update/remove provenance, audit controls, and AGPL-3.0 implications before implementation. **Acceptance evidence:** approved plan and Marketplace External apps coverage for details plus the loopback-only open action, with testing kept outside Skai until controls are representable end to end. **Dependency:** product authorization, security review, and licensing decision.

### AirLLM Marketplace-only boundary — verified in this slice

- **Status / owner:** Verified · Codex
- **Result:** AirLLM is hidden from default provider/model surfaces and clean
  installed inventory. Marketplace → Tools remains the explicit optional
  runtime install path, matching the REA-style discover/review/install flow.
- **Evidence:** Acceptance Evidence Slice 108; forced-clean packaged artifact
  smoke passed with no Settings, Integrations, Discover, Models, Chat, or
  Installed leakage and a working `Install optional runtime` action.
- **Open follow-up:** validate installed AirLLM compatibility/inference on
  supported hardware; do not promote it into default provider choices.

### Mobile Coding split/tab continuity — verified in this slice

- **Status / owner:** Verified · Codex
- **Result:** Narrow Coding workspaces now stack the main thread and optional
  pane vertically. The secondary Editor / Side chat / Files & Changes strip
  keeps a fixed mobile hit area, and right-pane focus actions cannot scroll the
  whole app sideways.
- **Evidence:** Acceptance Evidence Slice 107; packaged Coding matrix passes at
  390×844 and 1440×900, including Monaco persistence, Markdown preview, Files &
  Changes, split close/reopen, and no layout findings.
- **Open follow-up:** repeat the same continuity review on native Linux/macOS
  builds and with live GitHub consent/refresh/conflict/retry flows.

### Revision 4 cross-workflow visual audit — verified in this slice

- **Status / owner:** Verified · Codex
- **Result:** Compared the approved Projects, Git review, Terminal, Marketplace,
  Persona, and Pets references with current packaged captures. No concrete
  layout regression was found; Persona and Pets remain distinct pages, and the
  Coding shell preserves optional side surfaces without replacing the main
  thread. AirLLM is hidden until installed and remains discoverable through the
  Marketplace Tools setup row.
- **Evidence:** Acceptance Evidence Slice 106; `smoke:agent-host`; installed
  and forced-clean Marketplace UI matrix runs; the final repository is clean.
- **Open follow-up:** manual cross-platform/accessibility review, live GitHub
  review flows, and installed AirLLM compatibility/inference remain planned.

### Revision 4 Coding evidence link — completed in this slice

- **Status / owner:** Done · Codex
- **Result:** Restored the missing `evidence-coding-panel-files-1440.png`
  artifact referenced by the Revision 4 README. It is a fresh packaged
  1440×900 Files & Changes capture with an adjacent evidence metadata sidecar.
- **Evidence:** README image-link audit, `check:acceptance-evidence`, and
  repository hygiene pass; see Acceptance Evidence Slice 105.

### Coding visual continuity and optional AirLLM Marketplace boundary — verified in this slice

- **Status / owner:** Verified · Codex
- **Result:** Fresh packaged Coding captures cover the Revision 4 workflow
  states without a layout change: main thread + Monaco editor, Markdown
  preview, Files & Changes, and the separate Side chat split. AirLLM remains
  opt-in: clean Models/Chat/Coding surfaces hide it, while Marketplace → Tools
  keeps an explicit install-on-demand row and disclosure.
- **Evidence:** Focused packaged Coding and Marketplace UI-matrix runs passed on
  2026-12-03. Host and worker smoke also passed the clean AirLLM catalog,
  fail-closed inventory, and preflight checks; see Acceptance Evidence Slice
  104. Captures are in `.tmp/ui-matrix-review/`.

### Coding file-index and Markdown preview acceptance race — completed in this slice

- **Status / owner:** Done · Codex
- **Result:** The packaged Coding/Monaco smoke now waits for the asynchronous
  project file index before selecting README.md. This keeps the acceptance
  path deterministic while preserving the real user workflow: Files & Changes
  → README.md → Monaco → Preview. The failure diagnostic remains bounded to
  visible project state and does not expose file contents or machine paths.
- **Evidence:** Focused packaged Coding panel smoke passed on 2026-12-03 with
  the delayed file-index fixture, Markdown preview, Monaco edit persistence,
  save, and undo checks; see Acceptance Evidence Slice 103.

### Provider-less AirLLM model-ID boundary — completed in this slice

- **Status / owner:** Done · Codex
- **Result:** Model selectors now treat legacy provider-less Hugging Face IDs
  as optional AirLLM entries too. Models, Chat compare/retry, Coding, Settings,
  and the shared picker stay fail-closed until the optional runtime is ready,
  while explicit `hf.co/` Ollama proxy IDs remain available.
- **Evidence:** Packaged Coding boundary smoke with a provider-less fixture ID,
  plus typecheck/build/packaging; see Acceptance Evidence Slice 102.

### Marketplace-only AirLLM user guidance — completed in this slice

- **Status / owner:** Done · Codex
- **Result:** Missing-runtime readiness guidance now points users only to
  Marketplace → Tools. The shipped message no longer exposes the repository's
  scripted installer path, so AirLLM remains an optional user-installed tool.
- **Evidence:** Native Core test assertion plus AirLLM and Agent Host smoke;
  see Acceptance Evidence Slice 100.

### Marketplace-only AirLLM artifact seam — completed in this slice

- **Status / owner:** Done · Codex
- **Result:** Packaged Agent Host output now carries only the AirLLM worker and
  dependency manifest needed by the Marketplace installer. The repository
  README and direct install scripts remain available for developers but are no
  longer pushed in the default user artifact.
- **Evidence:** Explicit Core content entries, allowlisted packaging, and the
  forced-clean packaged AirLLM boundary; see Acceptance Evidence Slice 101.

### Marketplace visible-model count boundary — completed in this slice

- **Status / owner:** Done · Codex
- **Result:** The Models search toolbar now reports the filtered visible-model
  count rather than the raw catalog payload count. Optional AirLLM rows hidden
  before runtime readiness can no longer make the Marketplace headline appear
  to contain results that the user cannot see.
- **Evidence:** Focused clean Marketplace matrix compares the search-toolbar
  count with the visible model-list count; see Acceptance Evidence Slice 99.

### Marketplace model-card optional-runtime boundary — completed in this slice

- **Status / owner:** Done · Codex
- **Result:** Marketplace Models now hides AirLLM-compatible model cards until
  the optional runtime is ready. AirLLM remains available through the explicit
  Marketplace → Tools install row, rather than appearing as a built-in model
  route during catalog loading or stale payloads.
- **Evidence:** Focused clean Marketplace matrix plus typecheck/build/
  packaging passed; see Acceptance Evidence Slice 97.

### Explicit AirLLM inventory fail-closed boundary — completed in this slice

- **Status / owner:** Done · Codex
- **Result:** An unavailable explicit AirLLM `models.list` request now returns
  no inventory instead of ordinary local endpoint models. Normal provider
  discovery remains unchanged, and Marketplace remains the install path.
- **Evidence:** Agent Host contract smoke plus renderer/build checks passed;
  see Acceptance Evidence Slice 98.

### Settings preferred-model optional-runtime boundary — completed in this slice

- **Status / owner:** Done · Codex
- **Result:** The General settings preferred-model matrix now hides stale
  AirLLM inventory entries while the optional runtime is unavailable, including
  the live-runtime-removal case.
- **Evidence:** Forced-clean packaged artifact smoke plus typecheck/build/
  packaging passed; see Acceptance Evidence Slice 95.

### Stale AirLLM active-model startup boundary — completed in this slice

- **Status / owner:** Done · Codex
- **Result:** Persisted AirLLM provider/model selections now stay pending until
  the optional runtime is ready; startup, conversation restore, provider
  changes, and model selection clear stale optional state instead of routing an
  AirLLM model through a normal local provider.
- **Evidence:** Forced-clean packaged artifact smoke plus typecheck/build/
  packaging passed; see Acceptance Evidence Slice 96.

### Coding task-history optional-runtime boundary — completed in this slice

- **Status / owner:** Done · Codex
- **Result:** Coding task details, delegated child-agent history, and the
  project active-agent roster now neutralize stale AirLLM labels until the
  optional Marketplace runtime is ready, including legacy Hugging Face model
  IDs whose persisted provider field is missing.
- **Evidence:** Forced-clean packaged Coding matrix plus typecheck/build/
  packaging passed; see Acceptance Evidence Slice 94.

### Primary model-picker optional-runtime boundary — completed in this slice

- **Status / owner:** Done · Codex
- **Result:** The primary Chat model picker and vision preflight now detect
  stale AirLLM metadata even after provider normalization, keeping unavailable
  model names out of the picker trigger and vision fallback path.
- **Evidence:** Forced-clean packaged Chat matrix plus typecheck/build/
  packaging passed; see Acceptance Evidence Slice 93.

### Optional-runtime display-label boundary — completed in this slice

- **Status / owner:** Done · Codex
- **Result:** Onboarding, Chat context/capacity summaries, and Coding project
  context now neutralize stale AirLLM labels while the optional Marketplace
  runtime is unavailable. Actual request routing remains governed by the host
  readiness check.
- **Evidence:** Forced-clean packaged Chat/Search/Compare/Onboarding/Coding
  matrix plus typecheck/build/packaging passed; see Acceptance Evidence Slice
  92.

### Chat capability-preference optional-runtime boundary — completed in this slice

- **Status / owner:** Done · Codex
- **Result:** Persisted Chat vision preferences now ignore unavailable AirLLM
  models, including image capability preflight and computer-use planning.
- **Evidence:** Forced-clean packaged Chat route plus typecheck/build/
  packaging passed; see Acceptance Evidence Slice 91.

### Workspace search optional-runtime boundary — completed in this slice

- **Status / owner:** Done · Codex
- **Result:** Workspace Search now hides unavailable AirLLM models from local
  results and its model filter, completing the stale-inventory boundary across
  the remaining global model-discovery surface.
- **Evidence:** Forced-clean packaged Search route plus typecheck/build/
  packaging passed; see Acceptance Evidence Slice 90.

### Chat retry optional-runtime boundary — completed in this slice

- **Status / owner:** Done · Codex
- **Result:** Historical assistant replies now filter their “Retry with
  model” control through the AirLLM readiness boundary, so an unavailable
  optional runtime cannot reappear after startup or runtime failure.
- **Evidence:** Forced-clean packaged Chat fixture plus typecheck/build/
  packaging passed; see Acceptance Evidence Slice 89.

### A/B Compare optional-runtime boundary — completed in this slice

- **Status / owner:** Done · Codex
- **Result:** A/B Compare now follows the same readiness-gated AirLLM model
  visibility as Chat, Coding, and Settings Agents.
- **Evidence:** Forced-clean packaged Compare route plus typecheck/build/
  packaging passed; see Acceptance Evidence Slice 88.

### Settings subagent optional-runtime boundary — completed in this slice

- **Status / owner:** Done · Codex
- **Result:** Settings → Agents now hides AirLLM subagent entries until the
  optional runtime is ready and clears stale unavailable choices on save.
- **Evidence:** Forced-clean Settings matrix plus typecheck/build/packaging
  passed; see Acceptance Evidence Slice 87.

### Coding project model optional-runtime boundary — completed in this slice

- **Status / owner:** Done · Codex
- **Result:** Coding's Project default model picker and persisted project
  profile restore/update path now hide AirLLM until its optional Marketplace
  runtime is ready, matching Chat and specialist delegation behavior.
- **Evidence:** Desktop typecheck passed; see Acceptance Evidence Slice 86.

### Disposable AirLLM removal exercise — completed in this slice

- **Status / owner:** Done · Codex
- **Result:** Native Core tests now invoke the managed AirLLM removal logic
  against a temporary `Skai/AirLLM` fixture and verify the runtime tree is
  actually deleted. The user profile is never used by the test.
- **Evidence:** `npm test` passed with the production path-scope and fixture
  deletion checks; see Acceptance Evidence Slice 85.

### Host-backed Monaco persistence acceptance — completed in this slice

- **Status / owner:** Done · Codex
- **Result:** The packaged Coding smoke now compares the seeded README through
  the real Agent Host before editing, after Save edit, and after Undo. Monaco's
  visible working copy is also checked, closing the gap where a renderer could
  repaint or disable controls without persisting the model content.
- **Evidence:** `node --check scripts/smoke-electron-ui-matrix.cjs` and the
  quick packaged UI matrix passed across five window sizes; see Acceptance
  Evidence Slice 84. Manual/live project and native platform acceptance remain
  open.

### AirLLM optional-runtime removal lifecycle — completed in this slice

- **Status / owner:** Done · Codex
- **Result:** Installed & updates now exposes a guarded Remove action for the
  optional AirLLM runtime. Agent Host refuses removal while setup is running,
  while any chat/coding/subagent provider still selects AirLLM, or while
  automatic fallback is enabled. Removal deletes only Skai's managed Python
  environment; model weights, cache files, and settings remain separate.
- **Evidence:** Native path-scope coverage, protocol contract, Agent Host smoke,
  packaged build, and clean artifact smoke passed; see Acceptance Evidence
  Slice 83.

### Marketplace-only AirLLM setup surface — completed in this slice

- **Status / owner:** Done · Codex
- **Result:** Marketplace → Tools is now the single AirLLM install/readiness
  handoff. The optional-runtime detail no longer offers a redundant Settings
  shortcut; Settings remains available only after installation for runtime
  configuration and readiness review.
- **Evidence:** Clean packaged artifact smoke asserted the stateful Tools row
  and absence of `Open runtime settings`; see Acceptance Evidence Slice 82.

### AirLLM model runtime identity cleanup — completed in this slice

- **Status / owner:** Done · Codex
- **Result:** Installed AirLLM models now show `AirLLM runtime` instead of the
  worker implementation label `PyTorch sidecar`. Generic PyTorch artifacts
  retain their implementation label, keeping the optional route clear without
  turning it into another built-in provider.
- **Evidence:** `npm test` passed with explicit AirLLM and generic PyTorch
  routing assertions; see Acceptance Evidence Slice 81.

### AirLLM default-artifact payload guard — completed in this slice

- **Status / owner:** Done · Codex
- **Result:** Packaged artifact smoke now rejects AirLLM virtual environments,
  Python package trees, and model-weight extensions. The default artifact keeps
  only the small Marketplace installer/worker seam.
- **Evidence:** Forced-clean packaged artifact smoke passed; see Acceptance
  Evidence Slice 80.

### Marketplace-only AirLLM model setup handoff — completed in this slice

- **Status / owner:** Done · Codex
- **Result:** AirLLM model review no longer sends users to Settings. Both the
  review dialog and model cards now open Marketplace → Tools, where the
  optional runtime install action lives.
- **Evidence:** Renderer typecheck/build, Electron packaging, and the focused
  clean Marketplace matrix passed; see Acceptance Evidence Slice 79.

### Optional AirLLM host-catalog regression guard — completed in this slice

- **Status / owner:** Done · Codex
- **Result:** Agent Host smoke now rejects any AirLLM entry in the built-in
  Marketplace tool catalog. AirLLM remains a renderer-owned Marketplace
  install option and is added to installed inventory only after runtime
  readiness.
- **Evidence:** `npm run smoke:agent-host` passed; see Acceptance Evidence
  Slice 78.

### Marketplace model license decision signal — completed in this slice

- **Status / owner:** Done · Codex
- **Result:** Model cards now show published license terms up front and mark
  missing metadata as `License review`, while retaining detailed source-review
  copy before installation.
- **Evidence:** Renderer typecheck/build, bundle budget, and focused Marketplace
  discovery matrix passed; see Acceptance Evidence Slice 77.

### Renderer Marketplace provider-filter recovery — completed in this slice

- **Status / owner:** Done · Codex
- **Result:** Marketplace Models now canonicalizes persisted provider labels
  before local filtering and active-filter counting, keeping stale lowercase
  `airllm` state aligned with the host's optional-runtime boundary.
- **Evidence:** Renderer typecheck/build, bundle budget, and focused clean
  Marketplace matrix passed; see Acceptance Evidence Slice 76.

### Case-insensitive optional AirLLM Marketplace boundary — completed in this slice

- **Status / owner:** Done · Codex
- **Result:** Agent Host Marketplace filters now canonicalize provider labels,
  so stale lowercase `airllm` values remain valid while respecting the hidden-
  until-installed catalog gate.
- **Evidence:** `npm run smoke:agent-host` passed with lowercase AirLLM search
  and inventory requests; see Acceptance Evidence Slice 75.

### Stale AirLLM startup-frame suppression — completed in this slice

- **Status / owner:** Done · Codex
- **Result:** A saved optional-provider preference now normalizes to the
  ordinary local provider for the initial renderer frame. Settings hydration
  retains the requested AirLLM value for recovery guidance and restores it only
  after the runtime reports ready.
- **Evidence:** Typecheck, production build, renderer-bundle check, Electron
  packaging, and the forced-clean packaged artifact smoke passed; see
  Acceptance Evidence Slice 74.

### Separate built-in and optional local-provider contracts — completed in this slice

- **Status / owner:** Done · Codex
- **Result:** The clean-install local-provider collection no longer includes
  AirLLM. Optional-provider normalization remains supported for persisted
  profiles and explicit Marketplace selection, preventing future UI code from
  accidentally advertising AirLLM as a built-in route.
- **Evidence:** Typecheck, production build, renderer-bundle check, Electron
  packaging, and the forced-clean Marketplace matrix passed; see Acceptance
  Evidence Slice 73.

### Hide unavailable AirLLM install-path filter — completed in this slice

- **Status / owner:** Done · Codex
- **Result:** Marketplace Models now lists AirLLM as an install path only
  after the optional runtime reports ready, and clears a stale persisted
  AirLLM filter when readiness is false.
- **Evidence:** Typecheck, build, packaging, syntax, and the forced-clean
  Marketplace UI matrix passed; see Acceptance Evidence Slice 72.

### Stale AirLLM profile recovery — completed in this slice

- **Status / owner:** Done · Codex
- **Result:** Persisted provider values are canonicalized case-insensitively,
  including lowercase `airllm`, so an optional runtime that is no longer
  installed reaches the Settings recovery path instead of being silently
  replaced with the fallback provider.
- **Evidence:** Typecheck, build, renderer-bundle, packaging, and the
  forced-clean packaged artifact smoke passed; see Acceptance Evidence Slice
  71.

### Case-insensitive AirLLM visibility boundary — completed in this slice

- **Status / owner:** Done · Codex
- **Result:** Models, Coding Activity, and Agent Host inventory checks now use
  the same case-insensitive AirLLM provider identity. Clean installs cannot
  leak a cached optional-runtime model through a lowercase provider label.
- **Evidence:** Typecheck, Core tests, build, renderer bundle, packaging,
  the 22-route × five-size packaged UI matrix, acceptance/hygiene checks, and
  forced-clean packaged artifact smoke passed;
  see Acceptance Evidence Slice 70.

### AirLLM Marketplace discoverability guard — completed in this slice

- **Status / owner:** Done · Codex
- **Result:** Packaged artifact smoke now proves AirLLM is absent from the
  default Marketplace Discover surface but remains available through the
  explicit Tools category with its state-matched install action.
- **Evidence:** `node --check scripts/smoke-electron-artifact.cjs` and the
  forced-clean `npm run smoke:electron:artifact` passed; see Acceptance
  Evidence Slice 69.

### AirLLM Discover-tab assertion hardening — completed in this slice

- **Status / owner:** Done · Codex
- **Result:** The packaged boundary smoke now clicks the top-level Discover tab
  and requires it to be active before asserting AirLLM is absent. A prior
  Tools/Installed navigation state cannot satisfy the clean-install guard by
  accident.
- **Evidence:** Forced-clean `npm run smoke:electron:artifact` passed with
  `discoverActive: true` and `airLlmVisible: false`; see Acceptance Evidence
  Slice 69.

The installed-worker adapter smoke also passed on 2026-12-02, returning a
structured CUDA/NVIDIA preflight result without downloading model weights; full
AirLLM model inference remains intentionally open in the capability matrix.

### Exact-artifact release UI gates — completed in this slice

- **Status / owner:** Done · Codex
- **Result:** The Windows release workflow now runs the staged packaged
  artifact through the quick UI matrix, overflow gate, and theme gate after
  accessibility. Release CI therefore exercises the same renderer/layout
  surfaces already used for local acceptance instead of stopping at startup
  smoke.
- **Evidence:** `npm run check:syntax`, `npm run audit:release-workflow`,
  `UI_MATRIX_QUICK=1 npm run smoke:electron:ui-matrix`,
  `npm run smoke:electron:overflow`, `npm run smoke:electron:themes`, and
  `npm run check:acceptance-evidence` passed on 2026-12-02. See Acceptance
  Evidence Slice 68. A completed signed workflow run is still required before
  public release.

### Optional-runtime probe and packaged viewport stability — completed in this slice

- **Status / owner:** Done · Codex
- **Result:** Marketplace/Models read requests now share in-flight work across
  rapid route mounts; AirLLM readiness probes cache and invalidate after setup;
  pet wander normalizes negative-zero native coordinates. This removes the
  multi-viewport harness-refresh flake without making AirLLM visible by
  default.
- **Evidence:** Native tests, desktop typecheck/build, Electron packaging,
  direct pet-wander checks, and `UI_MATRIX_QUICK=1 npm run
  smoke:electron:ui-matrix` passed (22 routes × five window sizes).

### AirLLM Marketplace readiness propagation — completed in this slice

- **Status / owner:** Done · Codex
- **Result:** A successful optional-runtime install now refreshes already-open
  Settings, Model Library, and Marketplace model-search surfaces through the
  `skai:airllm-status-updated` renderer event. No route reload is required, and
  listeners are removed when their surface unmounts.
- **Evidence:** Desktop typecheck/build, renderer bundle check, Electron
  packaging, and both normal and forced-clean `npm run smoke:electron:artifact`
  branches pass.

### Voice Marketplace availability and setup messaging — completed in this slice

- **Status / owner:** Done · Codex
- **Result:** Supported voice engines are visible in Marketplace → Voices even
  before installation. Installable entries expose their verified local setup
  action and explicit availability note; voice selectors and preview controls
  are shown only for installed runtimes.
- **Evidence:** Packaged 1440×900 matrix passed with
  `UI_MATRIX_EXERCISE_VOICE_MARKETPLACE=1`; typecheck, build, renderer bundle,
  packaging, syntax, and hygiene checks passed. See Acceptance Evidence Slice
  64. Live speech quality and OS-specific recovery remain open.

### Composer media capability preflight — completed in this slice

- **Status / owner:** Done · Codex
- **Result:** Add → Files and folders now explains whether image input is
  confirmed for the local vision route before the user chooses media. Attached
  images receive a ready/warning status naming the route or pointing to Models;
  the guidance is advisory and does not block documents or local audio.
- **Evidence:** Focused Chat UI matrix coverage now asserts the Vision hint in
  the real packaged composer menu; typecheck, build, packaging, and the
  acceptance-evidence contract remain required for the slice.

### Provider failure recovery context — completed in this slice

- **Status / owner:** Done · Codex
- **Result:** Send, retry, and edit requests now redact credential-shaped
  details, preserve provider/model context, and translate common connection,
  image-input, and context-window failures into actionable local recovery
  guidance. Edit failures restore the prior transcript and clear busy state.
- **Evidence:** Desktop typecheck/build, Electron packaging, focused Chat UI
  matrix, hygiene, and diff validation passed on the packaged artifact.

### Redacted diagnostics export — completed in this slice

- **Status / owner:** Done · Codex
- **Result:** Advanced diagnostics can now download a `skai-diagnostics.v1`
  report containing only local check metadata and redacted detail text. The
  action is explicit about excluding prompts and credentials.
- **Evidence:** Settings UI matrix now requires the Download report action
  alongside refresh/copy and setup guidance; build, packaging, hygiene, and
  acceptance-contract checks remain required.

### Diagnostics report correlation ID — completed in this slice

- **Status / owner:** Done · Codex
- **Result:** Each local health snapshot now receives a local UUID that appears
  in Copy summary and the redacted `skai-diagnostics.v1` download. The ID is a
  support reference for one snapshot only; it does not add telemetry or expose
  prompts, attachments, or credentials.
- **Evidence:** The focused Settings diagnostics matrix now requires a valid
  report ID in addition to the five settled checks, setup actions, and export
  controls. Typecheck, build, packaging, hygiene, acceptance-contract, and
  diff checks remain required for this slice.

### AirLLM installed-inventory parity — completed in this slice

- **Status / owner:** Done · Codex
- **Result:** Marketplace → Installed & updates now lists AirLLM only when the
  optional dependency probe is ready. The entry is categorized as a Tool,
  explains its isolated runtime boundary, and offers a status check without
  inventing an unsupported uninstall action.
- **Evidence:** The packaged artifact smoke now asserts installed/clean parity
  in normal and `SKAI_ARTIFACT_AIRLLM_UNAVAILABLE=1` runs.

### Monaco first-use profiling — completed in this slice

- **Status / owner:** Done · Codex
- **Result:** The lazy Monaco import now records a browser performance measure,
  and the packaged Coding smoke reports it after the first README editor load.
  This gives the next optimization slice a real runtime baseline without
  making acceptance depend on a particular machine's CPU or disk speed.
- **Evidence:** `npm run desktop:typecheck`, `npm run desktop:build`,
  `npm run check:renderer-bundle`, `npm run package:electron`, and the focused
  Coding matrix with `UI_MATRIX_EXERCISE_CODING_PANELS=1` passed on 2026-12-02;
  the packaged run reported `durationMs: 146` at 1440×900.

### Monaco language-load splitting — completed in this slice

- **Status / owner:** Done · Codex
- **Result:** Monaco's language registries now load on demand for the selected
  file. The editor shell no longer eagerly initializes every supported
  tokenizer; the build guard requires at least one follow-on language chunk.
- **Evidence:** Desktop typecheck/build, renderer bundle guard, Electron
  packaging, and the focused five-window Coding matrix passed on 2026-12-02.
  The packaged 1440×900 run reported markdown language loading in `78.9 ms`.

### AirLLM Integrations visibility acceptance — completed in this slice

- **Status / owner:** Done · Codex
- **Result:** The packaged artifact gate now checks Settings → Integrations in
  addition to Models & Providers, Chat, Models, and Marketplace. A clean
  profile cannot present AirLLM as an ordinary local service; an installed
  runtime can disclose it alongside the other local services.
- **Evidence:** Normal and
  `SKAI_ARTIFACT_AIRLLM_UNAVAILABLE=1 npm run smoke:electron:artifact` passed
  on 2026-12-02. The clean run reported `airLlmMentioned: false`; the
  installed run reported `airLlmMentioned: true`, with both boundaries valid.

### Remove unused Monaco diff surface — completed in this slice

- **Status / owner:** Done · Codex
- **Result:** The Coding route only uses the regular Monaco editor. The unused
  DiffEditor wrapper and contribution are no longer bundled, reducing the lazy
  editor chunk without changing the supported project edit/review workflow.
- **Evidence:** Desktop typecheck/build, `npm run check:renderer-bundle`, and
  the focused five-window Coding UI matrix passed on 2026-12-02. The lazy
  Monaco chunk fell from 3,323,285 to 3,318,285 bytes; startup remained
  573,756 bytes.

### Monaco startup bundle boundary — completed in this slice

- **Status / owner:** Done · Codex
- **Result:** Added a build-time renderer bundle guard. It requires the
  hashed Monaco editor chunk to remain separate from the startup index,
  rejects Monaco implementation imports in startup JavaScript, and records
  explicit size budgets (750 KB startup, 4.5 MB Monaco lazy chunk).
- **Evidence:** `npm run desktop:build` and `npm run check:renderer-bundle`
  passed on 2026-12-02 with a 573,756-byte startup chunk and a 3,323,285-byte
  Monaco chunk. First-use profiling and deeper language-level splitting remain
  open rather than being hidden by the guard.

### Short WebM duration boundary — completed in this slice

- **Status / owner:** Done · Codex
- **Result:** Packaged artifact smoke now records and decodes a disposable
  sub-100 ms WebM in addition to the normal clip. The probe requires valid EBML
  bytes, metadata readiness, a non-negative bounded duration, and no malformed
  timestamp path before the broader attachment/frame checks can pass.
- **Evidence:** Normal and forced-clean `npm run smoke:electron:artifact`
  passed on 2026-12-02; Chromium reported a valid 1 ms WebM boundary and the
  existing 1.5 s WebM/MP4 frame extraction remained green. Syntax and diff
  checks passed.

### AirLLM stale-profile startup normalization — completed in this slice

- **Status / owner:** Done · Codex
- **Result:** A persisted AirLLM choice no longer becomes the active Chat
  provider while the optional runtime is absent. Startup uses an ordinary local
  provider until `airllm.status` confirms readiness, while Settings retains the
  original choice to show the recovery path back to Marketplace → Tools.
- **Evidence:** Desktop typecheck, renderer build, Electron packaging, and the
  forced-clean packaged artifact smoke passed on 2026-12-02. The smoke seeded a
  stale `provider: AirLLM` profile and observed `MODEL · OLLAMA` with no AirLLM
  picker/capacity disclosure; the Marketplace install option remained visible.

### AirLLM server inventory boundary — completed in this slice

- **Status / owner:** Done · Codex
- **Result:** Agent Host `models.list` now excludes Hugging Face cache snapshots
  for ordinary providers and for an explicit AirLLM selection whose optional
  dependencies are not ready. The cache is included only for an explicit,
  dependency-ready AirLLM request, keeping Marketplace as the installation
  surface instead of silently treating a stale cache folder as an installed
  runtime.
- **Evidence:** `npm run agent-host:build`, `npm run smoke:agent-host`,
  `npm run check:protocol-contract`, and `git diff --check` passed on
  2026-12-02. The host smoke seeded a disposable Qwen snapshot and verified
  both default and unavailable-AirLLM inventories omitted it.

### Permission Center matrix timing — completed in this slice

- **Status / owner:** Done · Codex
- **Result:** The packaged Settings matrix now observes the Permission Center
  response rendered by the component itself. It no longer issues a duplicate
  `security.overview` request that can race the panel, and it allows one normal
  bridge-request deadline when the preceding Advanced diagnostics checks are
  still draining.
- **Evidence:** Focused 1440×900 Settings matrix passed all 14 categories;
  installed and forced-clean packaged artifact smokes both passed on
  2026-12-02. Accessibility (16 routes, 0 WCAG violations) and overflow
  (11 routes × five widths) gates also passed.

### Settings modal focus boundary — completed in this slice

- **Status / owner:** Done · Codex
- **Result:** The packaged accessibility smoke now exercises the Settings
  modal's real keyboard boundary: Tab wraps from the last control to the first,
  Shift+Tab wraps in reverse, and Escape closes the modal. This turns the
  previously unverified focus-trap implementation into an acceptance check.
- **Evidence:** `node --check scripts/smoke-electron-accessibility.cjs` and
  `npm run smoke:electron:accessibility` passed on 2026-12-02 with zero WCAG
  violations, `forwardWrap: true`, `reverseWrap: true`, and
  `escapeCloses: true`.

### AirLLM Marketplace boundary — completed in this slice

- **Status / owner:** Done · Codex
- **Result:** AirLLM is now an optional Marketplace capability rather than a
  default provider. The Settings provider list only exposes AirLLM after its
  isolated runtime reports installed dependencies; Marketplace → Tools shows
  the optional runtime with an explicit setup action and progress/status. Model
  weights remain a separate choice, and existing AirLLM-compatible model cards
  continue to require a ready runtime before selection.
- **Evidence:** Desktop typecheck/build, Electron packaging, packaged artifact
  smoke, syntax, hygiene, and `git diff --check` passed on 2026-12-02.

### AirLLM Marketplace visibility acceptance — completed in this slice

- **Status / owner:** Done · Codex
- **Result:** The packaged clean-profile smoke now proves the optional-runtime
  boundary end to end: Settings only lists AirLLM when `airllm.status` reports
  installed dependencies; absent dependencies also remove its Settings and
  Integrations guidance, while Marketplace → Tools exposes the AirLLM runtime
  option and its explicit install action. The worker payload remains staged as
  an installer seam; Python dependencies and model weights are not pulled into
  the artifact or smoke profile.
- **Evidence:** `npm run smoke:airllm`, `node --check
  scripts/smoke-electron-artifact.cjs`, desktop typecheck/build, Electron
  packaging, and the packaged artifact smoke passed on 2026-12-02; the smoke
  logs both boundary states for review.
- **Follow-up hardening:** Settings now treats a persisted AirLLM choice as
  unavailable when the optional environment is absent, selects the first
  available local provider, and links the user back to Marketplace → Tools.
  The Agent Host applies the same readiness check before explicit AirLLM chat
  requests. This keeps stale profiles usable without reintroducing AirLLM into
  the default provider list or invoking an unavailable worker.
- **Clean-install evidence:** `SKAI_ARTIFACT_AIRLLM_UNAVAILABLE=1 npm run
  smoke:electron:artifact` now proves the absent-runtime UI state without
  relying on the host machine's Python installation.

### AirLLM catalog suppression — completed in this slice

- **Status / owner:** Done · Codex
- **Result:** Marketplace model search now checks optional AirLLM dependency
  readiness server-side before querying its full-weight Hugging Face catalog.
  `All providers` no longer fetches or surfaces AirLLM model entries on a clean
  install; once the user installs the runtime from Marketplace → Tools, the
  catalog includes the route and the explicit AirLLM filter becomes available.
- **Evidence:** Agent Host build, desktop typecheck, and the deterministic
  replacement-shell smoke passed on 2026-12-02; packaged artifact smoke remains
  the end-to-end check for the Marketplace installer row and Settings provider
  boundary.

### AirLLM chat-surface suppression — completed in this slice

- **Status / owner:** Done · Codex
- **Result:** The Chat model picker filters cached AirLLM models unless the
  optional dependency probe reports ready, and an unavailable persisted choice
  no longer labels the picker as an active AirLLM route. The Chat capacity
  popover likewise omits readiness text when the optional runtime is absent.
- **Evidence:** The rebuilt packaged artifact passed both the installed and
  deterministic clean-install smoke on 2026-12-02. The clean branch reported
  `airLlmVisible: false` and `capacityAirLlmVisible: false`; Marketplace still
  reported the explicit `Install optional runtime` action.

### AirLLM Coding Activity suppression — completed in this slice

- **Status / owner:** Done · Codex
- **Result:** Delegated specialist-model selection in the Coding Activity panel
  reuses the shared runtime readiness signal. Cached AirLLM entries are hidden
  on clean installs while ordinary local models remain available; an installed
  runtime makes the optional route selectable without an extra host status
  request during page mount.
- **Evidence:** Desktop typecheck, production build, packaged Electron artifact,
  and the focused Coding UI matrix passed on 2026-12-02.

### AirLLM automatic fallback opt-in — completed in this slice

- **Status / owner:** Done · Codex
- **Result:** New profiles no longer retry ordinary local models through AirLLM
  automatically. When the optional runtime is installed, Settings exposes an
  explicit `Allow automatic AirLLM fallback` toggle; direct AirLLM model
  selection remains separate and explicit. Existing persisted `true` values are
  preserved so an installed user's prior preference is not silently reset.
- **Evidence:** Native Core tests, desktop typecheck/build, Agent Host build,
  protocol-contract check, Electron packaging, and installed plus deterministic
  clean-install packaged artifact smokes passed on 2026-12-02. The clean smoke
  reported no AirLLM provider/capacity entries and retained the Marketplace
  `Install optional runtime` action.

### Documentation and acceptance baseline — completed in this slice

- **Status / owner:** Done · Codex
- **Result:** Reconciled the seven `docs/codebase/` knowledge documents with
  the current Electron/React/.NET source boundaries, integrations, testing
  strategy, and release concerns. The packaged Coding-panel fixture now
  passes project selection → delayed file-index hydration → README open →
  Monaco edit → Review diff → Editor → save → undo across the five supported
  window sizes in the focused matrix. The workspace now guards against stale
  overlapping project selections and clears a failed latest selection safely.
- **Evidence:** `docs/codebase/*.md`,
  `npm run desktop:typecheck`, `npm run desktop:build`,
  `npm run package:electron`,
  `UI_MATRIX_QUICK=1 UI_MATRIX_ROUTE=coding UI_MATRIX_EXERCISE_CODING=1 npm run smoke:electron:ui-matrix` (passed 2026-12-02).

- **Additional packaged evidence:** The staged artifact passed the full quick
  UI matrix (22 routes × five window sizes, all 14 Settings categories),
  `npm run smoke:electron:artifact`, and
  `SKAI_RELEASE_LOOP_RUNS=5 npm run smoke:electron:release-loop` on 2026-12-02.
  The five-run loop is complete; native platform/accessibility review and live
  external integration checks remain open until their own evidence is recorded.

Next slices should be selected from the remaining capability gaps below and
must retain the same focused-evidence, contract-preserving, push-to-main loop.

### Context meter overflow acceptance — completed in this slice

- **Status / owner:** Done · Codex
- **Result:** The composer context meter now uses tabular numerals so its
  compact numeric estimate has stable width. This removes the packaged
  overflow gate's false non-tabular finding without changing the meter's
  interaction or estimate semantics.
- **Evidence:** Desktop typecheck/build, Electron packaging, packaged overflow
  acceptance (11 routes × five widths), focused Chat context-budget matrix,
  syntax, hygiene, acceptance-evidence, and `git diff --check` passed on
  2026-12-02.

### Settings modal accessibility boundary — completed in this slice

- **Status / owner:** Done · Codex
- **Result:** The Settings modal now marks the underlying workspace content
  `aria-hidden` and inert while open. Screen readers and keyboard navigation no
  longer reach the covered Chat surface, and axe no longer reports those
  background controls as actionable overlap checks.
- **Evidence:** Desktop typecheck/build, Electron packaging, Settings matrix
  with diagnostics, and packaged accessibility acceptance passed on
  2026-12-02. The scan reports zero WCAG violations, six decorative heuristic
  patterns, and zero actionable review patterns; the full artifact smoke also
  passed.

### Accessibility smoke report classification — completed in this slice

- **Status / owner:** Done · Codex
- **Result:** The packaged accessibility report now labels incomplete contrast
  heuristics as `decorative-heuristic` or `actionable-review`. The gate still
  fails only on real WCAG violations; this change makes the remaining manual
  review queue explicit without suppressing findings.
- **Evidence:** `npm run check:syntax`, `npm run desktop:build`,
  `npm run package:electron`, `npm run smoke:electron:accessibility`,
  `npm run check:acceptance-evidence`, `npm run check:hygiene`, and
  `git diff --check` passed on 2026-12-02. The packaged scan reported 0 WCAG
  violations, 6 decorative heuristic patterns, and 5 actionable review
  patterns.

### Persona archive boundary — completed in this slice

- **Status / owner:** Done · Codex
- **Result:** Persona Workshop now loads active conversations by default. A
  thread removed from the Workshop stays out of the library, count, and
  “All conversations” list after reload; archived records remain available to
  backup/export surfaces.
- **Evidence:** Desktop typecheck/build, Electron packaging, and the focused
  packaged Persona matrix (`UI_MATRIX_QUICK=1 UI_MATRIX_ROUTE=persona-workshop
  UI_MATRIX_EXERCISE_PERSONA=1 UI_MATRIX_CAPTURE=1 npm run
  smoke:electron:ui-matrix`) passed across five window sizes on 2026-12-02.
  The fixture now includes an archived persona thread and asserts it is not
  rendered in the active Workshop list.

### Persona library selection continuity — completed in this slice

- **Status / owner:** Done · Codex
- **Result:** Persona Workshop now keeps the selected library profile in
  device-local presentation state and reconciles it against the latest persona
  list. Returning from a persona thread or reopening the app no longer silently
  switches to the first profile; Persona and Pet remain separate pages.
- **Evidence:** `npm run desktop:typecheck` and the focused packaged Persona
  matrix (`UI_MATRIX_QUICK=1 UI_MATRIX_ROUTE=persona-workshop
  UI_MATRIX_EXERCISE_PERSONA=1 npm run smoke:electron:ui-matrix`) passed across
  five window sizes, including the return-to-library selection assertion.

### Coding workspace restore and Side chat link — completed in this slice

- **Status / owner:** Done · Codex
- **Result:** Reopening Coding now restores the persisted project and falls
  back to that project's existing Coding Agent conversation when a saved tab
  lacks a conversation ID. The model-backed Side chat task therefore remains
  linked to the main thread after reload, with the Codex-style secondary pane
  tabs intact.
- **Evidence:** Desktop typecheck/build, Electron packaging, and the focused
  1440×900 packaged run with
  `UI_MATRIX_EXERCISE_CODING=1 UI_MATRIX_EXERCISE_CODING_PANELS=1
  UI_MATRIX_EXERCISE_SIDE_CHAT=1` passed on 2026-12-02 (two loopback model
  requests, completed status, split geometry, and tab-scope assertions).
- **Remaining:** Full Revision 4 visual continuity, manual platform/accessibility
  review, and live external-runtime acceptance remain open.

### Monaco compact split containment — completed in this slice

- **Status / owner:** Done · Codex
- **Result:** The selected-file editor header is now a bounded two-row grid in
  the Coding split. Its controls remain inside the workbench at compact and
  wide desktop sizes, while the smoke probe excludes Monaco's non-visual input
  textarea from visible-control overlap checks.
- **Evidence:** `npm run desktop:build`, `npm run package:electron`, and the
  packaged Coding matrix with project panels and Side chat passed at
  `1280x720`, `1440x900`, and `1920x1080` on 2026-12-02. The broader release and
  manual visual/accessibility gates remain open.

### Composer context omission preview — completed in this slice

- **Status / owner:** Done · Codex
- **Result:** The composer context meter now opens an honest local estimate,
  keeps newest turns first, and previews older turns likely to be omitted before
  submission. The estimate explicitly calls out runtime/tool reserve uncertainty.
- **Evidence:** desktop typecheck/build, Electron packaging, and
  `UI_MATRIX_QUICK=1 UI_MATRIX_ROUTE=chat UI_MATRIX_EXERCISE_CONTEXT_BUDGET=1 npm run smoke:electron:ui-matrix`
  passed on 2026-12-02. Exact provider tokenization and manual accessibility
  review remain open.

### Context meter accessibility semantics — completed in this slice

- **Status / owner:** Done · Codex
- **Result:** Named the nested context meter so screen readers receive its
  visible budget label. This removes the new serious accessibility regression
  without changing the preview workflow.
- **Evidence:** Desktop typecheck/build, Electron packaging,
  `npm run smoke:electron:accessibility` (zero WCAG violations across 16
  routes), and the focused context-budget Chat matrix passed on 2026-12-02.

### Diagnostics setup guidance — completed in this slice

- **Status / owner:** Done · Codex
- **Result:** Advanced diagnostics now performs one guarded local refresh at a
  time and the packaged smoke proves that non-ready checks expose setup,
  review, or retry guidance alongside the five-card health snapshot.
- **Evidence:** `npm run desktop:typecheck`, `npm run desktop:build`,
  `npm run package:electron`, and
  `UI_MATRIX_QUICK=1 UI_MATRIX_ROUTE=settings UI_MATRIX_EXERCISE_DIAGNOSTICS=1 npm run smoke:electron:ui-matrix`
  passed on 2026-12-02. The remaining work is manual accessibility and
  platform-specific setup validation, not a missing renderer action.

### Persona chat layout continuity — completed in this slice

- **Status / owner:** Done · Codex
- **Result:** Bounded the Persona Workshop desktop composer so it no longer
  expands into the transcript at wide sizes; retained keyboard entry, manual
  resize, and the mobile fluid layout. Persona and Pet remain separate pages.
- **Evidence:** `npm run desktop:typecheck`, `npm run desktop:build`,
  `npm run package:electron`, and
  `UI_MATRIX_QUICK=1 UI_MATRIX_ROUTE=persona-workshop UI_MATRIX_EXERCISE_PERSONA=1 UI_MATRIX_CAPTURE=1 npm run smoke:electron:ui-matrix`
  passed on 2026-12-02. Manual screen-reader and native platform review remain
  open.

### Persona hydration race protection — completed in this slice

- **Status / owner:** Done · Codex
- **Result:** Persona and conversation refreshes now ignore stale
  out-of-order responses and only the latest request controls loading/error
  state. This keeps the selected library item and active thread stable during
  rapid navigation or save/refresh cycles.
- **Evidence:** `npm run desktop:typecheck`, `npm run desktop:build`,
  `npm run package:electron`, and
  `UI_MATRIX_QUICK=1 UI_MATRIX_ROUTE=persona-workshop UI_MATRIX_EXERCISE_PERSONA=1 npm run smoke:electron:ui-matrix`
  passed on 2026-12-02 across five window sizes. Manual platform and
  accessibility review remain open.

### Smart Prompt Rewrite shape guard — completed in this slice

- **Status / owner:** Done · Codex
- **Result:** Rewrites now request one direct, actionable prompt and keep
  cybersecurity drafts in an authorized defensive-analysis scope. The renderer
  rejects heading/essay/factual-malware outputs, Markdown wrappers, and
  oversized candidates, preserving the original draft as the safe fallback.
- **Evidence:** `npm run test:prompt-rewrite`, desktop typecheck/build,
  Electron packaging, and the focused packaged Chat matrix passed on
  2026-12-02. Subjective quality across local models, non-English prompts, and
  manual accessibility review remain open.

### Extras popover viewport continuity — completed in this slice

- **Status / owner:** Done · Codex
- **Result:** Bounded the desktop Extras/More-tools surface to the viewport and
  moved overflow to its feature list, preserving access to optional routes on
  short windows. Added a packaged geometry assertion so the popover must remain
  visible, bounded, and internally scrollable.
- **Evidence:** `npm run desktop:typecheck`, `npm run desktop:build`,
  `npm run package:electron`, the onboarding-focused packaged UI matrix at five
  window sizes, the full 22-route quick matrix, `npm run smoke:electron:overflow`,
  and `npm run smoke:electron:accessibility` (all passed 2026-12-02).

### Marketplace/model lifecycle acceptance — completed in this slice

- **Status / owner:** Done · Codex
- **Result:** Re-ran the current host-backed Marketplace contract against a
  disposable Agent Host profile. The smoke covered all six provider paths and
  37 model results, including Streamable HTTP MCP session negotiation,
  read-only approval, denied write, revocation, and fresh-session recovery.
- **Evidence:** `npm run smoke:marketplace-host` (0 warnings, 0 errors).
Mark an item done only when the linked workflow has evidence.

### Model cache identity cleanup — completed in this slice

- **Status / owner:** Done · Codex
- **Result:** Hugging Face snapshots discovered for the optional AirLLM route
  now use a formatted repository/model ID as their display name, while clear
  image/audio/diffusion snapshots stay out of the chat-model inventory. The
  cache root is no longer presented as “Hugging Face cache,” so the Models page
  and model picker distinguish the actual artifact from its PyTorch
  sidecar/runtime and keep the optional AirLLM route explicit.
- **Evidence:** Native regression creates and removes a disposable HF snapshot
  and verifies `Qwen/Qwen3-32B` renders as `Qwen3 32B`; `npm test`, desktop
  typecheck/build, Electron packaging, and the five-size packaged Models
  selection smoke passed on 2026-12-02.

### Voice inventory continuity — completed in this slice

- **Status / owner:** Done · Codex
- **Result:** The Extras rail now observes installed-voice inventory changes,
  so Voice Workbench no longer keeps a stale “Set up” marker after a local
  voice install or removal. The installed Marketplace inspector also keeps its
  footer actions inside the packaged 1440×900 viewport while retaining a
  scrollable detail column.
- **Evidence:** `npm run desktop:typecheck`, `npm run desktop:build`,
  `npm run package:electron`, and the focused five-size Marketplace matrix
  with `UI_MATRIX_EXERCISE_INSTALLED_VOICE=1` passed. The matrix verifies
  list-left/detail-right geometry, enabled voice preview, reachable actions,
  and local availability rows.

### Native core regression coverage — completed in this slice

- **Status / owner:** Done · Codex
- **Result:** Re-ran the full native Core test suite after the documentation and
  packaged-workflow slices. Persistence, redaction, provider boundaries,
  model/context preflight, Git review, sandbox, durable agent tasks, worktree
  leases, retention, cancellation, and startup recovery all completed without
  a failing assertion.
- **Evidence:** `npm test` (exit 0; `Native core checks passed.`). The run
  still emits expected Windows API analyzer warnings (`CA1416`) because the
  cross-platform build reaches Windows-only adapters; no test or build error
  was reported.

### Contradiction-before-edit acceptance — completed in this slice

- **Status / owner:** Done · Codex
- **Result:** Added an end-to-end disposable Agent Host smoke fixture that
  saves a project instruction forbidding edits to `status-smoke.txt`, queues a
  task that asks to edit that file, and verifies execution stops in `blocked`
  state with a reviewable contradiction reason and no model run. This protects
  the existing conservative detector and the user-facing “Contradiction
  flagged before editing” task state from regression.
- **Evidence:** `npm run smoke:agent-host` (replacement host smoke passed,
  including the new contradiction-gate assertion).

### Electron dependency audit — completed in this slice

- **Status / owner:** Done · Codex
- **Result:** Pinned the vulnerable transitive build dependencies to patched
  versions through the desktop package overrides: `cross-spawn@7.1.2` and
  `tar@8.0.5`. A clean-install dry run now resolves those versions, and the
  desktop audit reports zero vulnerabilities. The Electron artifact still
  builds successfully after the lockfile update.
- **Evidence:** `npm --prefix apps/desktop audit --audit-level=high`, a
  disposable `npm ci --ignore-scripts` install with `npm ls` confirming
  `tar@8.0.5` and `cross-spawn@7.1.2`, `npm run desktop:typecheck`,
  `npm run desktop:build`, and `npm run package:electron` all pass. GitHub's
  prior `tar` alert is addressed by the lockfile/override change; its alert
  page may take time to refresh.

### Engineering health gate — completed in this pass

- **Status / owner:** Done · Codex
- **Result:** Restored the theme-token CI gate by migrating new pet-editor and
  workspace styles to semantic color, text-size, and radius tokens. The
  repository hygiene gate now explicitly allows the high-resolution Revision
  workflow reference images while continuing to reject generated artifacts,
  secrets, and unapproved large files. CI and release workflows now run a
  high-severity production dependency audit after dependency installation.
- **Evidence:** `npm run audit:theme-tokens`, `npm run test:themes`,
  `npm run check:syntax`, `npm run check:hygiene`, `npm run check:release-config`,
  `npm run audit:release-workflow`, `npm run audit:electron-runtime`,
  `npm run audit:electron-tray`, `npm run audit:bridge-methods`,
  `npm run audit:local-only`, `npm run desktop:typecheck`, `npm run build`,
  Agent Host build, native core checks, and `npm audit --audit-level=high`
  all pass locally. The exact packaged smoke also covers the main renderer,
  companion window, OCR, video sampling, Marketplace, and voice paths; the
  local Whisper barge-in follow-up remains an environment-sensitive open check
  when the installed CPU runtime does not finish its second transcription
  before the bounded acceptance window. The Coding workspace smoke also found
  and fixed an eager in-app browser-preview WebView mount that could crash the
  renderer before the project split opened; preview now mounts only when the
  user expands it. The post-fix packaged UI matrix passes all 22 routes at the
  1440×900 reference size, including project open, Monaco/editor, Files,
  Changes, and local Side chat split coverage.

### Marketplace and Models presentation — completed in this pass

- **Status / owner:** Done · Codex
- **Result:** Marketplace model cards keep their content column at the
  available width, repository names and source metadata wrap naturally, and
  the availability/status line stays readable instead of collapsing into
  clipped fragments. The dedicated Models page surfaces local readiness counts
  (available, loaded, vision-capable, and runtime coverage), exposes loaded-now
  state in the inventory, and keeps search clearing and model inspection
  actions close to the list.
- **Evidence:** `npm run desktop:typecheck`, `npm run desktop:build`,
  `npm run package:electron`, `npm run audit:theme-tokens`, and the packaged
  UI matrix for `#/models` and `#/marketplace` at 1440×900 passed without
  runtime or layout failures. A fresh packaged rerun on 2026-12-02 also passed
  both focused workflows across all five window sizes, including model review,
  metadata selection, model assignment, Marketplace search, license display,
  readable wrapped availability metadata, and Installed navigation.

### Coding workspace hierarchy — completed in this pass

- **Status / owner:** Done · Codex
- **Result:** The Coding Agent canvas now keeps the conversation and Monaco
  workspace above the fold. The local browser preview is an explicitly
  collapsed utility drawer with a compact summary, bounded open height, and
  a smaller console region, so opening it cannot push the primary thread and
  editor out of view.
- **Evidence:** Desktop typecheck, production build, syntax/theme audits,
  Electron packaging, and the packaged UI matrix (including Coding project,
  editor, Files, Changes, and Side chat paths) passed. The combined Side chat
  plus Markdown preview fixture remains timing-sensitive in the isolated
  smoke harness and should be rerun independently before release.

### Renderer accessibility semantics — completed in this slice

- **Status / owner:** Done · Codex
- **Result:** Made the Visuals seed/variation controls a semantic group instead
  of a labeled generic container. This removes the concrete
  `aria-prohibited-attr` finding while preserving the existing compact control
  layout and labels.
- **Evidence:** `npm run desktop:typecheck`, `npm run desktop:build`,
  `npm run package:electron`, and `npm run smoke:electron:accessibility`.
  The packaged audit covers 16 routes with zero WCAG violations; `#/images`
  now has zero incomplete checks. Skip-link focus, main landmark, popup
  relationships, reduced-motion, and 200% text-scale checks also pass.
  Remaining incomplete axe results are decorative/overlap contrast heuristics;
  spoken screen-reader output and broader manual assistive-technology review
  remain open.

### Agent Host protocol drift guard — completed in this slice

- **Status / owner:** Done · Codex
- **Result:** Added a focused contract check that compares the TypeScript and
  C# protocol versions, rejects duplicate method names, and fails when
  `runtime.health` advertises an operation without a dispatcher. The
  capability list was then reconciled with all dispatcher methods, including
  model transformation, SSH, delegated task, 3D asset, browser preview, and
  internet marketplace operations.
- **Evidence:** `npm run check:protocol-contract` (v1; 166 advertised methods
  have dispatchers; no warnings). This closes the documented protocol-surface
  drift for the current method set; future additions must keep the guard green.

### Persona workflow smoke alignment — completed in this slice

- **Status / owner:** Done · Codex
- **Result:** Corrected the packaged persona matrix fixture to follow the
  product’s actual create flow: it now selects `From my own material` before
  asserting composition bindings. The UI intentionally withholds those
  bindings during the public-research identity step until a profile exists.
- **Evidence:** `npm run check:syntax` and the focused packaged matrix
  (`UI_MATRIX_QUICK=1 UI_MATRIX_ROUTE=persona-workshop
  UI_MATRIX_EXERCISE_PERSONA=1 npm run smoke:electron:ui-matrix`) pass across
  five window sizes with no runtime or layout failures.

### GitHub Agent Host contract — completed in this slice

- **Status / owner:** Done · Codex
- **Result:** Added the first bounded renderer-to-host seam for the existing
  GitHub core: `github.status` reports secure-storage and connection readiness
  without returning credentials, while `github.repositories.list` reads the
  protected token only inside Agent Host and returns a bounded account/repository
  projection. Repository browsing remains explicitly gated until the user
  connects GitHub; clone-as-project is now a separate guarded operation.
- **Evidence:** `npm run check:protocol-contract` (174 advertised methods),
  `npm run desktop:typecheck`, and `npm run smoke:agent-host` (secure storage
  status plus unauthenticated repository-list gating in an isolated profile).

### GitHub readiness and repository browser — completed in this slice

- **Status / owner:** Done · Codex
- **Result:** Settings → Integrations now reads the safe `github.status`
  snapshot through the renderer bridge and clearly distinguishes Connected,
  Needs setup, and Unavailable. The row provides an explicit Open Coding action
  for local Git review and a refresh action; it does not imply that device-flow
  auth, repository browsing, or clone is complete.
- **Evidence:** `npm run desktop:typecheck`, `npm run desktop:build`,
  `npm run package:electron`, and the focused packaged matrix
  (`UI_MATRIX_QUICK=1 UI_MATRIX_ROUTE=settings
  UI_MATRIX_EXERCISE_GITHUB_STATUS=1 npm run smoke:electron:ui-matrix`).

- **Follow-up:** Projects now has a read-only, connection-gated repository
  browser backed by `github.repositories.list`. Device-flow setup is now wired
  through Settings → Integrations: the public client ID is saved in settings,
  the user code is opened on GitHub, polling stays in Agent Host, and only the
  resulting access token is written to protected credential storage. Live
  consent/denial, refresh-token lifecycle, conflict/cancellation, and retry
  acceptance remain open and must not be implied by the browser. The bounded
  partial-clone cleanup contract now has deterministic native regression
  coverage; live-account cleanup still needs an isolated repository.

1. **UI and accessibility acceptance — In progress · Codex.** The freshly
   packaged audit passes all 16 routes with zero WCAG violations; remaining
   incomplete checks are contrast heuristics for decorative or overlapped
   elements, not reported WCAG violations. Skip-link/main-landmark and popup
   relationships pass. The 22-route
   layout matrix passes five supported window sizes and four theme/sidebar variants with
   no runtime or layout failures. Packaged theme/contrast acceptance passes
   dark, light, system, custom-theme reload/recovery, and narrow-layout states;
   overflow acceptance passes 11 routes at five widths. Remaining work is
   manual visual review of routes and pet animations, full keyboard/focus
   review, and assistive technology checks. Packaged checks cannot validate
   spoken screen-reader output or user-perceived quality across routes. Owner:
   User. Next action: run Narrator or NVDA, review the remaining themes/routes,
   and report failures. Record screenshots and gaps in
   [UI progress](SKAI_PREMIUM_UI_PROGRESS.md).
   Revision 4 implementation work now includes distinct Persona and Pet
   Workshop pages, a simpler Pet overview, Monaco beside the Coding Agent
   thread, and responsive Chat/Coding layouts. The file editor's Review diff
   action now opens a read-only side-by-side comparison with context, additions,
   deletions, and line numbers. The Coding flow passes edit, compare, save,
   and undo with no runtime error. The latest packaged matrix covered 20 routes
   at 1440×900
   in four dark/light and sidebar variants; Chat and Coding passed at 390×844,
   including an active Coding project, with no page-level overflow or clipped
   controls. Reference #4 now has paired packaged screenshots at 1440×900 and
   390×844 plus isolated interaction coverage for queued-message edit/remove,
   user-message edit/cancel, and assistant Copy / Retry / Fork. Copy now falls
   back to a size-bounded Electron clipboard bridge restricted to the main
   window; confirmation passed at both sizes. The reference labels Edit on
   assistant messages, while Skai keeps Edit on user prompts and offers Fork
   from here for assistant replies. Evidence and the intentional role-specific
   difference are recorded in the Revision 4 README.
   Reference #5 now has a 1440×900 result screenshot plus a packaged composer
   capture and interaction smoke for drop → grounded prompt → Documents-only;
   Send is enabled and a separate real local Qwen3 14B smoke verifies grounded
   inference with two attachments and all objective outcomes.
   Reference #7 has a packaged search-result screenshot; filtered result
   selection preserves the query, and the conversation-import preview/collision
   smoke passes. References #13–15 now have packaged Coding thread/editor and
   Git review evidence. Reference #23 now passes packaged UI review with an
   isolated loopback MCP server: connect, inspect a read-only tool, review JSON
   arguments, explicitly approve the read, and verify its result. The MCP
   inspector now stacks below its server summary instead of collapsing into a
   narrow column. References #26–28 pass composer menu/Voice Mode, Voice
   Workbench clip lifecycle, and Memory save/search/disable/export/remove
   checks. See the Revision 4 README for captures and comparison notes. Open
   gaps include live GitHub consent/repository acceptance (#17). Reference
   #18 now passes installed Qwen3 14B inspection, Use in chat, and real local
   Documents-only inference; see the packaged evidence. Visual continuity review
   continues for the remaining references. Reference #29's Usage and all 13
   Settings categories pass desktop layout coverage; a focused packaged test
   confirms Settings opens over Usage and returns cleanly when closed. #30 Pets
   passes selection, visibility, customization, and return; #31 Video stays
   visibly planned.
   References #27–28 now have fresh packaged visual evidence: Voice Workbench
   shows its compact eight-clip library, and Memory shows its reference-style
   note-list/editor split plus the separate document-corpus view. Packaged
   interaction checks cover voice search, duplicate clip names, local preview,
   persistence/removal, note selection/editing, and corpus add/remove. The
   corpus UI smoke found and fixed previously disconnected save/search/remove
   actions. See the Revision 4 README for evidence. #17 GitHub repo listing/
   clone-as-project handoff are wired; live consent, denial, refresh, conflict,
   cancellation, and retry acceptance remain the next environment gap. The
   installed-voice inventory now has focused packaged evidence with seeded local
   Piper/Kokoro profiles, list/detail geometry, availability rows, and reachable
   preview actions. The matrix cleanup now captures detached local Agent Host
   descendants before Electron exits, preventing repeated visual runs from
   leaving workspace build processes behind. The full matrix rerun passed all
   22 routes × five window sizes × four theme/sidebar variants with no runtime
   or layout findings.
   References #1–3 now have paired 1440×900 shared-shell, selected-thread, and
   new-chat evidence; the fresh-chat Project and Model Library shortcuts pass
   navigation checks. Reference #6 now has a packaged active-listening screenshot and an isolated
   start → local listening → End workflow check. Skai keeps Voice Mode in the
   current Chat thread rather than adding the reference's standalone page; the
   variation and familiar in-thread workflow rationale are documented in the
   Revision 4 README.
   Reference #8 now has a project-scoped task-plan screenshot and packaged
   open → edit brief → save for review flow at desktop and 390×844; it does not
   start a run. The desktop planner is compact, while the mobile planner opens
   into the vertical workspace scroll. Coding header/actions wrap on mobile;
   the rebuilt packaged matrix found no clipped controls or horizontal
   overflow. `npm run desktop:typecheck`, `npm run build`, and
   `npm run package:electron` passed. Reference #9 now has a packaged
   1440×900 task-progress capture. An isolated local model writes four project
   files, confirms their live appearance in the Coding Activity drawer and Git
   status; the Stop action displays immediate Stopping feedback. Changed paths
   persist during execution, and task cards distinguish Queued, Running,
   Verifying, and Completed. On 2026-11-24, a held local-model request exposed
   that the Coding Agent did not pass its cancellation token to the durable
   executor. The executor now receives it; the isolated Agent Host regression
   and packaged Stop workflow both reach Cancelled and close the in-flight
   request. The 390×844 task-progress flow also passes through the mobile
   navigation drawer and Activity review, with cancellation and no overflow.
   References #13–15 now have packaged Coding thread/editor,
   side-by-side diff, and Git review evidence. Reference #10 now
   has a packaged 1440×900 screenshot and flow:
   open a saved conversation, open Details, configure a prompt/local time/weekly
   repeat, save, and confirm it appears under that thread. The screenshot shows
   the Details rail beside the active conversation. A 390×844 Chat layout smoke
   passes. A focused 390×844 flow opens the navigation drawer, selects the
   saved conversation, creates a weekly schedule from Details, and verifies the
   saved row with no overflow. Typecheck, production build, and Electron package
   passed after the Chat rail fix.
   Reference #11 now has a packaged 1440×900 standalone-schedule screenshot.
   The packaged flow created a standalone weekly run, then paused, resumed,
   and cancelled it; each state appeared in the selected schedule details.
   Reference #12 now has packaged create-dialog and opened-workspace screenshots.
   The Projects page presents New project and Open folder side by side, searches
   recent projects by name/path, and simplifies new project setup to a name and
   one folder. Packaged acceptance checks both entry points and opens a listed
   project; a Windows native-picker run created and opened a temporary project.
   A 390×844 packaged smoke also opens/closes the Create dialog and opens the
   listed project into Coding. Remaining: direct native Open folder picker on a
   mobile-sized window. The persistent project shell remains a documented
   visual difference from the standalone reference.
   Next action: finish screenshot-by-screenshot matching of the 30
   supported Revision 4 workflow references and their distinct states; #13–16
   now have interaction evidence. #16's dedicated Terminal workspace now
   aligns the command runner with Setup and Files & Diffs; the packaged
   preflight/command flow and 1440×900 composition check pass. #17's
   connection-gated browse and clone-as-project handoff are wired; live
   consent, denial, refresh, conflict, cancellation, and retry acceptance
   remain open under item 10. #18 now has an
   installed Qwen3 14B selected-model/use-in-chat capture and successful local
   inference; the #19 pull-review flow was tested and cancelled before any
   download. A
   390×844 smoke found and fixed the mobile Chat sidebar overlapping content;
   Chat and Coding now pass the narrow layout and optional Coding panel checks.
   Then add interaction evidence for document grounding,
   voice, plans/schedules, GitHub, model review, Marketplace, MCP, image/media,
   Memory, and Settings. Keep Video planned. Reference #14 now has a read-only
   side-by-side diff with additions, deletions, context, and line numbers.
   Reference #15 verifies selected-file diff review and commit while preserving
   unselected files and unrelated staged work; Git diff remains the
   repository-level review surface. Do not close this item until
   The Coding workspace now has peer right-side pages for Editor, Files, Side
   chat, and Changes while keeping the main thread visible. The 22-route ×
   five-size × four theme/sidebar packaged matrix passed. A focused packaged
   smoke verified page switching, Monaco, Files, Changes, and the Side chat
   draft. The dedicated overflow smoke caught a clipped Recent Projects
   section label; its width rule is fixed, and overflow acceptance now passes
   11 routes × five viewport widths. Accessibility smoke covered 16 routes
   with zero WCAG violations; axe leaves decorative symbol-only contrast
   checks incomplete. An isolated Local API fixture now completes a Side chat
   read-and-report task through the composer; the 390×844 smoke switches among
   right-side pages while retaining the main thread. Remaining: visually compare
   reference #16's dedicated terminal layout and references #17–30. See the
   panel evidence and acceptance notes in the
   Revision 4 README.
   Do not close this item until
   the remaining flows have evidence and
   the references have been visually reviewed. On 2026-11-24, Image Generate
   and Edit were refined against references #24–25: the page now foregrounds
   Generate/Edit, groups secondary tools, exposes local runtime readiness,
   uses an image-left/edit-controls-right/history-below Edit layout, and
   switches into Edit when a history image is reopened. Packaged #24 Generate
   screenshots passed at 1440×900 and 390×844; the #25 seeded history-to-edit
   flow passed at 1440×900 with both source previews, the Edit action, and 0px
   horizontal overflow. The complete packaged local workflow now passes on
   2026-11-24: cancellation, real 512×512 SD Turbo generation, history
   selection, reopening the generated result in Edit, a second image edit,
   and history persistence after reload. A history update racing with Edit
   previously reselected an output and covered the source preview; deliberate
   history selections now remain stable until a new generation begins. The
   seeded Edit flow also passes on the rebuilt package. Evidence files are in
   the Revision 4 collection. A fresh packaged 1440×900 capture of all
   20 routes passed in one dark/expanded variant with no runtime or layout
   findings. Focused workflow smokes also passed for chat queue, conversation
   search/import, task re-plan handoff, task journal/schedule lifecycle,
   project browser/terminal/editor, PDF validation, Memory, REA MCP, Marketplace
   host, and Voice Workbench. These test protocol/UI behavior but do not provide
   the other missing per-reference screenshots or prove document-grounded answers.
   Persona UI selection/start-conversation is covered by the earlier packaged
   matrix smoke. Current local persona model checks were inconsistent: Qwen3
   14B generated all profile fields and respected the 2010 cutoff, but the chat
   phrase matcher rejected a surreal response; LFM3 2B produced a fitting
   opening but made unsupported 2011 claims. The broad persona script's default
   `llama3.2` model is not installed on this PC. Continue with user review of
   persona answer quality instead of treating this as a navigation failure.
   See
   [Revision 4 review status](../design-review/workflow-collection/revision-4/README.md).
2. **Real microphone voice — In progress · Codex.** Packaged Windows smoke
   feeds a deterministic spoken fixture through Chromium microphone capture,
   records/stops it, and verifies installed local Whisper creates a transcript
   attachment matching the expected phrase without logging transcript text.
   Kokoro, Piper, and Windows SAPI synthesis probes pass; they confirm audio
   output, not subjective quality. Chromium's native offline `en-US`
   recognition remains unavailable. Hands-free Voice Mode now uses local
   Whisper with pause-segmented microphone turns, reports live mic activity,
   stops capture while the model speaks, and cancels transcription when ended.
   Packaged acceptance now confirms a spoken fixture is transcribed and
   submitted through Voice Mode with a measurable input signal, and that End
   closes the session cleanly. A second packaged turn confirms End closes the
   session during Whisper transcription and no late chat turn appears during
   the following 10-second observation window. This checks renderer behavior;
   the Whisper adapter smoke separately verifies process cancellation.
   Packaged acceptance now also verifies the denied-permission message and a
   successful retry. The local Whisper adapter smoke confirms an active Python
   transcription is terminated by the cancel request and returns no transcript.
   During spoken replies, Voice Mode now monitors the local mic, cuts off
   playback after sustained user speech, retains a short pre-roll to capture
   the utterance onset, then records/transcribes that turn. Packaged Windows
   acceptance now uses a loopback model stub and separate speech fixtures to
   verify a long spoken reply, microphone monitoring during playback, sustained
   speech interruption, Whisper transcription of the interruption, and delivery
   of the follow-up to the model. Local model text now streams through the
   Agent Host protocol, request-scoped Electron IPC, and the active chat view;
   provider fallback clears partial text before showing fallback output, and
   interim deltas filter reasoning tags across chunk boundaries and stop if a
   reasoning block is still open at completion. The local protocol smoke
   confirms ordered token delivery with hidden reasoning excluded. Voice Mode
   now queues sentence-sized text chunks for the selected speech engine while
   the model is still generating; playback is serialized, awaits each chunk,
   and invalidates queued chunks on interruption. The fresh packaged Windows
   acceptance passed the full microphone, local Whisper, long-reply playback,
   barge-in, and follow-up flow with this implementation. Speech engines still
   synthesize a whole audio clip per text chunk; actual incremental audio-frame
   streaming remains open. Keep the path local. Local voice expressiveness
   controls are now committed and pushed: users can adjust speaking style in
   Voice Mode and Settings, and supported local adapters receive their own
   sampling controls. Adapter smokes passed for expressive and restrained
   output. Remaining: true incremental audio-frame streaming and subjective
   speech-quality review across devices and voices.
   See the
   [voice architecture](../engineering/ELECTRON_CSHARP_VOICE_ARCHITECTURE.md).
3. **Cross-profile Coding Agent sandbox — Done · Codex.** Windows PSEC and
   Ubuntu 24.04 WSL acceptance pass filesystem, network, process, memory,
   timeout, and cancellation checks. Unsupported macOS execution remains
   fail-closed by design. See [architecture](../ARCHITECTURE.md).
 4. **Persona era acceptance — In progress · Codex.** Persona mode accepts any
   available chat model; there is no minimum-tier gate. The prompt now requires
   a concise evidence-backed identity opener for greetings, and the host
   replaces repeated-character provider output with a bounded evidence-labelled
   response. Drafting catches provider stream failures per pass and preserves a
   reviewable profile with deterministic evidence fallbacks; post-cutoff year
   questions are answered by a deterministic knowledge-boundary response.
   Native Core acceptance passes. Focused live checks for Joe Rogan, Boog from
   Open Season, and David Lynch (including the 2025-01-16 cutoff) passed on
   2026-12-02. The full seven-subject Qwen3 14B run now passes 7/7, including
   the SpongeBob and Boog character openers and David Lynch's cutoff check.
   The smoke harness now terminates the complete Windows Agent Host process
   tree so repeated acceptance runs cannot leave build outputs locked.
   Broader acceptance across additional personas, model families, and devices
   remains open. See the [Smart Personas plan](implementation-plans/smart-personas.md).
   The packaged Persona matrix now performs its stateful duplicate/create/chat
   exercise once per throwaway profile, so the 1440px evidence stays free of
   repeated fixture rows while all five viewport checks still run.
5. **Image runtime coverage — In progress · Codex.** The packaged local
   Diffusers workflow passed on 2026-11-24 using the cached `stabilityai/sd-turbo`
   model: cancellation, real 512×512 generation, history selection, reopen in
   Edit, second generation, and persisted history after reload. The seeded
   history → Edit layout check also passes on the rebuilt package. Remaining:
   validate GPU/offload behavior on more hardware. Repeat with
   `npm run smoke:image:comfy-live` where a supported ComfyUI setup is available.
   On 2026-11-23, live ComfyUI acceptance on this PC passed
   checkpoint discovery, workflow submission, progress polling, cancellation
   with an empty queue afterward, image-to-image source upload, edited PNG
   retrieval, and payload validation using `Juggernaut-XL_v9.safetensors` on
    the RX 7900 XTX. On 2026-11-23, Windows GPU Engine counters matched the
    ComfyUI Python process and measured compute-engine utilization peaking at
    86.89% during live generation, with copy-engine activity also observed.
    The same run passed cancellation with an empty queue and returned edited
    PNG `skai-live-acceptance_00007_.png` (356,943 bytes). ComfyUI reports
    PyTorch ROCm 10.1.0 and the AMD Radeon RX 7900 XTX with 25.75 GiB VRAM.
    Remaining: validate GPU/offload behavior on more hardware. Repeat with
    `npm run smoke:image:comfy-live`. See the
   [image guide](../guides/LOCAL_IMAGE_GENERATION.md).
6. **Windows update acceptance — Blocked on release · Owner: User / release
   owner.** The current-source loopback install passed. Read-only checks now
   confirm both public v0.1.4 feeds, SHA-512 metadata, and asset sizes, but that
   release predates rollback support. Next action: publish an approved release
   built with current updater and rollback code, then run isolated published-feed
   install and rollback acceptance.
7. **Native Linux release acceptance — Blocked on platform · Owner: User.** WSL
   and Xvfb evidence does not cover a native Linux desktop. Next action: provide
   a supported Linux desktop or VM where Codex can exercise AppImage install,
   updater, rollback, and window behavior. See
   [release readiness](../operations/RELEASE_READINESS.md).
8. **Credential-store recovery — Blocked on platform sessions · Owner: User.**
   Windows tests pass; WSL exposes D-Bus and `secret-tool` but has no running
   GNOME keyring daemon, and no macOS host is available to exercise Keychain.
   Next action: provide native Linux with an unlockable/lockable Secret Service
   and a macOS runner/device so the adapters and recovery flow can be verified
   before hosted chat routes.
9. **Marketplace end-to-end support — In progress · Codex.** Give every
   advertised entry a verified local install/setup, launch/use, and removal
   path; expose license/runtime requirements and never leave an entry looking
   usable when its adapter is missing. `npm run smoke:marketplace-host` passes:
   all 90 listings are accounted for, the platform-specific 42/43 backed entries map to real local
   adapters, and the other 48 expose no install action. The curated
   `qwen3-coder:30b-a3b-q4_K_M` Ollama route now has update and removal actions
   in Installed; its install/remove contract smoke passes against a disposable
   loopback runtime and rejects hosted removal. The real local lifecycle now
   also passes on 2026-12-02: a temporary Ollama server installs the official
   lightweight
   [`qwen2.5:0.5b` model](https://ollama.com/library/qwen2.5%3A0.5b)
   (398 MB, Apache-2.0), completes `chat.complete` inference, removes it, and
   confirms the post-removal inventory is empty. The user's normal Ollama model
   inventory was unchanged. `npm run smoke:marketplace-real-ollama` passed this
   isolated flow. The existing deterministic REA/MCP contract continues below.
   `npm run smoke:rea-mcp` now installs
   pinned `rea-agents@6.7.0` into a disposable npm cache, connects through the
   Skai Agent Host, validates its 207-tool manifest, invokes one explicitly
   read-only tool, revokes the process, and confirms the revoked connection is
   unusable. REA data and npm cache are isolated from the normal user profile.
   On 2026-11-24, isolated clean-install Piper and Kokoro acceptance each
   verified pinned runtime/model/license files and produced valid local WAV
   output (102,956 and 118,924 bytes). Remaining: verify the other MCP and
   voice adapters against their documented license/runtime requirements.
   Saved ComfyUI workflows can be reviewed and activated inside Marketplace.
10. **GitHub device-flow and clone-as-project — Partially wired · Owner: Codex.**
    Agent Host and Settings now expose a bounded device-flow setup: the public
    GitHub App client ID is configured in-app, verification is opened in the
    browser, polling remains host-side, and the access token is stored through
    protected credential storage. Projects now offers a guarded **Clone as
    project** operation: the host rechecks the authorized repository, clones
    into a user-selected existing parent, saves a local project, and opens
    Coding; status and cancellation are explicit protocol operations. The
    remaining work is live consent/denial, refresh-token acceptance, conflict,
    cancellation, and retry acceptance using an isolated repository and scoped
    test authorization. Partial-clone cleanup is covered by a deterministic
    native regression, but still needs live-account confirmation. Do not use a
    production repository as a fixture.

## Next up

11. **Requested voice engines.** Marketplace now has verified install/use
    paths for Kokoro, Piper, Chatterbox Nano, and Pocket TTS; Whisper large-v3
    covers local transcription.
    User-provided working-pipeline reference: isolated Python 3.12.15 (~21 MB),
    speech packages (~319.5 MB), Whisper base.en (~140.9 MB), Kyutai Pocket TTS
    English (~208.9 MB), and the `alba` voice (~5.9 MB), each with its role and
    local footprint visible. Use it as the acceptance shape for a coherent
    voice setup and use flow; it does not by itself establish Skai compatibility.
    The Marketplace voice inspector now shows the verified pipeline roles for
    Whisper, Kokoro, Piper, Chatterbox, and Pocket TTS (private runtime, recognition or
    synthesis component, and local output/playback) beside each install action.
    The catalog smoke checks those role markers, while
    `npm run smoke:voice:acceptance` passes local Kokoro and Piper WAV
    container/non-silent signal checks. These are runtime and signal checks,
    not subjective speech-quality or live microphone acceptance.
    On 2026-11-23, `node scripts/smoke-pocket-tts.cjs` passed a clean isolated
    Marketplace install on Windows x64: it downloaded and hash-checked the
    runtime, warmed both standard and low-resource models, stopped an
    in-flight generation, and produced a fresh 113,324-byte local WAV. The
    first clean run exposed a Windows runtime failure when Hugging Face cache
    paths contained spaces; Skai now gives the runtime the cache's 8.3 path
    while retaining the normal storage location. The smoke terminates the
    Agent Host process tree and removes its isolated profile after success.
    A new `npm run smoke:voice:piper` acceptance now does the same for Piper:
    it installs into a disposable `SKAI_VOICE_ROOT`, verifies Marketplace
    readiness, synthesizes a nonempty WAV through the Agent Host, and removes
    the temporary profile after success. The Piper child process explicitly
    receives closed stdin so it cannot inherit and wait on the Agent Host's
    protocol pipe. The shared voice Stop action now kills active Piper
    synthesis, and the clean smoke interrupts a long utterance then verifies a
    later utterance succeeds. Focused `--voice-models` tests cover the
    isolated root and reject unregistered runtime directories.
    `npm run smoke:voice:kokoro` also installs the pinned Kokoro runtime and
    model files into a disposable root, verifies Marketplace readiness, and
    synthesizes a valid WAV through the Agent Host. Its subprocess closes
    inherited stdin to prevent protocol-pipe stalls.
    Cross-device speech quality and clean installs on other operating systems
    remain unverified.
    The isolated Voice Workbench UI smoke now builds its renderer before
    launching Electron, avoiding false failures against a stale `dist` tree.
    Its browser acceptance passes duplicate-name clip storage, local preview,
    IndexedDB reload, and individual removal. These synthetic fixtures do not
    exercise voice cloning or train a voice model.
    The smoke now writes its screenshot to the disposable profile by default;
    refreshing the tracked Revision 4 evidence requires the explicit
    `SKAI_WRITE_EVIDENCE=1` opt-in, so ordinary acceptance runs leave Git clean.
    43 of 90 curated entries now have real adapters on Windows x64 (42 on
    other platforms); the catalog smoke checks the platform-specific install
    boundary. Qwen3-TTS 0.6B CustomVoice is now a verified Windows x64 local
    adapter: a clean Marketplace install created an isolated Python 3.12 / CPU
    PyTorch 2.6 runtime, verified the pinned model revision and all 11 model
    files, loaded successfully, and produced valid WAV for Ryan and Aiden. The
    Agent Host acceptance stopped a long generation, verified the next request
    succeeded, removed the runtime, and confirmed the model was no longer
    installed. Pocket TTS now has the same isolated install/readiness,
    cancellation, WAV, and cleanup evidence. Chatterbox Nano has a passing
    local install/readiness and two non-silent 24 kHz speech samples. The
    Chatterbox remove protocol and Marketplace/Installed actions now pass a
    disposable removal smoke; the existing user runtime is never deleted by
    acceptance. The Qwen3 model offers nine preset speakers and style instructions;
    it does not provide reference cloning, streaming audio frames, or cough and
    laugh effects. These acceptances do not establish voice quality or
    real-time performance. Keep checking remaining marketplace MCP and voice
    adapters against their licenses, runtime requirements, and real workflows.
    Keep credentialed hosted services clearly separated from local catalog
    entries.
12. **User-controlled provider gateway.** Add explicit local/cloud/hybrid chat
    routing only after OS-protected credentials, data disclosure, and an
    offline-only mode are verified. No silent provider fallback.
13. **MCP lifecycle — In progress · Codex.** Local-only smoke verifies hosted
    endpoint rejection, read-only Filesystem MCP, Playwright stdio, local
    PostgreSQL, approved tool calls, health, and revocation. It now reconnects
    Filesystem MCP after revocation with a fresh immutable connection ID,
   rechecks its read-only tool set, and performs another approved read. The
   smoke also exercises loopback Streamable HTTP session negotiation, protocol
   header continuity, approved reads, denied writes, revocation, and fresh
    session recovery. The packaged #23 UI flow also connects a disposable
    loopback server, reviews `read_garden_plan` arguments before execution,
    approves a read, and confirms its result; the first pass found and fixed
    the narrow inspector layout. Figma and Supabase entries now state their exact local
   setup prerequisites and loopback routes; their live desktop/CLI servers
   were unavailable on the acceptance machine. Remaining: verify live setup,
   use, and revoke for those services when available, then cover additional
   curated MCP server adapters.
14. **Model fit and license guidance — In progress · Codex.** The model
    inspector now compares package size against current free RAM, reports GPU
    memory when telemetry exists, and labels the result as advisory. Hugging
    Face results now surface license metadata from the model card or license
    tag, and clearly prompt source review when neither is published. On
    2026-11-23, the focused Model Library suite passed license parsing and
    explicitly confirms that missing publisher metadata stays unknown; it also
    covers runtime inventories, exact model labels, bounded search/install,
    and resumable ModelScope downloads. The 32 GiB Windows host has two local
    model response samples in the feature backtest. Remaining: validate fit
    estimates across more hardware and compare GPU/offload behavior; this
    Windows host has no supported NVIDIA memory telemetry.
15. **Resumable model installs — In progress · Codex.** The Skai-managed
    ModelScope GGUF installer now persists checksum-keyed partial shards,
  resumes with HTTP Range, preserves partial bytes on cancellation, validates
  the complete size/hash/signature, and removes its cache only after successful
  Ollama import. Focused acceptance also verifies that a failed Ollama create
  preserves the verified download across service instances, retries without a
  second source download, and clears the cache after a successful import.
  Remaining: runtime-owned download/retry behavior for Ollama and LM Studio
  still requires acceptance against those installed runtimes.
16. **Legacy conversation import — Done · Codex.** JSON archive import now
    previews the merge, requires confirmation, keeps repeat imports idempotent,
    reassigns colliding IDs, strips legacy project context, and leaves existing
    conversations intact. Verified by the disposable Agent Host smoke; see
    [conversation import](../guides/CONVERSATION_IMPORT.md).
17. **Scanned documents and data files — Done · Codex.** `.xlsx` attachments
    extract bounded cached cell values locally without running formulas.
    Packaged English OCR handles PDFs locally, preserving selectable text and
    OCRing only image-only pages in mixed documents. It is limited to 20 pages
    and 16,000 characters; OCR text remains labeled and untrusted. The packaged
    Windows smoke verifies both selectable-text preservation and scanned-page
    recognition.
18. **Packaged media coverage — Done · Codex.** The packaged Windows smoke
    records and decodes VP8 WebM through the local file bridge and verifies its
    four extracted frame attachments. This Chromium-generated WebM reports a
    near-zero duration, so only the H.264 MP4 fixture currently verifies
    timestamped frame labels. WAV reaches local Whisper; spoken-word quality
    remains tracked under item 2.
19. **Context and run capacity.** Verify actual 1M-token execution with a
    compatible model; improve runtime-aware estimates and safe concurrency.
20. **Production update trust.** Add signed update metadata and prepare trusted
    installer signing/clean-machine validation. Code-signing certificates were
    previously deferred; do not publish unsigned testing builds as production.

## Recently completed

Current behavior and acceptance limits belong in the capability matrix and
feature backtest. The detailed 2026-11-22 queue snapshot preserves prior notes.

- **2026-11-23:** Voice Workbench now enumerates clips from local IndexedDB,
  assigns unique IDs so duplicate filenames do not overwrite one another,
  previews audio in place, and removes individual clips. Limits are 48 clips
  per profile, 12 per add, and 50 MB per clip. Typecheck and production renderer
  build pass. This does not implement reference-voice cloning or rebuilding.

- **2026-11-23:** Local audio cancellation now carries an operation ID from the
  composer through the Electron bridge to the Agent Host. Whisper kills the
  active Python process tree, removes its temporary audio, and returns a
  cancellation result; a bounded registry handles cancel-before-start races.
  `node scripts/smoke-whisper-adapter.cjs` verified a live transcription was
  running when canceled and returned no transcript. Agent Host build, desktop
  typecheck, bridge-method/local-only audits, and packaged Windows microphone
  smoke passed. This closes turn-based audio transcription cancellation only;
  real-time voice mode is still incomplete.

- **2026-11-23:** Packaged Windows voice smoke now forces a microphone
  `NotAllowedError`, verifies Skai's permission guidance, restores local capture,
  and confirms a successful retry. The subsequent System.Speech fixture reached
  local Whisper and produced one matching transcript attachment. Packaged
  hands-free acceptance verifies local Whisper submission and clean session
  cancellation; barge-in coverage is tracked separately.

- **2026-11-23:** Hands-free Voice Mode now supports acoustic barge-in during
  reply playback. It requires 180 ms of sustained microphone activity, discards
  assistant-playback audio while retaining the most recent 250 ms recording
  segment as pre-roll, stops speech, and starts a fresh local Whisper turn.
  Playback monitoring skips adaptive noise calibration so speech beginning
  immediately is not learned as background noise. Pending interruption
  transcripts wait for an in-flight response to settle before submission.
  Focused unit, typecheck, renderer build, and general packaged Electron smoke
  pass; packaged barge-in and streamed-response acceptance remain open.

- **2026-11-23:** Marketplace → Installed now exposes update and removal for
  Ollama models, with host requests pinned to the discovered local endpoint.
  `npm run smoke:marketplace-host` verified the exact curated Qwen3 Coder tag
  reaches Ollama pull/delete APIs on a disposable loopback server and that a
  hosted delete is rejected. The real model download/use/remove lifecycle is
  now covered separately by the 2026-12-02 disposable Ollama smoke under item 9.

- **2026-11-23:** Marketplace voice entries now disclose their local pipeline
  stages before install: isolated runtime, recognition or synthesis package,
  model/voice data, and local output. The supported Kokoro, Piper, Chatterbox,
  and Whisper entries retain their existing pinned installers. Marketplace
  host smoke validates the four role descriptions; the voice acceptance probe
  passes Kokoro and Piper WAV signal checks on this host. Microphone accuracy,
  hands-free speech-pack availability, and subjective voice quality remain
  external/device acceptance work under items 1, 2, and 11.

- **2026-11-23:** The local Coding Agent now accepts native Ollama tool calls or
  one bounded JSON action per turn. The isolated Agent Host smoke verifies the
  native tool schema, fenced-action completion, successful recovery from one
  malformed JSON action, failure after exactly three repair attempts, terminal
  failure when the model is unavailable, one-slot queued execution, and
  cancellation before dispatch. The full plan/verify/iterate/human-pause workflow
  remains open; see the AI planning mode entry in
  [Future Features](FUTURE_FEATURES.md).

- **2026-11-23:** Re-ran the focused Coding Agent sandbox acceptance on native
  Windows 11 and Ubuntu 24.04 under WSL. Windows passed PSEC/AppContainer
  project-only filesystem access, denied neighboring-file reads/writes and
  loopback networking, bounded process/memory use, timeout, and cancellation.
  Ubuntu WSL passed Bubblewrap/cgroup project filesystem isolation, network
  denial, 256 MiB memory and 128-process limits, timeout, and cancellation.
  Native Linux desktop and additional Windows profiles remain open.

- **2026-11-23:** Added a clean isolated Piper Marketplace installation and
  Agent Host speech acceptance. On Windows x64, Piper 1.5.0 and its pinned
  English voice installed in a disposable root, appeared available in the
  catalog, and synthesized a valid 97,324-byte WAV after cancellation. Fixed
  stdin inheritance that caused the Agent Host synthesis subprocess to stall.
  A follow-up acceptance interrupts a long Piper utterance through Stop and
  confirms a subsequent utterance succeeds. Focused voice root tests and
  `node --check` for the smoke script pass.

- **2026-11-23:** Added clean isolated Kokoro Marketplace installation and
  speech acceptance. The disposable Windows profile installed the pinned
  runtime and verified model files, showed Kokoro as available in Marketplace,
  and synthesized a valid 118,924-byte WAV through the Agent Host. Closed
  stdin for Kokoro subprocesses to avoid inheriting the Agent Host protocol
  pipe; its smoke script removes the disposable profile after success.

- **2026-11-23:** Added a pinned Chatterbox Nano Marketplace installer and
  local synthesis adapter. Setup uses an isolated CPU-only Python environment,
  verifies every downloaded model file, and checks local speech before marking
  the engine installed. Python 3.13 setup selects NumPy 2 to match upstream's
  dependency metadata. The warm worker remains local to the Agent Host. The
  end-to-end install and WAV smoke passed, including non-silent 24 kHz output.
  On the Ryzen 7 5800X3D, cold load plus a 2.64-second sample took 20.31 seconds;
  a warm 3.12-second sample took 3.27 seconds. First-use latency and spoken
  quality remain open; see the capability matrix for the acceptance boundary.

- **2026-11-23:** If the local Agent Host exits or its request pipe breaks
  unexpectedly, Electron now retires the unusable child and relaunches on the
  next request so Retry can recover Marketplace and other host-backed screens.
  Intentional shutdown and initial startup failure still remain stopped/offline.
  The Agent Host client test verifies recovery after both exit and pipe failure.

- **2026-11-23:** MCP connection IDs are now immutable. A revoked ID cannot be
  overwritten through `mcp.connection.connect` to restore access; reconnecting
  requires creating a new reviewed connection. The Core registry test now
  checks this revocation bypass is refused.

- **2026-11-23:** Windows in-app update smoke now passes on the current updater
  code: a disposable 0.1.3 baseline verified and installed the 0.1.4 loopback
  update, retained its user-data marker, and removed its temporary app files.
  It builds the baseline fixture with hard links when possible and safely falls
  back to copies across Windows volumes. The test installer is unsigned; this is
  local acceptance only.

- **2026-11-23:** `smoke:voice:acceptance` now invokes installed Kokoro and
  Piper runtimes with network access disabled, validates the produced WAV and
  non-silent signal, and reports full cold one-shot timing. On this Windows
  host, Piper produced 3.53 seconds of audio in 0.83 seconds; Kokoro produced
  3.26 seconds in 8.91 seconds. This does not assess how natural the generated
  speech sounds. The check skips engines that are not installed.

- **2026-11-23:** Packaged accessibility audit now reports 14 routes, zero WCAG
  violations, a working skip link/main landmark, and valid expanded Model
  Picker and overflow-menu relationships. Fixed the dialog/listbox mismatch,
  stale `aria-controls` references, and unlabeled non-semantic regions.
  The packaged theme contrast sweep is still required for visible text and
  themed native select options; gradients remain a manual visual check.

- **2026-11-24:** Refactored ChatPage by extracting the thread activity history,
  message timeline/scroll behavior, and per-tab draft hydration into separate
  components and a hook. The packaged Coding UI matrix exposed a collapsed
  Monaco pane at 390px and unreachable file-tree controls in the narrow split.
  The compact shell now places the project sidebar in the mobile drawer and
  makes the thread/editor split vertically scrollable. Renderer typecheck,
  build, packaging, and focused Chat/Coding smoke passed; the full UI matrix
  passed 20 routes × 5 window sizes × 4 variants, overflow passed 11 routes × 5
  widths, and accessibility passed 16 routes with zero WCAG violations.
  Final screenshot review also corrected task-history label spacing and widened
  the code area in the Editor page. The 390×844 smoke switches among Side chat,
  Editor, Files, and Changes while keeping the main thread available. Coding
  file-tab hydration, active-file restore, keyboard navigation, reorder, and
  close behavior are now encapsulated in `useCodingFileTabs`; focused editor and
  project-browser protocol smokes passed after extraction.
  The model-backed Side chat task now passes end to end; finish Revision 4
  reference continuity and the remaining environment-specific acceptance.

- **2026-11-23:** Packaged accessibility audit inspected 14 routes and found
  zero automated WCAG violations, zero serious/critical findings, a working
  skip link, and a working main landmark. Its remaining incomplete checks are
  for manual review; this does not close the 17-route visual and assistive
  technology acceptance item.

- **2026-11-23:** Fixed the Settings footer extending beyond the content panel
  at wide and narrow widths. Rebuilt the Windows artifact; responsive overflow
  passed 11 routes × 5 widths, and the full packaged artifact smoke passed.

- **2026-11-22:** Marketplace now lists saved local ComfyUI workflows, identifies
  the active workflow, and lets users activate one without leaving Marketplace.
  The workflow remains in the existing app profile storage and is ready to use
  in Image Studio. No remote workflow downloads were added.

- **2026-11-22:** One-shot mic dictation now prefers the installed local Whisper
  runtime, captures WebM in the renderer, limits recordings to five minutes and
  20 MB, and inserts the local transcript into the draft for review. WebM is
  accepted by the existing offline Whisper path. A live microphone acceptance
  run is still required; hands-free mode continues to require local browser
  speech recognition.

- **2026-11-22:** Packaged Windows smoke now exercises one-shot microphone
  dictation through start, stop, and local Whisper completion. It passed on this
  host while Chromium's separate on-device speech pack remained unavailable.
  This confirms the local Whisper route only; intelligible spoken-word quality,
  microphone permission denial/recovery, and hands-free acceptance remain open.

- **2026-11-22:** Marketplace model details now include a device-fit advisory
  based on the live local RAM/GPU capacity probe and catalog package size. It
  clearly reports when memory telemetry is missing, warns when package size is
  larger than current free RAM, and explains runtime/context overhead. It does
  not claim package size guarantees that a model will fit.

- **2026-11-23:** Local Ollama fit acceptance passed for two installed GGUF
  models on a 32 GiB Windows host. `lfm3-omni:2b-q4_K_M` (2.05 GB on disk)
  generated a five-token response; `qwen3:14b` (14.8B Q4_K_M, 9.28 GB on disk)
  generated a six-token response with thinking disabled. Qwen's measured loaded
  allocation was 9.66 GB; free RAM was 21.8 GiB before load and 13.2 GiB while
  loaded. Both models were unloaded after the check. This validates those RAM
  cases through Ollama, not GPU telemetry or the advisory across other hardware.

- **2026-11-22:** Marketplace search carries Hugging Face license metadata from
  the model card, falling back to the repository's license tag. When neither is
  present, the model inspector says that license metadata is unavailable and
  directs users to review the source repository before use. Full-weight results
  also retain published context length, including 1M-token values.

- **2026-11-22:** ModelScope GGUF downloads now resume from a checksum-keyed
  local partial file when the server supports byte ranges. The adapter checks
  the returned range, expected size, full SHA-256, and GGUF signature before
  upload; interrupted transfers preserve their partial for retry, invalid
  content is removed, and successful import cleans the resume cache. Ollama
  and LM Studio still own their respective upstream download and retry state.
  A cancellation check confirms ModelScope preserves only the downloaded local
  partial and does not upload the cancelled model.

- **2026-11-23:** Focused Model Library acceptance verifies retry after Ollama
  rejects model creation: the verified ModelScope download survives service
  recreation, is reused without another source GET, and is removed after the
  retry succeeds.

- **2026-11-22:** Windows Coding Agent Job Object acceptance and the full native
  core suite pass when the sandbox stress group runs before longer test groups.
  The allocation control now respects the OS-clamped available memory cap; the
  suite continues to verify a 320 MiB allocation where capacity permits,
  256 MiB memory denial, filesystem/network isolation, timeout, and cancellation.

- **2026-11-23:** Focused Windows sandbox acceptance also verifies that drive
  roots, protected Windows/Program Files/ProgramData roots, and a system folder
  reached through a directory junction alias are rejected before command launch.
  Linux system-root and namespace acceptance remains covered by the Ubuntu
  24.04 WSL run below; cross-profile verification is still open.

- **2026-11-22:** Ubuntu 24.04 WSL sandbox acceptance passed Bubblewrap and
  cgroup checks for project-only filesystem writes, host-file isolation,
  disabled network, memory and process caps, timeout, and cancellation. Native
  Linux desktop/compositor acceptance remains open.

- **2026-11-22:** Conversation import is available from Chat → More. A native
  picker reads bounded UTF-8 JSON archives; users review the merge plan before
  applying it. Existing chats are never overwritten, conflicting IDs are
  reassigned, legacy project context is stripped, and repeated imports skip
  prior chats. A disposable Agent Host smoke verifies preview-without-writing,
  collision handling, project-context stripping, and idempotence.

- **2026-11-22:** Chat can attach `.xlsx` files up to 20 MB. The Agent Host
  reads bounded Open XML workbook, relationship, shared-string, and worksheet
  parts locally; it includes sheet names and cell references, never executes
  formulas, and returns at most the normal per-file text budget. CSV remains a
  plain local text attachment.

- **2026-11-23:** Packaged Windows smoke confirmed the bundled local PDF.js and
  Tesseract.js runtime rendered an image-only PDF and recovered its known English
  text without a hosted OCR route. OCR is limited to the first 20 pages and
  16,000 characters; resulting text is labeled OCR and untrusted. Page-level
  extraction now also preserves selectable text and OCRs only scanned pages in
  mixed PDFs. Other OCR languages remain unsupported.

- **2026-11-23:** Packaged Windows media smoke now stores a generated VP8 WebM
  through Skai's scoped local media bridge, decodes its metadata, and verifies
  four extracted frame attachments. Some generated clips report a near-zero
  duration, so H.264 MP4 currently provides the reliable timestamp-label check.
  WAV file transcription reaches local Whisper. The synthetic silent WAV
  verifies the processing path only; intelligible speech quality remains open
  under voice acceptance.

- **2026-11-22:** Linux Core credential tests now run against GNOME Keyring's
  real Secret Service in an isolated D-Bus session. Ubuntu 24.04/WSL2 passed
  missing lookup, save/read, per-connection and per-service isolation, removal,
  unsafe identifier checks, absent-bus fail-closed behavior, and sanitized
  recovery guidance for a simulated keyring command failure. The checks skip
  when `secret-tool` or an active D-Bus session is absent; native desktop
  unlock/restart, actual locked/corrupted keyring recovery, and macOS storage
  remain open. Windows `npm test` also passed.
- **2026-11-22:** Read-only checks against published 0.1.4 GitHub update feeds
  passed for Windows NSIS and Linux AppImage: both feed files advertise 0.1.4,
  carry SHA-512 and byte-size metadata, and reference assets returning HTTP 200
  with matching sizes. Installed-app update through GitHub and native Linux
  desktop acceptance remain open; see [release readiness](../operations/RELEASE_READINESS.md).

- **2026-11-22:** Extended the Persona live smoke with strict `--era-date`
  validation, era-filtered research before drafting, persisted era metadata,
  and a follow-up question beyond the selected date. Joe Rogan's 2010 run
  passed identity, research, drafting, and its first response. Three subsequent
  cutoff turns were inconclusive because Ollama closed the stream; living-era
  cutoff behavior remains open.

- **2026-11-23:** Isolated Qwen3 14B David Lynch runs completed research,
  nine-field drafting, initial chat, and a posthumous follow-up without an
  Ollama stream disconnect. The 2025 cutoff reply explicitly said it did not
  claim knowledge beyond the future boundary; the smoke checker now recognizes
  that wording, including curly-apostrophe contractions. A 2010-era run had a
  generic opening persona reply and still failed the quality bar, so broader
  era/persona acceptance remains open.

- **2026-11-22:** Name-only Persona research now accepts a confirmed first-name
  speaker label when a page also contains the full public-person name and clear
  transcript structure. The live Joe Rogan workflow passed with no supplied URLs:
  identity resolved, 13 sources, 59 attributed lines, and all nine profile fields
  drafted. The added alias path rejects prose-only mentions and transcripts that
  do not identify the full subject.
- **2026-11-22:** Persona chats and progressive research now filter dated evidence
  by the earlier knowledge/era cutoff; mixed-era syntheses and unsupported
  generated profile fields are withheld. Core regression coverage, Agent Host
  Release build, desktop typecheck/build pass. The live local-model workflow
  was intermittent: research and drafting passed, but one repeated chat returned
  an incomplete reply. Semantic cutoff fidelity still needs a multi-turn
  evaluation.
- **2026-11-22:** Linux Coding Agent commands now fail closed unless Bubblewrap
  provides process, network, IPC, and UTS isolation and a user systemd cgroup
  enforces process-tree memory/swap, process-count, and CPU limits. Ubuntu
  24.04/WSL2 acceptance verified the 256 MiB memory ceiling against a touched
  320 MiB allocation, the 128-process cap against 160 spawn attempts, project
  filesystem boundaries, network denial, timeout, and cancellation.
- **2026-11-22:** Repaired a race in packaged theme acceptance so gallery-theme
  saves are polled until `appearance.json` is valid. Packaged theme acceptance
  passed dark/light/system, alternate backdrops, 960×640 layout, Settings/Chat
  contrast, and custom-theme reload/recovery. One Settings screenshot was
  visually inspected; the broader live UI review remains open.
- **2026-11-22:** Corrected voice acceptance wording and its gate: the host probe
  measures native synthesis and a synthetic WAV container only; it no longer
  calls SAPI voices an installed recognition pack or claims to exercise
  microphone/cancellation behavior. Packaged Electron on this Windows host
  reports local `en-US` recognition unavailable, and Skai fails closed with a
  clear error instead of remote dictation.
- **2026-11-22:** The live Persona smoke now persists discovered birth/death
  dates and the effective cutoff into the saved card. On `qwen3:14b`, Joe Rogan
  passed research/draft/chat (3 sources, 59 attributed turns, 9 card fields),
  and David Lynch passed the same flow plus a multi-turn 2026 knowledge-boundary
  probe using the 2025-01-16 death cutoff (3 sources, 60 attributed turns, 9
  fields). Additional living/era profiles and model evaluations remain open.
- **2026-11-22:** Windows Coding Agent commands now use Windows Process Security
  Environment (PSEC) filesystem grants and a capability-free AppContainer. On
  the current Windows 11 host, native acceptance confirms nested project writes,
  neighboring host file read/write denial, loopback networking denial, no
  project ACL changes, Job Object memory limits, and command cancellation. PSEC
  or Job Object setup failure prevents command execution. Wider Windows-profile
  and Linux desktop-profile acceptance remain open.
- **2026-11-22:** Linux x64 0.1.4 AppImage and updater metadata built and validated
  in Ubuntu 24.04/WSL2. The staged Electron app and extracted AppImage passed the
  unprivileged Xvfb UI smoke. A local-feed 0.1.3 → 0.1.4 update smoke verified
  download, digest, installation, user-data retention, reopening, and in-app
  rollback to 0.1.3 with the profile marker retained. Native desktop and
  published-feed acceptance remain open. The runtime had no local en-US speech
  pack.
- **2026-11-22:** Approved commands now receive an explicit runtime environment
  allowlist instead of arbitrary application variables.
- **2026-11-22:** Windows memory-limit and explicit project-check evidence;
  persona research/drafting/chat workflow improvements.
- **2026-11-22:** Cross-layer refactor slices across the renderer, Electron,
  Agent Host, and Core. Follow-up candidates remain in the
  [refactor plan](implementation-plans/codebase-refactor.md).
- **2026-11-22:** Packaged image generation, editing, cancellation, history
  restoration, and missing-runtime/model recovery.
- **2026-11-22:** Unsigned Windows 0.1.3 → 0.1.4 install, upgrade, and uninstall
  lifecycle with user-data retention.

## New entry template

```markdown
### Outcome-oriented title

- **Status / owner:** In progress · Unclaimed
- **Next step:** One concrete action.
- **Approach and acceptance:** Constraints and observable completion evidence.
- **References:** Capability row, focused guide, or implementation plan.
```

Detailed notes from before this cleanup are preserved in the 2026-11-22 snapshot (not retained in this tree).
