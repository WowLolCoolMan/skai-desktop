# Codebase Structure

## 1) Top-Level Map

| Path | Purpose | Evidence |
|---|---|---|
| `apps/desktop/` | Electron + React desktop client and packaging | `apps/desktop/package.json` |
| `apps/desktop/src/app/` | Route composition, desktop workspace state, typed app contracts | `apps/desktop/src/App.tsx`, `apps/desktop/src/app/AppRouteView.tsx` |
| `apps/desktop/src/features/` | Feature-oriented pages and workflow components | `apps/desktop/src/features/*` |
| `apps/desktop/electron/` | Main process, preload, IPC modules, companion window | `apps/desktop/electron/main.cjs`, `apps/desktop/electron/preload.cjs` |
| `services/agent-host/` | Persistent stdio protocol host and request handlers | `services/agent-host/Protocol` |
| `native/SkaiDesktop.Core/` | Headless domain services, persistence, providers, policy | `native/SkaiDesktop.Core` |
| `native/SkaiDesktop.Core.Tests/` | .NET Core behavior and safety tests | `native/SkaiDesktop.Core.Tests` |
| `scripts/` | Packaging, audits, smoke tests, bundle checks, and acceptance probes | `scripts/package-electron.cjs`, `scripts/check-renderer-bundle.cjs`, `scripts/smoke-*.cjs` |
| `docs/` | Product intent, implementation plans, evidence, operations, and guides | `docs/README.md` |

Generated output (`dist/`, `.tmp/`, `node_modules/`, build artifacts) is not a source boundary and must not be used to infer conventions.

## 2) Entry Points

- Main renderer entry: `apps/desktop/src/main.tsx` → `apps/desktop/src/App.tsx`.
- Route composition: `apps/desktop/src/app/AppRouteView.tsx`.
- Electron main entry: `apps/desktop/electron/main.cjs`.
- Privileged renderer bridge: `apps/desktop/electron/preload.cjs`.
- Agent Host entry: `services/agent-host/Program.cs` → `AgentHostLoop.RunAsync`.
- Core test entry: `native/SkaiDesktop.Core.Tests/` via `npm test`.
- Packaged runtime selection: `apps/desktop/package.json` and `scripts/package-electron.cjs`.

## 3) Module Boundaries

| Boundary | What belongs here | What must not be here |
|---|---|---|
| Renderer features | UI, route-local state, user interaction, typed bridge calls | Node/filesystem access or persistence implementation |
| Electron main/preload | Window lifecycle, sender validation, filesystem/file-picker mediation, host process | Product-domain decisions in renderer-only code |
| Agent Host | Protocol parsing, dispatch, orchestration, persistence and local integrations | React rendering or direct browser DOM concerns |
| Core | Deterministic domain services, policy, stores, provider adapters | Desktop window/UI lifecycle |
| Smoke scripts | Black-box acceptance and disposable fixtures | Production behavior or user-profile mutation |

Coding restart/session ownership is split deliberately: project selection and
file hydration live in `features/coding/useCodingWorkspace.ts`, while active
thread/tab restoration lives in `app/useWorkspaceSessionTabs.ts`. Pane pages
remain scoped by project/thread in `features/coding/useCodingPaneWorkspace.ts`.
The Monaco shell and worker setup live in `features/coding/monacoSetup.ts`; its
language registries are loaded on demand by `monacoEditors.ts` after the active
file language is known, keeping language payloads out of the first editor chunk.

## 4) Naming and Organization Rules

- React components and pages use PascalCase filenames; hooks and utilities use camelCase (`ChatPage.tsx`, `useChatWorkspace.ts`, `marketplaceEntries.ts`).
- C# services and protocol partials use PascalCase (`AgentHostLoop.Dispatch.cs`, `ModelLibraryService.cs`).
- Electron helpers use kebab-case or descriptive lowercase CommonJS modules (`update-ipc.cjs`, `workspace-ipc.cjs`).
- Organization is feature/domain-oriented rather than a single MVC layer; route composition stays separate from feature behavior.
- Renderer imports are relative; no TypeScript path alias is configured (`apps/desktop/tsconfig.json`).

## 5) Evidence

- `apps/desktop/src/main.tsx`
- `apps/desktop/src/App.tsx`
- `apps/desktop/src/app/AppRouteView.tsx`
- `apps/desktop/electron/main.cjs`
- `apps/desktop/electron/preload.cjs`
- `services/agent-host/Protocol/AgentHostLoop.Dispatch.cs`
- `native/SkaiDesktop.Core`
- `docs/codebase/.codebase-scan.txt`
