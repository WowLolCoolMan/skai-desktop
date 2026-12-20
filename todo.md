# Skai Desktop: execution backlog and evidence

<!-- work-gate: OPEN -->

**Work gate: OPEN for isolated SKAI-101, SKAI-201, and SKAI-301 implementation and testing.** Use an isolated checkout and a pinned candidate. The documented evidence and isolation requirements still apply. The maintainer explicitly opened Companion/Voice and app-wide workflows for isolated work on 2026-12-16. Live device and release acceptance still require separate approval. This is not authorization for release, branch cleanup, live microphone use, or work in real profiles. [Contributor and agent rules](AGENTS.md) apply.

Gate reopening record: 2026-12-14 | Maintainer-approved | https://github.com/WowLolCoolMan/skai-desktop/pull/38

DOC-03 evidence: [standalone docs check](https://github.com/WowLolCoolMan/skai-desktop/pull/39) is required on main by [ruleset 29538825](https://github.com/WowLolCoolMan/skai-desktop/rules/29538825), scoped to GitHub Actions without bypass. An open, conflict-free [reopening PR](https://github.com/WowLolCoolMan/skai-desktop/pull/40) was blocked while its [required check failed](https://github.com/WowLolCoolMan/skai-desktop/actions/runs/49442625701/job/152195641924) for a missing reopening record. The docs validator checks record format; the maintainer approval itself was recorded separately.

| ID | Order | State | Owner | Definition of done |
|---|---:|---|---|---|
| DOC-01 | 0 | Done | Docs maintainer | Clean README; all agent entry points agree; one active backlog; historical snapshots labeled; automated links/index check green. |
| DOC-02 | 0 | Reviewed; cleanup deferred | Repo maintainer | Reconcile tracked changes, long-lived branches/worktrees and open PRs against exact main; keep unique work and produce a reviewed branch disposition list. |
| DOC-03 | 0 | Done | Repo maintainer | Docs-only PR accepted and docs check required by maintainer; approval and date recorded here before reopening feature work. |
| SKAI-101 | 1 | Ready | Release and Chat/Coding QA | One pinned Windows build passes real local Chat, a tiny approved Coding edit, cancel/retry, and no writes outside the disposable project. |
| SKAI-201 | 2 | Open for isolated work | Companion and Voice QA | Same build passes user-start local two-way voice and optional genuine blocked-question popup, with scoped answer and no implicit approval. |
| SKAI-301 | 3 | Open for isolated work | App-wide workflow QA | Same build passes app-wide keyboard/compact layouts and maintainer walkthrough; visible issues logged against real routes. |

**Task record (for any new ID or proof update):** ID and user outcome; owner/state; baseline and allowed files; acceptance steps; date, exact command/exit and artifact identity; evidence grade; blockers/next action. An item is only Done when it meets the proof declared here. One task record, not competing checklists.

**Merged-doc baseline:** `d77ab1c4` (PR #38); standalone check added at `caf0855d` (PR #39). Repository inventory reviewed for DOC-02; preserve dirty, divergent, missing and stale worktrees, and keep cleanup separate. The audit below is a dated observation, not the latest GitHub release.

**Audit date:** December 14, 2026 (Windows). **Workspace:** app manifest 0.1.6, local Git HEAD `4ecec91cd99743bf7814617ef7ee5cd12ff69dde` plus existing working changes. This is not a release claim. Remote Marketplace fix `727111229ad02f2932349dbfcf091b324c9ee216`, the packaged b97 renderer, and the local compiled renderer snapshot are separate inputs. A passing test on one does not certify another.

**Evidence grades:** **LIVE** = observed on a real app/runtime, with the named scope only; **MOUNTED** = actual desktop UI rendered with an inert backend; **FIXTURE** = deterministic data, injected adapters or source contract; **FAIL** = an observed failing check, not necessarily a confirmed user-visible defect; **BLOCKED** = named prerequisite missing; **NOT RUN** = no qualifying evidence. Different grades are not interchangeable. Keep this file current with source SHA, renderer/Host hashes, exact command, output, and a reproduction for every result. Do not promote a checkpoint because a neighboring feature passed.

**SKAI-301 — OpenCode workspace refresh (in progress).** Owner: workspace UI.
Baseline: 14297d4c3ae5319307a09b61fb9f3b963c59382c. Scope: shared workspace
styles, Chat transcript following, Coding diff summaries, Appearance controls, third-party notices
and user guide. Preserve Skai navigation, providers, custom features and
permissions. Acceptance: clear compact and wide layouts, manual scroll stays
put during streaming, jump to latest works, and diff counts match visible
hunks. TypeScript compilation and a Vite 8.3.8 renderer build passed with the existing local dependencies
(TypeScript 7.0.2, local React types differ from the lock). The exact locked
build and native walkthrough remain open. Evidence grade: FIXTURE/source
inspection and static compilation. The upstream OpenCode sources are pinned
in [third-party notices](docs/THIRD_PARTY_NOTICES.md).
## Current review checkpoint (2026-12-16)

**Not ready to publish.** The Windows x64 portable candidate for source tree `434ab64cb41ade9870fe4c73f367693c0434ac87` compiled and passed independent static verification. It has not been launched. **Ready** in SKAI-101 means eligible for isolated QA, not accepted. The three SKAI completion gates remain unchanged. The existing audit below is historical where it names an older tree or candidate. For later evidence grades and the signed upgrade gate, see [release readiness](docs/operations/RELEASE_READINESS.md).

**Windows signing integration (2026-12-16):** SKAI-101 remains Ready, owned by Release and Chat/Coding QA. Review baseline
`0f0753cd`; keep the checkout-bound provenance finalizer and avoid PowerShell's
reserved `$Host` variable. **FIXTURE PASS:** `node scripts/audit-release-workflow.cjs`,
`node scripts/check-project-docs.cjs`, `git diff --check`, and 28 release/provenance
fixtures (including wrong checkout, missing finalizer and reserved-variable rejection).
See the [release guide](docs/operations/RELEASING.md) for focused commands. Native signing
and installation remain NOT RUN; no release approval implied.

**SKAI-101 — Candidate signing-mode evidence (2026-12-16).** Release QA, isolated
baseline `9afd38a7`. Scope: release workflow, candidate sealer and audit, focused
tests, release guide and this record. Check both valid modes, reject conflicting
flags and an unsigned summary in a signed receipt before sealing or verification.
**FIXTURE:** Baseline accepted a signed receipt with the unsigned warning. The
[focused candidate tests](docs/operations/RELEASING.md) passed 30/30 (exit 0)
after the fix, as did the workflow audit, docs and diff checks. Release QA must
still verify real signatures, updates and Windows acceptance (NOT RUN).

**SKAI-101 — Windows signed-feed acceptance (2026-12-18).** Release QA,
baseline `59032a03`. The loopback smoke uses a synthetic, unsigned baseline
and does not prove signed upgrade or recovery. The workflow
label and [signed-feed acceptance record](docs/operations/ROLLING_UPDATES.md#windows-signed-feed-acceptance-record)
keep the evidence separate. Signed lifecycle **NOT RUN**: Release QA needs
an approved signing identity, exact signed bootstrap/candidate and recovery
installers, and a staging feed before native verification.

**Isolated workflow checkpoint (2026-12-16):** SKAI-301, workspace and setup QA, baseline
6faef757. Mounted synthetic tests show the Home mode menu keeps focus while Coding
hydrates a saved split (1360 and 1024 widths), and reject previous-endpoint inventory
responses while preserving fresh mixed-runtime rows and actionable retry. No live model,
native Windows, or maintainer walkthrough acceptance is implied.

**Linux AppImage packaging rehearsal (SKAI-301):** A separate manual, main-only workflow is available for packaging and metadata proof without making the image downloadable. See [Development & QA](docs/DEVELOPMENT_AND_QA.md#linux-appimage-rehearsal). **NOT RUN** for this change; lifecycle evidence still requires a separate isolated test.

## 1. Reliable Chat and Coding first

| Surface | Evidence now and limits | Remaining work and definition of done |
|---|---|---|
| Chat → Coding → Chat | **MOUNTED PASS** on the b97 packaged renderer in a hidden disposable Electron fixture: one greeting, zero task writes; one Coding plan for the selected project; return to the same Chat with its original reply and send another Chat request with zero task writes. Host deliberately denied the Coding plan. | Replay on the exact release candidate and then run a normal local Chat and one approved, real one-file Coding task. Validate actual contents on disk, no other file changed, correct model/endpoint, clear result in the thread. |
| Chat streaming, Stop, Retry | **MOUNTED PASS** on a separate compiled renderer snapshot: real partial displayed, Stop cancelled the exact operation, late success was hidden and not persisted, visible Retry sent exactly one request using the original prompt and local route. The cross-thread A→B fixture also gated late A content, preserved B, retained A once and retried A once. | Carry both tests to one pinned renderer, then repeat using an actual local model and normal method of launch in an isolated test account. Time first chunk, actual end, Stop-to-silence and visible error recovery. Include long response, stale output, malformed stream, model restart and empty reply. |
| Attachments, drafts, history, local routing and attribution | **FIXTURE PASS** from Chat hooks: original image attachment survives explicit retry; A/B drafts do not leak; requested/actual route attribution; remote route rejected when local-only. | On the candidate, send text + attachment, switch threads, restart and verify drafts/history. Test PDF/text/image extraction, unsupported file and explicit local/cloud controls; no implicit cloud fallback. Test import/export with synthetic profiles only. |
| Coding permissions, approval, cancellation, recovery | **FIXTURE PASS** for per-task approve/deny/cancel/retry, project and terminal scope, editor and save scope. Coding replay passed 16 cases, including duplicate runs, wrong project, stale evidence and false completion. **NOT RUN** full native approval→execute→write→restart flow. | Use a disposable non-Git project first, then a disposable Git project. Deny once and verify no changes; approve the exact action; create one harmless file; stop during a second task; restart. Show task ID, model, measured evidence, patch and audit log. Out-of-scope paths must remain untouched. Test missing model, stale project permission, failure/retry and applied-only-to-current-thread behavior. |
| Coding timing and split layout | **FIXTURE PASS** timing and renderer contracts on `2b0d2947`. **MOUNTED:** closing the split from Workspace options dropped focus in the baseline fixture (2/2); the fix focuses Restore split when saved panes are available and Open Editor otherwise (2/2). | Replay on the exact packaged build with `UI_MATRIX_EXERCISE_CODING_PANELS=1`; verify keyboard focus, the selected preset and saved layout. The isolated renderer fixture did not launch the app or use a real profile. |
| Git/GitHub, terminal, editor/Monaco, project files | **FIXTURE PASS** project/terminal/editor scoping. Live GitHub sign-in, list, clone and open not proven on current candidate. Earlier permission-error patch was separate. | Test normal Git and non-Git projects, explicit Git setup, permission error vs signed-out, sign-in/list/clone in an approved test repo, editor dirty buffer and save, resize/close/reopen split, terminal scope and close. Reader actions must not run guessed commands. |

**SKAI-101 · Outgoing Chat owner on project handoff · 2026-12-17.** Owner: Chat/Coding QA;
baseline `9afd38a7d94ec81fccbec010283129d55a30e3f1`, replay `6262d24b9da7acc0387710b470a9dc9a03652b08`. Scope: workspace session hook,
focused test and QA docs. **FIXTURE:** `node --test scripts/test-chat-project-handoff.mjs`
exited 1 on baseline (3 of 6 failures) and 0 with the fix (6 of 6). Combined with
`scripts/test-navigation-ownership.mjs`, 12 of 12 passed. Existing project threads
are reused, and Back and the original Chat tab keep the verified draft owner.
The adjacent model-attribution source check already exits 1 on the identical
ChatPage rekey assertion at baseline. Mounted draft and attachment recovery,
native Windows and live release acceptance remain NOT RUN. See the
[handoff regression](docs/DEVELOPMENT_AND_QA.md#chat-to-project-handoff-regression-skai-101).

### Build and runtime gate

- **LIVE, limited:** the regular app was previously opened after providing Node and .NET on the launcher process PATH. That does not prove the normal `Run Skai` path reliably finds the Host on clean Windows. Earlier `spawn dotnet ENOENT` was launcher-specific; rerun from the real entry point, recording process PATH and packaged Host identity without changing machine-wide PATH.
- **BLOCKED / partial:** the full local source tree at `72711122` extracted cleanly; desktop lock SHA-256 `2E8DAC51009915B557A38BB4F45B1EC8E0197D9157EAEC1987A86B9C111EBAF1` matches the populated desktop donor, but matching lockfiles alone do not prove a complete dependency tree. Verify every required installed version/OS binary, build TypeScript/Vite from pinned source, build/package the exact Host, and hash the result. Do not claim a new package based on the old frozen artifact.
- **FIXTURE PASS:** Host client fake stdio/progress, updater policy/manager and replay checks. **NOT RUN:** same-candidate native launcher/Host with no real profile, clean installer, upgrade, uninstall/keep-data, Windows ARM if supported, actual Linux/GPU and tray/compositor matrix. Require clean installs, checksums, no unintended auto-update or data migration, and shared package identity across all walkthroughs. Don't install or uninstall on the everyday machine as an audit shortcut.
- **Authorization/containment:** earlier approved live voice setup was specifically disposable Windows; no verifiably isolated Windows guest was available. The mounted fixtures use denied device permissions and inert ports. For live model/Host tests, prove disposable profile, dedicated model-store and loopback listener, scoped project, no outside writes/egress, and no connection to the ordinary Ollama. Record a blocker rather than falling back to an everyday session.

## 2. Voice, Companion and blocked-work calls

**SKAI-201 / Synchronous call termination.** Companion voice QA, isolated
base `081e2afd` plus the exact greeting and disposal precursor tree
`49f0243eb178bf9cc49620895c08d885d01bd823`. The [synchronous termination fixture](docs/DEVELOPMENT_AND_QA.md#companion-synchronous-termination-fixture-skai-201)
failed 9/9 on that precursor (exit 1). **FIXTURE PASS:** 24/24 runner results
(exit 0) across startup/termination, greeting, cleanup, capture and readiness.
An attached session's ownership takes precedence over the displayed status,
and reentrant cancellation cannot resume ringing or reopen a terminated
attempt. No live audio or Host reservation was used.

**SKAI-201 / Disposal fault and exact lease reconciliation.** Companion voice
QA, isolated baseline `589b8213`. The [fault fixture](docs/DEVELOPMENT_AND_QA.md#companion-disposal-fault-fixture-skai-201)
failed 3/3 on unchanged source (exit 1), then passed 3/3. A thrown disposer
no longer skips the old lease release, and release confirmation cannot
mistake unconfirmed audio cleanup for a redial-ready session. Stale events
stay fenced and fault messages omit external exception text. **FIXTURE
PASS:** 15/15 runner results across six voice files (exit 0); no live
devices or real lease bridge used.

**SKAI-201 / capture-loss teardown (2026-12-16, Companion voice QA).**
Baseline `9afd38a7`; scope: shared Support native capture and session, Companion
call adapter, voice fixtures and QA guide. **FIXTURE:** with the new regression
on the unchanged baseline, 7/8 cases failed (exit 1); the patched session
passed 8/8 (exit 0) using `node --experimental-loader ./scripts/companion-call-ts-loader.mjs --test scripts/test-companion-capture-loss.ts`.
Terminal loss stops the owned input and recognizer and reconciles the
injected lease. No live model, headset or Windows acceptance; the Companion
call entry and real streaming recognition remain unconnected.

**SKAI-201 / Greeting completion deadline.** Companion voice QA, isolated
baseline `f9205b6b`. The [call-session fixtures](docs/DEVELOPMENT_AND_QA.md#companion-greeting-completion-fixture-skai-201)
first failed in both suites (exit 1; stalled playback remained in greeting).
**FIXTURE PASS:** greeting timeout stops playback without opening the mic,
holds redial until lease release is confirmed, and rejects late events from
old attempts. Both focused suites and the five-file voice run passed
(exit 0, 12 runner results). Live audio and the real reservation bridge
remain unverified.

**SKAI-201 / Companion workspace notebook.** Isolated main baseline
`03d24daf` (original notebook review `dfc1407e`). Scope: Companion Workspace
tab, session-only notebook, title-only project source choices, and guide.
**FIXTURE PASS:** 41 focused notebook, identity, and scoped-question checks,
desktop typecheck, docs and diff checks. **MOUNTED PASS:** nine synthetic
browser checks at 1024x768 against the named workspace and existing
Companion page. A temporarily unavailable thread formerly restored a hidden
unsubmitted excerpt and review; the shared form now discards both. Explicit
grant removal purges that project's lesson and proposal, and regrant does not
resurrect them. Current title, redacted question preview, access epochs and
history rules remain separate and unchanged. This is not Host/model, native
app, durable storage, automatic thread access, or background operation
evidence. A bounded persistent store and a separately approved scheduler
remain future gates for Always Active.

| Surface | Evidence today | Finish line |
|---|---|---|
| Marketplace speech prerequisites | **LIVE install evidence:** Whisper large-v3 and Kokoro were installed with receipts; Gemma 4 12B was installed as an Ollama model through Marketplace. This does not prove live recognition, synthesis or natural turn-taking. | Confirm each exact engine ID against native capabilities and run a short invented WAV in a verified local environment, then a user-started live call. Record latency and model identity. |
| Ring, pickup, hang-up, mute | **FIXTURE PASS**, staged separately: ring until actual readiness, one pickup, hang-up after end/error, stale callbacks fenced and bounded cleanup. Current Companion Settings still has an unavailable call state; no claim that these staged sounds are in the installed app. | Mount lifecycle against real local readiness. Test no mic on mount, only start after explicit user action, duplicate click, deny, missing model, headset disconnect, mute and hang-up; no stuck capture. |
| Voice turn-taking/interrupt | **MOUNTED rehearsal**: hidden Chromium with generated audio, muted playback and simulated speech/model responses; two turns, one drained reply retained, manual interruption stopped the second. Eight injected lifecycle checks include rapid redial and unplug/replug. **NOT RUN** actual mic, speaker, acoustic echo, barge-in latency, natural dialogue or AMD workload contention. | Measure real headset and speaker latency, echo/backchannels and leakage. Separate manual interrupt from automatic barge-in. Conversation should continue without voice interruptions cancelling an approved background coding job. |
| Companion calls on blocked work | **FIXTURE PASS** four adapter cases: duplicate suppressed; new revision accepted; non-awaiting tasks rejected; denied project rejected. Not wired into actual task lifecycle or a real popup. Answer is navigation, not approval. | Map trusted, genuinely waiting Chat/Coding/project/task states to a single offer. Show exact blocking question and source; DND, dismiss and expiry leave task paused. Only an explicit answer/approval for that question can restart that task. Verify across workspace switches and restart with two concurrent tasks. |
| Omni plus separate worker | **FIXTURE ONLY** transport/role checks. No Windows native realtime model run, simultaneous voice + Coding, live image input or GPU pressure measurement. | Verify pinned supported runtime on the target Windows machine, warm a small voice model; keep the user's Coding model independent. Use Model Fit before admitting worker, show deferred work and no silent cloud/model swap. Explicitly label unsupported image input/output per runtime; separate image generation from description. |
| Companion identity, Personas, optional Therapist | User-facing surfaces and separate scratch behavior exist, but no full current-candidate separation/retention/permission proof. | Distinguish Companion name and human profile, keep Therapist opt-in/removable and clearly non-clinical, no silent personal-profile access or cloud transfer. Test setup, restart, delete/export, model boundaries, local-only behavior and response quality with fictional data. |

**SKAI-201: blocked-thread incoming call boundary (2026-12-16).** Base
`dfc1407e`; Companion and Voice QA. **FIXTURE PASS:** 21 scoped cases in
`scripts/test-companion-blocker-calls.ts` via the Companion TS loader. The
injected offer/session limits notices, revalidates the exact grant/run/thread
and need at Answer and review, and ends or discards drafts on revocation,
resolution, interruption and timeout. Existing in-app notices are clearly
text-only, do not preview private question text, and clear shown text and late journal reads when project access changes. **BLOCKED** for the
cross-app Discord-style popup: no authenticated current blocked-thread
publisher, verified leased two-way voice or dedicated main-process call popup
is registered. Implement those gates and prove accessible native ring, pickup,
decline and hangup before advertising incoming calls.

## 3. App-wide UI polish and workflow completeness

- [ ] **Exact installed build identity:** Advanced diagnostics surfaces the renderer-declared version separately from unknown commit/package and unverified installation. Connect a trusted artifact receipt and verify it against the executable the user opened before using this screen to certify Run Skai or a release.

Audit both narrow and wide windows and keyboard-only paths. Every page needs a readable default, purposeful loading/empty/error/blocked/completed states, focus restoration, accessible controls, consistent spacing and GitHub Dark after restart. The maintainer reviews the same app build hands-on; hidden captures are supporting evidence, not sign-off.

- [ ] **Global shell:** navigation and back/forward restore the right workspace; settings gear left of avatar/name/status and a single Call/Hang up action on the right; call availability must be truthful; check sidebar compact mode, titlebar drag regions, screen scaling, startup readiness and skeletons instead of fake empty history.
- [ ] **Chat/Coding layout:** separate modes cleanly, seed no diagnostics in the wrong thread, a single split open by default only in saved, project-bound Coder threads; single-pane Chat and projectless Coding; explicit close persists and Editor remains available on demand; preserve pending drafts, scroll and unsaved file changes when closing; run keyboard/drag/close checks at both widths.
- [ ] **Settings/Profile/Themes:** GitHub Dark across the whole app; persist intentional selections and custom avatar/presence; confirm rename, fallback initials, privacy toggles, accessibility contrast, reduced motion and restart.
- [ ] **Skai Support (SKAI-301; Support workspace lane):** isolated renderer work on baseline `6262d24b` with a standalone More / Wellbeing entry and Support-only settings. Reviewed sources identify vetted titles and publishers as non-actionable text. Accept explicit enable, verified local-only text without model switching, private session return/discard, no Persona/Search exposure, legacy link migration, and a dismissible 30-minute foreground-chat reminder. **MOUNTED PASS:** on the same sealed renderer, 29 checks at 1440x900, 29 at 1024x768, and 9 on the missing-model path, using a hidden denied-device fixture and synthetic bridge. Keyboard and non-primary citation gestures never open an external destination; context menus have no citation link target. **FIXTURE PASS:** `node --test scripts/test-skai-support-reminder.mjs scripts/test-skai-support-route.mjs scripts/test-navigation-ownership.mjs scripts/test-support-reviewed-references.mjs` (22/22), `node scripts/test-navigation-matrix.cjs` (736/736), renderer typecheck, and Vite build. Exact native walkthrough and real local inference remain open; no live voice or durable reflection storage is implied.
- [ ] **History, memory, search, attachments and scheduled work:** verify real UX with synthetic records including archive/search/restore, export/import/backups, failed and successful attachments, scoped memory reading and deletion, pause/resume behavior, and safe background notifications. No use of personal history as test data.
- [ ] **Companion display name (SKAI-301; combined identity/privacy lane):** exact testing base `a3ca8d6a`. A saved name follows the in-app Tray, More, search, Quick Actions, Companion and voice preview without changing the human profile, Support or pets. **FIXTURE PASS:** 43 combined checks, including two prior rename failures (invisible filler aliases and searching for the full displayed Open command), exact guard preservation on project notice revocation, and strict/full renderer typecheck. Earlier rename-only mounted evidence covered 35 checks each at 1024x768 and 1440x900 on that different tree; do not transfer it to this combined candidate. The existing project notice remains text-only and does not start a native call.
- [ ] **Pets/onboarding/help/tray:** install/launch with empty test profile and again with existing fixture; verify opt-in, persistence, click-through behavior, disable/cleanup, no-focus-stealing and clear failures; confirm keyboard, screen-reader labels and support links.
- [ ] **Marketplace discovery:** browse/search/filter/pagination for text, voice, image, video, 3D, Skills and MCP. Recognize external installs only by exact runtime/endpoint/variant. Remove Marketplace-only local switch without weakening Chat/Coding Local-only. Test no models, no internet, slow catalogs, canceled install, failed hash, retry and clean removal. Never present a non-removable built-in as installable.
- [ ] **Create:** verify ComfyUI workflows for image, video and 3D with pinned models, save/reopen, preview/playback, input/output identity and history across restart. Distinguish model availability from saved workflow. Verify runtime unavailable, incomplete outputs, concurrent jobs and stop. Later music/cutout support stays labeled until proven.
  - **FIXTURE PASS (SKAI-301, Create receipt slice; baseline `6faef757`):** `node --test scripts/test-create-generation-receipts.cjs` failed 5/7 before the fix and passed 7/7 after it. Queued Video keeps its ComfyUI graph without replacing saved Image preferences; empty, missing or non-array output fails without history writes. Real generation, per-tool draft restoration after restart, and late-start cancellation remain open.
  - **FIXTURE PASS (SKAI-301, shared Create cancellation; after receipt slice):** `node --test scripts/test-create-startup-cancel.cjs` verifies an early Stop waits for the same Host operation ID, guards shared Image/Video/3D work, and suppresses abandoned output. Rejected/unconfirmed stops stay visible; no real Host cancellation, vendor output cleanup, or native device tests were run.
- [ ] **Compare, Benchmarks and Model Fit:** 2 default, maximum 4, swap/rerun one with original prompt intact; show timings and route; display measured vs estimated fit honestly; prove actual CPU/GPU/RAM use and pressure under concurrent voice/worker/generation. Keep opt-in stronger fallback scoped to only a blocked step. No silent swaps and no claiming quality from throughput alone.
- [ ] **Skills/MCP/ARTEX:** distinguish reviewed installable items from built-ins and external links; provenance and scopes visible before installation; untrusted operations never run during preview; behavior after disable/remove and denied approval. Preserve existing ARTEX backlog below.
- [ ] **Platform/distribution and integrations:** Windows/native launch, updates, release feeds, recovery and Linux windowing require separate real checks. GitHub uses a disposable repo; note unsupported features explicitly. Unity/Unreal workflow integration, remote pairing and other game-project features are roadmap items, not currently proven app capability.

## Evidence commands run in this audit

Node `24.20.0`, current Windows working tree, not a clean release artifact. Root batch: **13 passed, 1 failed**. Commands are `node scripts/<name>` unless noted.

- Passed: `test-agent-host-client.cjs`, `test-chat-model-attribution.cjs`, `test-chat-run-activity-contract.cjs`, `test-coding-editor-scope.cjs`, `test-coding-project-save-scope.cjs`, `test-coding-project-scope.cjs`, `test-coding-terminal-scope.cjs`, `test-task-timing-contract.cjs`, `test-update-policy.cjs`, `test-update-manager.cjs`, `test-marketplace-artex-link.cjs`, `test-artex-scope-contract.cjs`, `test-artex-capability-contract.cjs`.
- Failed: `test-task-timing-renderer-contract.cjs` (see Coding timing).
- Earlier separate run: `test-coding-run-output-replay.cjs` with a fresh explicit fixture root, **16 replay cases passed**. Passing separate replay does not change the root batch count.
- Evidence retained under the project's ignored audit scratch directories. It contains synthetic data and local logs, not a dependency of this tracked TODO.

## Focused audit: Marketplace, Create, Compare and Benchmark

**15 offline scripts: 13 passed, 2 failed.** Commands are `node scripts/<name>.cjs`. Passed: `test-marketplace-mcp-review`, `test-model-discovery-contract`, `test-model-discovery-scope`, `test-model-discovery-race`, `test-model-pull-scope`, `test-model-fit-settings-contract`, `test-image-generation-scope`, `test-comfy-history-offline`, `test-benchmark-host-environment`, `test-benchmark-identity`, `test-benchmark-measurement`, `test-benchmark-presentation`, and `test-benchmark-preview-server`. These verify scoped local behavior, not live installation, generation or hardware throughput.

| Finding | Why / how to finish |
|---|---|
| **FAIL** Marketplace starter contract | `test-marketplace-starter-contract.cjs` still expects “RECOMMENDED FOR THIS PC”; the discover UI now says “Get started” / “Browse by task.” Replace stale copy assertion with behavior checks, preserving unknown-vs-measured fit, then rerun remaining assertions. |
| **FAIL** Benchmark launch contract | `test-benchmark-launch.cjs` expects the old unguarded URL comparison. Source now checks for a non-null supplied URL first. Test actual accepted/missing/mismatched URL behavior against an isolated launch guard; don't suppress the assertion or assume the exact semantics are correct. |
| **MISSING** Pagination and 3–4 model Compare | Model results render the visible array without page-size controls; Compare source has two model selectors only. Add 12/24/48 results per page and keyboard paging; implement max four slots with 2 default, fixed prompt, rerun one slot, preserve history and fit/serial scheduling. Verify on the mounted candidate. |
| **NOT RUN** Video and 3D Marketplace + live Create | No dedicated Video/3D listing identified in current Marketplace source. Image generation scope and offline history were tested, not Comfy execution. Ship WAN/Trellis paths only when install→generate→reopen→remove works with exact workflow/model/run receipts. |

## Focused audit: Shell, Settings, UI and Pets

**14 offline checks passed; design token audit failed; full desktop typecheck was not established by this lane.** Passes: window-state, Linux windowing, theme files (20 fixture groups), tray contract, settings performance, and nine Pets checks (state store, injected lifecycle, injected runtime/IPC, restart, preference sync, renderer, bounds, display recovery, animation assets). This is not native launch, real display/scale, real profile or visual sign-off.

- **FAIL** `node scripts/audit-theme-tokens.cjs` reported four literal font sizes and six literal radii in `apps/desktop/src/design-system/workspace.css`. Replace real typography/radius literals with theme tokens; check whether intended percentages belong to a sanctioned circle token or the lint rule is overbroad. Rerun the gate and compare visual output; do not disable the audit.
- **PASS using explicit compiler:** npm alias failed to resolve `tsc` in the UI audit shell; `node apps/desktop/node_modules/typescript/bin/tsc --project apps/desktop/tsconfig.json --noEmit` exited 0 in the current checkout. Repeat from pinned clean source before claiming candidate build success.
- **NOT RUN** actual keyboard/focus/screen-reader, narrow/wide reflow, profile settings/rename/avatar/presence persistence, session-tabs retention and live tray/Pets. Add explicit interactions asserting route and state persistence, then run them on one disposable packaged candidate. Keep user sign-off open.

## Mounted navigation sweep: 19 screen URLs at two widths

**37 of 38 direct-entry checks reached the requested route** on the existing 282-file renderer snapshot (manifest `04a6f969…abe1d`), in hidden Electron with a disposable profile and inert bridge. Tested Chat, Projects, Coding, Settings, Models, Compare, Images, Video, Marketplace, Terminal, Memory, Usage, Scheduled, Onboarding, Search, Pets, Voice Workbench, Companion, and Personas at 1024 and 1440 pixels. All rendered a non-empty UI without observed crashes, JS errors, task mutations or microphone requests. This verifies entry, not the buttons or backend inside each page; Benchmark is a separate visible entry/subview and was not verified by the direct-route matrix.

**WARN / route mismatch:** Login-free fixture, same saved browser/session state shared across both width passes: direct `/chat` after the first traversal opened Projects at 1440, while first-pass `/chat` reached Chat. This is not proven to be a width problem. A likely source path is `useWorkspaceSessionTabs.ts` restoring an active Coding tab/project while the requested route is Chat. Reproduce on a pinned build at one size with an explicit saved Coding tab, then distinguish default launch restore vs explicitly requested Chat; make explicit Chat win if intended. Retest both fresh and persisted cases and ensure the prior Chat draft survives. Global Chat button navigation already passed a separate fixture.

## Focused audit: Voice, Companion and local support

**Nine deterministic source/injected suites passed:** Companion call/session/chat, Host urgent-question contract, incoming-call policy, Support voice session/controller, Companion turn controller, voice activity and memory search scope. Reflection memory browser test **BLOCKED** at import (`Cannot find module 'playwright'`); no browser support behavior inferred. Use the checked-in Support/Companion TS loaders with Node's strip-types flag where the source imports lack extensions.

- **Confirmed missing wiring:** idle ProfileDock call button opens Companion voice settings, not a call. Hang-up is registered by the mounted Support persona voice surface, not Companion. Wire the distinct UI entry points to a real ready local session, with settings for unavailable prerequisites.
- **Confirmed missing engine registration:** existing Support voice surface requires streaming local Moonshine + installed/available Kokoro. Default Moonshine adapter explicitly returns unavailable; the installed Whisper marker does not satisfy that check. Register and verify the intended local STT adapter or implement an explicitly named alternate readiness path; do not report calls ready just because Whisper installed.
- **Confirmed feature gap:** incoming blocked-work Open question opens a Companion text notice; no call actually starts and no task resumes or gains approval. Keep that safe behavior until a functioning, explicitly accepted call path and separate task-answer grant are proven.
- **Confirmed navigation gap:** Companion has its own route, but Therapist/Support remains a special Personas ID; separate opt-in shortcut, local protected storage, user review of any import and working reset/delete/export remain open. Never silently seed it from personal conversation history.

## Repository hygiene checkpoint: December 14, 2026

- Read-only GitHub check: default branch `main` at `727111229ad02f2932349dbfcf091b324c9ee216`, 13 branch heads including main. Local inventory before this docs pass: 54 local branches, 53 registered worktrees and 112 tracked Markdown files. Many docs are subordinate references, not competing sources of live status.
- Two remote Codex branch tips were already ancestors of main: `codex/chat-ui-ci-20261206` and `codex/release-v0.1.6`. Those are cleanup candidates only after checking linked PRs/worktrees and any uncommitted work. `codex/project-cleanup`, `codex/revision-4-ui`, and the eight Dependabot tips were not ancestors of main. Non-ancestry does not prove each change is new; compare patches and PR dispositions before moving or closing anything.
- Next: review open PRs, GitHub required checks/branch protection and active worktrees; give every non-main tip a named disposition (merge scoped work, preserve, or retire with proof). Do not bulk-delete, bulk-merge or switch the dirty local checkout. This audit made no GitHub changes.

## Finish order and go/no-go

1. Pin and build one Windows candidate. Replay all P1 regressions on that binary; then get a live local Chat and a single safe Coding file edit on the same candidate. Document any exact requirement still blocked.
2. On that build, a real user-started local call and exercised blocked-work notification. No background mic. Verify pause, dismissal, receipt and scoped resume without granting anything silently.
3. Walk every visible page on that same build at normal and compact sizes, then have the maintainer validate it in person. A release also needs clean install/upgrade, restart, persistence, no regressions, and a rollback path.

## ARTEX integration follow-up

- Add first-class instance configuration and health checks, including authenticated HTTPS instances and a clearly labeled loopback default.
- Design a reviewed install/update/remove flow for ARTEX's Docker/PostgreSQL stack; pin versions and verify upstream release checksums/provenance before offering managed installation.
- Review ARTEX API/MCP capabilities and authentication before exposing any data or task actions inside Skai. Keep testing actions outside Skai until scope, authorization, approval, and audit controls can be represented and enforced end to end.
- Review AGPL-3.0 implications before bundling, modifying, or redistributing ARTEX components.
- Add Marketplace UI coverage for the External apps tab, ARTEX details, and the loopback-only open action.

## SKAI-101 mounted Coding split evidence

**SKAI-101 · Coding split layout · 2026-12-15 · Chat/Coding QA · MOUNTED, live proof pending.**
Against 59a13928, the renderer CSS gives an active task its own bounded scroll area.
With Editor open and a rejected synthetic send, the message viewport grew from 28 to 143 px
at 1024×768 and 103 to 212 px at 1440×900. Desktop TypeScript and Vite build passed.
See [split regression](docs/DEVELOPMENT_AND_QA.md#coding-split-regression-skai-101).
Release QA still needs the pinned Windows build, real Chat and disposable-project Coding proof.
The initial layout slice had a disabled last-tab close button. See the follow-up for the fixed behavior.

**SKAI-101 last Editor close follow-up:** Last-tab X now uses Close split without removing the
retained pane page or changing file state. In the inert mounted fixture, clicking it at
1024×768 and 1440×900 restored the chat-only layout with the draft intact, and Editor reopened.
Space also closed it at 1440×900. The Editor options menu now uses the same hide-split path for the last pane. The inert Windows workflow retains a synthetic dirty Monaco buffer, separate Coding chat draft, and the same visible message after close/reopen. It does not save a file or run a task. Native typing, actual local inference and edits, and installed-build acceptance remain pending.

**SKAI-101 · Composer Plan navigation · FIXTURE:** Standalone Plan now directs to Projects, while project Plan opens the scoped review form. Keyboard and command contract tested; mounted visual acceptance remains pending.

## Windows acceptance review

**SKAI-201 · Voice microphone check sequencing · isolated candidate, 2026-12-16.**
Owner: Voice QA. Baseline `bcfa134d2d7ca78bdf3a1d71e394175178f5f803`.
Scope: VoiceSetupGuide, synthetic callback regression, this record. Acceptance:
passive checks cannot replace explicit results; late capture tracks are stopped.
Live device acceptance remains separately gated.
FIXTURE: `node scripts/test-voice-mic-race.cjs` passed 6/6; baseline with
`SKAI_BASELINE=1` failed 5/6 as expected. Desktop typecheck, theme audit,
docs check and diff check passed. No real microphone or app was used.

See [Windows candidate acceptance](docs/WINDOWS_CANDIDATE_ACCEPTANCE.md). Keep SKAI-101 open until real local acceptance. Mounted fixtures and unrelated CI are not live acceptance. Native Windows contrast and toolbar synchronization must pass on the exact artifact. The personal launcher and live provider remain unverified.

**SKAI-301 · Marketplace search recovery · FIXTURE:** Isolated candidate covers
stale search ownership, clear/re-entry, cancellation and reviewed Gemma download
disclosure. TypeScript and cached Windows Agent Host build pass. Live catalog,
download, installed digest and native acceptance remain unverified.

**SKAI-301 · SkaiFall geometry · FIXTURE:** The isolated coordinate helper has
synthetic bounds and stale-target checks. Native sharing and consent remain
unverified. Keep the app-wide acceptance gate open.

**SKAI-201: Voice Setup keyboard focus and announcements (2026-12-16).**
Owner: Voice QA. Baseline: `9afd38a7`. Scope: VoiceSetupGuide, three voice
fixtures and the user guide. FIXTURE: the interim focus patch lost prerequisite
error announcements. `node --test scripts/test-voice-setup-status.cjs` failed
on that patch (exit 1, empty status) and passed after repair (exit 0): one
status region, steps 1-5, concurrent errors, one mic outcome and no stale replay.
`node scripts/test-voice-focus.cjs` (5/5) and `node --test scripts/test-voice-mic-race.cjs`
(6/6) exited 0. Mounted keyboard behavior, real screen reader output, live
devices and calls remain unverified; keep SKAI-201 open for isolated acceptance.
