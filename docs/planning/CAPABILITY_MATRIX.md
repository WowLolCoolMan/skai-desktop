# Skai Desktop capability matrix

Reviewed 2026-12-17 against GitHub main and the release evidence below. This is a capability map, not release notes for an installed copy.

**Release status: not ready for public release.** The [latest public release](https://github.com/WowLolCoolMan/skai-desktop/releases/latest) is v0.1.6, an unsigned test release. Passing checks on main, an unsigned portable build, and a signed production release are different results.

- **On main:** the implementation is in the current source and has focused or packaged test evidence. It may still need native or provider acceptance.
- **Limited:** the path is implemented, but depends on a runtime, platform, or explicit setup; only the stated path is verified.
- **Preview:** a staged UI, fixture or review candidate exists. Do not advertise the full behavior.
- **Not available:** no verified product path.

## Daily work

| Capability | Status | Available evidence and limits |
| --- | --- | --- |
| Desktop shell, themes and keyboard navigation | On main | Electron shell, persisted appearance and reduced-motion settings; packaged Linux CI covered 23 routes, five window sizes and four variants including 14 settings categories. Full assistive-technology and visual signoff are separate. |
| Chat, attachments and local history | On main | Local streaming, stop/retry, draft recovery, history/import/export, persistent queue, and bounded document/PDF OCR, image, spreadsheet and video-frame attachment handling. Broader live model, language and codec acceptance is not implied. [Queue smoke](../../scripts/smoke-chat-queue.cjs) |
| Chat and Coding modes | On main | Separate workspaces, compact Chat menu and keyboard checks; explicit project handoff. Follow-up focus fixes are under review, including the intermittent Coding-to-Chat keyboard failure. [Packaged UI checks](../../scripts/smoke-electron-ui-matrix.cjs) |
| Coding, projects, terminal and Git review | Limited | Project-scoped sessions, local tool loop, editor/diffs, reviewed changes, explicit checks, task evidence, local PTY and limited SSH preflight. Platform safeguards and runtime admission apply; interactive user terminals are not the same as agent command containment. Rich office editing, parallel scheduling and remote session recovery are not generally available. [Agent Host smoke](../../scripts/smoke-agent-host.cjs) |
| GitHub Repositories | Limited | Connection, repository selection, clone and project linking; fixtures cover denied/expired access, cancellation, duplicates and late results. End-to-end native authenticated clone and persistence remain open for the release candidate. [GitHub guide](../guides/GITHUB_INTEGRATION.md) |
| Search, activity and scheduled runs | Limited | Local search and filters, task evidence and local prompt schedules with dry run and overlap controls. Webhook/project-event labels do not establish live dispatch; durable external event correlation remains open. [Task journal smoke](../../scripts/smoke-task-journal.cjs) |
| Getting Started and first run | Limited | Resumable local checklist, hardware/runtime discovery, model-fit advice, and guided previews. Clean native installation, first-run workflow and profile retention are still release gates. |

## Models, tools and creation

| Capability | Status | Available evidence and limits |
| --- | --- | --- |
| Local models and Marketplace | On main | Local discovery, model selection, catalog, install review, model fit and benchmarking. Available capabilities depend on the engine and model. Request-size fixture coverage is not hardware throughput or proof of a million-token run. [Model library](../guides/MODEL_LIBRARY.md) |
| AirLLM | Limited | Optional local runtime with guarded install/removal and readiness checks. Unavailable AirLLM requests must not silently fall back. Large-model performance and broader live acceptance depend on hardware. |
| Colibri and new optional runtimes | Not available | Benchmarks and exploration are not release features or substitutes for the default local runtime. |
| Cloud, hybrid and account-based model routing | Not available | Local model execution is the supported path. Provider configuration, account discovery, usage snapshots and consent fixtures do not establish hosted inference. No silent cloud fallback. GitHub and public catalogs are separate integrations. |
| Skills, personas, MCP and memory | Limited | Local catalogs, installation review, connection health, persona continuity, local memory and retrieval provenance. A stored tool binding is not authorization to run it. [Memory smoke](../../scripts/smoke-memory.cjs) |
| Images, video and 3D | Limited | Optional local image runtimes, generation/editing, queue and cancellation; video frames can be attached for supported formats. Live engine/hardware and workflow compatibility vary. A visible workspace does not prove video or 3D generation is ready. [Local image guide](../guides/LOCAL_IMAGE_GENERATION.md) |

## Voice, Support and Companion

| Capability | Status | Available evidence and limits |
| --- | --- | --- |
| Local speech and Voice Workbench | Limited | Local dictation/audio-file transcription, turn-based Voice Mode, compatible TTS runtimes, local clips and presets. Hardware, OS speech packs and runtime availability vary. Optional hands-free and barge-in fixtures are not exercised by every smoke run. [Voice acceptance](../../scripts/smoke-voice-acceptance.cjs) |
| Skai Support | On main | Separate optional local workspace, not a persona or licensed therapy. The foreground 30-minute reminder is not proof of live calls or continuous monitoring. |
| Companion identity, calls and workspace | Preview | Session controls, naming and workspace surfaces exist. Hangup and cancellation fixes are on main with fixture evidence. Native incoming calls, DND, streaming mic and speaker, durable opt-in workspace storage, scoped approvals and background execution are not release-verified. |
| SkaiFall guidance | Preview | In-app guidance only. A product claim for native screen sharing, selected-window access or external-app control requires explicit start/stop consent and separate native verification. |
| Percy and pet workshop | Limited | Packaged sprite and behavior checks exist. Reduced-motion startup and animation follow-ups are under review; compositor, multi-monitor and broader accessibility acceptance remain open. [Pet guide](../guides/PETS_AND_COMPANIONS.md) |

## What still blocks release

| Gate | Latest verified evidence | Still required |
| --- | --- | --- |
| Windows package and first run | PR [#66](https://github.com/WowLolCoolMan/skai-desktop/pull/66) passed the full Windows packaged smoke (22 stages). This is not a signed installer test. | Exact signed x64 installer, isolated native walkthrough, profile preservation and owner visual signoff. |
| Linux AppImage | [Packaging rehearsal](https://github.com/WowLolCoolMan/skai-desktop/actions/runs/50023663612) passed on `eb09f643`; the package and update metadata were checked without signing, uploading, publishing or launching it. | Native AppImage lifecycle, supported desktop/compositor acceptance and exact signed update/recovery. |
| Signed updates, rollback and installer tooling | Historical unsigned/loopback checks and test fixtures are useful but do not prove the current public chain. | Trusted signed bootstrap and newer signed update, correct publisher/feed, recovery and rollback with data intact. Resolve and verify the remaining installer-tooling dependency issue. |
| Promised feature acceptance | Main, previews and isolated fixtures are tracked separately above. | Close the pending native workflows and verify them on the same candidate; do not silently drop scope or count prototypes as shipped. |

## Where details live

- [Development and QA](../DEVELOPMENT_AND_QA.md): commands and test entry points.
- [Acceptance evidence](../operations/ACCEPTANCE_EVIDENCE.md): historical and scoped receipts.
- [Release readiness](../operations/RELEASE_READINESS.md) and [release procedure](../operations/RELEASING.md): release gates and operating steps.
- [Current work queue](../../todo.md): next actions, not proof of feature acceptance.

The supported desktop architecture is Electron + React + TypeScript with the persistent .NET Agent Host. The headless .NET core is not a separate desktop shell.