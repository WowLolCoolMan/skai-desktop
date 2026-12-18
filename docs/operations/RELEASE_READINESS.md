# Skai Desktop release readiness

[GitHub Releases](https://github.com/WowLolCoolMan/skai-desktop/releases) lists
[v0.1.6](https://github.com/WowLolCoolMan/skai-desktop/releases/tag/v0.1.6)
as the latest public build. It is an **unsigned test release**, not a
production release. Package and checksum attachments are not evidence of a
trusted Windows signer or a working recovery path.

AirLLM is retired. Historical acceptance entries below describe earlier artifacts only; they do not authorize installation, routing, or removal of existing files. Verify the retirement on the exact release candidate separately.

## Current promotion gate

**Not ready to publish.** Merged source checks and renderer fixtures verify
specific paths, not a shipped product. Pending changes under review are not
part of main or a release. Build and static identity checks on a held Windows
artifact establish neither native launch nor installer, device, or update
acceptance. Direct Ollama and llama.cpp tests do not certify Skai's integration.
Use the exact candidate on each supported platform to meet these gates:

1. **Chat and Coding.** On a clean profile and a returning profile, select a
   working local model, start and stream Chat, stop and retry, attach an
   allowed file, and switch threads without losing draft, scroll, or history.
   Verify model identity and network locality. In Coding, connect a project,
   inspect changes, keep pending work tied to the right thread, and verify
   approval boundaries and failure recovery. Check the native keyboard and
   narrow-window flows. Ring, review, and resume must not interrupt or cross
   wires with the user's own workloads.
2. **Skai Companion workspace.** Provide a real dedicated workspace, distinct
   from pets and ordinary Chat. Verify durable local diary and activity across
   restart, with clear provenance, scope, and controls to review, revoke, and
   delete. Approval proposals must show the exact work and require an explicit
   decision; a readback, note, hangup, or suggestion is not approval. Saving a
   lesson from a thread must be explicit and reviewable, not a silent import of
   history or a grant to execute a workflow. Verify revoked scope stays revoked
   and previously opened content is cleared where applicable.
3. **Always Active and personalization.** Always Active is opt-in: work must be
   useful and bounded, with an explicit Idle or Paused state and no continuous
   thinking. Demonstrate that measured capacity and per-job/daily budgets
   protect foreground work; unknown or pressured capacity should pause, with
   no silent cloud fallback. Show why work ran or stayed idle and how long
   prompt-free telemetry is retained. Keep the Companion's name separate from
   the human profile. Reviewed habits may suggest style or workflow changes;
   adopting an optional tone changes phrasing only, never facts, model quality,
   tool access, approvals, or other safety rules.
4. **Native calls and SkaiFall.** Verify a real local two-way voice call,
   including owned work-blocker prompts, a native Discord-style incoming
   call surface, accept/decline, Do Not Disturb, interruption, device loss,
   and hangup cleanup. A text notice or setup fixture is not call evidence.
   On each call, window sharing starts off; the user selects one app window
   and explicitly starts sharing. Provide a visible Stop that ends sharing
   without ending the call; hangup, revoked permissions, or lost capture also
   stop sharing. Do not share system audio or the whole desktop, resume in
   the background, or expose a window/marker before consent. The current
   SkaiFall in-app guide is not system sharing or cross-app control.
5. **Signed Windows path and release acceptance.** Prove exact candidate
   first-run and native smoke in a disposable environment before any claim
   about the installed app. Separately verify Authenticode and publisher
   identity, clean install, uninstall and profile preservation. Do not assume
   public unsigned v0.1.6 can authenticate a replacement. Prove a manually
   verified signed bootstrap, then an in-app upgrade to a second exact signed
   artifact, including metadata/payload verification, failure recovery and
   rollback with profile data intact. Exercise Linux packaging and platform
   behavior independently. See [in-app update compatibility](ROLLING_UPDATES.md).
   No release date is committed until the exact candidate passes acceptance.

## Source and review boundaries

The current source includes the optional Support route, its active-conversation
30-minute reminder, and a session-only Companion Workspace notebook. Support is
not clinical care. Its reflection entries stay in memory and are not part of
regular chat exports. The Companion display name is a separate local preference.
The notebook does not provide restart persistence or execute approved proposals.

**FIXTURE:** the Chat-to-project handoff and navigation ownership checks cover
the original Chat and project thread identities. Support reminder and route
checks and Companion identity/notebook checks are documented in
[Development & QA](../DEVELOPMENT_AND_QA.md). These checks do not establish
native launch, durable storage, live voice or installed-app acceptance.

**NOT RUN for promotion:** real local provider inference and device interruption
on the exact candidate, durable Companion storage, native SkaiFall window sharing,
signed installer and signed in-app upgrade/recovery. SkaiFall's in-app guidance
is a preview. Optional Colibri and other provider availability must be verified
against the selected local runtime; a catalog entry alone does not establish
an installed or working provider. Public v0.1.6 remains an unsigned test build.

**PACKAGED CI:** Chat/Coding mode separation and menu keyboard recovery passed
at 1024x768 and 1440x900 in the Linux UI matrix for PR #62. Windows packaged
smoke also passed. This is not signed installer or owner-PC acceptance.

## Candidate promotion

Dispatch the release candidate workflow on main. It does not run on tag pushes
and cannot create releases. Download only the sealed candidate from the
approved run and attempt. These are unpublished GitHub Actions artifacts, not necessarily private to repo collaborators or visitors. A partial rerun cannot seal a candidate; rerun all jobs together. Review exact platform signatures,
native install/update/recovery and first-run consent before approving a candidate.
A CI seal alone does not verify Authenticode and is not signature or acceptance evidence.

In a trusted checkout with the intended tag fetched or checked against the
GitHub reference, run:

```bash
node scripts/release-candidate.cjs verify ./release-assets ./trusted-approval.json
```

The independently recorded approval is not the manifest copied from the
download. It pins schema 1, repository, run and attempt (as decimal strings),
commit, tree, version, tag, signed=true and manifestSha256. The verifier checks
the local peeled tag/tree and emits the exact SHA-256 inventory without changing
any files or publishing anything. Verify the remote peeled tag still resolves to the
same source on the canonical WowLolCoolMan/skai-desktop repo, and match the
download's immutable Actions artifact ID, run ID and attempt to the reviewed
records before promotion. Do not publish unsigned candidates. A maintainer
may separately upload those same verified files to a **new** GitHub draft on
the canonical repository after acceptance. Never rebuild or replace an existing
tag, release, or asset. Verify the draft's release and asset IDs and compare
each draft asset byte-for-byte against the approved inventory before publishing;
after publication check the public installer SHA-256 and feed metadata again.
Keep the storefront on hold until then. The candidate receipt need not be
attached to the public release.

## Historical acceptance (December 2026 and earlier)

- Electron renderer typecheck and production build pass.
- The persistent Agent Host builds cleanly and its protocol smoke passes.
- Core tests pass, including AirLLM fallback policy and the pet behavior logic.
- The packaged Windows Electron artifact builds and passes bounded startup smoke, including the host-backed Marketplace catalog/search/install contract and AirLLM worker staging. The unsigned 0.1.4 per-user NSIS installer and `latest.yml` are metadata-verified. The actual `v0.1.3` source tag was built as an unsigned baseline in a disposable worktree; the packaged 0.1.3 and 0.1.4 installers both passed app smoke, 0.1.3 → 0.1.4 upgrade preserved a user-data marker, and uninstall removed app files while preserving user data. Both installers and uninstallers reported `NotSigned`, as expected for local unsigned validation. Installer SHA-256: v0.1.3 `a5a35c7f1e3a0da397cbc6ee658a6f737cdc005e7b40a13fa180d0108751d31a`; rebuilt post-sync v0.1.4 `01d73e4b99f122d0313f2e9ed511d95871c3a41643a5b8e11659997e46d70fe4`.
- One-shot dictation now uses installed local Whisper large-v3 to record/transcribe WebM directly when available (five-minute and 20 MB caps); otherwise it can use the browser's on-device recognition path. Real microphone transcription, cancellation, and device-error acceptance still need a live run.
- `npm run smoke:voice:acceptance` creates a synthetic PCM tone and validates its WAV container, then probes native speech synthesis (Windows SAPI or a supported Linux speech command). It does not validate speech-recognition packs, microphone capture, transcription accuracy, or cancellation. `--require-native-tts` gates synthesis only. The packaged Electron smoke separately probes Chromium's local recognition API and fail-closed unavailable-language path; on the current Windows host it reports `en-US` recognition unavailable while keeping dictation local. Real microphone, spoken-audio accuracy, and cancellation acceptance remain open.
- The Windows smoke gate passed all 22 staged checks on 2026-12-02, including core tests, Electron-only architecture/release audits, packaged companion/AirLLM verification, themes, task replanning, accessibility, and responsive overflow coverage. A fresh packaged accessibility run on 2026-12-03 rechecked all 16 routes with zero WCAG violations, working keyboard landmarks/focus, reduced-motion propagation, 200% text scaling, modal focus wrapping, and model-picker/overflow-menu semantics; only decorative contrast heuristics remained incomplete.
- The latest packaged UI matrix passed on 2026-12-03: 22 routes × 5 supported window sizes with no runtime or layout failures; the prior 4 theme/sidebar-variant pass also remains green. The focused Coding path passed the delayed file-index → Monaco edit → Review diff → save → undo workflow, and the five-run fresh-launch release loop stayed green. Live visual, keyboard, and cross-platform acceptance remain open.
- `npm run check:pet-assets` passed for all 56 eleven-frame strips, exact rest-pose seams, visible motion, eleven-frame blinks, and Blaze's effects; `npm run test:pet` passed wander and attack behavior checks.
- Additional project, conversation, queue, memory, and PDF protocol smokes passed against the isolated Agent Host build.
- The portable Electron artifact now bundles the renderer, Electron runtime, and a self-contained Agent Host; its startup smoke verifies the rendered settings and pet surfaces. AirLLM remains an optional Marketplace runtime: only `airllm/requirements.txt` and `airllm/skai_airllm.py` are staged as the explicit installer seam, developer setup scripts are source-only, Settings hides the provider until dependencies are installed, and no Python dependencies or model weights are pulled into the default artifact profile.
- The Windows x64 NSIS package was built locally in unsigned validation mode on 2026-11-16. Its `latest.yml` was checked against the installer’s actual size and SHA-512, and the packaged startup smoke passed with `electron-updater` and `app-update.yml` staged inside the app.
- Linux x64 Electron artifact and unsigned 0.1.4 AppImage were built in Ubuntu 24.04 on WSL2. The AppImage builder verified `latest-linux.yml` against the artifact. The staged Electron app and the extracted payload from the actual AppImage both passed the packaged UI smoke as an unprivileged user under Xvfb, including Marketplace → Tools → Installed, Percy, MP4 frame sampling, and AirLLM worker staging. The local-feed updater smoke passed both directions: a synthetic 0.1.3 AppImage downloaded and verified the actual 0.1.4 artifact, installed it, retained a profile marker, and reopened 0.1.4; the in-app rollback then restored and relaunched 0.1.3 while preserving the same marker. This is headless WSL acceptance; native Linux desktop/compositor behavior and published-feed behavior remain unverified.
- On 2026-11-22, the published GitHub `latest.yml` and `latest-linux.yml` were fetched over HTTPS. Both advertise version 0.1.4, include SHA-512 and byte-size metadata, and their referenced Windows installer and Linux AppImage returned HTTP 200 with sizes matching the feeds. On 2026-11-23, an isolated WSL2/Xvfb run used the published Linux feed to download, verify, install, and reopen the actual 0.1.4 AppImage from a synthetic 0.1.3 baseline; a disposable profile marker survived. This validates the published Linux update/install path. The published 0.1.4 updater predates the in-app rollback implementation in the current source, so that release cannot exercise rollback.
- Packaged Windows production dependencies are installed from the pinned lockfile; build tools and renderer libraries are no longer shipped as runtime dependencies.
- Automatic update checks, background downloads, progress reporting, a persistent opt-out, retry, verified staging, and an explicit restart action are wired for packaged Windows NSIS and Linux AppImage builds.
- `npm run check:release-readiness` verifies that the release workflow still contains the signing, Windows lifecycle, Linux AppImage, exact-artifact, and updater-metadata gates.
- Packaged artifacts include a versioned executable/Agent Host/AirLLM SHA-256 manifest; the Windows release workflow refreshes and verifies the executable hash after Authenticode signing.
- Electron Settings now has a usable surface for general routing, appearance, model discovery, local voice, local image workflows, agent controls, privacy, storage, updates, and advanced controls.
- The optional companion window supports the built-in and custom pet profiles, position persistence, pointer dragging, keyboard movement, wandering, per-pet idle/walk actions, reduced motion, and hide controls. Blaze has a tested attack sequence and separate fire/impact sprite effects; visual timing and pointer behavior still need live acceptance.
- The current release executes models locally. User-connected remote model routes are an approved direction but remain unavailable until the provider-gateway security and release acceptance plan is complete. Silent cloud fallback is not allowed.

## Hosted evidence

- **Published v0.1.6 packages.** The release was published on 2026-12-06 at 07:11 UTC from tag commit `cae18c0bbed0b618412034721ecebd4ad7a945b9`. The tag run passed exact Windows package startup, accessibility, UI and layout checks, installer upgrade and uninstall, and a local in-app update smoke with an unsigned synthetic baseline. That updater smoke did not verify a trusted publisher, signed staging feed or Windows recovery. Linux x64 passed exact packaged startup and accessibility under Xvfb, AppImage packaging, and AppImage updater metadata verification. The release includes both updater feeds, checksums, Windows installer lifecycle evidence, and an unsigned-test manifest. [Published release](https://github.com/WowLolCoolMan/skai-desktop/releases/tag/v0.1.6) · [Tag run 47620173629](https://github.com/WowLolCoolMan/skai-desktop/actions/runs/47620173629)
- **Later main CI.** The four follow-up Chat and UI commits passed Electron replacement CI at `88dd2e761a0695070fddfdf10b21e3dc4c7935ad`. That run produced zero artifacts. The published packages remain tied to the tag commit above. [Main run 47668975870](https://github.com/WowLolCoolMan/skai-desktop/actions/runs/47668975870)
- [Electron replacement CI run 43728065347](https://github.com/WowLolCoolMan/skai-desktop/actions/runs/43728065347) passed the packaged Linux Electron smoke and Windows Electron smoke on 2026-11-15.

## Documentation site

GitHub Pages is configured to deploy from GitHub Actions. The public site
returned HTTP 200 on 2026-11-16 and served the updated companion feature card and
documentation link after commit `21cb70f8` was pushed to `main`. See
[GitHub Pages setup](GITHUB_PAGES.md).

## Open production-readiness gates

1. Production code signing remains deferred. Trusted Authenticode and Linux signing keys and signed-artifact lifecycle validation are still required for a signed production release.
2. Add a fail-closed cryptographic signature for update metadata; currently the binary digest is checked against metadata delivered over GitHub HTTPS, while GPG signatures are not checked by the app's updater.
3. Verify native Linux desktop updates and rollback for v0.1.6. The earlier isolated loopback-feed smoke exercised update, install, reopen, and rollback against a synthetic 0.1.3 baseline using updater-enabled code. A separate published-feed smoke downloaded, verified, installed, and reopened the public 0.1.4 AppImage from an isolated synthetic baseline while preserving its profile marker. Published v0.1.4 predates in-app rollback.
4. Complete the remaining live exact-artifact keyboard, assistive technology, contrast, native Linux compositor, and platform checks. Cloud model routing remains outside the product boundary.

The packaged Linux voice smoke found no installed on-device `en-US` speech pack. Recognition stayed local and reported unavailable.

## Unverified platforms and integrations

- **Windows 11 x64:** packaged UI, accessibility, installer lifecycle, and
  selected workflows are exercised in isolated profiles. Real user hardware,
  GPU/model combinations, screen-reader review, and the complete GitHub API
  authorization/refresh failure matrix are not fully verified.
- **Ubuntu 24.04 x64:** packaged and AppImage paths pass in headless WSL2/Xvfb
  and CI. Native desktop/compositor and input-device acceptance remains open.
- **Native macOS:** not a supported or verified release platform; there is no
  native packaged acceptance, signing, updater, or sandbox adapter.
- **Integrations:** Skai does not currently provide hosted model inference.
  GitHub is a user-authorized project integration, not a model provider.
  Hosted MCP endpoints and hosted model removal are rejected by the local-only
  contract. The MCP request deadline and atomic file writer's ENOSPC failure
  are covered by deterministic core fixtures, but packaged MCP timeout display
  and app-level disk-exhaustion recovery remain unverified. The Agent Host
  reports that disk-growth quota is not enforced.

The [acceptance evidence contract](ACCEPTANCE_EVIDENCE.md) tracks these limits,
the disposable-profile rule, UI screenshot metadata, and the current failure
injection coverage. The capability matrix links each status claim to a focused
smoke or workflow record.
