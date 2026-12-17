> Evidence in this UI implementation log is tied to the dates and artifacts

> Historical UI progress log. Runtime setup and routing entries are dated evidence only; use [the active backlog](../../todo.md) for current work.
> named in each entry. Use [Roadmap & Status](../ROADMAP_AND_STATUS.md) and the
> [Capability Matrix](CAPABILITY_MATRIX.md) for current product status.

# Skai Desktop UI evidence

This file is the current UI evidence index. It replaces historical agent
handoffs and temporary screenshot paths. The live Electron artifact and the
automated acceptance scripts are authoritative; this document only summarizes
what they cover.

## Current continuation — 2026-12-03

The optional AirLLM Marketplace boundary is now regression-checked after the
latest renderer slice. Clean profiles hide AirLLM model cards, filters, and
provider choices while Marketplace → Tools still exposes its explicit install
row; missing-runtime recovery guidance also points only to Marketplace → Tools
and no longer exposes the repository's scripted installer path. The packaged
Agent Host now stages only the two Marketplace seam files (`requirements.txt`
and `skai_airllm.py`); developer setup scripts and README remain source-only.
The Models headline count now matches the filtered visible cards. The focused
Marketplace run and the full packaged 22-route × five-window quick matrix
passed on 2026-12-03. Installed-runtime inference and cross-platform hardware
acceptance remain intentionally open.

Persona Workshop now restores the last selected library profile in device-local
UI state and reconciles that choice with the current persona list. The packaged
persona smoke opens a saved thread, returns to the library, and verifies the
same profile remains selected before duplicate/create checks; this does not
change persona prompts or host persistence.

The GitHub slice now includes a bounded device-flow setup in Settings →
Integrations. The packaged Settings smoke verifies public client-ID setup and
the no-client-ID guard; Agent Host advertises and dispatches
`github.auth.begin/poll/cancel`, while credentials remain host-side. Projects
repository browsing is connection-gated and now offers an explicit
Clone-as-project operation with host-side revalidation, progress, cancellation,
project persistence, and Coding handoff. Live GitHub consent/denial,
refresh-token lifecycle, clone conflict/retry, and live cancellation acceptance
remain open; do not treat this slice as live-account evidence. A deterministic
native regression now proves that a failed/cancelled clone's partial directory
is removed only when it is a non-linked child of the selected parent.

The packaged Coding/Monaco acceptance slice is now stable. Project selection is
anchored optimistically while its file index loads, stale overlapping selections
are ignored, and the latest failure clears the workspace and returns to Projects.
The focused smoke also waits for the seeded project file index before opening
README.md, then verifies Monaco beside the thread across the five supported
window sizes. The responsive activity dialog no longer overflows its shell, and
diff review receives the editor-first split at the 1100px matrix width. The
staged artifact now also reads the seeded README through Agent Host before Save
edit and Undo, proving the working copy is persisted and restored rather than
only repainting Monaco. The focused run passed again on 2026-12-03; the broader
five-run release loop passed five consecutive fresh launches on 2026-12-02;
the visual Revision 4 continuity pass remains open.

The same staged artifact then passed the full quick UI matrix (22 routes × five
window sizes, including all 14 Settings categories) and the packaged artifact
smoke on 2026-12-02. The artifact smoke covered local dictation with permission
denial/recovery, WebM and MP4 frame sampling, scanned and mixed-PDF OCR, local
voice capability reporting, Marketplace → Installed, and the Percy companion.
The five-consecutive-clean release loop also passed on 2026-12-02. Native
platform/accessibility sign-off and live external integrations remain open.

The AirLLM removal lifecycle now has a disposable native exercise as well. Core
tests create a temporary `Skai/AirLLM` runtime tree, run the same guarded
deletion logic exposed by the Installed & updates action, and verify the tree is
removed without touching the user's profile. Real installed-runtime removal and
cross-platform locked-file/reparse-point acceptance remain open.

The Coding project model surface now follows the same optional-runtime rule.
Its Project default picker and stored profile reconciliation filter stale
AirLLM entries until `airLlmReady` is true, so an unavailable marketplace
runtime cannot be selected indirectly from a project. Desktop typecheck passed
for this focused renderer slice; the broader installed-runtime and live
inference gates remain open.

Settings → Agents now closes the same stale-profile gap for subagent models:
AirLLM entries are hidden until readiness, and a saved unavailable AirLLM
choice is cleared rather than written back. The forced-clean Settings matrix
passed across five window sizes; installed-runtime behavior remains separate.

A/B Compare now uses the same readiness-gated model list. This keeps model
comparison local and explicit without turning an unavailable AirLLM runtime
into another provider entry point; the forced-clean packaged Compare route
passed after the renderer build.

The Extras/More-tools popover was then hardened for short desktop windows. It
now uses a viewport-bounded fixed surface with an internal feature-list
scroller, so optional destinations remain reachable instead of falling below
the window. The packaged onboarding smoke checks the popover at all five
supported window sizes, and the full matrix plus overflow and accessibility
passes remain green.

The model inventory received a small clarity pass after a packaged review
showed an AirLLM entry labeled only as “Hugging Face cache.” Cached snapshots
now display the formatted repository/model identity while clear image/audio/
diffusion snapshots stay out of the chat inventory. Eligible optional models
now use the explicit `AirLLM runtime` label; `PyTorch sidecar` remains only for
generic PyTorch artifacts. Native and packaged Models checks pass; the cache
fixture is disposable and does not touch a user's real model store.

Marketplace → Tools is also the only setup entry point for AirLLM. The detail
panel no longer sends users to Settings before installation; the packaged clean
profile asserts the install action and the absence of that redundant handoff.

The Persona UI capture loop was also tightened: duplicate/create/chat actions
run once per disposable profile instead of once per viewport. The fixture now
opens a saved Release Engineer conversation, verifies both rendered turns and
the composer, then returns to the library before duplicate/create checks.
Fresh captures show one selected Persona library item and the separate Persona
thread composer without duplicated fixture rows; the five-size packaged route
smoke still passes.

The Marketplace lifecycle now has live local-runtime evidence as well as the
deterministic contract: `npm run smoke:marketplace-real-ollama` installed
`qwen2.5:0.5b` into a disposable Ollama root, completed local inference,
removed it, and confirmed the post-removal inventory was empty. The user's
normal Ollama inventory was unchanged; other adapter families remain on the
Marketplace release ledger.

## Release loop audit — 2026-11-28

The release loop is active. This section is the single triaged issue ledger;
do not treat older completion notes below as evidence that the current release
gate has passed. Capability matrix and debloat references are under
`docs/planning/` and `docs/archive/`; the requested root-level
`docs/CAPABILITY_MATRIX.md` and `DEBLOAT_PROGRESS.md` are not present. No
`.playwright-cli/` suite or Playwright config was found in this checkout.

### P0 — release blockers

- **Voice transcript could not be reviewed before send — fixed and verified.**
  Packaged capture produced a local Whisper transcript attachment, but the
  composer showed only its filename. The attachment card now displays a
  clamped, locally stored transcript preview. The packaged artifact smoke
  verified fixture transcription, one transcript attachment, permission
  denial/recovery, and cancellation without a late turn.
- **End-to-end packaged release loop — passed.** Five consecutive fresh-launch
  runs completed on 2026-12-02. Each run passed the packaged artifact smoke and
  the Coding-enabled 22-route × five-window UI matrix with no runtime or layout
  findings. Keep signed release, native platform, and manual accessibility gates
  separate until their own evidence exists.
- **Production release evidence is incomplete.** Release workflow/config
  validators pass, but signed installer and clean-machine lifecycle evidence
  must come from configured CI runners. Keep release publishing blocked until
  those evidence artifacts exist and validate.

### P1 — required before ship

- **Voice artifact smoke used stale labels — fixed and verified.** It queried
  `Start voice input` / `Stop voice input`, while the shipped composer exposes
  `Dictate a message` / `Stop dictation`. The packaged smoke now checks the
  actual labels and passes. Native browser speech recognition remains
  unavailable on this host; local Whisper is the supported fallback.
- **Essential text fell below its 11px floor — fixed and verified.** More
  specific component rules had overridden the shared floor on status badges,
  sidebar section labels, and Settings help copy. The design-system floor now
  wins at all supported text scales; packaged overflow acceptance passed on
  11 routes × five viewport widths.
- **Packaged artifact smoke left DevTools timeout handles alive — fixed.** CDP
  command timers now clear on response and the smoke closes its sessions during
  cleanup. In the staged Windows rerun the artifact process exited and the gate
  advanced into accessibility/theme/overflow checks.
- **Monaco edit acceptance — focused path and broad loop passed.** The
  packaged Coding-panel smoke now drives the isolated Monaco editor through
  project selection → delayed file-index hydration → README open → edit →
  Review diff → return to Editor → save → undo and passes in the disposable
  fixture project at five window sizes. The full five-consecutive-clean release
  loop included this path on every run.
- **WebM short-duration edge — fixed and verified.** One artifact run reported
  near-zero metadata duration and exposed a negative seek/timestamp boundary.
  Frame seek times now clamp to the valid non-negative interval, and the
  artifact smoke rejects malformed negative timestamp labels. It now also
  records a disposable sub-100 ms WebM and requires valid EBML metadata with a
  non-negative bounded duration before the normal four-frame path proceeds.
  Normal and forced-clean packaged smokes passed on 2026-12-02.
- **Bundle size warning remains, with a guard now fixed.** Production Vite
  output keeps the startup renderer at 573,756 bytes and Monaco in its own
  3,318,285-byte lazy chunk after removing the unused DiffEditor contribution.
  `npm run check:renderer-bundle` now fails if
  Monaco is pulled into the startup bundle or either boundary regresses past
  its current budget. Further first-use profiling and Monaco language-split
  work remain open.
- **Cross-platform release acceptance remains open.** Local Windows checks
  pass, but native Linux/X11/Wayland and tray behavior require runner evidence.

### P2 — defer to post-release backlog

- Replace stale root-level references with links to the canonical
  `docs/planning/CAPABILITY_MATRIX.md` and `docs/archive/asset-debloat-history.md`.
- Add a maintained, searchable debloat progress index; no `DEBLOAT_PROGRESS.md`
  exists in this checkout.
- Add a real Playwright desktop-shell suite or update the goal's reference to
  the current packaged Electron CDP suite; no Playwright config/suite was found.

Audit evidence gathered: `npm test`, `npm run check:syntax`,
`npm run desktop:typecheck`, `npm run desktop:build`,
`npm run audit:electron-runtime`, `npm run audit:bridge-methods`,
`npm run audit:local-only`, `npm run audit:future-features`, update-policy,
Agent Host client, window-state, pet, voice-activity, accessibility, overflow,
project-editor, project-browser, project-terminal (isolated rerun), Agent Host,
task-journal, memory, release-workflow/config, acceptance-evidence, and
Electron packaging passed. The latest `smoke:windows` run reached the packaged
overflow suite and failed because of the essential-text overrides above; the
focused overflow suite passed after the fix, and the full Windows gate is being
rerun. The earlier terminal smoke failure occurred while multiple .NET smoke
builds shared compiler outputs; its isolated rerun passed.

## Revision 4 focused continuation — 2026-11-25

- References #27–28 now have fresh packaged captures and workflow checks. The
  Voice Workbench comparison exposed that its clip list was visually buried
  beside setup cards; the selected profile, clip search, and Add audio clips
  control now lead a compact eight-row list. The isolated smoke filters clips,
  keeps duplicate file names distinct, previews each local WAV, reloads from
  IndexedDB, and removes one duplicate. Memory now uses the reference's
  saved-list-left/editor-right order. The packaged UI flow saves three notes,
  selects and restores one for editing, adds a document to its separate corpus,
  and removes it. That flow caught disconnected corpus actions; save/search/
  remove now use the local native protocol. Captures:
  `evidence-voice-workbench-clips-1440.png`,
  `evidence-memory-note-1440.png`, and
  `evidence-memory-corpus-1440.png`. Chat and Coding panels also passed a
  fresh 390×844 packaged pass with zero runtime/layout findings; mobile captures
  confirm the main thread stays above the optional side panel and Monaco.
  Desktop typecheck, production build, and Electron packaging passed. The build
  still reports its existing large-JavaScript-chunk warning.
- References #1–3 now have packaged 1440×900 shared-shell, active-thread, and
  new-chat captures. The empty Chat start screen has compact Open a project and
  Choose a model actions; packaged interaction checks verified Projects and
  Model Library navigation. The smoke also confirms an active recent
  conversation, persistent navigation rail, four recent chats, and a reachable
  composer. The visible actions exposed a stale CSS rule hiding their container;
  the final shell cascade now keeps the actions visible.
- Reference #18 now passes with the actual installed `qwen3:14b` runtime. The
  packaged Model Library smoke inspects its Ollama/local availability, captures
  the settled selection state, and applies it to Chat. The separate
  `npm run smoke:documents-only` run passed real local inference, cited both
  attachments, and matched all three expected outcomes. Voice acceptance also
  passed Windows speech plus local Piper synthesis. #22's focused packaged
  Marketplace run now settles the local inventory, filters to Voice profiles,
  opens Piper/Kokoro details, and verifies enabled Preview voice plus reachable
  actions across the five supported sizes. The installed inspector keeps the
  availability rows above its scrollable metadata; see
  `evidence-marketplace-installed-inventory-1440.png`. The focused model matrix
  passed at all five window sizes; screenshot:
  `evidence-model-installed-1440.png`.
- `npm run smoke:electron:ui-matrix` completed for Models with no runtime
  errors. The broad Revision 4 visual comparison remains in progress. #17's
  desktop bridge now covers bounded device authorization and repository listing;
  an isolated repository, scoped test authorization, live denial/consent, and
  clone/open acceptance are still required.

## Targeted Revision 4 continuity pass — 2026-11-24

- Continued workflow acceptance through references #23 and #26–28. The
  packaged MCP review UI connected a disposable loopback server, displayed a
  read-only tool, accepted reviewed JSON, required explicit approval, and
  returned the fixture result. That pass found a narrow inspector; the
  connection summary and inspector now stack, with the pending review above
  the tool list. The composer menu smoke verifies file/folder, audio, document
  only, dictation, and Voice Mode actions; the packaged fake-microphone session
  reaches local listening and ends cleanly. PDF validation, Voice Workbench
  clip persistence/removal, and Memory lifecycle smokes passed. Evidence and
  the #22 installed-voice inventory evidence is in the Revision 4 README.
  Desktop typecheck, production build, Electron package, and the focused #23
  and #26 packaged matrices passed. The build retains its existing large-JS
  chunk warning. References #27–28 passed their clip and Memory
  lifecycle smokes; #29 Usage and all 13 Settings categories passed desktop
  layout review. The Settings route passed all five viewport sizes and four
  theme/sidebar variants. A packaged workflow check opens Settings over Usage,
  captures the centered dialog, closes it, and asserts the Usage page returns. #30 Pets
  passed companion/visibility/customization/return interactions, and #31
  remains correctly marked planned. The scoped GitHub credentials/repository
  (#17) remains open. Reference #18's actual
  local model selection/inference now passes; see the current continuation note
  above and Revision 4 evidence.

- Reference #5 now has direct composer coverage in addition to the existing
  result-state and model-backed inference checks. The packaged UI smoke drops
  a local text attachment, enters a grounded prompt, selects Documents-only,
  verifies the checked state and enabled Send action, captures the prepared
  composer, then cleans up its draft. Visual inspection found file contents
  squeezed into the 42px attachment thumbnail; the preview now uses a compact
  file-type mark and leaves the filename/type readable. Typecheck, production
  build, Electron packaging, and the Chat matrix (five viewport sizes × four
  theme/sidebar variants) passed. References #9 and #10 also passed focused
  390×844 workflows: task progress and Stop from the Activity drawer, and
  opening the mobile sidebar to select a conversation and save a weekly schedule
  from Details. Both mobile flows passed the layout probe without clipping or
  horizontal overflow. Reference #12's Create project dialog and listed-project
  open flow also pass at 390×844; direct mobile native folder-picker coverage
  remains open, and the persistent project shell is recorded as a visual
  variation from that standalone-page reference.

- References #13–15 now have paired packaged desktop evidence. #13 captures
  the project Coding Agent thread beside Monaco. #14 captures a side-by-side
  file comparison beside that thread, with the editor widened to about two
  thirds of the workspace. #15 captures selected-file Git review and commit.
  Packaged Coding flows opened the file, edited it, reviewed the comparison,
  saved, undid, selected two Git changes, previewed only those paths, and
  committed them while retaining the unselected change. The Git fix forwards
  selected paths to diff review and refreshes committed paths in the normal
  index without disturbing unrelated staged changes. Typecheck, production
  build, Electron packaging, native core checks, and focused 1440×900 Coding
  and Git smokes passed with no renderer errors. The #14 flow also passed at
  390×844 with no page overflow. After the compact shell fix, the 390×844
  Coding thread/editor flow also passed with the full project sidebar in its
  drawer and the split panes stacked in a scrollable workspace; Monaco, file
  search, Save, Undo, and the main thread stayed reachable. Mobile Git review
  and references #16–30 remain open.

- Refined Images against references #24–25. Generate and Edit are the two
  primary modes, secondary ComfyUI tools are under More tools, and the local
  runtime state is visible beside the engine selector. Generate uses a centered
  prompt-first form when history is empty. Edit places the source image left,
  prompt/actions right, and history in a bottom strip. Reopening history with
  **Use for edit** switches to Edit automatically and preserves both source
  previews.
- Captured and reviewed the packaged Generate state at 1440×900 and 390×844,
  and the Edit state at 1440×900. See the three tracked screenshots in the
  [Revision 4 collection](../design-review/workflow-collection/revision-4/README.md).
- `npm run desktop:typecheck`, `npm run desktop:build`, and
  `npm run package:electron` passed. The one-route packaged layout smoke passed
  for Images at both 1440×900 and 390×844. The mobile pass showed no page-level
  horizontal overflow after stacking the runtime and engine controls.
- `node scripts/smoke-image-workflow.cjs --edit-ui` passed: it seeds a local
  512×512 test history item in a throwaway profile, reopens it for editing,
  checks both source previews, checks the Edit action, and verifies the
  1440×900 layout has 0px horizontal overflow. The fixture does not claim to
  verify inference.
- `node scripts/smoke-image-workflow.cjs --model-unavailable` passed and
  verifies the actionable retry state. The full `npm run smoke:image:workflow`
  completed cancellation but could not generate: the packaged runtime is
  installed, while the local `stabilityai/sd-turbo` cache contains only partial
  `.incomplete` blobs. The smoke was kept offline and did not download the
  several-gigabyte model. Rerun after completing the local model cache to verify
  generation, image-to-image edit, and history persistence.
- A fresh packaged 1440×900 route capture passed for all 20 routes in the dark,
  expanded-sidebar variant. Focused smokes passed for Chat queue, conversation
  search/import, task planner handoff, task journaling and schedules, project
  browser/terminal/editor, PDF attachment validation, Memory, REA MCP,
  Marketplace host, and the Voice Workbench clip lifecycle. Persona UI
  selection/start was covered by the earlier interaction matrix. A local
  David Lynch persona run created all nine profile fields on Qwen3 14B and
  respected the 2010 cutoff, while its reply missed the smoke's phrase matcher;
  LFM3 2B matched the opening style but made unsupported claims about 2011.
  These are model-content findings, and the broad suite also defaults to the
  uninstalled `llama3.2` model on this machine.
- Three focused smoke harnesses were repaired after live packaged runs exposed
  stale assumptions: isolated Electron app-data launch in Image and Task
  Re-plan, current Images selectors and actions, and Voice Workbench's isolated
  app-data switch. AirLLM status in the Agent Host smoke now has enough time for
  its local Python/Torch import; the packaged Agent Host smoke then passed its
  schedule, memory, persona, voice-protocol, and task lifecycle checks.
- Added packaged Chat coverage for reference #4. The 1440×900 and 390×844
  screenshots show the active thread, queued follow-up, composer, and message
  actions. The isolated flow edits one queue item into the draft, removes a
  different item, opens/cancels the user's message editor, and verifies
  assistant Copy / Retry / Fork. The first live smoke exposed that Electron's
  renderer clipboard can reject writes; Chat now falls back to a size-bounded
  clipboard IPC route restricted to the main application window. The rebuilt
  app confirmed Copy and showed its confirmation state at both viewport sizes.
  The reference shows Edit on the assistant; Skai assigns Edit to user prompts
  and Fork from here to assistant replies, keeping the same revision workflow
  with role-appropriate actions.
- Reference #5 now has a packaged 1440×900 result-state screenshot with both
  attached document names and the response's source filenames. Added
  `npm run smoke:documents-only`, which ran the Agent Host against local Qwen3
  14B using isolated synthetic Plan.pdf and Results.xlsx content; the answer
  matched the Q2, 12,480-user, and 5.6% outcomes and cited both files. The
  screenshot is seeded from the same fixture. Direct composer attachment,
  Documents-only toggle, and send interaction still needs a packaged UI check.
- Reference #7 now has a packaged 1440×900 search-result screenshot. The
  isolated UI flow filtered to matching garden conversations, opened a result,
  and confirmed the search query stayed in place. `npm run
  smoke:conversation-import` passed preview-only inspection, collision
  handling, legacy-context stripping, and idempotent repeat import. Skai keeps
  search in the conversation sidebar and the selected thread open; Revision 4
  draws it as a standalone search page. The sidebar pattern is more compact and
  keeps the familiar conversation context visible.
- Reference #8 now has a packaged 1440×900 Coding Agent task-plan screenshot.
  The project-scoped UI flow filled a task title and brief, saved the plan in
  the linked conversation, and confirmed it was reviewable without starting a
  run. Its first capture revealed that the planner pushed the composer below
  the visible area. The project-thread form now uses a shorter editable brief,
  aligned labels, and tighter spacing; `npm run desktop:typecheck`, `npm run
  build`, and `npm run package:electron` passed, and the rebuilt packaged
  matrix reports no unreachable controls. The local project is selected in the
  workspace header; approval-before-run remains checked by default. The same
  project-thread plan/save/close flow passed at 390×844 after the planner was
  allowed to expand into the vertical workspace scroll. Mobile Coding header
  and project actions now wrap without page-level horizontal overflow. The
  packaged matrix reported no clipped controls; typecheck, production build,
  and Electron packaging passed. Remaining: capture and compare #16–#30,
  and complete the direct document attachment → Documents-only → send flow.
- Reference #9 now has packaged 1440×900 evidence in the Coding Activity
  drawer. The isolated fixture pauses a local task after four file writes;
  changed paths persist while running, appear in the task card and Git status,
  and the card shows Queued → Running → Verifying → Completed plus a Stop
  action with immediate Stopping feedback. The packaged smoke verifies those
  visible states. Passing the cancellation token to the durable executor fixed
  the held-model case: the Agent Host regression and packaged Stop flow both
  reach Cancelled and close the in-flight request. The drawer keeps this review
  beside the Coding Agent thread. Mobile comparison remains open.
- Reference #10 now has packaged 1440×900 evidence with the Details rail open
  beside a saved Chat thread. The flow configures and saves a local-time weekly
  run, then confirms it appears in that conversation's schedule list. Comparing
  the capture exposed a stale style rule that hid Details even when its toggle
  was open; the rail is now visible on desktop and stacks below the thread on
  narrow screens. The 390×844 Chat layout smoke passes. The mobile schedule
  interaction remains open because this fixture cannot select the seeded
  conversation from the collapsed narrow sidebar. Typecheck, production build,
  and Electron packaging passed after the rail fix.
- Reference #11 now has packaged 1440×900 evidence of the standalone
  Scheduled page. Its isolated UI flow created a weekly standalone prompt,
  selected it, and exercised Pause → Resume → Cancel; the task detail reflected
  each state. The page keeps standalone prompts distinct from conversation
  schedules and says local prompts do not automatically access project files.
  References #13–15 now have packaged captures and Coding editor/Git review
  flows; the next reference is #16.
- Reference #12 now has packaged 1440×900 screenshots of the simplified
  Create project dialog and opened Coding workspace. The Projects header offers
  Open folder and New project; the table shows names and paths, and new project
  setup asks only for a name and one local folder. Packaged acceptance checks
  both entry points and opening a listed project. The Windows native picker was
  exercised with a temporary folder and the resulting project opened in Coding.
  Remaining: mobile project creation and focused direct Open folder testing.
- Reference #6 now has a packaged 1440×900 active Voice Mode screenshot. The
  UI smoke starts from the Chat composer, waits for local listening, verifies
  the visible End control, and closes the session using a fake microphone;
  the separate Windows voice acceptance covers real microphone input and local
  Whisper. Skai intentionally keeps Voice Mode in the active Chat context in a
  modal, following the familiar in-thread voice workflow.

## Revision 4 implementation pass — 2026-11-23

### Changes made

- Kept Persona Workshop and Pet Workshop as separate pages; the Persona page
  uses a selectable persona list with a focused profile editor and a direct
  Start conversation action. The Pet page presents optional companion
  selection, visibility, appearance, animation, and return-to-work actions
  before the advanced editor.
- Kept the Coding Agent thread beside Monaco on desktop. The Monaco editor
  now has a project/file-specific model identity. Review diff now shows a
  read-only side-by-side comparison with context, additions, deletions, and
  line numbers. The packaged Coding smoke verifies editor → diff → editor,
  save, and undo. Git diff remains the repository-level review surface.
- Tightened mobile Coding context actions and kept the editor/chat workspace
  scrollable within the work surface.
- Kept Video labeled as a planned future destination; no generation or editing
  capability is represented as available.

### Packaged evidence

- `npm run desktop:typecheck`, `npm run desktop:build`, and
  `npm run package:electron` passed after the UI changes. Vite still prints
  the existing large-chunk advisory.
- The packaged route matrix passed 20 routes at 1440×900 in dark/light themes
  with the sidebar expanded/collapsed, with no renderer runtime or layout
  findings.
- Packaged Chat and Coding checks passed at 390×844. The active Coding
  project flow was checked at that size after the editor workspace was scrolled
  internally; there was no page-level horizontal overflow or clipped control.
  A later mobile matrix exposed an older desktop sidebar selector winning over
  the compact Chat hide rule; the sidebar now stays out of the content grid
  until the user opens navigation. Chat and the Coding split panels pass the
  390×844 packaged rerun.
- Chat's seeded history search, task-tools visibility toggle, and import-menu
  availability passed. Coding's edit → compare → save → undo flow passed at
  desktop and mobile sizes. Persona selection/start-conversation and Pet
  select/visibility/customization/return-to-work smokes pass.

### Waiting for acceptance

- Compare each of the 30 supported Revision 4 workflow references against its
  matching live state and record screenshot plus interaction evidence. #4 now
  has paired desktop/mobile screenshots and a packaged queue/message action
  flow. The 20 route matrix renders screens but does not by itself prove all
  30 workflows.
- Add focused interaction checks for references #5–#19 and #21–#29 where the
  matching state is not covered above, especially document grounding, Voice
  Mode, task/schedule lifecycle, GitHub, model-download review, Marketplace
  voice installation, MCP approval, image edit/history, multimodal input,
  Voice Workbench, Memory/corpus, and Usage/Settings.
- Confirm local model-backed generation against a responsive local runtime;
  UI rendering alone does not verify inference. Keep Video future-only.
- Revision 4 #16 now has its own packaged 1440×900 Terminal workspace capture.
  A selected-project run showed Setup preflight and Files & Diffs beside the
  command runner; read-only preflight did not execute the fixture script, and
  the explicit bounded command returned exit 0. #19's Ollama download review
  was opened for `qwen3:8b` and cancelled without starting a download.
- #17 GitHub live-account acceptance remains blocked on an isolated test
  repository and scoped test credential/device authorization. #18's selected
  Qwen3 14B model inspection, Use in chat, and Documents-only inference now
  pass; an empty host Ollama inventory is not treated as a model-selection
  failure in the packaged fixture.
- #20's packaged Persona smoke selected Release Engineer and started its own
  conversation; #21's Discover smoke searched/selects Qwen3.6-27B and checked
  its availability, license, publisher, and local adapter details. Marketplace
  host acceptance returned 37 model results across six providers without a
  package download. Captures and limitations are recorded in the Revision 4
  README. Persona and Pet pages remain separate.
- Finish keyboard/focus, screen-reader, theme, and user-perceived visual
  review. The automated package checks do not establish spoken assistive
  technology behavior.

## Current shell

- Electron + React + TypeScript is the only desktop UI architecture.
- The narrow global rail owns Home, Image Gen, Usage, and Settings.
- The adjacent sidebar owns projects, conversations, search, and the active
  session context.
- Secondary tools are opened through the searchable command launcher rather
  than being permanently listed in the thread sidebar.
- Pets use a separate transparent always-on-top Electron window with drag,
  bounded placement, optional wandering, sprite customization, and reduced
  motion support. All seven built-ins are inspectable in Pet Workshop.

## Current feature surfaces

- Chat has persisted conversations, attachments, drag-and-drop, queueing,
  keyboard-accessible commands, retry/edit flows, and local task planning.
- Marketplace has host-backed catalog/search, model filters, selected-item
  details, verified local install review, and installed/update states.
- Settings has searchable categories, Pet controls, model/provider settings,
  AirLLM readiness checks, voice, image, agent, storage, privacy, and update
  states.
- Models uses inspect-first rows and a selected-model details inspector.
- Coding, Workbench, Terminal, Memory, Images, Usage, and project/GitHub flows
  expose honest empty, unavailable, loading, and failure states.

## Professional and comfortable UI goal loop

The product owner wants every Skai Desktop page to feel professional and
comfortable, with Settings and Coding Agent as the first priorities. Keep this
work in the existing Electron + React design system and preserve the behavior
behind every control.

For each page or closely related page group, repeat this loop:

1. Inspect the live page, its behavior, the relevant UI reference, and its
   empty, loading, error, and success states.
2. Make a focused hierarchy, spacing, navigation, and responsive-layout pass
   with existing components and theme tokens.
3. Run renderer typecheck/build. Inspect the Electron page at 1920, 1440,
   1280, 960, and 640 px in dark, light, and system themes; fix overflow,
   clipped controls, poor contrast, and confusing states.
4. Record evidence and remaining gaps here, then pick the next page from the
   current priority in [Roadmap & Status](../ROADMAP_AND_STATUS.md).

The goal is complete after every listed route has been reviewed in the live
app and representative screenshots and interaction evidence are recorded.

### Latest bounded slice — Persona response resilience (2026-12-02)

- Persona greetings now receive explicit opener guidance: introduce the selected
  persona with a concise, evidence-backed identity or role before continuing the
  conversation.
- Local-provider garbage output (for example, a repeated-character stream) is
  detected and replaced with a bounded evidence-labelled opener. Character
  fallbacks prefer non-dialogue source evidence when a generated role is only a
  generic “fictional character” label.
- Persona drafting now catches provider stream failures per pass, preserves the
  reviewable profile, and applies deterministic evidence fallbacks instead of
  returning an empty draft. Post-cutoff year questions return a deterministic
  knowledge-boundary response.
- Evidence: native Core checks, Agent Host build, focused persona smokes, and
  the full seven-subject Qwen3 14B live run passed on 2026-12-02, including the
  David Lynch cutoff boundary. Packaged Persona UI smoke remains green at all
  five window sizes. Broader cross-model and cross-device quality review is
  still not a release gate.

### First pass completed

- Settings now has a clearer modal header, searchable preference navigation,
  active-category state, stronger section hierarchy, and responsive layouts.
  Existing categories, save behavior, runtime controls, and platform states are
  preserved.
- The Coding Agent project session now separates conversation, project files,
  Git review, and task inspection more clearly. The repeated project title was
  removed from the status strip, and the workspace adapts at narrower widths.
- Shared page headers, panel headings, empty states, and form controls received
  a consistent spacing and hierarchy pass.
- Marketplace Discover now starts with a concrete local-workspace action strip,
  reports the active runtime and local inventory, routes directly to model
  search or installed inventory, and labels catalog entries as ready, setup
  required, or limited instead of presenting every card as an available
  feature. Its catalog cards now describe the actual next action. The main
  Marketplace hub also has direct starting actions for model discovery, MCP
  connection, and installed inventory; Updates now performs a real release
  channel check through the existing update bridge. Usage now reports truthful
  local workspace counts and selected provider/model context while keeping
  unmeasured token, cost, GPU, and latency values out.
- Marketplace now exposes Voices as a first-class destination, includes locally
  installed voice runtimes when the host catalog has no voice entries, and
  General settings now stores per-job preferred model assignments for chat,
  coding, prompt rewriting, vision, and voice. The Chat assignment is restored
  as the default model on the next workspace start.
- `npm run desktop:typecheck` and `npm run desktop:build` passed after these
  changes. Vite still reports its existing large-chunk warning.
- `npm run package:electron` published the Agent Host but could not finish
  staging runtime dependencies because `registry.npmjs.org` was unreachable
  while fetching `universalify@2.0.1`. Retrying the UI matrix against that
  partial package failed before the renderer opened, so it is not acceptance
  evidence.

### Remaining visual review

The first pass has not been visually accepted in a running Electron window.
Continue the route-by-route review with Chat and the Coding Agent, then Projects,
Models, Images, Marketplace, Plugins, Memory, Personas, Pet Workshop, Voice
Workbench, Terminal, Usage, and the remaining Settings sections. Check the
supported widths and dark, light, and system themes; retain the existing shell
and verify that each page's controls and empty, loading, error, and success
states remain clear.

## Acceptance evidence

Run `npm run smoke:windows` from the repository root. It currently runs:

1. JavaScript syntax validation.
2. Renderer typecheck and production build.
3. Portable Electron packaging with the self-contained Agent Host and AirLLM
   worker.
4. Agent Host, Marketplace, and task-replan protocol smoke.
5. Packaged Electron shell and separate companion surface smoke.
6. Dark/light/system theme acceptance.
7. Packaged route, viewport, and theme/sidebar acceptance. The latest recorded
   matrix covers 17 routes × 5 widths × 4 variants; manual visual review remains
   open.

Additional evidence commands:

- `npm test` — headless Core behavior and persistence checks.
- `npm run check:hygiene` — repository hygiene.
- `npm run audit:electron-runtime` — single-architecture and secure-boundary
  guard, including rejection of XAML/Uno/WinUI/native desktop artifacts.
- `npm run audit:release-workflow` — Electron-only gated release workflow.

### 2026-11-23 packaged accessibility smoke

The freshly staged Windows Electron package passed the automated accessibility
smoke across all 14 routes: zero WCAG A/AA violations, zero incomplete checks,
a working skip link and main landmark, and valid expanded-popup relationships
for the model picker and overflow menu. The run also verified the smoke-only
isolated instance profile and OS-assigned DevTools port while the regular Skai
instance remained open. The popup probe uses a short timer rather than
`requestAnimationFrame`, so hidden or throttled windows do not stall it.
- `npm run audit:local-only` — local transport boundary.

### Accessibility semantic follow-up — 2026-11-23

- The packaged Axe audit covers 14 routes. It reports zero WCAG violations,
  zero serious/critical violations, a working skip link and main landmark, and
  correct expanded popup relationships for the Model Picker (`dialog`) and
  overflow menu (`menu`).
- Fixed the Model Picker's popup role, omitted `aria-controls` while popups are
  closed, and gave labeled thread/model/recipe/frame groups semantic region
  roles. Tab control icons are decorative SVGs rather than visible text glyphs.
- The follow-up packaged scan now reports zero violations and zero incomplete
  checks, including contrast checks. Zero automated findings is not full
  accessibility acceptance; assistive-technology and route-by-route visual
  reviews remain open.
- A live 1440×900 dark-theme spot check covered Chat and Marketplace. Text and
  controls looked readable in the inspected areas. Marketplace was showing its
  Agent Host unavailable recovery state, so this remains limited visual
  evidence; manual route, theme, and pet-motion review is still open.

### Packaged UI and accessibility rerun — 2026-11-23

- The packaged route matrix passed: 17 routes × 5 window sizes × 4 theme/sidebar
  variants, with no reported layout failures or renderer runtime errors.
- Follow-up packaged acceptance passed the theme/contrast sweep for dark, light,
  system, custom-theme live reload/recovery, and constrained width. Packaged
  overflow acceptance also passed 11 routes × 5 viewport widths. The contrast
  probe now excludes text under effectively transparent ancestor states, such
  as assistant message actions hidden until hover or keyboard focus.
- The full Axe scan passed on 14 routes with zero WCAG A/AA violations, zero
  serious/critical findings, zero inconclusive checks, a working skip link and
  main landmark, and valid expanded Model Picker (`dialog`) and overflow-menu
  (`menu`) relationships. The latest packaged rerun also verified keyboard
  focus for scrollable message code blocks and found 907 focusable controls
  across its audited route state.
- The interaction probe originally waited on nested animation frames and could
  time out when the Electron renderer was not presenting frames. It now waits
  on short timers after opening and closing the popups; the full interaction
  check completed successfully.
- To make contrast measurable, the task composer and selected Plugins navigation
  surfaces now use solid theme-token backgrounds; the Marketplace/Plugins header
  and page canvas no longer allow text to sit over unmeasurable transparent
  gradients. The next full scan reported no inconclusive contrast checks.
- The 1440×900 dark-theme Marketplace screenshot was from an isolated temporary
  review profile and showed the Agent Host unavailable recovery state. The
  actual running Skai app was separately observed as Agent-ready. The screenshot
  remains limited visual evidence. Screen-reader behavior and pet animation
  motion/reduced-motion behavior still need hands-on review before the full UI
  item can close.
- The current packaged Electron artifact smoke passed the Percy companion
  renderer checks, including advancing animation frames and a static sprite under
  `prefers-reduced-motion`. For voice input, it routed a Windows System.Speech
  phrase through Chromium microphone capture, recorded/stopped it, and confirmed
  the installed local Whisper path created a transcript attachment whose
  preview matched the expected phrase. Transcript contents are not printed.
  Chromium's native offline `en-US` recognition remains unavailable on this
  host, so hands-free turn quality, permission recovery, and cancellation still
  need focused acceptance.

## Known boundaries

Hosted model routing is not implemented in the current release. The approved
provider-gateway direction is tracked in
[`implementation-plans/provider-gateway.md`](implementation-plans/provider-gateway.md).
Signed installer lifecycle evidence, background model dispatch, resumable
downloads, and Worktree task execution remain explicitly partial or planned in
[`CAPABILITY_MATRIX.md`](CAPABILITY_MATRIX.md) and
[`PRODUCTION_READINESS_GAPS.md`](../operations/PRODUCTION_READINESS_GAPS.md).
They must not be represented as working
controls until their host contracts and packaged acceptance evidence exist.

The full `smoke:windows` run passed on 2026-11-16. Pet asset and behavior checks
passed as well. The latest packaged UI matrix passed on 2026-11-22 across 17
routes, five supported sizes, and four theme/sidebar variants. Automated
coverage does not replace the open live visual, keyboard, assistive-technology,
and cross-platform acceptance.

### Marketplace focused rebuild — 2026-11-22

- Reduced the Marketplace navigation to Discover, Models, Voices, MCP, Installed,
  and Updates. Staff Picks, Skills, and Plugins are no longer promoted as primary
  destinations.
- Replaced the Discover pitch panel with direct model search, MCP connection,
  Installed, and Updates actions. Added Voice, Coding, Chat, Image, and MCP
  category shortcuts. The hub reports the configured local runtime and whether
  its existing local model inventory endpoint responds.
- Normalized catalog availability labels to ready, limited, installed, or
  unavailable, and disclose when model source metadata has no license value.
- Kept catalog discovery and model installation on the existing Agent Host
  contracts. Model installs still require review, poll host progress, allow
  cancellation, verify through the host, and move to Installed on completion.
- Removed cloud voice connectors from the local voice catalog surface. Model
  results include an explicit license disclosure when the source catalog does not
  publish one. Updates run the existing signed release check when opened from the
  Marketplace action.
- Installed inventory now supports locally stored pins, MCP health checks and
  revocation, and image asset removal. The existing host protocol does not expose
  model deletion, so model rows do not claim to offer removal.
- Added compact theme-token-based styling and focus states for the action strip,
  category shortcuts, and installed rows at narrow widths. The Electron shell,
  command palette, theme system, and Agent Host contracts were not changed.
- Verification on 2026-11-22: `npm run desktop:typecheck` passed and
  `npm run desktop:build` passed. Vite emitted its existing large-chunk warning.
  A live Electron width/theme matrix was not run for this pass.

### Marketplace three-panel refinement — 2026-11-22

- Removed the embedded Marketplace section rail from Models, Voices, Installed,
  and Updates. The Marketplace browse navigation is now the sole page menu.
- Kept the content and selected-item inspector side by side. Installed inventory
  now uses a compact selectable list in the center and a details/actions card on
  the right; pin, MCP health/revoke, and image asset removal are in that card.
- Added a route key so switching from Installed to Updates (or another catalog
  page) resets the content page to the selected destination instead of retaining
  the previous section state.
- Verification: `desktop:typecheck` and `desktop:build` passed. No live visual
  matrix was run after this refinement.

### Theme acceptance reliability — 2026-11-22

- Fixed a race in the packaged theme acceptance script: applying a gallery
  theme saves `appearance.json` asynchronously, and the poll could read an
  incomplete file and fail before the write completed. The predicate now
  retries until valid JSON contains the saved theme.
- `npm run smoke:electron:themes` passed after the fix. It exercised dark,
  light, and system themes, alternate backdrops, a constrained 960×640 window,
  text contrast on Settings and Chat, and custom-theme live reload/recovery.
- Visually inspected the packaged dark Settings appearance screenshot at
  1440×900; the header, preference rail, preview, gallery, and save action were
  visible without clipping. Native-window interaction and route-by-route visual
  acceptance remain open; this does not close the professional UI pass.

### Coding workspace right-pane continuity — 2026-11-24

- Replaced the Coding `Side chat +` global-tab switch with a persistent project
  workspace that keeps the main Coding Agent thread visible and provides a
  second, independently managed right-side page group. The current right pages
  are Editor, Files, Side chat, and Changes. Files is a peer page; selecting a
  file opens it in Monaco while the main chat remains mounted.
- Side chat submits a project-scoped Coding task to the existing local task
  queue/executor, displays its status/result, supports stopping active work,
  and links changed files back into Monaco. Changes without a Git repository
  show an inline unavailable message; refresh remains available in Project
  actions.
- Added `UI_MATRIX_EXERCISE_CODING_PANELS=1` to the packaged Electron matrix.
  The focused 1440×900 flow switched the right-side pages, asserted the main
  chat remained visible, accepted a Side chat draft, opened `README.md` in
  Monaco, and exercised save/undo, Files, and Changes. Captures show the two top-level
  tab groups aligned in one row. `npm run desktop:typecheck`, `npm run build`,
  `npm run package:electron`, and the packaged UI matrix passed; the matrix
  covered 20 routes × five window sizes × four theme/sidebar variants.
- Extracted Chat thread activity/history, message timeline/scroll behavior, and
  per-tab draft hydration/persistence from `ChatPage.tsx` into two focused
  components and a hook. Packaged Chat/Coding smoke, typecheck, production
  build, and Electron packaging passed after the refactor. The Chat task-history
  disclosure now has clear spacing, and the Monaco editor receives more of the
  right pane while clipping long code lines to its viewport.
- Moved Coding file-tab restoration/persistence, active-file recovery, keyboard
  navigation, reorder, and close behavior from `CodingSessionView` into
  `useCodingFileTabs`. The packaged project-editor and project-browser bridge
  smokes passed, as did focused desktop/mobile Coding panel smokes and the full
  packaged matrix (20 routes × 5 sizes × 4 theme/sidebar variants).
- A subsequent full layout run passed 20 routes × five window sizes × four
  theme/sidebar variants. The dedicated overflow smoke then exposed that the
  Recent Projects header button had inherited the 24px width intended for its
  neighboring plus button. After separating those CSS selectors, overflow
  acceptance passed 11 routes × five viewport widths. Accessibility smoke
  covered 16 routes with zero WCAG violations; symbol-only decorative contrast
  checks remain incomplete in axe. The desktop/mobile secondary-page smoke now
  passes. The next packaged Coding workflow test exercised Side chat end to end
  against an isolated Local API fixture: submit from the Side chat composer,
  read the seeded `README.md`, complete with a model summary, and show that
  result while the main Coding Agent thread remains mounted. This exposed a
  task-start error when unknown model size/context metadata was sent as JSON
  `null`; the composer now omits those optional numeric fields unless a model
  provides a number. Desktop typecheck, production build, Electron packaging,
  and the focused packaged workflow passed. The refreshed capture is linked in
  the Revision 4 README. Visual continuity review for references #16–30 remains
  open.
- Reference #16 workflow testing passed: `smoke:project-terminal`,
  `smoke:task-journal`, and the focused packaged Coding flow detected the
  fixture manifest/runtime, confirmed suggested checks remained unrun, and
  returned a successful explicitly entered command with bounded output and
  Windows isolation status. The first parallel run of the two host builds hit a
  transient shared compiler-output lock; both tests passed when run without
  concurrent builds. Screenshot comparison found a remaining visual mismatch:
  the app uses a narrow Terminal drawer and separate preflight card, while
  reference #16 shows a dedicated terminal workspace with Preflight and Files
  & Diffs together. Keep #16 open for layout continuity; next reference is #17.

### Voice runtime lifecycle safety — 2026-12-02

- Added a guarded Chatterbox Nano removal lifecycle across the Agent Host,
  Electron bridge, Marketplace catalog, and Installed inventory. The action
  only accepts the registered `ChatterboxNano` directory, rejects linked or
  reparse roots, and refuses removal while install or speech work is active.
- Existing user runtimes are never touched by acceptance tests. The disposable
  removal smoke creates an isolated marker-shaped runtime, verifies the method
  is advertised and installed state is reported, removes only that fixture,
  and confirms status resets to `not-installed`.
- Remaining acceptance work is clean-install/reinstall timing for Chatterbox,
  native microphone/worker validation, and the broader Revision 4 visual
  continuity pass.

### Packaged matrix process hygiene — 2026-12-02

- The Persona route matrix still passes its five-size stateful workflow,
  including seeded chat, duplicate, and create exercises. Its cleanup now
  captures detached `dotnet run` Agent Host descendants before Electron exits,
  so repeated visual acceptance runs do not leave workspace build processes
  behind. A full rerun also passed all 22 routes × five window sizes × four
  theme/sidebar variants with no runtime or layout findings.

### Diagnostics setup guidance — 2026-12-02

- Stabilized the Advanced diagnostics refresh as a single-flight local check,
  preventing state-driven effect churn while preserving the existing
  route-specific setup/review actions for missing runtimes.
- Added a focused packaged assertion for the five-card health snapshot,
  summary/refresh controls, and actionable guidance. Typecheck, production
  build, packaging, and the Settings matrix passed; accessibility and native
  platform review remain separate gates.

### Persona chat layout continuity — 2026-12-02

- Corrected a wide-window layout artifact where the Persona Workshop composer
  could stretch and crowd out the transcript. Desktop input height is now
  compact and bounded while retaining resize affordance; mobile keeps the
  fluid override.
- The packaged Persona matrix still passes all five supported window sizes,
  including stateful duplicate/create/chat coverage. Persona and Pet remain
  separate routes; visual captures at 1920×1080 and 1440×900 are refreshed.

### Persona hydration race protection — 2026-12-02

- Persona library and conversation hydration now use independent
  latest-request-wins guards. This protects navigation, duplicate, save, and
  refresh flows from an older delayed Agent Host response replacing the newer
  selected state.
- Typecheck, production build, packaging, and the five-size Persona smoke
  passed after the change; no protocol or persistence contract changed.

### Smart Prompt Rewrite shape guard — 2026-12-02

- Tightened the local rewrite instruction so the model returns one direct,
  actionable prompt rather than solving the task. Defensive-security drafts
  retain an authorized analysis scope and request findings/detections/
  mitigations instead of malware-development or evasion guidance.
- Added renderer validation for plain essay openers, heading-based analyses,
  factual malware prose, Markdown wrappers, and oversized candidates. Invalid
  candidates fall back to the untouched draft.
- Added `npm run test:prompt-rewrite`, which evaluates the exact renderer guard
  against the reported encryption/antivirus regression. Typecheck, build,
  packaging, and focused Chat matrix passed.

### Composer context omission preview — 2026-12-02

- Added a compact, clickable context meter to the composer. It estimates the
  current draft/attachment footprint, explains that the newest turns are kept
  first, and previews the oldest turns likely to be omitted when the estimate
  exceeds the available budget.
- Kept the wording explicitly approximate because runtime instructions, tool
  schemas, provider tokenization, and non-English text can change the final
  budget at send time. The preview is local-only and opt-in.
- Verified with desktop typecheck/build, Electron packaging, and a focused
  packaged Chat smoke that opens the preview under an oversized draft, then
  restores a clean composer.

### Context meter accessibility semantics — 2026-12-02

- Named the nested ARIA meter with the same visible context-budget label. This
  removes the serious `aria-meter-name` finding without changing the compact
  visual control or preview behavior.
- The packaged accessibility scan now reports zero WCAG violations across its
  16 routes; the focused context-budget smoke still passes after the fix.

### Coding workspace restoration and Side chat acceptance — 2026-12-02

- Coding now rehydrates the persisted project when reopening the Coding route.
  Workspace-session restoration also selects the existing Coding Agent thread
  for that project when a saved workspace tab has lost its conversation ID.
  This keeps the main conversation and project-scoped Side chat linked across a
  renderer reload instead of creating an unlinked task.
- The focused packaged smoke now matches the current UI semantics and validates
  the full local model-backed split: submit the Side chat task, read the seeded
  README, complete with a summary, announce a polite completed status, and keep
  the main thread beside the right-side Editor/Side chat/Files & Changes strip.
  The 1440×900 run passed on 2026-12-02 with two loopback model requests.
- The broader Revision 4 continuity review remains open for the remaining
  visual-reference and live-integration gates; this slice closes the previously
  unverified model-backed Side chat workflow.

### Monaco split-pane header containment — 2026-12-02

- The selected-file editor header now uses a bounded two-row grid inside the
  split pane. File identity and Reveal in tree stay on the first row while
  Editor, Preview, Review diff, Undo, and Save edit wrap within the pane instead
  of bleeding past the Monaco card at compact desktop widths.
- The packaged Coding matrix passed the full local workflow at 1280×720,
  1440×900, and 1920×1080, including project activity, Files & Changes,
  Monaco edit/review/save/undo, and the model-backed Side chat split.

### Monaco first-use profiling — 2026-12-02

- The lazy editor import now records a browser performance measure on first
  use, and the packaged Coding matrix emits the measured duration after the
  seeded README opens. The 1440×900 run measured 146 ms; this is evidence for
  later language-level splitting, not a fixed performance budget.

### Monaco language-load splitting — 2026-12-02

- Language registries are now dynamically loaded for the selected file instead
  of being initialized with the editor shell. The packaged Coding matrix
  measured the markdown registry at 78.9 ms after the README opened, and the
  renderer guard now requires a follow-on language chunk. Full IntelliSense
  services remain intentionally out of scope.

### AirLLM installed-inventory parity — 2026-12-02

The optional AirLLM runtime now has a first-class Installed & updates record
when its dependency probe is ready. It remains a Tool rather than a built-in
provider, includes a health check, and is omitted entirely from clean profiles.

### Composer media capability preflight — 2026-12-02

The Chat composer now gives a small, provider-aware Vision hint in the Add →
Files and folders menu before media is attached. Once an image is present, the
composer reports whether the confirmed local vision route is ready or asks the
user to choose a Vision-capable model; it remains advisory so ordinary
documents and local audio workflows are not blocked.

### Provider failure recovery context — 2026-12-02

Chat send, retry, and edit errors now share redaction and actionable local
recovery wording. Retry/edit failures identify the provider and model without
leaking credentials, and an unsuccessful edit restores the prior transcript
and releases the busy state.

### Redacted diagnostics export — 2026-12-02

The local health snapshot now has a Download report action that creates a
`skai-diagnostics.v1` JSON attachment containing only check metadata and
redacted details plus a local report UUID. The same ID appears in Copy summary
so a user can refer to one snapshot across a support conversation. It
explicitly excludes prompts, conversation content, attachments, and
credentials; cross-process tracing is still not enabled.

### Voice Marketplace availability and setup messaging — 2026-12-02

Marketplace → Voices now shows supported voice engines before installation,
with explicit installed/ready/limited/unavailable states. Installable engines
use the same verified local adapter path as the catalog browser, while the
voice profile and preview controls remain unavailable until a runtime is
installed. The packaged 1440×900 Marketplace smoke reported 16 rows and a
visible `LOCAL VOICE SETUP` panel; native speech quality and OS-specific
speech-service recovery remain open.

### AirLLM Marketplace readiness propagation — 2026-12-02

Completing the optional AirLLM Marketplace setup now broadcasts a renderer-only
`skai:airllm-status-updated` invalidation event. Settings, Model Library, and
Marketplace model search re-read the Agent Host readiness response while
mounted, so the opt-in provider and model catalog become available without a
route reload. The Agent Host remains authoritative; the event never carries
credentials or runtime details.

### AirLLM optional-runtime lifecycle — 2026-12-02

Installed & updates now gives the optional AirLLM runtime a guarded Remove
action. The host refuses removal while setup is active, while a chat/coding/
subagent setting still depends on AirLLM, or while automatic fallback is on.
The managed-folder check refuses links/reparse points and removes only Skai's
isolated Python environment; model weights, cache files, and settings remain
untouched. This keeps AirLLM a reversible Marketplace option rather than a
sticky built-in dependency.
