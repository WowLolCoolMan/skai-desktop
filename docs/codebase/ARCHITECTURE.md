# Architecture

## 1) Architectural Style

- Primary style: feature-oriented client with a local protocol host and headless domain services.
- Why: the renderer composes route/features, Electron exposes a typed preload boundary, and the Agent Host dispatches stable method names into Core services (`apps/desktop/src/features`, `apps/desktop/electron/preload.cjs`, `services/agent-host/Protocol/AgentHostLoop.Dispatch.cs`).
- Primary constraints: local-first inference, no direct renderer privilege, stable serialized protocol/persistence contracts, and fail-closed project-command isolation (`DESIGN.md`, `docs/engineering/ARCHITECTURE.md`).

## 2) System Flow

```text
user action -> React feature/hook -> typed preload -> Electron/Agent Host request
  -> dispatch/validation -> Core service or local adapter -> JSON response/progress
  -> renderer state update -> visible result/recovery action
```

1. `App.tsx` and `AppRouteView.tsx` select the active route and feature surface.
2. Feature hooks call `window.skaiAgent` through the typed preload contract.
3. Electron validates the sender and forwards protocol requests to the persistent Agent Host.
4. `AgentHostLoop.Dispatch.cs` selects a handler; validation and domain logic are separated into partials/Core services.
5. Background methods stream progress or durable task state while responses are serialized through the host write gate.
6. The renderer renders success, empty, error, cancellation, and retry states without directly touching disk or Node APIs.

## 3) Layer/Module Responsibilities

| Layer/module | Owns | Must not own | Evidence |
|---|---|---|---|
| Route shell | navigation and page composition | provider/file persistence | `apps/desktop/src/app/AppRouteView.tsx` |
| Feature UI/hooks | interaction state, rendering, bridge calls | privileged filesystem/Node access | `apps/desktop/src/features/chat`, `apps/desktop/src/features/coding` |
| Electron main/preload | window lifecycle, sender checks, IPC and host process | React business state | `apps/desktop/electron/main.cjs`, `apps/desktop/electron/preload.cjs` |
| Agent Host protocol | parsing, dispatch, scheduling, progress, lifecycle | DOM/UI rendering | `services/agent-host/Protocol/AgentHostLoop.Host.cs`, `AgentHostLoop.Dispatch.cs` |
| Core services | persistence, provider adapters, policy, bounded operations | desktop window concerns | `native/SkaiDesktop.Core/Services` |
| Smoke scripts | disposable black-box acceptance | production behavior | `scripts/smoke-electron-ui-matrix.cjs` |

The renderer keeps the Coding editor behind a lazy `monacoEditors` chunk and
loads each selected file's Monarch language definition as a follow-on chunk;
`scripts/check-renderer-bundle.cjs` verifies both boundaries after each build so
route startup does not accidentally import Monaco or eagerly initialize every
language.

## 4) Reused Patterns

| Pattern | Where found | Why it exists |
|---|---|---|
| Adapter/provider | model, image, voice, MCP services | Keeps runtime-specific behavior behind local contracts |
| Partial service decomposition | Agent Host and Core C# files | Separates responsibilities without changing public protocol names |
| Durable journal/state store | tasks, conversations, workspace tabs | Enables restart reconciliation and local recovery |
| Typed request/response protocol | shared contracts and Agent Host | Prevents renderer-to-host shape drift at the boundary |
| Disposable profile smoke fixture | `scripts/smoke-*.cjs` | Avoids mutating user data during acceptance |

The Coding workspace adds a restart-reconciliation step on top of these
patterns: `useCodingWorkspace` restores the persisted project only on the
Coding route, while `useWorkspaceSessionTabs` resolves a missing tab
conversation ID from the selected project's existing Coding Agent thread before
the pane-scoped Side chat can create work. This keeps project, thread, and pane
state aligned without changing the host protocol.

Persona Workshop applies the same conservative continuity rule to its library:
the selected persona is kept in device-local UI state and reconciled against the
latest `persona.list` response, so returning from a thread or reopening the app
does not silently switch profiles. The preference is presentation-only and
never enters persona prompts or host persistence.

Optional runtime readiness is a renderer event boundary rather than a second
source of truth. Marketplace refreshes `airllm.status` after an install and
dispatches `skai:airllm-status-updated`; Settings, Model Library, and the
Marketplace model-search hook re-read the host response and remove their
listeners on unmount. The event only invalidates UI state—the Agent Host
remains authoritative for dependency readiness and model visibility.

Marketplace and Models also share identical in-flight read requests across
rapid route mounts. This is deliberately a short-lived coordination layer,
not a second cache of installed state: mutating flows still re-read the host.
The native AirLLM probe has a bounded result cache with an explicit
post-install invalidation, avoiding repeated Python startup during navigation.
The packaged Agent Host carries only `airllm/requirements.txt` and
`airllm/skai_airllm.py` for that Marketplace seam; developer setup scripts and
README are source-only and are not copied into the user artifact.
Electron window coordinates are normalized at the native `setPosition`
boundary so JavaScript negative zero cannot escape into platform APIs.

## 5) Known Architectural Risks

- Client and host contracts are handwritten rather than generated; drift can surface only at runtime (`docs/codebase/CONCERNS.md`, `apps/desktop/shared/contracts.ts`).
- `useDesktopWorkspace.ts`, `PluginsPage.tsx`, `main.cjs`, and persona research remain high-churn coordinators (`docs/codebase/.codebase-scan.txt`).
- Local JSON persistence has no transactional database semantics; recovery and growth need continued testing.
- Background model/media work depends on bounded cancellation and cleanup across process boundaries; incomplete cleanup can leave expensive local work running.

## 6) Evidence

- `apps/desktop/src/app/AppRouteView.tsx`
- `apps/desktop/electron/preload.cjs`
- `services/agent-host/Protocol/AgentHostLoop.Dispatch.cs`
- `services/agent-host/Protocol/AgentHostLoop.Host.cs`
- `native/SkaiDesktop.Core/Services`
- `docs/engineering/ARCHITECTURE.md`
- `docs/planning/implementation-plans/codebase-refactor.md`
