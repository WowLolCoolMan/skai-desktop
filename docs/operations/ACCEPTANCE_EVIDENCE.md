# Acceptance evidence contract

> Historical receipts describe the source and artifacts tested at the time. AirLLM entries are retired; do not run their setup or runtime checks. Current work is tracked in [todo.md](../../todo.md).

Feature completion is based on observable behavior. A build or route screenshot
alone does not prove a user workflow works. Each roadmap slice and release
claim must be reviewable from its implementation, a focused success and failure
path, and the evidence recorded below.

## Per-slice checklist

Copy this checklist into the slice's review record before calling it complete:

- [ ] State the user-visible outcome and affected route/workflow.
- [ ] Verify one representative success path and record the exact command or
  manual steps, result, and artifact.
- [ ] Verify one representative failure, disconnected, or denied path and
  record the expected recovery and result.
- [ ] Use a disposable profile for tests that create, modify, delete, import,
  or persist app data. Never point destructive acceptance at the user's profile.
- [ ] For a UI change, name the owner-approved reference, record the before and
  after screenshots, and describe matches and remaining differences.
- [ ] Record platform and OS version, viewport, theme, sidebar state, packaged
  or development runtime, and app revision for every screenshot.
- [ ] Check page/tab context, keyboard access, error state, and Settings return
  behavior when the slice changes navigation or settings.
- [ ] State whether the test stayed local or made an explicit network request;
  identify the request boundary and prove credentials or private content were
  not included when the test does not require them.
- [ ] List platforms, integrations, and hardware that were not verified.
- [ ] Link capability-matrix claims to the commands or manual evidence that
  supports them. Keep unverified claims `partial` or `planned`.

## Evidence record template

```markdown
### Slice N — short name

- Outcome:
- Reference / workflow:
- Success check (command or steps):
- Failure check (command or steps):
- Disposable profile / cleanup:
- Platform / OS:
- Viewport / theme / sidebar:
- Runtime / app revision:
- Network and privacy boundary:
- Before screenshot:
- After screenshot:
- Comparison: matches / differences / follow-up:
- Unverified platforms, integrations, or hardware:
```

## UI screenshot metadata

`npm run smoke:electron:ui-matrix` uses a throwaway app profile. When run with
`UI_MATRIX_CAPTURE=1`, every captured PNG gets an adjacent
`<image>.png.evidence.json` sidecar. The sidecar records the exact test platform,
viewport, theme, sidebar state, packaged Electron runtime, route, and capture
time. Screenshots are evidence only; they do not silently replace approved
reference images. Reviewers compare the before/after pair and note visual and
workflow differences in the corresponding Revision 4 workflow README section.

Older screenshots without sidecars are historical evidence. Their README text
states the known capture context and remaining comparison gap; do not infer a
platform or theme that was not recorded.

## Failure and privacy evidence register

| Scenario | Existing focused evidence | Current boundary |
| --- | --- | --- |
| Local image runtime/model unavailable | [`smoke:image:runtime-unavailable`](../../package.json), [`smoke:image:model-unavailable`](../../package.json) | Covers image runtime/model setup recovery; does not establish recovery for every chat provider. |

### Slice 19 — composable personas and agent presets

- Outcome: persona cards can bind a saved instruction preset, installed local
  skills, auditable tool IDs, and persona/project/workspace memory scope. Chat
  layers bounded preset and skill guidance, discloses tool bindings without
  invoking them, and gates project continuity to the matching project identity.
- Reference / workflow: Persona Workshop composition bindings, effective-access
  panel, instruction provenance, duplicate/import/export, and private test
  sandbox.
- Success check: `npm test`; `npm run desktop:typecheck`; `npm run desktop:build`;
  `npm run smoke:agent-host`; packaged Electron UI matrix with the Persona
  Workshop exercise enabled.
- Failure check: project-scoped continuity with a different or missing project
  identity is omitted; disabled or missing persona skills are rejected before a
  model request; tool bindings remain visible metadata and are not executed by
  the private sandbox.
- Disposable profile / cleanup: core tests use temporary settings stores;
  Agent Host smoke uses its isolated loopback profile; packaged UI smoke uses a
  throwaway Electron profile. No user persona, skill, model, or tool data is
  modified.
- Platform / OS: Windows x64 packaged acceptance; native Linux/macOS remains
  unverified.
- Viewport / theme / sidebar: 1440×900 dark expanded-sidebar matrix plus the
  responsive widths already covered by the shared UI smoke.
- Runtime / app revision: local Agent Host and packaged Electron production
  build for the Slice 19 commit.
- Network and privacy boundary: persona core/host checks are local and use no
  hosted inference; public-research paths are not exercised by this acceptance
  record. Export excludes project identity, credentials, memory, and tool
  permissions.
- Before screenshot: Persona Workshop before composition bindings and scope
  disclosure.
- After screenshot: Persona Workshop with preset/skill/tool binding controls,
  explicit memory scope, effective access, and provenance details.
- Comparison: matches the roadmap's composable-persona workflow while keeping
  the existing all-model support and non-mutating sandbox boundary. A future
  tool-capable persona surface is still required before bindings can execute.
- Unverified platforms, integrations, or hardware: native Linux/macOS UI,
  external MCP/GitHub tool execution from personas, and user-specific local
  model/voice combinations.

### Slice 20 — live voice transcript and accessibility

- Outcome: local Voice Mode exposes a live transcript region while a turn is
  being captured. An optional on-device speech recognizer renders interim text
  without taking ownership of submission; local Whisper remains the source of
  truth for the final turn. Existing device selectors, meters, push-to-talk,
  calibration, captions, stable controls, and assistive status remain covered.
- Reference / workflow: Revision 4 local voice-mode workflow and the Chat
  composer microphone affordance.
- Success check: `npm run desktop:typecheck`; `npm run desktop:build`; focused
  packaged UI matrix with `UI_MATRIX_EXERCISE_VOICE=1`, `UI_MATRIX_QUICK=1`,
  and `UI_MATRIX_ROUTE=chat`.
- Failure check: interim recognition is unavailable or errors without ending
  Voice Mode or sending a remote request; Whisper submission and transcript
  review continue to work; the dialog keeps a polite live status and reachable
  End control.
- Disposable profile / cleanup: packaged UI matrix uses fake media devices and
  a throwaway Electron profile. No microphone audio is saved by the preview
  recognizer or calibration flow.
- Platform / OS: Windows x64 packaged Electron; native Linux/macOS and real
  hardware remain unverified.
- Viewport / theme / sidebar: focused 1440×900 dark expanded-sidebar voice
  exercise plus the shared five-size Chat matrix.
- Runtime / app revision: packaged Electron production build for the Slice 20
  commit.
- Network and privacy boundary: `processLocally=true` is required when the
  runtime exposes local speech recognition. Preview errors are non-fatal, and
  no hosted speech endpoint is used.
- Before screenshot: Voice Mode with session transcript placeholder while the
  microphone is listening.
- After screenshot: same dialog with the live-transcript region and accessible
  status controls; no visual screenshot is treated as proof of speech quality.
- Comparison: closes the prior interim-preview gap while preserving the
  turn-based Whisper privacy boundary. True audio-frame streaming, native
  output routing/levels, and representative voice/hardware quality fixtures
  are still explicit release boundaries.

### Slice 21 — Visuals Workshop queue and activation readiness

- Outcome: Visuals Workshop keeps its large canvas and gallery while making
  generation jobs durable and honest about local prerequisites. Queue records
  are bounded to twelve, pending work to eight, and batches to four. A job that
  was running during shutdown is marked recoverable instead of replayed; queued
  work can be resumed explicitly.
- Reference / workflow: Revision 4 Visuals Workshop canvas/gallery/composer
  layout and local image-generation workflow.
- Success check: `npm run desktop:typecheck`; `npm run desktop:build`;
  `npm run package:electron`; focused packaged UI matrix with
  `UI_MATRIX_EXERCISE_VISUALS=1`, `UI_MATRIX_QUICK=1`, and
  `UI_MATRIX_ROUTE=images`.
- Failure check: malformed persisted jobs are ignored; oversized prompt or
  workflow records are rejected; interrupted jobs are not silently rerun; the
  activation panel names the runtime, model, disk, license, endpoint,
  checkpoint, and custom-node boundary before setup.
- Disposable profile / cleanup: packaged UI matrix uses a throwaway Electron
  profile. Queue state is local to that profile and no user gallery or model
  cache is modified.
- Platform / OS: Windows x64 packaged Electron; live ComfyUI/GPU acceptance and
  native Linux/macOS remain unverified.
- Viewport / theme / sidebar: focused 1440×900 dark expanded-sidebar image
  exercise plus the shared five-size matrix.
- Runtime / app revision: packaged Electron production build for the Slice 21
  commit.
- Network and privacy boundary: activation text clearly distinguishes one-time
  runtime/model downloads from on-device generation; arbitrary ComfyUI model
  and custom-node licenses remain upstream responsibilities.
- Before screenshot: Visuals Workshop empty canvas with preset, batch, and
  workflow controls.
- After screenshot: same layout with activation-requirements disclosure and a
  recoverable generation queue action; screenshot evidence does not claim live
  GPU or ComfyUI compatibility.
- Comparison: closes durable queue and pre-activation-readiness gaps while
  preserving the honest Video/Music placeholders. Arbitrary local-media
  browsing and runtime-specific failure diagnostics remain open.
| MCP denied access, revoke, reconnect, delayed response | [`smoke:marketplace-host`](../../package.json), [`MCP client tests`](../../native/SkaiDesktop.Core.Tests/McpStreamableHttpClientTests.cs) | Loopback lifecycle verifies denied writes, revocation, and fresh-session reconnect; core test injects a delayed handler and checks the request deadline. Packaged timeout UI recovery remains unverified. |
| GitHub authentication expiry | [`GitHub integration guide`](../guides/GITHUB_INTEGRATION.md), [`GitHub core tests`](../../native/SkaiDesktop.Core.Tests/GitHubTests.cs) | Device-flow expiry/polling and an injected HTTP 401 are covered; end-to-end refresh failure in the packaged UI remains unverified. |
| Disk full / storage exhaustion | [`Atomic file writer fault-injection test`](../../native/SkaiDesktop.Core.Tests/AtomicFileWriterTests.cs), [`Agent Host smoke`](../../scripts/smoke-agent-host.cjs) | A deterministic injected ENOSPC write failure verifies that the last complete file is preserved and the partial temp file is cleaned up. It does not fill a real disk or verify the packaged UI recovery message; disk-growth quota remains unenforced. |
| Privacy / explicit network boundary | [`Local-only audit`](../../package.json), [`Marketplace host smoke`](../../package.json) | Release audit rejects unapproved hosted inference and host smoke rejects hosted MCP/model removal paths. Provider-specific outbound request inspection remains scoped to the relevant integration smoke. |

### Slice 17 completion — review workflow affordances

- Outcome: the local Git review surface now keeps anchored notes with open,
  resolved, or deferred status and a local history, offers an explicit reviewer
  agent handoff, maps changed files to detected checks as advisory coverage,
  and gives media/document/rename/binary changes a clear before-versus-working
  copy review path.
- Reference / workflow: packaged Coding Changes pane and the Revision 4 Git
  review workflow reference.
- Success check: `npm run desktop:typecheck`; `npm run desktop:build`; focused
  packaged UI matrix with `UI_MATRIX_ROUTE=coding`,
  `UI_MATRIX_VIEWPORT=1440x900`, and `UI_MATRIX_QUICK=1`.
- Failure check: the review UI preserves stale anchors, labels unavailable
  binary bytes as metadata-only, and does not claim a check or reviewer ran;
  all actions remain disabled or advisory where the required evidence is absent.
- Disposable profile / cleanup: packaged UI matrix uses a throwaway Electron
  profile and local fixture project; no user repository is modified.
- Platform / OS: Windows x64 packaged Electron.
- Viewport / theme / sidebar: 1440×900, dark theme, expanded sidebar.
- Runtime / app revision: packaged frontend production build; smoke completed
  against the current local revision before commit.
- Network and privacy boundary: local-only project fixture and local Agent Host;
  reviewer handoff creates a local chat prompt and sends no source externally.
- Before screenshot: prior Git review surface with anchored notes and hunk
  selection only.
- After screenshot: review surface includes advisory check coverage, explicit
  before/working-copy cards, reviewer-agent handoff, and note status/history
  controls. The existing UI matrix capture remains the interaction evidence.

### Slice 18 completion — safer local automations

- Outcome: schedules now require a successful one-time dry run before
  activation, retain trigger/overlap/source provenance, disclose model/access,
  and surface bounded local notification history for completed, failed, or
  decision-waiting runs.
- Reference / workflow: Scheduled task page and the conversation scheduling
  panel, with schedule/manual/project-event/local-webhook trigger choices.
- Success check: `npm run desktop:typecheck`; `npm run desktop:build`; `npm test`.
- Failure check: activation is blocked until preview succeeds; project-event and
  webhook identifiers remain local metadata and no public listener is implied;
  legacy schedules are migrated with their creation time as the historical
  dry-run marker.
- Disposable profile / cleanup: native scheduled-store tests use a temporary
  directory; packaged UI profiles remain throwaway and no user schedule is
  mutated.
- Platform / OS: Windows x64 development host and local Agent Host.
- Viewport / theme / sidebar: renderer build/type checks cover the responsive
  schedule form; focused packaged visual capture remains follow-up evidence.
- Runtime / app revision: Agent Host scheduler with prompt-only execution and
  the existing local notification preference/history surface.
- Network and privacy boundary: no public webhook server or remote tool access;
  the scheduled prompt uses the configured provider under the existing local
  transport policy.
- Before screenshot: schedule form offered save after a non-persisting preview
  but did not retain trigger/source/overlap metadata.
- After screenshot: form offers trigger, overlap, successful-task/workflow
  provenance, and an explicit “Enable automation” dry-run gate; details show
  the stored activation evidence and notification boundary.
- Comparison: changed-file selection and hunk staging remain unchanged; new
  controls add review context without implying unavailable binary or CI data.
- Unverified platforms, integrations, or hardware: native Linux/macOS visual
  review; native binary-content rendering; remote CI result correlation.

### Slice 33 — safer Marketplace and installed inventory

- Outcome: one category-filtered installed inventory feeds a shared inspector
  with source, version, update date, disk use, compatibility, known dependents,
  and removal impact; supported local removals are confirmed and guard active
  model, voice, and image-workflow dependencies.
- Reference / workflow: compare the [previous installed inventory](../design-review/workflow-collection/revision-4/evidence-marketplace-installed-voices-1440.png)
  with the [updated inventory and inspector](../design-review/workflow-collection/revision-4/evidence-marketplace-installed-inventory-1440.png).
- Success check: `npm test`; `npm run desktop:typecheck`; `npm run desktop:build`;
  `npm run package:electron`; `npm run smoke:marketplace-host`; focused packaged
  UI matrix with `UI_MATRIX_ROUTE=marketplace`, `UI_MATRIX_VIEWPORT=1440x900`,
  `UI_MATRIX_QUICK=1`, `UI_MATRIX_CAPTURE=1`, and
  `UI_MATRIX_EXERCISE_INSTALLED_VOICE=1`. Skill installer tests verify
  provenance, digest, install/update timestamps, size, and removal of only the
  selected package and its rollback copies. The packaged route verifies category
  filtering, the common inspector metadata, voice availability, and sticky
  action reachability. The implementation's model and pinned-MCP installation
  reviews expose package contents, requested local access, license/integrity
  status, and the explicit network boundary before confirmation; those live
  download paths remain outside the deterministic packaged smoke fixture.
- Failure check: the UI matrix rejects missing inspector details or unreachable
  actions; installer tests reject missing packages and unsafe package content;
  removal handlers refuse selected chat/subagent models, assigned Qwen voices,
  and LoRAs referenced by saved or active image workflows.
- Disposable profile / cleanup: packaged UI matrix uses a throwaway Electron
  profile; marketplace host smoke uses isolated loopback fixtures; native skill
  tests use temporary source and install directories. No user-installed model,
  voice, skill, or project data is changed.
- Platform / OS: Windows x64; packaged UI smoke reports Windows build 26200.
- Viewport / theme / sidebar: 1440×900, dark theme, expanded sidebar; screenshot
  sidecar records the test context and marks its source revision as dirty because
  it captures this slice before commit.
- Runtime / app revision: packaged Electron; frontend production build and
  Windows Electron packaging completed successfully.
- Network and privacy boundary: Marketplace host smoke uses a local fixture;
  packaged UI uses the local Agent Host. No hosted inference or remote model
  download was performed by the acceptance run.
- Before screenshot: earlier installed-voice inspector showing Source,
  Requirements, and Next step only.
- After screenshot: shared installed-item inspector with provenance, size,
  compatibility, dependency, removal-impact, and workflow guidance fields.
- Comparison: the voice list/detail split and category controls remain in place;
  the inspector now carries the same operational context for every inventory
  category. The primary action row remains reachable while the inspector scrolls.
  List rows avoid repeating version and size already available in the inspector.
- Unverified platforms, integrations, or hardware: native Linux/macOS UI; live
  deletion/update against the user's installed runtimes; install/update/remove
  recovery for every Marketplace category; LoRA/package previews outside the
  model and pinned-MCP routes; third-party item dependency metadata not
  reported by its owning runtime.

Known gaps in this table are intentionally explicit release limitations. A
future slice may close them with bounded deterministic fixtures; do not simulate
an OS-level disk-full condition by filling a developer or CI volume.

### Slice 22 — agent harness adapter health

- Outcome: keep external harness discovery honest while making local health
  visible. The catalog remains contract v2; external adapters never become
  executable merely because a binary is on PATH.
- Success check: `npm run smoke:agent-host`; packaged Coding-route smoke with
  `UI_MATRIX_QUICK=1 UI_MATRIX_ROUTE=coding` verifies the catalog, `Check harness health`,
  native-vs-Skai capability labels, and the bounded `--version` disclosure.
- Safety boundary: the probe accepts only a catalog adapter ID, launches its
  discovered executable with `--version`, redirects output, caps captured text
  to 400 characters, and kills the process after four seconds. It never opens
  a project, imports a session, authenticates, or executes a task.
- Unverified: external login state, session import/resume, native terminal
  sessions, and compatibility execution fixtures remain intentionally open.

### Slice 23 — first-run onboarding and capability discovery

- Outcome: guide a new local profile to a useful first chat without making
  external setup or demo content look real.
- Success check: packaged route smoke with
  `UI_MATRIX_QUICK=1 UI_MATRIX_ROUTE=onboarding UI_MATRIX_EXERCISE_ONBOARDING=1`
  passed the isolated task/Git/Visuals previews, model readiness advisory,
  navigation-guide dismissal, checklist reset, optional skip, and re-entry.
- Safety boundary: the demo remains page-local state; it makes no provider,
  tool, project, file, or media-generation call. Checklist reset only clears
  device-local onboarding keys and preserves chats, projects, and models.
- Unverified: first-run acceptance on native Linux/macOS and manual
  assistive-technology review.

### Slice 24 — activity and search across the workspace

- Outcome: make prior work and current activity discoverable from one local
  surface. Search covers conversations, messages, projects, files, skills,
  documents, tasks, schedules, personas, memories, models, and saved media;
  Activity groups task state and records local project operation events.
- Success check: packaged UI matrix with chat search/activity exercises verifies
  type and project filters, saved-query restoration, opening a project file and
  returning to the result, task grouping/decision filters, and responsive
  layouts; `npm run smoke:agent-host` verifies task-linked commit and push
  journal events.
- Failure check: project files remain unopened until selected; unavailable
  usage values stay labeled “Not measured”; filters and query text survive a
  result round trip without leaking unrelated project or task records.
- Disposable profile / cleanup: the packaged matrix uses a throwaway Electron
  profile and bounded local fixtures; Agent Host uses its isolated loopback
  profile. No user history, project, or remote service is modified.
- Platform / OS: Windows x64 packaged Electron and local Agent Host; native
  Linux/macOS and authenticated provider event correlation remain unverified.
- Viewport / theme / sidebar: chat and Usage-focused 1440×900 dark expanded
  state plus the shared responsive matrix.
- Runtime / app revision: packaged Electron production build and local Agent
  Host for the Slice 24 commit.
- Network and privacy boundary: search, activity, and operation journals use
  local stores; remote PR/CI updates are not inferred without an explicit
  authenticated GitHub integration.
- Before screenshot: Usage/activity surface before query and decision filters.
- After screenshot: filtered activity with grouped tasks, restored query, and a
  selected project-file result; screenshots document layout only, not provider
  freshness.
- Comparison: closes the cross-workspace search and activity discoverability
  gap while keeping project files and remote status behind explicit selection
  and integration boundaries.
- Unverified platforms, integrations, or hardware: native Linux/macOS UI,
  provider-sourced live PR/CI events, and user-specific project volumes.

### Slice 25 — safety and permission policy

- Outcome: make local permissions, sandbox boundaries, and untrusted-content
  handling inspectable from one settings surface.
- Success check: packaged Settings-route matrix verifies the Permission Center
  renders selected project roots, revoke-all controls, exact grant scope and
  duration, platform sandbox disclosure, enforced task bounds, local audit
  history, and the “Prompts do not grant access” boundary.
- Safety boundary: the UI states that files, webpages, model output, MCP
  metadata, and imported transcripts cannot widen grants or disable sandboxing;
  project revocation remains the explicit cancellation/recovery action.
- Unverified: real OS prompt-injection fixtures, disk-growth enforcement, and
  a second-review gate for future unattended high-risk actions.

### Slice 26 — backup, migration, and data ownership

- Outcome: make selected workspace data portable without exporting credentials,
  machine paths, runtime caches, or project access grants. Backup previews now
  identify the source platform; restore previews identify source and target
  platforms and keep machine-specific settings local.
- Success check: `npm run desktop:typecheck`; `npm run desktop:build`;
  `npm run package:electron`; packaged Settings-route smoke with
  `UI_MATRIX_QUICK=1 UI_MATRIX_ROUTE=settings UI_MATRIX_EXERCISE_BACKUP=1`
  verifies the export preview, Windows/Linux portability disclosure, redaction
  disclosure, restore file affordance, storage ownership panel, and retention
  controls.
- Failure check: the host continues to verify archive digest and payload before
  restore; no backup preview or portability label grants access to project
  folders or credentials.
- Disposable profile / cleanup: the packaged matrix uses a throwaway Electron
  profile and only opens the local export preview; it does not write a backup,
  restore user data, or touch installed runtime caches.
- Platform / OS: Windows x64 packaged Electron; cross-OS restore remains
  unverified and is represented as a portability disclosure rather than a claim
  of native Linux/macOS acceptance.
- Network and privacy boundary: all backup operations use the local Agent Host;
  the data-flow panel names the integrations that can leave the device.
- Remaining: live Windows-to-Linux restore, disk quota enforcement, and runtime
  provider cache cleanup remain open follow-up work.

### Slice 27 — accessibility and cross-platform polish

- Outcome: make the existing accessibility affordances discoverable and
  regression-tested. The Appearance gallery exposes the built-in High Contrast
  theme, keyboard focus reaches its search and card controls, and preview state
  is announced through the existing `role="status"` region. Reduced-motion
  controls and screen-reader task summaries remain part of the shared shell.
- Success check: packaged Settings-route matrix with
  `UI_MATRIX_QUICK=1 UI_MATRIX_ROUTE=settings
  UI_MATRIX_EXERCISE_ACCESSIBILITY=1` verifies keyboard focus, High Contrast
  discovery/preview/cancel, and the status announcement at five window sizes.
- Failure check: the smoke fails if the accessible search/card is missing, the
  High Contrast preview cannot be reached by keyboard, or cancel leaves a
  preview active.
- Disposable profile / cleanup: the packaged matrix uses a throwaway Electron
  profile and cancels the preview; no theme files or user appearance settings
  are changed.
- Unverified: native Linux/macOS startup and input capture, manual screen-reader
  review, high-DPI/fractional scaling, and long-translation layout acceptance.

### Slice 28 — capacity-aware scheduling and performance

- Outcome: distinguish facts from estimates in the local capacity surface. Usage
  now labels OS measurements as measured locally, runtime/GPU details as
  provider-reported, and admission/slot/headroom values as estimated; the host
  continues to keep admission conservative when telemetry is unavailable.
- Success check: `npm run desktop:typecheck`; `npm run desktop:build`;
  `npm run package:electron`; packaged Usage-route smoke with
  `UI_MATRIX_QUICK=1 UI_MATRIX_ROUTE=usage UI_MATRIX_EXERCISE_CAPACITY=1`
  opens the capacity details and verifies measured/provider/estimated labels.
- Failure check: capacity labels cannot imply measured precision for estimates;
  the scheduler remains FIFO and does not unload models automatically.
- Disposable profile / cleanup: the packaged matrix uses a throwaway Electron
  profile and only reads local capacity; no model is unloaded or task started.
- Unverified: user-selected priority policies, runtime-observed parallelism,
  separate first-token/stream/completion timing samples, and hardware-class
  acceptance beyond the current host.

### Slice 29 — privacy-first collaboration

- Outcome: make optional shared work local and reviewable. Chat collaboration
  creates an offline, read-only HTML snapshot with an explicit included/excluded
  boundary; the snapshot can export a suggestion or private fork, while the
  owner imports suggestions into an unsent draft and can revoke future imports.
  The active chat header visibly reports owner, access level, participant count,
  and expiration.
- Success check: `npm run desktop:typecheck`; `npm run desktop:build`;
  `npm run package:electron`; packaged Chat-route smoke with
  `UI_MATRIX_QUICK=1 UI_MATRIX_ROUTE=chat UI_MATRIX_EXERCISE_CHAT_BASE=1
  UI_MATRIX_EXERCISE_CHAT_COLLABORATION=1` verifies the CSP-constrained
  snapshot, excluded context disclosure, private-fork archive, suggestion
  preview and draft-only acceptance, owner-side revocation, and the session
  header fields.
- Failure check: the smoke fails if sharing starts a network host, the snapshot
  omits its read-only boundary, suggestions bypass review or execute tools, a
  revoked share still previews imports, or the header hides ownership/access /
  participant/expiry state.
- Disposable profile / cleanup: the packaged matrix uses a throwaway Electron
  profile and intercepts snapshot downloads in memory; no network listener,
  companion device, project file, or tool execution is created.
- Network and privacy boundary: live LAN, QR pairing, encrypted relay sync, and
  remote tool actions remain disabled until a trusted host/device identity and
  separate tool opt-in protocol are implemented and threat-modeled. Downloaded
  snapshots cannot be remotely erased, which is disclosed to the owner.
- Unverified: native LAN transport, QR key rotation, relay encryption review,
  companion-device UX, and remote action approval are intentionally open.

### Slice 30 — notifications and mobile follow-up

- Outcome: keep local task notifications useful without implying a remote
  control plane. Existing delivery groups repeated transitions, defaults to
  private previews, supports quiet hours and project muting, deep-links back to
  the local task inbox, and retains bounded delivery history. Settings now shows
  the last local task observation, marks it stale after five minutes, and
  explicitly says the status is not a remote/mobile connection.
- Success check: `npm run desktop:typecheck`; `npm run desktop:build`;
  `npm run package:electron`; packaged Settings-route smoke with
  `UI_MATRIX_QUICK=1 UI_MATRIX_ROUTE=settings
  UI_MATRIX_EXERCISE_TASK_NOTIFICATION_SETTINGS=1` verifies privacy-safe
  defaults, quiet-hour persistence, and the local freshness disclosure. Native
  `npm test` also passes.
- Failure check: the settings panel must not present cached task state as live,
  notification titles must remain hidden by default, and the local history must
  continue recording delivery failures and quiet-hour decisions.
- Disposable profile / cleanup: the packaged matrix uses a throwaway Electron
  profile and restores notification preferences; no OS notification permission
  is requested and no remote host is started.
- Network and privacy boundary: desktop notifications are local browser/OS
  delivery only. Mobile approvals, lock-screen pause/cancel actions, and local
  network status links remain disabled until a trusted host and task-scoped
  approval protocol are implemented.
- Unverified: native OS notification action buttons, lock-screen privacy across
  platforms, companion-device transport, and offline mobile reconciliation.

### Slice 31 — shortcuts and command workflows

- Outcome: make frequent commands faster without hiding the workflow from new
  users. The command palette already supports search, contextual relevance,
  recent/pinned actions, and keyboard navigation; Settings owns conflict-aware
  shortcuts, saved slash aliases, toolbar density, and Enter/Shift+Enter
  behavior. Menus and palette actions now expose the same shortcuts through
  tooltips and `aria-keyshortcuts`.
- Success check: `npm run desktop:typecheck`; `npm run desktop:build`;
  `npm run package:electron`; packaged Settings-route smoke with
  `UI_MATRIX_QUICK=1 UI_MATRIX_ROUTE=settings UI_MATRIX_VIEWPORT=1440x900
  UI_MATRIX_EXERCISE_COMMAND_WORKFLOWS=1` verifies saved aliases, conflict
  rejection, custom shortcut capture, and toolbar/send persistence. The same
  matrix waits for the asynchronous Permission Center data before asserting
  its disclosures. The check observes the component's rendered response (it
  does not issue a second `security.overview` call) and allows the normal host
  request deadline when the preceding Advanced diagnostics checks are still
  draining. `npm run check:acceptance-evidence` passes.
- Failure check: shortcut conflicts must be rejected without overwriting the
  existing binding; imported aliases must not contain credentials; menu and
  palette actions must keep their visible shortcut, tooltip, and accessible
  shortcut name aligned.
- Disposable profile / cleanup: the packaged matrix uses a throwaway Electron
  profile and restores the command-workflow preference key after exercising
  the controls; no project files, credentials, or network services are used.
- Network and privacy boundary: aliases and shortcut preferences remain local;
  command discovery does not grant tool access or execute a tool during the
  settings workflow.
- Unverified: selection-aware command dispatch, native OS menu accelerators,
  and platform-specific keyboard layouts outside the Windows packaged run.

### Slice 32 — evidence-driven completion

- Outcome: link each capability status to an executable check and record
  acceptance context and release boundaries.
- Success check: `npm run check:acceptance-evidence`; `npm test`; focused
  packaged UI matrix with `UI_MATRIX_EXERCISE_SETTINGS_OVERLAY=1`.
- Failure check: missing image runtime smoke; delayed MCP response deadline;
  injected GitHub HTTP 401; injected ENOSPC temporary-file write.
- Disposable profile / cleanup: UI matrix and image workflow create temporary
  Electron user-data and Agent Host profiles. Fixtures are removed by smoke
  cleanup; the installed model cache is not modified.
- Platform / OS: current acceptance run is Windows 11 x64; release CI also
  executes the Linux packaged artifact gates listed in release readiness.
- Viewport / theme / sidebar: focused Settings-return test at 1440×900, dark,
  expanded sidebar; screenshot metadata sidecars capture actual test values.
- Runtime / app revision: packaged Electron artifact, with revision recorded
  in each newly captured screenshot sidecar.
- Network and privacy boundary: test uses local host fixtures. GitHub 401 is
  returned by an in-memory HTTP handler; no GitHub credential or network call is
  used. Existing local-only audit and marketplace smoke remain the network
  boundary gates.
- Before/after screenshots: no visual redesign in this slice; UI matrix
  captures are regression evidence, not a new design reference comparison.
- Unverified platforms, integrations, or hardware: native macOS; native Linux
  desktop; packaged MCP timeout display; full GitHub refresh failure UI; app UI
  response to actual disk exhaustion; user hardware/model/GPU combinations.

### Slice 34 — persona response resilience

- Outcome: Persona chat gives local models a stable evidence-backed identity
  opener, detects repeated-character/gibberish output, answers post-cutoff year
  questions with a deterministic knowledge boundary, and keeps profile drafting
  usable when a provider stream closes during a structured pass.
- Success check: `npm test`; Agent Host build; focused persona smokes; and
  `npm run smoke:personas -- --report .tmp/persona-smoke-final-2.json`. The
  full seven-subject Qwen3 14B run passed 7/7 on 2026-12-02, including the
  David Lynch cutoff response and nine-field fallback drafts. The packaged
  Persona UI matrix exercises stateful duplication/create/chat actions once per
  disposable profile, opens a seeded persona conversation with two rendered
  turns and its composer, and then captures the library and selected-thread
  states without repeated fixture rows.
- Failure check: a provider stream failure may be recorded in the draft's
  bounded failure list, but must not erase the evidence-labelled fallback
  fields; malformed persona output must not be persisted as the user-facing
  reply; post-cutoff years must not receive model-generated claims.
- Disposable profile / cleanup: persona smoke uses a temporary Agent Host
  settings/conversation profile, terminates the full Windows Agent Host process
  tree, and removes the profile after each run. No user persona or model
  inventory is modified.
- Network and privacy boundary: live persona smoke uses the configured local
  Ollama endpoint and public research sources; the deterministic fallback only
  reuses bounded saved persona fields and selected evidence excerpts.
- Unverified platforms, integrations, or hardware: non-Ollama providers,
  native Linux/macOS voice and UI, and subjective persona quality across model
  families remain open.

### Slice 35 — model cache identity cleanup

- Outcome: local Hugging Face snapshots discovered for the optional AirLLM
  route now retain their actual model identity in the picker and Models page,
  while explicit image/audio/diffusion snapshots stay out of the chat-model
  inventory. The cache location remains an implementation detail; it is no
  longer shown as the model name, which prevents a runtime cache or PyTorch
  sidecar from being mistaken for an opaque LLM entry.
- Success check: `npm test`; `npm run desktop:typecheck`;
  `npm run desktop:build`; `npm run package:electron`; and the packaged Models
  smoke with `UI_MATRIX_QUICK=1 UI_MATRIX_ROUTE=models
  UI_MATRIX_EXERCISE_MODEL_SELECTION=1 npm run smoke:electron:ui-matrix`.
  The native suite creates a disposable Hugging Face snapshot and verifies its
  display name is formatted from the repository ID (`Qwen3 32B`).
- Failure check: a cache-discovered model must not be displayed as
  “Hugging Face cache”; its provider and optional AirLLM route remain visible,
  explicit non-text snapshots must not appear as chat models, and unrelated
  runtime inventories continue to be discoverable.
- Disposable profile / cleanup: the native regression uses a unique temporary
  HF cache root and restores `HF_HOME`; the packaged matrix uses its existing
  throwaway Electron profile. No user model cache is modified.
- Network and privacy boundary: no new network access is introduced. Cache
  discovery remains local and bounded; model selection still requires an
  explicitly installed/ready AirLLM runtime.
- Unverified platforms, integrations, or hardware: non-Windows cache layout,
  model-family-specific AirLLM compatibility, and fit across user GPUs/RAM
  remain open.

### Slice 36 — live voice inventory status in the Extras rail

- Outcome: the Extras rail now subscribes to the existing installed-voice
  inventory event. Installing or removing a local voice updates the Voice
  Workbench “Set up” state immediately, without requiring route navigation or
  an app restart.
- Success check: `npm run desktop:typecheck`; `npm run desktop:build`;
  `npm run package:electron`; and the focused Marketplace matrix with
  `UI_MATRIX_QUICK=1 UI_MATRIX_ROUTE=marketplace
  UI_MATRIX_EXERCISE_MARKETPLACE=1 UI_MATRIX_EXERCISE_INSTALLED_VOICE=1
  npm run smoke:electron:ui-matrix`. The five-size packaged run passed after
  the inspector geometry fix; it verified the list/detail layout, enabled
  voice preview, reachable footer actions, and local availability rows.
- Failure check: the rail must not retain a stale “Set up” marker after the
  voice inventory changes; the installed-voice inspector must keep actions
  reachable inside the packaged viewport.
- Disposable profile / cleanup: the packaged matrix uses its throwaway
  Electron profile and does not alter the user's installed voices.
- Network and privacy boundary: no new network access; the event is renderer-
  local and the inventory remains Agent Host-backed.
- Unverified platforms, integrations, or hardware: native voice runtime
  availability and subjective playback quality remain environment-dependent.

### Slice 37 — real local Marketplace model lifecycle

- Outcome: the curated lightweight Ollama entry now has direct packaged-host
  evidence for install, local inference, removal, and post-removal inventory
  cleanup. The run uses `qwen2.5:0.5b` so the acceptance path stays bounded.
- Success check: `npm run smoke:marketplace-real-ollama` passed on 2026-12-02;
  the smoke started a temporary loopback Ollama server, installed the model
  through Marketplace, completed `chat.complete`, removed the model, and
  confirmed `/api/tags` no longer listed it.
- Failure check: a failed install or inference must cancel and clean up the
  temporary model; hosted removal remains rejected by the loopback boundary.
- Disposable profile / cleanup: the temporary Ollama model root and server
  were isolated under the smoke profile and removed after the run; the user's
  normal Ollama inventory was unchanged.
- Network and privacy boundary: the local model download is scoped to the
  disposable Ollama profile; no hosted inference or user model storage is used.
- Unverified platforms, integrations, or hardware: other Marketplace model
  families, remote-provider lifecycle behavior, and non-Windows runtimes remain
  open under the Marketplace release ledger.

### Slice 38 — REA MCP Marketplace lifecycle

- Outcome: the reviewed REA Marketplace entry installs into an isolated local
  npm cache, connects through Agent Host, exposes its discovered tool manifest,
  and revokes cleanly without leaving the connection usable.
- Success check: `npm run smoke:rea-mcp` passed on 2026-12-02; the smoke
  validated 207 tools, invoked one explicitly read-only tool, revoked the
  process, and confirmed the revoked connection could not be reused.
- Failure check: the smoke rejects missing package provenance, a non-read-only
  invocation, or a revoked connection that still responds.
- Disposable profile / cleanup: the npm cache, Agent Host build output, and
  connection data are isolated under the smoke profile and removed afterward.
- Network and privacy boundary: installation and invocation stay inside the
  local Agent Host/MCP boundary; no hosted Skai inference is used.
- Unverified platforms, integrations, or hardware: other Marketplace MCP
  packages, remote connection flows, and non-Windows runtimes remain open.

### Slice 39 — local voice adapter acceptance sweep

- Outcome: the remaining high-value Windows x64 voice adapters now have
  executable evidence at their real Agent Host boundary. Pocket TTS completed
  an isolated Marketplace install, exposed both ready models, stopped an
  in-flight generation, produced a valid local WAV, and cleaned up its
  disposable profile. Qwen3-TTS 0.6B completed an isolated Python 3.12/CPU
  install, rendered two preset speakers, recovered after cancellation, removed
  its runtime, and confirmed the model was no longer installed. Chatterbox
  Nano produced two non-silent 24 kHz WAV samples through the local worker,
  including an expressive cue path.
- Success check: `npm run smoke:voice:pocket-tts` passed on 2026-12-02;
  `npm run smoke:voice:qwen3-tts` passed on 2026-12-02 with WAV sizes
  284,204/76,844/130,604 bytes; and `npm run smoke:chatterbox-adapter`
  passed on 2026-12-02 with first/warm samples of 126,764/151,724 bytes and
  RMS 0.048/0.0423. The existing Kokoro/Piper signal acceptance remains a
  separate gate.
- Failure check: local output must be a RIFF/WAVE payload with the expected
  sample rate and non-silent signal; cancellation must stop the active worker
  without preventing the next request; isolated installs must not modify the
  normal model or voice inventory.
- Disposable profile / cleanup: Pocket TTS and Qwen3-TTS use disposable
  profiles and remove them after success. The Chatterbox speech smoke still
  uses the configured local voice root, so it is not a clean-install fixture;
  the separate removal contract is covered by Slice 40.
- Network and privacy boundary: the adapters run locally through Agent Host;
  model downloads are limited to the adapter's documented installer sources.
  No hosted inference or user credentials are used by these smokes.
- Unverified platforms, integrations, or hardware: native macOS/Linux voice
  runtime behavior, microphone/recognition UX, subjective speech quality,
  Chatterbox clean-install/reinstall performance, and other Marketplace
  adapters remain open before a public-readiness claim.

### Slice 40 — guarded Chatterbox removal

- Outcome: Chatterbox Nano can now be removed from Marketplace and the
  Installed inventory through the same explicit local-runtime lifecycle as
  Qwen3-TTS. The Agent Host advertises and dispatches
  `voice.chatterbox.remove`; the renderer records installed state, exposes a
  remove action, refreshes the live voice inventory, and keeps removal blocked
  when the voice is assigned in Settings.
- Success check: `npm run desktop:typecheck`; `npm run desktop:build`;
  `npm run agent-host:build`; `npm run package:electron`; focused packaged
  Marketplace matrix; and `npm run smoke:voice:chatterbox-remove` passed on
  2026-12-02. The disposable protocol smoke created marker-shaped fixture
  files, verified advertised capability and installed-state detection, removed
  only the isolated `ChatterboxNano` directory, and confirmed status reset.
- Failure check: removal must refuse an active install or speech worker, reject
  linked/out-of-root directories, preserve unrelated runtimes and settings,
  and report not-installed after successful deletion.
- Disposable profile / cleanup: the removal acceptance uses a temporary voice
  root and deletes only that bounded fixture. It does not touch the user's
  existing Chatterbox, Kokoro, Piper, Pocket TTS, or Whisper data.
- Network and privacy boundary: removal is local filesystem cleanup only; no
  hosted inference, credential, or network operation is involved.
- Unverified platforms, integrations, or hardware: full clean-install and
  reinstall timing for Chatterbox, native macOS/Linux behavior, and live
  microphone/recognition remain open.

### Slice 41 — packaged UI matrix process cleanup

- Outcome: the packaged UI matrix now captures any detached `dotnet run`
  Agent Host descendants before terminating Electron. Repeated route/viewport
  runs no longer leave a workspace-local host holding build outputs open.
- Success check: the Persona route matrix with stateful duplicate/create/chat
  exercise passed across five supported window sizes with no runtime errors,
  and a post-run process check found no workspace-local Agent Host process.
  The full packaged matrix was then rerun at 22 routes × five window sizes ×
  four theme/sidebar variants with no runtime or layout findings.
- Disposable profile / cleanup: the matrix continues to use throwaway
  Electron and Agent Host profiles; descendant cleanup is restricted to the
  exact process tree started by that matrix run.
- Unverified platforms, integrations, or hardware: this proves test-process
  cleanup on Windows only; it does not replace native Linux/macOS lifecycle or
  manual accessibility acceptance.

### Slice 42 — guarded GitHub clone cleanup

- Outcome: failed or cancelled GitHub clones now remove only the bounded,
  non-linked destination directory created beneath the selected parent. Existing
  files, non-empty destinations, and reparse/link roots are rejected before Git
  runs; cleanup errors never hide the original clone failure.
- Success check: the native Core suite passed on 2026-12-02, including the
  disposable partial-clone cleanup regression; desktop typecheck, Agent Host
  build, and the repository syntax/theme audits also passed.
- Failure check: cleanup is parent-bound, refuses reparse roots, and does not
  delete pre-existing non-empty folders. Live GitHub consent, refresh, conflict,
  cancellation, and retry acceptance remain separate gates.
- Disposable profile / cleanup: the regression creates a temporary partial
  destination and removes only that fixture; no GitHub account, repository, or
  user project is touched.
- Network and privacy boundary: no network or credential operation is used by
  this regression; production clone credentials remain host-side.
- Unverified platforms, integrations, or hardware: live-account GitHub flows,
  native macOS/Linux behavior, and manual accessibility acceptance remain open.

### Slice 43 — diagnostics setup guidance stability

- Outcome: the Advanced diagnostics panel now keeps its local health refresh
  single-flight even when React state changes during the request. A settled
  five-check snapshot continues to expose actionable route guidance for
  missing model, voice, or image runtimes instead of leaving the user with a
  dead-end status card.
- Success check: desktop typecheck, production build, Electron packaging, and
  the focused packaged Settings matrix passed on 2026-12-02 with
  `UI_MATRIX_EXERCISE_DIAGNOSTICS=1`. The smoke observed five diagnostic cards,
  `Refresh checks`, `Copy summary`, and setup/review actions for non-ready
  checks; no runtime errors were reported.
- Failure check: the assertion waits for a settled snapshot, requires the
  refresh and summary actions, and requires at least one setup/review/retry
  action whenever a check is not ready. This is intentionally additive and
  does not claim that an external runtime is installed.
- Disposable profile / cleanup: the packaged smoke uses its isolated Electron
  and Agent Host profiles and performs read-only diagnostics; no model, voice,
  image, credential, or project data is changed.
- Network and privacy boundary: the checks remain local bridge/runtime probes;
  the smoke does not upload the summary or contact a hosted inference service.
- Unverified platforms, integrations, or hardware: manual accessibility,
  native macOS/Linux behavior, and the user-facing setup experience for each
  optional runtime remain open.

### Slice 44 — Persona chat composer continuity

- Outcome: Persona Workshop chat now keeps its composer compact and stable at
  wide desktop sizes, leaving the transcript as the primary work surface while
  retaining a bounded, user-resizable input. The mobile override remains
  fluid, and Persona Workshop stays a distinct route from Pet Workshop.
- Success check: desktop typecheck, production build, Electron packaging, and
  the focused packaged Persona matrix passed on 2026-12-02 across five window
  sizes with the persona create/duplicate/start-thread workflow and no runtime
  errors. Captures at 1920×1080 and 1440×900 show the transcript and composer
  proportions matching the reference workflow.
- Failure check: the composer is bounded to its compact desktop range and the
  textarea remains keyboard-usable/resizable; no chat, persona, or persistence
  contracts were changed.
- Disposable profile / cleanup: the UI matrix uses isolated Electron and Agent
  Host profiles and only seeds disposable local persona/thread fixtures.
- Network and privacy boundary: this layout slice performs no hosted inference
  or account operation; persona data remains local to the smoke profile.
- Unverified platforms, integrations, or hardware: native macOS/Linux sizing,
  screen-reader review, and broader persona response-quality acceptance remain
  open.

### Slice 45 — Persona hydration race protection

- Outcome: Persona Workshop now treats persona-library and conversation-list
  refreshes as latest-request-wins. A slower response from an earlier refresh
  can no longer replace a newer library/thread result or clear the current
  loading state while the latest request is still pending.
- Success check: desktop typecheck, production build, Electron packaging, and
  the focused packaged Persona matrix passed on 2026-12-02. The stateful
  duplicate/create/start-thread flow still completes across all five supported
  window sizes with no runtime errors.
- Failure check: stale successes and failures are ignored independently for
  personas and conversations; current error/loading state is owned only by the
  newest request. The persisted persona and conversation contracts are
  unchanged.
- Disposable profile / cleanup: the packaged smoke uses isolated local
  persona/thread fixtures and leaves no user records or external accounts
  modified.
- Network and privacy boundary: this renderer guard performs no additional
  network or hosted inference work.
- Unverified platforms, integrations, or hardware: native platform behavior,
  manual accessibility, and broader persona response-quality review remain
  open.

### Slice 46 — Smart Prompt Rewrite shape guard

- Outcome: Smart Prompt Rewrite now asks the local model for a direct,
  actionable prompt and explicitly keeps cybersecurity drafts in an authorized
  defensive-analysis scope. Renderer-side validation rejects headings,
  analysis/recommendation essays, factual malware prose, Markdown wrappers, and
  oversized answer-shaped candidates; the original draft remains the safe
  fallback.
- Success check: `npm run test:prompt-rewrite`, desktop typecheck, production
  build, Electron packaging, and the focused packaged Chat matrix passed on
  2026-12-02. The contract test evaluates the same renderer guard and confirms
  that the reported encryption/antivirus answer-shaped sample is rejected while
  an actionable defensive prompt is accepted.
- Failure check: a rejected or failed rewrite never replaces or sends the
  original draft without the user's choice; intent-overlap checks and the
  existing editable review dialog remain unchanged.
- Disposable profile / cleanup: the contract test is source-local and the
  packaged Chat smoke uses its isolated Electron/Agent Host profile; no user
  prompts, model files, or network credentials are modified.
- Network and privacy boundary: rewriting remains local-endpoint only and does
  not upload drafts to a hosted service.
- Unverified platforms, integrations, or hardware: subjective rewrite quality
  across every local model, non-English prompts, and manual accessibility review
  remain open.

### Slice 47 — Composer context omission preview

- Outcome: The Chat composer context meter is now an opt-in preview. It estimates
  draft and attachment tokens, keeps the newest conversation turns first, and
  lists the oldest turns that are likely to be omitted when the estimate is
  over budget.
- Success check: desktop typecheck, production build, Electron packaging, and
  the focused packaged Chat matrix passed on 2026-12-02 with
  `UI_MATRIX_EXERCISE_CONTEXT_BUDGET=1`. The smoke populated an oversized local
  draft, opened the meter, verified the `older messages may be omitted` preview,
  and cleared the fixture before exit.
- Failure check: the UI labels the calculation as approximate and discloses
  that runtime instructions/tools may consume additional space; opening the
  preview does not send or mutate the conversation.
- Disposable profile / cleanup: the packaged smoke uses an isolated Electron
  and Agent Host profile, seeds a disposable garden conversation, and clears
  the oversized draft and open popover before completion.
- Network and privacy boundary: the estimate is renderer-local and performs no
  model call, upload, or hosted inference.
- Unverified platforms, integrations, or hardware: exact provider tokenization,
  runtime reserve sizes, non-English text, and manual screen-reader review remain
  open; this preview is guidance rather than a hard send-time guarantee.

### Slice 48 — Context meter accessibility semantics

- Outcome: The context-budget meter now exposes its visible label directly on
  the nested ARIA meter node, so assistive technology receives a named budget
  value instead of an unnamed progress surface.
- Success check: desktop typecheck, production build, Electron packaging, the
  packaged accessibility scan, and the focused context-budget Chat smoke passed
  on 2026-12-02. A fresh packaged run on 2026-12-03 again reported zero WCAG
  violations across all 16 inspected routes, with keyboard landmarks/focus,
  reduced-motion propagation, 200% text scaling, modal focus wrapping, and
  model-picker/overflow-menu semantics passing; the context preview still opens
  and cleans up.
- Failure check: the meter remains a button-controlled preview with the same
  approximate wording and no send or persistence side effects.
- Disposable profile / cleanup: packaged checks use isolated Electron and Agent
  Host profiles; the context smoke clears its oversized draft before exit.
- Network and privacy boundary: this semantic fix is renderer-local and makes
  no network, model, or account calls.
- Unverified platforms, integrations, or hardware: spoken screen-reader output,
  native platform accessibility, and manual assistive-technology review remain
  open.

### Slice 49 — Coding workspace and model-backed Side chat restoration

- Outcome: Coding now restores the persisted project selection when the app
  reopens on the Coding route. Workspace-session restoration also falls back to
  the existing Coding Agent conversation for that project when a stored tab has
  no conversation ID, keeping the main thread linked to its Side chat task.
  The packaged smoke harness now uses the actual Side chat composer semantics
  (`textarea` plus `Send side task`) and derives project identity from the
  thread-scoped workspace instead of a removed header selector.
- Success check: desktop typecheck, production build, Electron packaging, and
  the focused 1440×900 packaged Coding smoke passed on 2026-12-02 with
  `UI_MATRIX_EXERCISE_CODING=1 UI_MATRIX_EXERCISE_CODING_PANELS=1
  UI_MATRIX_EXERCISE_SIDE_CHAT=1`. The isolated Local API fixture completed
  the read-then-summary task in two model requests, exposed a polite completed
  status, preserved the main thread beside the Side chat, and kept Editor,
  Side chat, and Files & Changes in the secondary project-tools strip.
- Failure check: a reload with a saved project no longer silently creates an
  unlinked Side chat task; missing or deleted projects clear the stale selection
  and leave the normal Projects recovery route available.
- Disposable profile / cleanup: the packaged smoke uses a temporary Electron
  profile, temporary project, and loopback model fixture; no user project,
  model, credential, or conversation is modified.
- Network and privacy boundary: the fixture is local loopback only and does not
  contact a hosted model or account service.
- Unverified platforms, integrations, or hardware: live external model
  runtimes, native compositor behavior, and manual accessibility/visual review
  remain open.

### Slice 50 — AirLLM optional Marketplace boundary

- Outcome: AirLLM is exposed as an optional Marketplace runtime instead of a
  built-in provider. The embedded Marketplace Models → Tools surface keeps the
  AirLLM runtime row reachable beside other local tools, while Settings only
  adds AirLLM to the provider selector and runtime guidance when `airllm.status`
  reports installed dependencies. The staged worker is an installer seam; Python dependencies
  and model weights are not downloaded by packaging or smoke setup.
- Success check: `npm run smoke:airllm` passed with a structured CUDA/NVIDIA
  preflight error and no model-weight download. Desktop typecheck/build,
  Agent Host build and smoke, Electron packaging, the packaged artifact smoke,
  and the focused Marketplace UI matrix passed on 2026-12-02. The visual matrix command
  (`UI_MATRIX_QUICK=1 UI_MATRIX_ROUTE=marketplace
  UI_MATRIX_EXERCISE_AIRLLM=1 UI_MATRIX_CAPTURE=1
  npm run smoke:electron:ui-matrix`) opened Models → Tools, selected the
  AirLLM row, verified the stateful install control and optional-runtime
  disclosure, and captured
  `docs/design-review/workflow-collection/revision-4/evidence-marketplace-airllm-1440.png`.
  Syntax, hygiene, acceptance-evidence, and `git diff --check` also passed.
  Artifact output recorded both the provider boundary and the Marketplace
  row/install action. Native Core coverage also verifies that `IsInstalled`
  reflects dependency readiness rather than the staged worker file.
- Failure check: the artifact smoke fails if Settings provider visibility
  disagrees with the runtime dependency state, if the embedded Tools route
  unmounts before the AirLLM row is visible, or if its button does not match the
  state (`Installed` versus `Install optional runtime`) and optional-runtime
  disclosure is missing. Settings and Integrations omit AirLLM when the optional
  environment is absent, while Settings still falls back cleanly when an older profile
  still names AirLLM after its environment has been removed; the hidden option
  cannot remain as an invalid select value. The Agent Host rejects an explicit
  request before compaction or worker startup when the same environment is
  unavailable. It does not claim compatible model inference or hardware fit.
- Clean-install evidence: `SKAI_ARTIFACT_AIRLLM_UNAVAILABLE=1 npm run
  smoke:electron:artifact` forces the disposable profile's Python probe to
  fail. The 2026-12-02 run reported `dependenciesAvailable: false`, no
  provider option, no AirLLM text on the Model Library, Chat model picker, or
  capacity disclosure, and the Marketplace `Install optional runtime` action.
- Disposable profile / cleanup: packaged checks use a throwaway Electron and
  Agent Host profile; the AirLLM host smoke uses its bounded fixture and does
  not modify a user's model cache, Python environment, or credentials.
- Network and privacy boundary: no hosted inference is used. AirLLM setup is
  user-triggered from Marketplace and remains a local dependency/model-storage
  decision.

- Follow-up catalog boundary: Agent Host Marketplace search now checks the
  isolated dependency state before querying the AirLLM full-weight catalog.
  Clean installs therefore keep AirLLM out of `All providers`; after the
  Marketplace runtime install completes, the route is included and can be
  selected explicitly. This keeps the optional runtime discoverable without
  presenting it as a built-in model source.
- The replacement-shell smoke now proves the clean-install branch with a
  disposable settings profile: the worker file is present as an installer seam,
  the Python dependency probe is forced missing, and an AirLLM model search
  returns zero model entries.
- Unverified platforms, integrations, or hardware: model-family compatibility,
  hardware-aware scheduling, real dependency installation, model inference,
  native macOS/Linux behavior, and manual accessibility/visual review remain
  open before a public-readiness claim.

### Slice 51 — AirLLM automatic fallback opt-in

- Outcome: automatic capacity fallback is now an explicit preference rather
  than hidden default behavior. New profiles start disabled; Settings renders
  the toggle only when `airllm.status` reports installed dependencies, while
  direct AirLLM provider selection remains explicit and Marketplace remains the
  installation surface. Persisted `true` values are retained for existing users.
- Success check: `npm test`, desktop typecheck/build, Agent Host build,
  `npm run check:protocol-contract`, Electron packaging, and the packaged
  artifact smoke passed on 2026-12-02. Both normal and
  `SKAI_ARTIFACT_AIRLLM_UNAVAILABLE=1` runs passed; the clean run reported
  `dependenciesAvailable: false`, no AirLLM provider or capacity entries, and
  the Marketplace `Install optional runtime` action.
- Failure check: a new `AppSettings` instance must not enable fallback; the
  host must round-trip the preference through `settings.get`/`settings.save`;
  the Settings toggle must not appear when the optional runtime is absent; and
  the fallback predicate must continue to require a local endpoint, a
  Hugging Face model ID, a capacity/compatibility failure, and runtime readiness.
- Disposable profile / cleanup: packaged smokes use isolated throwaway
  profiles; no user settings, model cache, Python environment, or credentials
  are changed.
- Network and privacy boundary: no hosted inference or automatic installation
  is introduced. AirLLM remains a user-triggered local Marketplace option.
- Unverified platforms, integrations, or hardware: real AirLLM dependency
  installation, compatible model inference, hardware fit, native macOS/Linux
  behavior, and manual accessibility/visual review remain open.

### Slice 52 — AirLLM server model-inventory boundary

- Outcome: Agent Host `models.list` no longer treats every Hugging Face cache
  snapshot as an installed model. Ordinary provider requests omit the cache,
  and an explicit AirLLM request also omits it until the optional Python
  dependencies are ready. A ready, explicitly selected AirLLM route retains
  cache-backed model discovery for the intended workflow.
- Success check: `npm run agent-host:build`, `npm run smoke:agent-host`,
  `npm run check:protocol-contract`, and `git diff --check` passed on
  2026-12-02. The replacement-shell smoke seeded a disposable Qwen-shaped
  snapshot under `HF_HOME` and verified that both the default Ollama inventory
  and unavailable AirLLM inventory returned no AirLLM rows.
- Failure check: a clean/default inventory must not expose provider `AirLLM`,
  and an unavailable explicit AirLLM request must not expose cached rows. The
  native model-library tests continue to cover the positive, explicitly
  enabled cache-discovery path and non-chat asset filtering.
- Disposable profile / cleanup: the smoke uses throwaway settings and cache
  directories and does not modify a user's model cache or Python environment.
- Unverified platforms, integrations, or hardware: a live installed AirLLM
  runtime returning a ready cache-backed inventory, model-family compatibility,
  inference, and native macOS/Linux behavior remain open.

### Slice 53 — AirLLM stale-profile startup normalization

- Outcome: a saved AirLLM provider is treated as unavailable until the optional
  dependency probe succeeds. Workspace startup immediately uses an ordinary
  local provider, while the requested AirLLM choice is retained for the Settings
  recovery warning and Marketplace install path. A ready runtime can still
  restore the explicit AirLLM route after the readiness check.
- Success check: desktop typecheck, renderer build, Electron packaging, and
  `SKAI_ARTIFACT_AIRLLM_UNAVAILABLE=1 npm run smoke:electron:artifact` passed on
  2026-12-02. The forced-clean fixture persisted `provider: AirLLM`; the
  packaged chat probe reported `providerLabelBeforeOpen: "MODEL · OLLAMA"`, no
  AirLLM picker/capacity text, and retained the Marketplace install action.
- Failure check: a stale AirLLM profile must not render an AirLLM chat provider
  before readiness, and an installed/ready runtime must remain eligible for
  explicit selection. Settings must still disclose the unavailable saved choice
  and link to Marketplace → Tools.
- Disposable profile / cleanup: the artifact smoke writes a throwaway settings
  file and removes its temporary Electron profile after the run.
- Unverified platforms, integrations, or hardware: live optional-runtime
  installation, inference, and native macOS/Linux behavior remain open.

### Slice 54 — short WebM duration boundary

- Outcome: the packaged media smoke now exercises a second, disposable WebM
  whose recorded duration is below the normal frame-sampling interval. The
  probe validates the local bridge, metadata event, EBML signature, and
  non-negative bounded duration before the ordinary four-frame attachment path
  runs. This keeps near-zero duration clips from producing negative timestamp
  labels or silently bypassing the decoder boundary.
- Success check: normal and
  `SKAI_ARTIFACT_AIRLLM_UNAVAILABLE=1 npm run smoke:electron:artifact` passed on
  2026-12-02. Both runs reported `probeResult: "metadata"`, a valid EBML
  signature, and a 1 ms short-clip duration; the longer WebM and H.264 MP4
  extraction checks also passed.
- Failure check: malformed WebM bytes, metadata timeout, negative duration, or
  a short clip at or above the bounded 100 ms probe window fails the artifact
  smoke before release evidence is recorded.
- Disposable profile / cleanup: the short clip is created in memory, routed
  through the existing local media bridge, and revoked immediately after the
  metadata probe; no file is persisted.
- Unverified platforms, integrations, or hardware: codec behavior outside the
  current Electron/Chromium runtime and native Linux/macOS media acceptance
  remain open.

### Slice 55 — Monaco startup bundle boundary

- Outcome: The renderer build now has a deterministic guard for the Coding
  editor's first-load boundary. The startup index must not contain Monaco
  implementation imports, while a separate hashed `monacoEditors` chunk must
  exist. The check also keeps explicit budgets for the current startup and
  lazy-editor chunks so later import changes cannot silently make every route
  pay the editor cost.
- Success check: `npm run desktop:build` and
  `npm run check:renderer-bundle` passed on 2026-12-02. The measured output
  was a 573,756-byte startup JavaScript chunk and a 3,323,285-byte lazy Monaco
  chunk.
- Failure check: missing startup/editor chunks, Monaco implementation text in
  startup JavaScript, startup JavaScript above 750 KB, or lazy Monaco above
  4.5 MB fails the check.
- Disposable profile / cleanup: the check reads only the existing renderer
  build output; it creates no profile, cache, network request, or user data.
- Unverified platforms, integrations, or hardware: deeper first-use profiling,
  language-level Monaco splitting, native Linux/macOS behavior, and manual
  visual/accessibility review remain open.

### Slice 56 — remove unused Monaco diff surface

- Outcome: Removed the unused `DiffEditor` wrapper and Monaco diff-editor
  contribution from the Coding bundle. Coding's supported Review diff remains
  the existing local split-diff surface, so the user-facing workflow is
  unchanged while the lazy editor payload is smaller.
- Success check: desktop typecheck/build, `npm run check:renderer-bundle`, and
  `UI_MATRIX_QUICK=1 UI_MATRIX_ROUTE=coding UI_MATRIX_EXERCISE_CODING=1 npm run
  smoke:electron:ui-matrix` passed on 2026-12-02. The lazy chunk measured
  3,318,285 bytes and the startup chunk 573,756 bytes.
- Failure check: a missing editor chunk, a startup Monaco import, a size
  budget regression, or any Coding matrix runtime/layout failure fails the
  slice.
- Disposable profile / cleanup: the matrix uses its existing temporary
  Electron profile and removes it after the run; no user project is touched.
- Unverified platforms, integrations, or hardware: native Linux/macOS editor
  behavior, manual accessibility/visual review, and deeper language-level
  splitting remain open.

### Slice 57 — AirLLM Integrations visibility acceptance

- Outcome: The packaged artifact smoke now checks the Settings → Integrations
  surface against the optional-runtime readiness signal. AirLLM is absent from
  ordinary local-services copy when dependencies are unavailable, while an
  installed runtime may identify the local service. Marketplace remains the
  discovery/install surface in the clean state.
- Success check: normal and
  `SKAI_ARTIFACT_AIRLLM_UNAVAILABLE=1 npm run smoke:electron:artifact` passed
  on 2026-12-02. The clean branch reported
  `{ dependenciesAvailable: false, airLlmMentioned: false, boundaryValid: true }`;
  the installed branch reported
  `{ dependenciesAvailable: true, airLlmMentioned: true, boundaryValid: true }`.
- Failure check: missing Integrations tab, a clean-state AirLLM mention, or a
  readiness/copy mismatch fails the packaged artifact gate.
- Disposable profile / cleanup: both artifact runs use isolated temporary
  Electron profiles and remove them after completion; no user settings or
  runtime installation state is changed.
- Unverified platforms, integrations, or hardware: native Linux/macOS Settings
  behavior and live installation failure recovery remain open.

### Slice 58 — Monaco first-use profiling

- Outcome: The lazy Monaco editor import now marks its first-use load and
  records a browser performance measure. The packaged Coding acceptance path
  validates the measure after opening the seeded README, confirms the editor is
  visible, and prints the timing as evidence for future bundle/language-split
  work. The check intentionally records rather than thresholds the duration so
  acceptance remains stable across machines.
- Success check: desktop typecheck/build, `npm run check:renderer-bundle`,
  Electron packaging, and
  `UI_MATRIX_QUICK=1 UI_MATRIX_ROUTE=coding UI_MATRIX_EXERCISE_CODING=1
  UI_MATRIX_EXERCISE_CODING_PANELS=1 npm run smoke:electron:ui-matrix` passed
  on 2026-12-02. The 1440×900 packaged run reported
  `[monaco-first-use] {"durationMs":146,"measured":true,"editor":true}`.
- Failure check: missing performance entry, non-finite/negative duration, or
  an absent `.monaco-editor` fails the focused Coding smoke. Bundle separation
  and size budgets remain enforced by `npm run check:renderer-bundle`.
- Disposable profile / cleanup: the matrix uses its existing temporary
  Electron profile and removes it after the run; timing is read from the
  renderer performance buffer and no user project is modified.
- Unverified platforms, integrations, or hardware: first-use timing on native
  Linux/macOS, cold-start storage variance, and deeper language-level Monaco
  splitting remain open.

### Slice 59 — Monaco language-load splitting

- Outcome: Monaco's supported Monarch registries are now loaded per selected
  language after the editor shell mounts. The renderer bundle guard requires a
  follow-on language chunk, and the Coding smoke waits for the seeded README's
  markdown registry to finish before continuing through edit/review/save/undo.
- Success check: desktop typecheck/build, `npm run check:renderer-bundle`,
  Electron packaging, and
  `UI_MATRIX_QUICK=1 UI_MATRIX_ROUTE=coding UI_MATRIX_EXERCISE_CODING=1
  UI_MATRIX_EXERCISE_CODING_PANELS=1 npm run smoke:electron:ui-matrix` passed
  on 2026-12-02. The packaged run reported
  `[monaco-language-load] {"durationMs":78.9,"measured":true,"language":"markdown"}`.
- Failure check: missing dynamic language chunk, missing markdown timing,
  non-finite/negative duration, or any downstream Coding workflow/layout error
  fails the slice.
- Disposable profile / cleanup: the packaged matrix uses its existing
  temporary Electron profile and removes it after the run; no project files or
  user language caches are modified.
- Unverified platforms, integrations, or hardware: language-load timing and
  tokenizer behavior on native Linux/macOS, plus full IntelliSense services,
  remain open.

### Slice 60 — AirLLM installed-inventory parity

- Outcome: The optional AirLLM runtime now appears in Marketplace → Installed
  & updates only after `airllm.status` reports installed dependencies. The
  record is categorized as a Tool, exposes a truthful health check, and does
  not pretend that Skai can remove the isolated Python environment.
- Success check: normal and
  `SKAI_ARTIFACT_AIRLLM_UNAVAILABLE=1 npm run smoke:electron:artifact` assert
  that the inventory record matches the dependency probe: visible in the
  installed branch and absent in the clean branch.
- Failure check: AirLLM appearing in the clean inventory, missing from an
  installed inventory, or a fake removal action fails the packaged gate.
- Unverified platforms, integrations, or hardware: runtime removal UX remains
  intentionally out of scope until the Agent Host exposes a safe uninstall
  contract.

### Slice 61 — Composer media capability preflight

- Outcome: The Chat composer now explains the selected local vision route before
  a user attaches media. The Add → Files and folders entry reports whether
  image input is confirmed and names the model that will receive images when
  one is available; attached images also receive a non-blocking ready/warning
  status. Documents and local audio remain available without a vision model.
- Success check: desktop typecheck/build, Electron packaging, and the focused
  Chat UI matrix assert that the Add menu includes the Vision capability hint.
- Failure check: a missing capability hint, an image-ready status that names no
  model, or a hard block for an unconfirmed model fails the slice review.
- Unverified platforms, integrations, or hardware: provider-specific media
  acceptance still needs live checks against each supported runtime and native
  speech/vision service.

### Slice 62 — Provider failure recovery context

- Outcome: Chat send, retry, and edit failures now share a redacted formatter
  that preserves actionable connection, image-capability, and context-window
  guidance while naming the provider/model involved. Edit requests also restore
  the original transcript and clear the busy state when the bridge rejects or
  throws.
- Success check: desktop typecheck/build, Electron packaging, and the Chat UI
  matrix pass with no runtime errors; `git diff --check` and repository hygiene
  remain green.
- Failure check: a raw credential-bearing endpoint, an unbounded provider error,
  or an edit failure that leaves the composer busy fails the slice review.
- Unverified platforms, integrations, or hardware: live provider-specific
  failure wording still needs acceptance against each supported local runtime.

### Slice 63 — Redacted diagnostics export

- Outcome: Settings → Advanced → Local health snapshot now offers a local-only
  Download report action. The `skai-diagnostics.v1` JSON contains a local
  report ID, check ids, states, timestamps, and redacted detail text only;
  prompts, conversation content, attachments, and credentials are excluded.
- Success check: the packaged Settings UI matrix settles all five checks and
  requires Refresh checks, Copy summary, Download report, and setup/retry
  guidance where a check is not ready.
- Failure check: a missing download action, absent report schema or report ID,
  or a credential-shaped value surviving redaction fails the slice review.
- Unverified platforms, integrations, or hardware: native file-save UX and
  external bug-report attachment workflows remain manual acceptance items.

### Slice 64 — Voice Marketplace availability and setup messaging

- Outcome: Marketplace → Voices now lists supported voice engines whether or
  not they are installed. Each entry reports installed, ready-to-install,
  supported-but-unavailable, or unavailable state; installable entries expose
  the verified local installer, while voice controls stay hidden until a local
  runtime is actually available.
- Success check: desktop typecheck/build, renderer bundle check, Electron
  packaging, and the focused packaged matrix passed with
  `UI_MATRIX_QUICK=1 UI_MATRIX_ROUTE=marketplace UI_MATRIX_VIEWPORT=1440x900
  UI_MATRIX_EXERCISE_VOICE_MARKETPLACE=1 npm run smoke:electron:ui-matrix`.
  The run reported 16 voice rows and a visible `LOCAL VOICE SETUP` readiness
  panel on 2026-12-02.
- Failure check: an empty Voices catalog, a selected voice without a clear
  readiness state, or voice selectors rendered before any runtime is installed
  fails the slice review.
- Unverified platforms, integrations, or hardware: actual download quality,
  native speech-service differences, and live install cancellation remain
  environment-dependent acceptance items.

### Slice 65 — AirLLM Marketplace readiness propagation

- Outcome: Completing the optional AirLLM Marketplace install now broadcasts
  the same `airllm.status` readiness contract to already-open Settings, Model
  Library, and Marketplace model-search surfaces. The optional provider/model
  route becomes available without a route reload, while a failed or unavailable
  probe keeps those surfaces hidden.
- Success check: desktop typecheck/build, renderer bundle check, Electron
  packaging, the focused Marketplace UI matrix, and both normal/forced-clean
  AirLLM artifact branches pass. The Marketplace install path dispatches
  `skai:airllm-status-updated` only after a successful readiness refresh;
  listeners remove themselves when their surface unmounts.
- Failure check: a stale AirLLM provider list after install, an optional model
  filter that remains visible after a failed probe, or a listener that survives
  unmount fails the slice review.
- Unverified platforms, integrations, or hardware: a real dependency download
  and GPU-backed AirLLM inference remain explicit environment-dependent tests.

### Slice 66 — Optional-runtime probe and packaged viewport stability

- Outcome: repeated Marketplace/Model Library mounts now share identical
  in-flight read requests, while the native AirLLM readiness probe caches its
  bounded result and invalidates after installation. Pet wander coordinates
  normalize negative zero before crossing Electron's native window boundary.
  This keeps optional-runtime discovery responsive during route/viewport
  transitions and prevents a monitor edge from poisoning later Coding checks.
- Success check: native core tests, desktop typecheck/build, Electron
  packaging, and the full quick packaged UI matrix passed on 2026-12-02:
  `UI_MATRIX_QUICK=1 npm run smoke:electron:ui-matrix` reported 22 routes ×
  5 window sizes × 1 theme/sidebar variant with no runtime errors. The matrix
  also records the Permission Center readiness contract and Coding harness
  refresh after repeated Marketplace/Models visits.
- Failure check: a stuck harness refresh after a preceding Marketplace or
  Models route, duplicate in-flight bootstrap reads, a negative-zero native
  coordinate, or a stale AirLLM status after installation fails the slice.
- Unverified platforms, integrations, or hardware: Linux/macOS native window
  coordinate coercion and an actually installed AirLLM environment still need
  platform-specific acceptance.

### Slice 67 — Clean Chat capability preflight with optional-runtime boundary

- Outcome: the clean-profile Chat composer keeps its normal local media actions
  (`Files and folders`, `Audio file`, `Documents only`, `Voice input`, and
  `Voice Mode`) and renders the provider capability hint before media is
  attached. The same surface keeps AirLLM out of the model picker and device
  capacity disclosure while the optional runtime is unavailable.
- Success check: the packaged focused run
  `UI_MATRIX_QUICK=1 UI_MATRIX_ROUTE=chat UI_MATRIX_VIEWPORT=1440x900
  UI_MATRIX_EXERCISE_OMNIMODAL=1 UI_MATRIX_CAPTURE=1 npm run
  smoke:electron:ui-matrix` passed on 2026-12-02 with
  `capabilityHint: true` and the five expected menu actions; the capture is
  `.tmp/ui-matrix-review/chat.png`.
- Failure check: missing vision guidance, a missing standard media action, or
  AirLLM text in the clean Chat picker/capacity panel fails the slice.
- Unverified platforms, integrations, or hardware: live screen-reader review,
  native Linux compositor behavior, and a real installed AirLLM dependency
  remain outside this rendered clean-profile check.

### Slice 68 — Exact-artifact release UI gates

- Outcome: the Windows release workflow now exercises the packaged artifact
  through the quick UI matrix, responsive overflow gate, and theme gate after
  the existing packaged accessibility audit. The checks run against the staged
  release tree rather than a development server, closing the workflow gap
  where release CI previously stopped after startup/accessibility coverage.
- Success check: `npm run check:syntax` and
  `npm run audit:release-workflow` pass, and the same packaged commands pass
  locally on the exact Windows artifact: `UI_MATRIX_QUICK=1 npm run
  smoke:electron:ui-matrix`, `npm run smoke:electron:overflow`, and `npm run
  smoke:electron:themes`.
- Failure check: a missing release-workflow invocation, a development-server
  URL, or any failing exact-artifact UI/overflow/theme gate fails the slice.
- Unverified platforms, integrations, or hardware: the release workflow still
  needs a completed signed Windows run and native Linux compositor review;
  adding the CI gates does not substitute for those external acceptance steps.

### Slice 69 — Marketplace Discoverability boundary for AirLLM

- Outcome: the packaged artifact smoke now explicitly selects the Marketplace
  Discover surface and asserts that it contains no AirLLM text, while the explicit Marketplace →
  Tools view still exposes the optional runtime row and its install action.
  This prevents the optional capability from reading like a built-in catalog
  product while preserving a discoverable setup path.
- Success check: `node --check scripts/smoke-electron-artifact.cjs`,
  `SKAI_ARTIFACT_AIRLLM_UNAVAILABLE=1 npm run smoke:electron:artifact`, and
  `npm run smoke:airllm` passed on 2026-12-02. The clean run reported `AirLLM Discover boundary:
  {"route":"#/marketplace","discoverActive":true,"airLlmVisible":false}` and retained the
  `Install optional runtime` Marketplace action; the installed-worker smoke
  returned a structured CUDA/NVIDIA preflight error without downloading model
  weights.
- Failure check: any AirLLM text on Marketplace Discover, a missing Tools row,
  or a missing state-matched install action fails the artifact gate.
- Unverified platforms, integrations, or hardware: the installed dependency
  branch and native Linux/macOS Marketplace rendering remain platform-specific
  acceptance work.

### Slice 70 — Case-insensitive AirLLM visibility boundary

- Outcome: the Chat model picker, renderer model lists, Coding Activity's
  specialist-model picker, workspace model selection, and the Agent Host model
  inventory now normalize provider identifiers before applying the optional
  AirLLM boundary. A cached or returned `airllm` label cannot bypass the
  clean-install suppression simply because its casing differs from the
  canonical provider token.
- Success check: `npm run desktop:typecheck`, `npm test`,
  `npm run desktop:build`, `npm run check:renderer-bundle`,
  `npm run package:electron`, `npm run check:acceptance-evidence`,
  `npm run check:hygiene`, `UI_MATRIX_QUICK=1 npm run
  smoke:electron:ui-matrix`, and the forced-clean
  `SKAI_ARTIFACT_AIRLLM_UNAVAILABLE=1 npm run smoke:electron:artifact` all
  passed on 2026-12-02. The packaged matrix covered 22 routes × 5 window
  sizes with no runtime errors. Native coverage also asserts both canonical
  and lowercase provider labels are recognized as AirLLM.
- Failure check: any lower-/mixed-case AirLLM model visible in a clean Models,
  Coding, Chat, or host inventory surface, or routed as a non-AirLLM provider
  after selection, fails the slice review.
- Unverified platforms, integrations, or hardware: a live installed AirLLM
  runtime still needs GPU-backed inference acceptance; this slice covers the
  provider-identity boundary only.

### Slice 71 — Stale AirLLM profile recovery

- Outcome: persisted provider selections are now canonicalized before they
  enter the local-provider boundary. A stale lowercase `airllm` profile is
  restored as the canonical optional provider token, so Settings can present
  the normal optional-runtime recovery path instead of silently falling back
  to Ollama or another local provider.
- Success check: `npm run desktop:typecheck`, `node --check
  scripts/smoke-electron-artifact.cjs`, `npm run desktop:build`,
  `npm run check:renderer-bundle`, `npm run package:electron`, and the
  forced-clean `SKAI_ARTIFACT_AIRLLM_UNAVAILABLE=1 npm run
  smoke:electron:artifact` passed on 2026-12-02. The artifact fixture stores
  `provider: "airllm"` and still proves the clean Chat/Discover suppression
  plus the Marketplace Tools install action.
- Failure check: a lowercase or whitespace-padded persisted provider that is
  discarded before Settings can explain the missing optional runtime, or a
  clean artifact that leaks AirLLM into Chat/Discover, fails this slice.
- Unverified platforms, integrations, or hardware: live installed AirLLM
  inference and platform-specific profile migration remain open acceptance
  work.

### Slice 72 — Hide the unavailable AirLLM install-path filter

- Outcome: Marketplace → Models no longer advertises `AirLLM` in its
  Install path filter while the optional runtime is unavailable. The option is
  derived from the readiness signal and a persisted AirLLM filter selection is
  reset to the neutral filter when the runtime becomes unavailable.
- Success check: `npm run desktop:typecheck`, `node --check
  scripts/smoke-electron-ui-matrix.cjs`, `npm run desktop:build`,
  `npm run package:electron`, and the forced-clean focused matrix
  `UI_MATRIX_QUICK=1 UI_MATRIX_ROUTE=marketplace
  UI_MATRIX_EXERCISE_AIRLLM=1 SKAI_ARTIFACT_AIRLLM_UNAVAILABLE=1 npm run
  smoke:electron:ui-matrix` passed on 2026-12-02. The matrix reported
  `label: "Install optional runtime"` for Tools and no install-path leak in
  the clean Models state before opening the setup row.
- Failure check: a clean Models filter containing `AirLLM`, or a stale
  persisted AirLLM filter that remains selected after readiness reports false,
  fails this slice.
- Unverified platforms, integrations, or hardware: installed-runtime model
  catalog quality and live GPU inference remain separate acceptance work.

### Slice 73 — Separate built-in and optional local-provider contracts

- Outcome: the renderer's local-provider contract now keeps ordinary clean-
  install routes (`Ollama`, `LM Studio`, and `Local API`) in `LOCAL_PROVIDERS`
  while declaring `AirLLM` in a separate `OPTIONAL_LOCAL_PROVIDERS` list.
  Existing normalization and validation still accept a persisted or explicitly
  selected AirLLM provider, but future UI code cannot accidentally treat it as
  part of the default provider collection.
- Success check: `npm run desktop:typecheck`, `npm run desktop:build`,
  `npm run check:renderer-bundle`, `npm run package:electron`, and the focused
  clean Marketplace matrix from Slice 72 passed on 2026-12-02.
- Failure check: a clean-install provider collection containing AirLLM, a
  rejected canonical/legacy AirLLM provider token, or a changed Marketplace
  install action fails this slice.
- Unverified platforms, integrations, or hardware: this is a renderer
  contract hardening slice; installed AirLLM inference and platform-specific
  runtime behavior remain open.

### Slice 74 — Stale AirLLM startup-frame suppression

- Outcome: the initial renderer provider is normalized to an ordinary local
  route when a saved AirLLM preference is present. Agent Host settings hydration
  still retains the requested optional provider for the Settings recovery
  warning and restores it only after a ready status response, so a stale
  profile cannot briefly advertise an unavailable AirLLM route on first paint.
- Success check: `npm run desktop:typecheck`, `npm run desktop:build`,
  `npm run check:renderer-bundle`, `npm run package:electron`, and the forced-
  clean `SKAI_ARTIFACT_AIRLLM_UNAVAILABLE=1 npm run smoke:electron:artifact`
  passed on 2026-12-02. The artifact reported `providerLabelBeforeOpen:
  "MODEL · OLLAMA"`, no AirLLM Chat/Discover/Integrations leakage, and the
  Marketplace `Install optional runtime` action.
- Failure check: a stale optional-provider profile producing an AirLLM label
  before readiness hydration, or losing the Settings recovery path, fails this
  slice.
- Unverified platforms, integrations, or hardware: installed AirLLM inference
  and platform-specific runtime behavior remain open.

### Slice 75 — Case-insensitive optional AirLLM Marketplace boundary

- Outcome: the Agent Host canonicalizes Marketplace model-source filters before
  routing them. Persisted or external values such as `airllm` now follow the
  same optional-runtime gate as the canonical `AirLLM` label, rather than being
  rejected or accidentally treated as a different source.
- Success check: `npm run smoke:agent-host` passed on 2026-12-02 with lowercase
  `airllm` requests for both Marketplace model search and local model inventory;
  the unavailable catalog remained empty and no cached AirLLM snapshot was
  exposed before installation.
- Failure check: a lower-/mixed-case provider filter being rejected, routed to
  the default catalog, or exposing AirLLM before dependencies are ready fails
  this slice.
- Unverified platforms, integrations, or hardware: installed AirLLM catalog
  quality and GPU-backed inference remain separate acceptance work.

### Slice 76 — Renderer Marketplace provider-filter recovery

- Outcome: Marketplace Models canonicalizes persisted provider filters before
  local filtering and active-filter counting. A stale lower-/mixed-case
  `airllm` value therefore matches the same optional route as `AirLLM` while
  readiness is being refreshed, instead of briefly showing an empty or
  misleading result set.
- Success check: `npm run desktop:typecheck`, `npm run desktop:build`,
  `npm run check:renderer-bundle`, and the focused clean Marketplace matrix
  passed on 2026-12-02; the matrix continued to hide the AirLLM install-path
  filter before readiness and expose the Marketplace Tools install action.
- Failure check: a persisted lower-/mixed-case provider causing a client-side
  mismatch, a noncanonical active-filter count, or an AirLLM filter visible
  before readiness fails this slice.
- Unverified platforms, integrations, or hardware: installed-runtime catalog
  quality and GPU-backed AirLLM inference remain separate acceptance work.

### Slice 77 — Marketplace model license decision signal

- Outcome: each Marketplace model card now surfaces its published license (or a
  compact `License review` warning when the catalog has no license metadata)
  before the details disclosure. The details and install-review dialog retain
  the full source-review guidance, so unknown terms cannot look equivalent to a
  verified permissive license.
- Success check: `npm run desktop:typecheck`, `npm run desktop:build`,
  `npm run check:renderer-bundle`, and the focused Marketplace discovery matrix
  passed on 2026-12-02; the matrix asserts the card-level license signal before
  opening details, and selected model details continued to expose availability
  and license metadata.
- Failure check: a model with no published license appearing with the same
  neutral treatment as a known license, or a known license disappearing from
  card/details review, fails this slice.
- Unverified platforms, integrations, or hardware: upstream license accuracy
  remains dependent on publisher metadata and still requires human review.

### Slice 78 — AirLLM stays out of the built-in host catalog

- Outcome: the Agent Host smoke now checks the Marketplace catalog contract and
  rejects any AirLLM tool entry, especially one marked built in. The optional
  runtime remains discoverable only through the explicit renderer Marketplace →
  Tools install row, and installed inventory still depends on runtime readiness.
- Success check: `npm run smoke:agent-host` passed on 2026-12-02, including the
  new host-catalog assertion plus the existing unavailable AirLLM model-search
  and model-inventory gates.
- Failure check: an AirLLM tool entry appearing in the host catalog, or any
  built-in AirLLM flag, fails this slice.
- Unverified platforms, integrations, or hardware: installed AirLLM inference,
  GPU scheduling, and platform-specific runtime behavior remain separate
  acceptance work.

### Slice 79 — Marketplace-only AirLLM model setup handoff

- Outcome: unavailable AirLLM model cards and the model-review dialog now send
  users to the explicit Marketplace → Tools setup row instead of Settings.
  The review copy also names the Marketplace install path, keeping the optional
  runtime boundary consistent from discovery through model selection.
- Success check: renderer typecheck/build, Electron packaging, the focused
  clean Marketplace matrix, and the full forced-clean packaged artifact smoke
  passed on 2026-12-02. The artifact verified Settings, Chat, Integrations,
  Discover, Models, and Marketplace → Tools together; the unavailable runtime
  hides the AirLLM install-path filter while the Tools row remains reachable
  with its install action.
- Failure check: any unavailable AirLLM model route that links to Settings or
  says to install from Settings fails this slice.
- Unverified platforms, integrations, or hardware: installed AirLLM model
  cards still require a ready runtime and real model/hardware acceptance.

### Slice 80 — AirLLM default-artifact payload guard

- Outcome: packaged artifact smoke checks the staged AirLLM directory against a
  two-file allowlist (`requirements.txt` and `skai_airllm.py`) and rejects
  developer README/install scripts, virtual environments, Python package trees,
  and common model-weight extensions. The shipped default payload therefore
  remains a minimal Marketplace worker seam rather than a bundled AirLLM
  runtime or model cache.
- Success check: `node --check scripts/smoke-electron-artifact.cjs`, renderer
  typecheck/build, Electron packaging, and the forced-clean
  `SKAI_ARTIFACT_AIRLLM_UNAVAILABLE=1 npm run smoke:electron:artifact` passed on
  2026-12-03; the artifact still exposed the Marketplace install action while
  reporting no installed AirLLM runtime.
- Failure check: any dependency tree or model-weight file under the packaged
  AirLLM directory fails this slice.
- Unverified platforms, integrations, or hardware: the guard does not establish
  installed AirLLM inference, GPU scheduling, or runtime performance.

### Slice 81 — AirLLM model runtime identity cleanup

- Outcome: installed AirLLM model rows now present `AirLLM runtime` as their
  user-facing runtime label. Generic PyTorch artifacts retain `PyTorch
  sidecar`, so the implementation detail no longer makes an optional AirLLM
  model look like an unrelated cache entry or a second built-in provider.
- Success check: `npm test` passed on 2026-12-02, including explicit native
  routing assertions for AirLLM and generic PyTorch artifacts. The existing
  packaged Models/Marketplace boundary remains the acceptance surface for
  verifying that the optional row is hidden until the runtime is ready.
- Failure check: an AirLLM model rendered with `PyTorch sidecar`, a generic
  PyTorch artifact losing its implementation route, or a clean profile
  exposing the optional model before readiness fails this slice.
- Unverified platforms, integrations, or hardware: installed AirLLM inference,
  model-family compatibility, and GPU-backed performance remain open.

### Slice 82 — Marketplace-only AirLLM setup surface

- Outcome: the optional AirLLM detail page keeps installation and readiness in
  Marketplace → Tools and no longer offers a redundant `Open runtime settings`
  shortcut. Settings remains a post-install configuration surface, while the
  clean profile continues to hide the provider and model route.
- Success check: the rebuilt packaged artifact passed the forced-clean
  `SKAI_ARTIFACT_AIRLLM_UNAVAILABLE=1 npm run smoke:electron:artifact` run on
  2026-12-02. The smoke asserted the Tools row, state-matched install action,
  optional-runtime disclosure, and absence of the Settings handoff.
- Failure check: a clean Marketplace Tools detail that routes installation to
  Settings, or a missing stateful install action, fails this slice.
- Unverified platforms, integrations, or hardware: installed-runtime removal,
  GPU-backed inference, and model compatibility remain separate acceptance
  work.

### Slice 83 — guarded optional AirLLM runtime removal

- Outcome: Installed & updates exposes removal for the optional AirLLM runtime.
  Agent Host blocks removal while setup is active, while any chat/coding/
  subagent provider selects AirLLM, or while automatic fallback is enabled.
  A successful removal deletes only Skai's managed Python environment; model
  weights, cache files, and settings are retained.
- Success check: native tests assert the managed `Skai/AirLLM` scope;
  `npm run check:protocol-contract`, `npm run agent-host:build`, renderer
  typecheck/build, Electron packaging, and the clean artifact smoke passed on
  2026-12-02. The removal endpoint was not invoked against the user's profile.
- Failure check: an active AirLLM selection, active setup operation, reparse
  point, or path outside the managed optional-runtime folder is denied without
  deleting files.
- Unverified platforms, integrations, or hardware: real installed-runtime
  removal on Windows/macOS/Linux and full AirLLM model inference remain open;
  acceptance must use a disposable profile and runtime fixture.

### Slice 84 — host-backed Monaco edit persistence

- Outcome: the packaged Coding/Monaco smoke now establishes the seeded
  README's Agent Host content before editing, verifies the expected working
  copy is rendered in Monaco, reads the file back after Save edit, and reads it
  again after Undo. A repaint-only editor change, stale React draft, or UI-only
  undo state can no longer satisfy the acceptance path.
- Success check: `node --check scripts/smoke-electron-ui-matrix.cjs` and
  `SKAI_ARTIFACT_AIRLLM_UNAVAILABLE=1 UI_MATRIX_QUICK=1
  UI_MATRIX_EXERCISE_CODING_PANELS=1 npm run smoke:electron:ui-matrix` passed on
  2026-12-02. The run covered 22 routes across five window sizes and emitted
  host-backed `[monaco-edit-persistence]` evidence for every exercised
  viewport.
- Failure check: a missing baseline, missing working-copy marker, Save result
  that is not visible through `project.file.read`, or Undo result that differs
  from the baseline fails this slice.
- Unverified platforms, integrations, or hardware: real user projects,
  native Linux/macOS compositor behavior, and manual accessibility remain
  separate acceptance work.

### Slice 85 — disposable AirLLM removal exercise

- Outcome: the native AirLLM removal guard now has a disposable fixture path in
  Core tests. The test creates a `Skai/AirLLM`-shaped runtime tree, invokes the
  same managed-root deletion logic used by the production endpoint, and
  asserts the fixture is removed without touching the user's LocalAppData
  profile.
- Success check: `npm test` passed on 2026-12-02, including both the production
  managed-root scope assertion and the disposable removal assertion.
- Failure check: a removal result that is not `removed`, or a fixture directory
  left behind after the operation, fails the native test suite.
- Unverified platforms, integrations, or hardware: a real installed runtime,
  locked files, reparse points, and cross-platform installer behavior still
  need manual/disposable acceptance on each target OS.

### Slice 86 — Coding project model optional-runtime boundary

- Outcome: the Coding workspace's Project default model picker now uses the
  same readiness boundary as Chat and Coding task delegation. Stale AirLLM
  catalog entries remain hidden until the managed optional runtime reports
  ready; stored AirLLM project profiles are ignored while it is unavailable.
- Success check: `npm run desktop:typecheck` passed on 2026-12-02. The
  implementation filters the project picker and its profile restore/update
  path with `airLlmReady === true`, matching the existing Coding task and Chat
  picker contract.
- Failure check: an unavailable AirLLM model appearing in the
  `select[aria-label="Project default model"]`, or a stored unavailable
  AirLLM profile being reapplied, is a regression. The existing packaged
  optional-runtime boundary smokes remain the failure-path evidence for the
  clean profile and host catalog.
- Unverified platforms, integrations, or hardware: a real installed AirLLM
  project profile, cross-platform renderer acceptance, and live model
  inference remain open.

### Slice 87 — Settings subagent optional-runtime boundary

- Outcome: Settings → Agents now filters AirLLM from the subagent model picker
  while the optional runtime is unavailable. A stale saved AirLLM choice is
  treated as empty and cannot be written back until readiness is restored.
- Success check: `npm run desktop:typecheck`, `npm run desktop:build`,
  `npm run package:electron`, and the forced-clean Settings matrix passed on
  2026-12-02; the matrix covered all 14 Settings categories across five
  window sizes with `SKAI_ARTIFACT_AIRLLM_UNAVAILABLE=1`.
- Failure check: an unavailable AirLLM option appearing under Agents, or a
  stale unavailable choice being saved again, is a regression. The clean
  profile's Settings/provider and Marketplace boundary assertions remain the
  recovery evidence.
- Unverified platforms, integrations, or hardware: installed-runtime settings
  acceptance, cross-platform renderer behavior, and live AirLLM inference.

### Slice 88 — A/B Compare optional-runtime boundary

- Outcome: A/B Compare now hides AirLLM models until the optional runtime is
  ready, so comparison remains an explicit local-model workflow rather than a
  second built-in provider surface. Unavailable selections resolve to an empty
  pane instead of being dispatched.
- Success check: `npm run desktop:typecheck`, `npm run desktop:build`,
  `npm run package:electron`, and the forced-clean packaged Compare route smoke
  passed on 2026-12-02; the smoke emitted five
  `[compare-airllm-boundary]` checks (one per window size).
- Failure check: an AirLLM option in either Compare selector while
  `airllm.status` reports unavailable is a regression; the clean profile must
  continue to show the normal local-model empty state and Models handoff.
- Unverified platforms, integrations, or hardware: installed-runtime compare
  acceptance, cross-platform renderer behavior, and live AirLLM inference.

### Slice 89 — Chat retry optional-runtime boundary

- Outcome: Historical assistant replies no longer reintroduce unavailable
  AirLLM models through their “Retry with model” dropdown. The retry surface
  now receives the same readiness state as the primary Chat model picker.
- Success check: renderer typecheck/build/package plus the forced-clean
  packaged Chat route smoke passed on 2026-12-02; the route emitted
  `[chat-retry-airllm-boundary]` with no AirLLM options (and checks any retry
  controls when a seeded assistant reply is present).
- Failure check: any AirLLM option in `.message-retry-model` while the runtime
  is unavailable is a regression.
- Unverified platforms, integrations, or hardware: installed-runtime retry
  acceptance, cross-platform renderer behavior, and live AirLLM inference.

### Slice 90 — Workspace search optional-runtime boundary

- Outcome: Workspace Search now excludes unavailable AirLLM models from its
  local model results and Model filter, preventing stale runtime inventory from
  becoming a searchable built-in surface.
- Success check: renderer typecheck/build/package plus the forced-clean
  packaged Search route smoke passed on 2026-12-02; the route emitted
  `[workspace-search-airllm-boundary]` with no AirLLM options.
- Failure check: any AirLLM option in the Search Model filter while the
  optional runtime is unavailable is a regression.
- Unverified platforms, integrations, or hardware: installed-runtime search
  acceptance, cross-platform renderer behavior, and live AirLLM inference.

### Slice 91 — Chat capability-preference optional-runtime boundary

- Outcome: Chat’s persisted vision-model preference now filters through the
  AirLLM readiness state. An unavailable optional provider cannot be revived
  by image capability preflight or computer-use screenshot planning.
- Success check: renderer typecheck/build/package plus the forced-clean
  packaged Chat route smoke passed on 2026-12-02; the route emitted the retry
  boundary guard at all five window sizes.
- Failure check: a stale AirLLM vision preference must not be chosen when
  `airllm.status` reports unavailable.
- Unverified platforms, integrations, or hardware: installed-runtime vision
  preference acceptance, cross-platform renderer behavior, and live AirLLM
  inference.

### Slice 92 — Optional-runtime display-label boundary

- Outcome: stale AirLLM selections no longer advertise the optional provider in
  onboarding, Chat context/capacity summaries, or Coding project context when
  the managed runtime is unavailable. The request path remains unchanged; only
  user-facing labels and model metadata are neutralized until readiness returns.
- Success check: `npm run desktop:typecheck`, `npm run desktop:build`,
  `npm run package:electron`, and the forced-clean packaged UI matrix covering
  Chat, Search, Compare, Onboarding, and Coding passed on 2026-12-02. The
  matrix emitted `[onboarding-airllm-boundary]` and
  `[coding-airllm-boundary]` with no visible AirLLM text.
- Failure check: any stale `AirLLM` label in those user-facing context surfaces
  while `airllm.status` is unavailable is a regression; the actual provider
  request must still fail through the existing host readiness guard.
- Unverified platforms, integrations, or hardware: installed-runtime display
  refresh, cross-platform renderer behavior, and live AirLLM inference.

### Slice 93 — Primary model-picker optional-runtime boundary

- Outcome: a stale AirLLM model cannot reappear through the primary Chat model
  picker or persisted vision-model preflight after startup normalizes the
  provider to an ordinary local runtime. The picker shows a neutral unavailable
  state, and vision fallback only uses visible ready models.
- Success check: `npm run desktop:typecheck`, `npm run desktop:build`,
  `npm run package:electron`, and the forced-clean packaged Chat matrix passed
  on 2026-12-02 across five window sizes. The
  `[chat-retry-airllm-boundary]` guard now checks retry options, the primary
  picker trigger, and vision-control text for AirLLM leakage.
- Failure check: a stale unavailable AirLLM model name/provider in the primary
  picker or vision-preflight fallback is a regression; selecting a ready model
  remains available through the normal local picker.
- Unverified platforms, integrations, or hardware: installed-runtime picker
  refresh, cross-platform renderer behavior, and live AirLLM inference.

### Slice 94 — Coding task-history optional-runtime boundary

- Outcome: Coding task inspection and the project active-agent roster now use
  the same readiness gate as Chat and model selection. A stale AirLLM task or
  delegated child task is presented as `Optional runtime unavailable` while
  the optional runtime is absent, rather than advertising a built-in model.
- The guard also classifies a legacy Hugging Face repository ID as optional
  AirLLM when its persisted provider field is missing, so provider-less stale
  task history cannot bypass the readiness gate.
- Success check: `npm run desktop:typecheck`, `npm run desktop:build`,
  `npm run package:electron`, and the forced-clean packaged Coding matrix
  passed on 2026-12-02 across five window sizes. The focused Coding matrix
  rerun on 2026-12-03 also passed across five window sizes. The matrix emits
  `[coding-airllm-boundary]` and checks project details, context, active-agent
  roster, task model context, and delegated child-model labels for leakage.
- Failure check: any visible `AirLLM` text in those Coding history/roster
  surfaces while `airllm.status` is unavailable is a regression; ready local
  models remain unchanged.
- Unverified platforms, integrations, or hardware: installed-runtime task
  history refresh, cross-platform renderer behavior, and live AirLLM inference.

### Slice 95 — Settings preferred-model optional-runtime boundary

- Outcome: Settings → General → Preferred models now filters stale AirLLM
  inventory rows until the optional runtime is ready. Removing the runtime
  while Settings remains open can no longer make AirLLM appear as a normal
  chat, coding, rewrite, or vision assignment.
- Success check: `node --check scripts/smoke-electron-artifact.cjs`,
  `npm run desktop:typecheck`, `npm run desktop:build`,
  `npm run package:electron`, and the forced-clean packaged artifact smoke
  passed on 2026-12-02. The artifact emitted an AirLLM preferred-model
  boundary result with `dependenciesAvailable: false`, `airLlmOptions: []`,
  and `boundaryValid: true`.
- Failure check: any AirLLM option in `.settings-preferred-model-grid` while
  the dependency probe is unavailable is a regression; the installed-runtime
  branch may show the optional model assignments normally.
- Unverified platforms, integrations, or hardware: installed-runtime
  preferred-model refresh, cross-platform renderer behavior, and live AirLLM
  inference.

### Slice 96 — Stale AirLLM active-model startup boundary

- Outcome: A persisted AirLLM provider/model pair is now held as a pending
  selection while the optional runtime is unavailable. Workspace startup and
  conversation restore render a neutral local-provider state instead of
  sending an AirLLM model ID through Ollama; the requested model is restored
  only after the dependency probe reports ready. The Chat picker/composer also
  fail closed for a stale Hugging Face repository ID during restore races.
- Success check: `node --check scripts/smoke-electron-artifact.cjs`,
  `npm run desktop:typecheck`, `npm run desktop:build`,
  `npm run package:electron`, and the forced-clean packaged artifact smoke
  passed on 2026-12-03. The Chat picker boundary now records the active model
  label and fails if a stale `Qwen/Qwen3-32B` selection survives the clean
  profile; the passing run reports `Choose a local model`.
- Failure check: a clean profile must not retain a persisted AirLLM model name
  in the primary picker trigger, and selecting a normal provider/model must
  clear the pending optional selection.
- Unverified platforms, integrations, or hardware: installed-runtime model
  restoration, cross-platform renderer behavior, and live AirLLM inference.

### Slice 97 — Marketplace model-card optional-runtime boundary

- Outcome: Marketplace Models now fail closed in the renderer as well as the
  Agent Host. AirLLM-compatible model cards are hidden until the optional
  runtime readiness probe is true, including the initial loading window and
  stale/future catalog payloads. The AirLLM runtime remains discoverable only
  through Marketplace → Tools, where its explicit install action lives.
- Success check: `node --check scripts/smoke-electron-ui-matrix.cjs`,
  `npm run desktop:typecheck`, `npm run desktop:build`,
  `npm run package:electron`, and the focused clean Marketplace matrix passed
  on 2026-12-03. The matrix now asserts that clean Models has no AirLLM cards
  or install-path filter while Tools still exposes the optional runtime row.
- Failure check: any `Requires AirLLM`/`Optional AirLLM needed` model card or
  `AirLLM` install-path option while `airllm.status` is unavailable is a
  regression; installed-runtime Models may show the compatible catalog.
- Unverified platforms, integrations, or hardware: installed-runtime model
  card refresh, cross-platform renderer behavior, and live AirLLM inference.

### Slice 98 — Explicit AirLLM inventory fail-closed boundary

- Outcome: Agent Host `models.list` now returns an empty inventory when an
  explicit AirLLM provider is unavailable, instead of falling back to ordinary
  endpoint models. This keeps direct protocol callers aligned with the
  renderer and prevents a stale optional provider from appearing populated.
- Success check: `npm run smoke:agent-host` passed on 2026-12-03. The smoke now
  asserts the unavailable explicit AirLLM inventory has zero rows while normal
  local inventory remains available; the optional Marketplace catalog gate
  still reports zero AirLLM model results before installation.
- Failure check: an unavailable explicit AirLLM `models.list` request returning
  any ordinary or cache-backed model is a regression. Ready AirLLM requests and
  ordinary Ollama/LM Studio inventories remain separate paths.
- Unverified platforms, integrations, or hardware: installed-runtime AirLLM
  inventory and inference, cross-platform host behavior, and GPU scheduling.

### Slice 99 — Marketplace visible-model count boundary

- Outcome: The Marketplace Models search toolbar now reports the same filtered
  result count as the visible model list. Hidden optional-runtime cards are not
  allowed to leak into the headline count while AirLLM is unavailable.
- Success check: `node --check scripts/smoke-electron-ui-matrix.cjs`,
  `npm run desktop:typecheck`, the focused clean Marketplace matrix, and the
  full `UI_MATRIX_QUICK=1 npm run smoke:electron:ui-matrix` regression passed
  on 2026-12-03. The focused matrix compares the search-toolbar count with the
  visible-results count while also asserting the clean AirLLM boundary; the
  full run covered 22 routes × five window sizes with no runtime errors.
- Failure check: a disagreement between the headline count and the visible
  filtered list, or any hidden AirLLM card/filter while the optional runtime is
  unavailable, is a regression.
- Unverified platforms, integrations, or hardware: installed-runtime model
  refresh, cross-platform renderer behavior, and live AirLLM inference.

### Slice 100 — Marketplace-only AirLLM user guidance

- Outcome: missing AirLLM dependencies now report only the user-facing
  Marketplace → Tools setup path. The runtime status no longer exposes the
  repository's scripted installer location, keeping development bootstrap
  details out of shipped recovery and install guidance. Direct inference
  startup now reuses that same bounded message instead of exposing the
  developer `SKAI_AIRLLM_SCRIPT` override.
- Success check: `npm test` passed on 2026-12-03 with an explicit readiness
  assertion that the missing-runtime message contains Marketplace guidance and
  no `services/airllm` installer path. The existing AirLLM and Agent Host
  catalog gates also passed in the same run.
- Failure check: a clean or unavailable runtime message that points users to a
  repository installer, or an AirLLM setup surface outside Marketplace → Tools,
  is a regression.
- Unverified platforms, integrations, or hardware: installed-runtime model
  compatibility, real AirLLM inference, and cross-platform behavior remain
  open.

### Slice 101 — AirLLM Marketplace-only artifact seam

- Outcome: The packaged Agent Host now carries only the optional AirLLM worker
  and dependency manifest required by Marketplace installation. Developer
  README and direct install scripts remain source-only and are not shipped in
  the default artifact.
- Success check: the Core project uses explicit two-file content entries, the
  Electron packaging step stages the same two files, and the artifact smoke
  allowlist rejects any README or installer script. Typecheck, packaging, and
  the forced-clean packaged AirLLM boundary must pass after this change. The
  follow-up verification on 2026-12-03 also passed `npm run
  smoke:marketplace-host` and `npm run smoke:airllm`: the Marketplace host
  lifecycle recovered a fresh session after revoke, and the installed-worker
  preflight returned its bounded CUDA/NVIDIA capability error without pulling
  model weights.
- Failure check: a packaged `agent-host/airllm` tree containing a developer
  setup script, README, virtual environment, package tree, or model weights is
  a regression; Marketplace installation must still find `requirements.txt`.
- Unverified platforms, integrations, or hardware: installed-runtime model
  compatibility, real AirLLM inference, and cross-platform packaging remain
  open.

### Slice 102 — Provider-less AirLLM model-ID boundary

- Outcome: All renderer model selectors now classify legacy provider-less
  Hugging Face repository IDs with the shared AirLLM model-ID rule. Models,
  Chat compare/retry, Coding project defaults, Settings subagents and
  preferred models, and the shared model picker keep those IDs out of the
  user-facing options until the optional runtime is ready; explicit `hf.co/`
  Ollama proxy IDs remain ordinary local models.
- Success check: `node --check scripts/smoke-electron-ui-matrix.cjs`,
  `npm run desktop:typecheck`, `npm run desktop:build`,
  `npm run package:electron`, and the focused packaged Coding matrix passed
  on 2026-12-03 with `UI_MATRIX_VIEWPORT=1440x900`,
  `UI_MATRIX_ROUTE=coding`, `UI_MATRIX_EXERCISE_CODING=1`, and
  `UI_MATRIX_EXERCISE_AIRLLM_BOUNDARY=1`. The fixture advertised
  `legacy/airllm-fixture`; the smoke reported `legacyVisible: false` and no
  unavailable legacy ID in the picker. The same run retained the Monaco edit
  persistence checks and completed across all four theme/sidebar variants.
- Failure check: a provider-less slash model appearing in any clean selector,
  or becoming the active unavailable picker value instead of being hidden,
  is a regression. A provider-less non-AirLLM model without a Hugging Face
  repository shape must continue through the normal local-provider path.
- Unverified platforms, integrations, or hardware: installed AirLLM model
  discovery and inference, live external providers, and native compositor or
  accessibility acceptance remain open.

### Slice 103 — Coding file-index and Markdown preview acceptance race

- Outcome: The packaged Coding/Monaco acceptance path now waits for the
  asynchronous project file index before reading the seeded README.md entry.
  This removes a transient false failure in Files & Changes while keeping the
  real workflow intact: select the project, open README.md, edit in Monaco,
  switch to the safe Markdown preview, return to Editor, save, and undo.
- Success check: `node --check scripts/smoke-electron-ui-matrix.cjs` and the
  focused packaged run passed on 2026-12-03 with
  `UI_MATRIX_QUICK=1 UI_MATRIX_VIEWPORT=1440x900 UI_MATRIX_ROUTE=coding
  UI_MATRIX_EXERCISE_CODING=1 UI_MATRIX_EXERCISE_CODING_PANELS=1 npm run
  smoke:electron:ui-matrix`. The run recorded Monaco first-use and Markdown
  language-load timings, completed the Markdown preview assertion, and passed
  the edit/save/undo persistence checks with no renderer runtime errors.
- Failure check: a missing README entry after the bounded hydration wait, an
  empty or unsafe Markdown preview, or a failed Monaco persistence/undo check
  is a regression. The smoke reports only bounded DOM state on failure.
- Unverified platforms, integrations, or hardware: native non-Windows
  compositor/accessibility behavior, live external project folders, and the
  separate loopback Side chat model fixture remain open.

### Slice 104 — Coding visual continuity and optional AirLLM Marketplace boundary

- Outcome: Fresh packaged captures cover the Revision 4 Coding workflow as
  separate, intentional states: the main Coding thread with Monaco + project
  files, Markdown preview, Files & Changes, and the Codex-style Side chat split.
  No layout change was needed after comparison; the captured split geometry and
  editor hierarchy match the approved reference structure. The same clean
  profile keeps AirLLM out of default model surfaces while Marketplace → Tools
  exposes the explicit install-on-demand runtime row and setup disclosure.
- Success check: the focused packaged Coding UI matrix passed with
  `UI_MATRIX_VIEWPORT=1440x900`, `UI_MATRIX_EXERCISE_CODING=1`, and
  `UI_MATRIX_EXERCISE_CODING_PANELS=1`, producing
  `coding-panel-monaco-with-files-1440.png`,
  `coding-panel-markdown-preview-1440.png`, and
  `coding-panel-files-changes-files-1440.png` in `.tmp/ui-matrix-review/`.
  The focused Marketplace matrix passed with
  `UI_MATRIX_EXERCISE_MARKETPLACE=1` and `UI_MATRIX_EXERCISE_AIRLLM=1`,
  reporting `ready:false`, no AirLLM install-path filter/card, 45 visible
  models, and a Tools row labeled `Install optional runtime`. `npm run
  smoke:agent-host` and `npm run smoke:airllm` also passed on 2026-12-03.
- Failure check: an empty editor before file selection, hidden/overlapping
  Coding panes, a Side chat that replaces the main thread instead of splitting
  it, or AirLLM text/cards/providers appearing before the optional runtime is
  installed is a regression.
- Disposable profile / cleanup: all packaged UI runs used the throwaway
  matrix profile; host and worker smokes used disposable runtime/settings and
  cache paths. No user model cache, Python environment, project files, or
  credentials were modified.
- Platform / OS: Windows packaged Electron, 1440×900, dark theme, expanded
  desktop sidebar; app revision `3b3e6e14`.
- Network and privacy boundary: the Marketplace fixture is local and bounded;
  no hosted inference or credentials are used. Live Hugging Face search and
  installed-runtime inference remain separate acceptance work.
- Before screenshot: `docs/design-review/workflow-collection/revision-4/evidence-coding-panel-monaco-1440.png`.
- After screenshots: `.tmp/ui-matrix-review/coding-panel-monaco-with-files-1440.png`,
  `.tmp/ui-matrix-review/coding-panel-markdown-preview-1440.png`,
  `.tmp/ui-matrix-review/coding-panel-files-changes-files-1440.png`.
- Comparison: matches the approved Codex-style split hierarchy and spacing;
  the pre-file-selection editor remains intentionally empty until a project
  file is chosen. Remaining follow-up is manual cross-platform/accessibility
  review and live AirLLM inference.
- Unverified platforms, integrations, or hardware: native Linux/macOS
  compositor/accessibility behavior, signed update metadata, live GitHub
  consent/refresh/conflict/cancellation/retry flows, installed AirLLM model
  compatibility, and GPU-backed inference.

### Slice 105 — Revision 4 Coding evidence link integrity

- Outcome: The Revision 4 README's Files & Changes reference now resolves to a
  tracked packaged screenshot instead of a broken link. The image shows the
  main Coding thread retained beside the right-side Files & Changes page, with
  the project file list and changed-file state visible at the approved desktop
  size. A sibling metadata sidecar records the capture environment.
- Success check: the README image-link audit found no missing `.png` targets;
  `git diff --check`, `npm run check:acceptance-evidence`, and
  `npm run check:hygiene` passed on 2026-12-03. The post-artifact packaged
  regression also passed `UI_MATRIX_QUICK=1 npm run smoke:electron:ui-matrix`
  across 22 routes × 5 window sizes with no runtime or layout errors.
- Failure check: a missing reference image, missing metadata sidecar, or a
  capture that replaces the main thread instead of preserving the right-side
  Files & Changes page is a regression.
- Disposable profile / cleanup: the source capture came from the existing
  throwaway packaged UI-matrix profile; no user project or model data was
  modified.
- Platform / OS: Windows packaged Electron, 1440×900, dark theme, expanded
  sidebar; source capture app revision `3b3e6e14`.
- Before screenshot: broken README target `evidence-coding-panel-files-1440.png`.
- After screenshot: `docs/design-review/workflow-collection/revision-4/evidence-coding-panel-files-1440.png`;
  metadata: `evidence-coding-panel-files-1440.png.evidence.json`.
- Comparison: matches the approved Coding split hierarchy and Files & Changes
  layout; live Git review and mobile Git review remain separate acceptance gaps.
- Unverified platforms, integrations, or hardware: native Linux/macOS
  compositor/accessibility behavior and live GitHub/Git review flows.

### Slice 106 — Revision 4 cross-workflow visual audit and AirLLM state parity

- Outcome: A reference-by-reference continuity pass found no concrete layout
  regression in the packaged Projects, Git review, Terminal, Marketplace,
  Persona, or Pets workflows. Persona and Pets remain separate pages, while
  the Coding shell keeps the main thread and optional work surfaces in the
  same Codex-style hierarchy. AirLLM remains optional in both runtime states.
- Success check: viewed the approved Revision 4 references beside their fresh
  packaged captures for Projects, Git review, Terminal, Marketplace, Persona,
  and Pets. `npm run smoke:agent-host` passed the clean catalog/inventory and
  contradiction gates. The focused Marketplace matrix passed twice: installed
  runtime reported `Installed` with the optional provider available; the
  forced-clean run (`SKAI_ARTIFACT_AIRLLM_UNAVAILABLE=1`) reported no AirLLM
  model filter/card and a Tools action labeled `Install optional runtime`.
- Failure check: showing AirLLM in default Models/Chat/Coding surfaces before
  dependency readiness, hiding the Marketplace setup row, merging Persona or
  Pets into another page, or replacing the main Coding thread when a side
  surface is opened is a regression.
- Disposable profile / cleanup: all UI runs used the throwaway packaged
  matrix profile; host smoke used disposable settings, cache, and loopback
  data. Generated Marketplace capture rewrites were restored after the run.
- Platform / OS: Windows packaged Electron; 1440×900 dark expanded layout for
  the visual comparison, plus the Marketplace five-size quick route.
- Network and privacy boundary: local fixtures only; no hosted inference,
  credentials, model weights, or user project files were used.
- Before screenshots: the approved Revision 4 references under
  `docs/design-review/workflow-collection/revision-4/`.
- After screenshots: the corresponding tracked evidence captures and current
  packaged route output; no source change was required by this audit.
- Comparison: the reviewed workflows preserve the approved structure and
  spacing. Remaining differences are documented product boundaries rather
  than accidental layout drift: Projects stays inside the shared desktop shell
  and native mobile folder picking, live GitHub review, and native
  Linux/macOS compositor/accessibility checks remain open.
- Unverified platforms, integrations, or hardware: native Linux/macOS
  compositor/accessibility behavior, live GitHub consent/refresh/conflict/
  cancellation/retry flows, installed AirLLM model compatibility, and
  GPU-backed inference.

### Slice 107 — Mobile Coding split/tab continuity

- Outcome: Narrow Coding workspaces keep the Codex-style secondary tool strip
  reachable while the main thread and optional work pane stack vertically. File
  focus helpers no longer shift the entire app horizontally or hide pane
  controls after Monaco/Git interactions.
- Reference / workflow: Revision 4 Coding split references and the packaged
  Main chat + Editor/Files/Side chat continuity workflow.
- Success check: packaged Electron `npm run smoke:electron:ui-matrix` with
  `UI_MATRIX_QUICK=1`, `UI_MATRIX_ROUTE=coding`,
  `UI_MATRIX_VIEWPORT=390x844`, `UI_MATRIX_EXERCISE_CODING=1`,
  `UI_MATRIX_EXERCISE_CODING_PANELS=1`, and `UI_MATRIX_CAPTURE=1` passed with
  Monaco first-use, Markdown language load, edit persistence/undo, Files &
  Changes, split close/reopen, and zero layout findings. The matching packaged
  `1440x900` Coding run passed as well.
- Failure check: before the fix, selecting a right-pane control left
  `app-main.scrollLeft=270` and reported all secondary tabs unreachable; after
  the fix, the mobile matrix reported no problem groups and the tab host stayed
  318px wide with all three pages and both controls inside the viewport.
- Disposable profile / cleanup: all matrix runs used the throwaway packaged
  profile and seeded project fixture; no user profile or project files were
  touched.
- Platform / OS: Windows packaged Electron; 390×844 and 1440×900, dark,
  expanded sidebar state.
- Runtime / app revision: packaged `dist/electron/win-x64` rebuilt from the
  current worktree; local-only fixture endpoints.
- Network and privacy boundary: no external network requests, credentials,
  model weights, or user project content.
- Before screenshot: `.tmp/ui-matrix-review/coding-panel-editor-with-files-390.png`
  showed the secondary pane clipped at the right edge after mobile stacking.
- After screenshot: `.tmp/ui-matrix-review/coding-panel-editor-with-files-390.png`
  from the passing packaged run; capture metadata is adjacent in the same
  disposable review directory.
- Comparison: mobile split now stacks vertically, the sticky secondary tab row
  has a stable 44px hit area, and tab labels/actions remain visible after file
  reveal and panel switching. Remaining gaps are live GitHub review and native
  Linux/macOS compositor/accessibility coverage.

### Slice 108 — AirLLM Marketplace-only clean-install boundary

- Outcome: The optional AirLLM runtime is not presented as a built-in provider
  or default model source. A clean profile keeps AirLLM out of Settings,
  Integrations, Discover, the Model Library, Chat model controls, and the
  installed inventory; Marketplace → Tools remains the single explicit setup
  path and offers `Install optional runtime`.
- Success check: `SKAI_ARTIFACT_AIRLLM_UNAVAILABLE=1 npm run
  smoke:electron:artifact` passed on 2026-12-03. The packaged result reported
  `dependenciesAvailable: false`, no provider or preferred-model options, no
  Integrations/Discover/Chat leakage, and a state-matched Marketplace Tools
  row with the optional-runtime disclosure and install action.
- Failure check: showing AirLLM in any default surface before dependency
  readiness, treating a Hugging Face cache folder as an installed provider, or
  removing the Marketplace install row is a regression. The same smoke also
  confirms a clean profile does not count AirLLM in Installed & updates.
- Disposable profile / cleanup: the artifact smoke used its throwaway profile,
  forced the dependency probe to fail, and did not download Python packages or
  model weights.
- Platform / OS: Windows packaged Electron; 1440×900 main window with the
  standard packaged UI flow.
- Network and privacy boundary: local fixtures only; no hosted inference,
  credentials, or user model cache was used.
- Comparison: the optional runtime now has the same discover → review → install
  treatment as other Marketplace tools such as REA, while readiness-gated
  provider/model surfaces remain quiet until the user installs it.
- Unverified platforms, integrations, or hardware: native Linux/macOS
  compositor/accessibility behavior, live GitHub review flows, installed
  AirLLM model compatibility, and GPU-backed inference.
