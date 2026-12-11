# Skai Desktop 0.1.6 release readiness

> **Current publication status (checked 2026-12-11):** GitHub published
> [v0.1.6](https://github.com/WowLolCoolMan/skai-desktop/releases/tag/v0.1.6)
> on 2026-12-06 and lists Windows and Ubuntu packages plus install-lifecycle,
> checksum, and signature metadata files. This report was last audited on
> 2026-12-03, before publication. Its candidate/unpublished statements and
> evidence gaps describe that audit date; it does not inspect the later
> attached assets. Publication and the attached files do not by themselves
> prove every acceptance gate. References here to the companion window describe
> optional desktop pets, not the unreleased Skai Companion AI prototype. See
> [Roadmap & Status](../ROADMAP_AND_STATUS.md) for current product and
> publication status.

Last audited: 2026-12-03

Target release: **0.1.6**. Status: **candidate preparation; CI and exact Windows/Linux 0.1.6 artifact acceptance are still required**.

## Ready now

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

- [Electron replacement CI run 43728065347](https://github.com/WowLolCoolMan/skai-desktop/actions/runs/43728065347) passed the packaged Linux Electron smoke and Windows Electron smoke on 2026-11-15.

## Documentation site

GitHub Pages is configured to deploy from GitHub Actions. The public site
returned HTTP 200 on 2026-11-16 and served the updated companion feature card and
documentation link after commit `21cb70f8` was pushed to `main`. See
[GitHub Pages setup](GITHUB_PAGES.md).

## Release blockers

1. Code signing is intentionally deferred by the owner until the app is more complete. The published 0.1.5 installers are unsigned testing artifacts; trusted Authenticode and Linux signing keys plus signed-artifact lifecycle validation remain future production work. The configured 0.1.6 testing lane is also unsigned.
2. Add a fail-closed cryptographic signature for update metadata; currently the binary digest is checked against metadata delivered over GitHub HTTPS, while GPG signatures are not checked by the app's updater.
3. Exercise Linux updates on a supported desktop and validate rollback on the current-source build. The isolated loopback-feed smoke has verified update/install/reopen/rollback against a synthetic 0.1.3 baseline using current updater-enabled code. Separately, the published-feed smoke downloaded, verified, installed, and reopened the public 0.1.4 AppImage from an isolated synthetic baseline while preserving its profile marker. Published v0.1.4 predates in-app rollback; native Linux desktop/compositor behavior remains unverified.
4. Complete exact-artifact keyboard, accessibility, contrast, Linux compositor, and platform acceptance. Cloud model routing is deliberately outside the product boundary and is not a release blocker.

The published v0.1.5 release is an unsigned testing build. The 0.1.6 candidate is not published; its Windows package, clean-machine lifecycle, Ubuntu AppImage, and Linux exact-artifact gates remain to be run on the final versioned source. Historical 0.1.4 feed and installer evidence does not count as 0.1.6 acceptance. Native Linux desktop/updater acceptance and remaining live platform/accessibility review are open. Production signing and signed updater metadata are deferred hardening work. The packaged Linux voice smoke also found no installed on-device `en-US` speech pack; recognition correctly stayed local and reported unavailable.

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
