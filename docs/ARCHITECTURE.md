# Skai Desktop Architecture

Skai uses one desktop UI stack: Electron, React, and TypeScript, backed by a
persistent .NET Agent Host and a headless .NET Core library. This is the
canonical architecture overview; feature-specific details belong in the
specialist references linked below.

```text
User
  └─ React renderer and feature hooks
       └─ typed, context-isolated preload bridge
            └─ Electron main process
                 └─ persistent .NET Agent Host
                      └─ native/SkaiDesktop.Core
                           ├─ local providers and adapters
                           ├─ policy and bounded operations
                           └─ device-local persistence
```

## Request flow

1. `apps/desktop/src/App.tsx` composes the shell; `AppRouteView.tsx` selects
   route content.
2. A feature page or hook calls a typed method on `window.skaiAgent`. The
   renderer has no Node.js or direct filesystem access.
3. The Electron preload exposes only reviewed bridge methods. The main process
   validates the sender, handles desktop lifecycle and file-picker mediation,
   then forwards supported requests to the persistent Agent Host.
4. The Agent Host parses and validates protocol messages, dispatches them to a
   handler, and returns bounded results or progress.
5. Core services own reusable domain logic, local provider adapters, policy,
   and persistence. The renderer presents success, empty, error, cancellation,
   and recovery states.

The serialized boundary is defined in `apps/desktop/shared/contracts.ts` and
the host protocol. These contracts are handwritten, so protocol smoke tests
protect against shape drift.

## Ownership boundaries

| Layer | Owns | Does not own |
|---|---|---|
| React renderer | Presentation, navigation, interaction state, request initiation | Node APIs, privileged filesystem access, provider secrets |
| Electron main and preload | Window lifecycle, sender validation, IPC, host lifecycle, native file selection | React feature state or model conversation logic |
| Agent Host | Protocol handling, local model/provider calls, persistence, approvals, task state, terminal sessions | DOM rendering or browser state |
| Core library | Headless domain services, stores, safety policy, local provider adapters | Desktop window lifecycle or UI |
| Test and smoke scripts | Deterministic unit tests, disposable-profile black-box checks, packaged acceptance | Product behavior or user-profile mutation |

The Electron main process may also own a separate companion window. The
renderer controls companion appearance and behavior preferences; cursor-aware
pet actions read pointer coordinates but do not move or click the pointer.
Companion visibility and placement vary by platform and desktop environment.
See the [Pets and Companions guide](guides/PETS_AND_COMPANIONS.md) and
[Release Readiness](operations/RELEASE_READINESS.md) for limits and evidence.

## Local data and provider routes

Chat requests go through the configured provider in the local runtime contract.
The shipped product boundary does not include hosted Chat inference or silent
cloud fallback. Other network actions—such as web search, GitHub operations,
catalog access, and model downloads—are distinct user-selected integrations.
Secrets remain outside renderer state.

Conversation, project, task, preference, and related local state is persisted
through the host or the explicitly scoped desktop storage layer. Several stores
use local JSON rather than a transactional database; interruption, growth,
corruption recovery, and backup behavior need bounded acceptance. Generated
media and other large payloads use their designated local stores.

## Coding command boundary

Coding Agent commands run only when the operating system isolation layer is
available and required limits are established:

- **Windows:** a capability-free AppContainer isolates project file and network
  access. A Job Object applies process-tree memory, process-count, and CPU
  limits. Supported project roots are checked before execution.
- **Linux:** Bubblewrap namespaces and an active systemd user manager are
  required. Commands run in a transient user cgroup with bounded memory,
  disabled swap, a process-count limit, and a CPU quota. Bubblewrap grants
  writes only to the selected project and separates process, network, IPC, and
  UTS namespaces.
- **macOS and unsupported environments:** Coding commands are refused until a
  supported sandbox adapter exists.

Setup failures are fail-closed. The separately user-opened **Interactive
Terminal** is a host shell; it does not use the Coding Agent command sandbox.
Project file access and command execution are separate capabilities.

## Repository map

| Path | Role |
|---|---|
| `apps/desktop/src/app` | Route composition, workspace state, renderer contracts |
| `apps/desktop/src/features` | Feature pages and workflow components |
| `apps/desktop/electron` | Main process, preload, IPC, window and host lifecycle |
| `services/agent-host` | Persistent protocol host and request handlers |
| `native/SkaiDesktop.Core` | Shared headless domain and safety services |
| `native/SkaiDesktop.Core.Tests` | .NET behavior and safety tests |
| `scripts` | Audits, build helpers, fixture smokes, and acceptance checks |
| `docs` | Primary guides, specialist references, evidence, operations, and research |

The Coding editor is loaded lazily: Monaco lives behind a separate chunk and
language definitions load after the selected file is known.
`npm run check:renderer-bundle` checks these bundle boundaries.

## Runtime and packaging

From the repository root, the common desktop commands are:

```sh
npm run desktop:dev
npm run desktop:build
npm run open:desktop
npm run package:electron
npm run smoke:electron:artifact
```

The portable Electron artifact bundles the renderer, Electron runtime, and a
self-contained Agent Host under `resources/agent-host`. A packaged app does
not require a source checkout or separate .NET installation. See
[Development & QA](DEVELOPMENT_AND_QA.md) for prerequisites and broader gates.

## Known design limits

- Renderer and Agent Host contracts are not generated from one schema; runtime
  and fixture coverage must keep their shapes aligned.
- Local JSON stores do not provide database transactions.
- Long-running model, media, and task operations need explicit cancellation,
  restart reconciliation, and cleanup evidence.
- Local model fit depends on runtime, model, context, and hardware; package size
  alone does not prove a model will load.

## Implementation references

- [Development & QA](DEVELOPMENT_AND_QA.md) — build, test, disposable fixtures,
  and evidence rules.
- [Capability Matrix](planning/CAPABILITY_MATRIX.md) — current implementation
  evidence and remaining boundaries.
- [Agent Host README](../services/agent-host/README.md) — protocol and host
  development.
- [Codebase Structure](codebase/STRUCTURE.md) and [Technology Stack](codebase/STACK.md).
- [Integrations inventory](engineering/INTEGRATIONS.md) and
  [Testing Patterns](codebase/TESTING.md) — provider boundaries and test setup.
- [Release guide](operations/RELEASING.md) and [Release Readiness](operations/RELEASE_READINESS.md).
