# Skai Desktop Documentation

Start with one of the five primary guides below. The repository is the detailed
source of truth; the [project site](https://wowlolcoolman.github.io/skai-desktop/)
is a short introduction.

Start any work with [AGENTS.md](../AGENTS.md) and the [active TODO and evidence](../todo.md). The TODO owns current status, priorities, and the work gate; the guides below explain usage and architecture. Planning, research, archives and release snapshots are historical/reference evidence unless linked by an active task.

## Five primary guides

| Need | Start here |
|---|---|
| Understand the project, privacy boundary, or source setup | [README / Start Here](../README.md) |
| Use Chat, projects, models, Images, Voice, and desktop pets | [User Guide](USER_GUIDE.md) |
| Understand the renderer, Electron, Agent Host, Core, and trust boundaries | [Architecture](ARCHITECTURE.md) |
| Set up a development environment and select QA checks | [Development & QA](DEVELOPMENT_AND_QA.md) |
| See what is next and what is proven today | [Active TODO](../todo.md) |

## User and feature guides

- [Conversation Import](guides/CONVERSATION_IMPORT.md) — preview and merge
  portable or legacy JSON chat archives.
- [GitHub Integration](guides/GITHUB_INTEGRATION.md) — repository connection,
  credentials, and guarded Git workflows.
- [Local Image Generation](guides/LOCAL_IMAGE_GENERATION.md) — Diffusers and
  ComfyUI setup, use, and acceptance limits.
- [Model Library](guides/MODEL_LIBRARY.md) — local discovery, install,
  selection, and compatibility.
- [Pets and Companions](guides/PETS_AND_COMPANIONS.md) — built-in companions,
  Workshop behavior, and local concept generation.
- [Theming](guides/THEMING.md) — themes, palettes, fonts, and appearance.
- [Theme schema](theme.schema.json) — machine-readable custom theme format.

## Status and evidence

- [Capability Matrix](planning/CAPABILITY_MATRIX.md) — current per-area status,
  supporting checks, and limits.
- [Acceptance Evidence](operations/ACCEPTANCE_EVIDENCE.md) — test record
  structure and preserved workflow evidence.
- [Release Readiness](operations/RELEASE_READINESS.md) — version-specific
  release evidence and blockers.
- [Release Guide](operations/RELEASING.md) — packaging, metadata, signing, and
  publication process.
- [Windows Installer](operations/WINDOWS_INSTALLER.md) and
  [Rolling Updates](operations/ROLLING_UPDATES.md) — platform lifecycle details.
- [Feature Backtest](operations/backtesting/feature-backtest.md) — environment
  dependent acceptance cases.

## Engineering references

- [Codebase Structure](codebase/STRUCTURE.md), [Technology Stack](codebase/STACK.md),
  [Testing Patterns](codebase/TESTING.md), and [Conventions](codebase/CONVENTIONS.md).
- [Electron default runtime](engineering/ELECTRON_DEFAULT_RUNTIME.md) — supported
  desktop shell, commands, and CI.
- [Electron/C# Voice Architecture](engineering/ELECTRON_CSHARP_VOICE_ARCHITECTURE.md)
  — local speech and Voice Mode boundaries.
- [Integrations inventory](engineering/INTEGRATIONS.md) and
  [model/web capabilities](integrations/model-and-web-capabilities.md).
- [Agent Host README](../services/agent-host/README.md).

## Proposals, design, and history

- [Future Features](planning/FUTURE_FEATURES.md) and
  [Skai Overhaul Opportunities](planning/SKAI_OVERHAUL_OPPORTUNITIES.md) are
  proposals, not release commitments.
- [Implementation Plans](planning/implementation-plans/README.md) contain
  bounded technical approaches.
- [UI Reference Guide](planning/UI_REFERENCE_GUIDE.md) and
  [workflow collection](design-review/workflow-collection/README.md) contain
  research and comparison material.
- [Research registry](research/REFERENCE_IMPLEMENTATION_REGISTRY.md),
  [super-app research](research/SUPER_APP_RESEARCH.md), and
  [Open WebUI research](research/OPEN_WEBUI_RESEARCH.md) are reference notes.
- [Archive index](archive/README.md) contains historical planning and prototypes.

## Policies and licensing

- [Third-party notices](THIRD_PARTY_NOTICES.md) records the licenses and source revisions of incorporated code.

- [Code of Conduct](../CODE_OF_CONDUCT.md)
- [Accessibility statement](../ACCESSIBILITY.md)
- [Support](../SUPPORT.md)
- [Security policy](../SECURITY.md)
- [Modified MIT License](../LICENSE)
- [Third-party notices](../THIRD_PARTY_NOTICES.md)
- [Contributor License Agreement](../CONTRIBUTOR_LICENSE_AGREEMENT.md)
- [Changelog](../CHANGELOG.md)

## Consolidation record — 2026-12-11

- The overlapping `docs/codebase/ARCHITECTURE.md` and
  `docs/engineering/ARCHITECTURE.md` guides were consolidated into
  [Architecture](ARCHITECTURE.md). Their implementation references were
  migrated before the redundant copies were removed.
- The long To Do Next ledger and short compatibility file were removed from
  the current documentation tree. Their history remains in Git; use
  [Roadmap & Status](ROADMAP_AND_STATUS.md) for current priorities and the
  [Capability Matrix](planning/CAPABILITY_MATRIX.md) for feature evidence.
- The older [Production Readiness Gaps](operations/PRODUCTION_READINESS_GAPS.md)
  and [UI Progress](planning/SKAI_PREMIUM_UI_PROGRESS.md) documents are dated
  evidence snapshots. Use Roadmap & Status and Release Readiness for current
  status.
