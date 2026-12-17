# Coding Conventions

## 1) Naming Rules

| Item | Rule | Example | Evidence |
|---|---|---|---|
| React files | PascalCase for components/pages; camelCase for hooks/utilities | `CodingSessionView.tsx`, `useCodingPaneWorkspace.ts` | `apps/desktop/src/features/coding` |
| C# files/types | PascalCase; partials append a responsibility suffix | `AgentHostLoop.Models.cs` | `services/agent-host/Protocol` |
| Electron helpers | descriptive lowercase CommonJS names | `workspace-ipc.cjs` | `apps/desktop/electron` |
| Functions/variables | camelCase in TS/JS; PascalCase methods/types in C# | `onNavigate`, `AgentResponse` | `apps/desktop/src`, `services/agent-host` |
| Constants/env vars | local constants camelCase; environment keys uppercase | `voiceModelRoot`, `SRAI_SETTINGS_PATH` | `apps/desktop`, `services/agent-host` |

Optional local runtimes must be declared separately from clean-install
provider collections. `LOCAL_PROVIDERS` is the ordinary built-in route list;
`OPTIONAL_LOCAL_PROVIDERS` is for supported optional runtimes that may be accepted
by persistence/normalization but must only enter user-facing choices after a
readiness probe succeeds (`apps/desktop/src/services/localOnly.ts`).

## 2) Formatting and Linting

- Formatter: `[TODO]` No repository formatter configuration was found.
- Linter: `[TODO]` No ESLint or equivalent configuration was found.
- TypeScript rules: strict mode, bundler resolution, isolated modules, no emit, and consistent casing (`apps/desktop/tsconfig.json`).
- Run commands: `npm run desktop:typecheck`, `npm run check:syntax`, `npm run check:hygiene`, `npm test`.

## 3) Import and Module Conventions

- TypeScript imports are relative and grouped by local module/domain; no path aliases are configured.
- Feature modules import shared primitives/contracts rather than reaching into Electron or Core internals.
- Public protocol contracts live in `apps/desktop/shared/contracts.ts`; Electron exposes the typed preload bridge.
- C# partials split responsibilities while preserving the `AgentHostLoop` public method surface.

## 4) Error and Logging Conventions

- Renderer calls handle structured `{ ok, result, error }` responses and expose loading/error/empty/retry states (`apps/desktop/src/features`).
- Presentation-only preferences use best-effort `localStorage` with a safe fallback, and are reconciled against the latest host response before rendering a selected item.
- Agent Host catches request failures and serializes protocol errors; invalid JSON is reported without terminating the loop (`services/agent-host/Protocol/AgentHostLoop.Host.cs`).
- Boundary validators reject malformed paths, URLs, sizes, and unsupported routes before side effects (`services/agent-host/Protocol/AgentHostLoop.RequestValidation.cs`).
- Smoke scripts use explicit failure messages and disposable profile paths; sensitive model/chat content is not printed by acceptance scripts.
- Credentials use local protected stores where implemented; do not log secrets or raw private profile data (`docs/engineering/INTEGRATIONS.md`, `SECURITY.md`).

## 5) Testing Conventions

- Tests are mostly black-box scripts in `scripts/` and .NET tests in `native/SkaiDesktop.Core.Tests`.
- Smoke fixtures use isolated temporary profiles and loopback services; they must not mutate a user's profile.
- Packaged UI checks use Electron CDP against the built artifact and assert runtime, layout, keyboard, and workflow outcomes.
- Coding workflow smokes should select controls by their semantic role/name
  (for example, the Side chat textarea and `Send side task` label), derive
  project identity from the thread-scoped workspace, and exercise reloads when
  validating persisted project/thread state.
- Coding editor dependencies should remain lazy: keep the Monaco shell behind
  `monacoLazy.tsx` and load language registries through the selected file's
  `ensureMonacoLanguage` path rather than adding eager language imports.
- `[TODO]` No repository-wide coverage threshold is configured; use focused acceptance evidence for each changed boundary.

## 6) Evidence

- `apps/desktop/tsconfig.json`
- `apps/desktop/shared/contracts.ts`
- `services/agent-host/Protocol/AgentHostLoop.Host.cs`
- `services/agent-host/Protocol/AgentHostLoop.RequestValidation.cs`
- `scripts/smoke-electron-ui-matrix.cjs`
- `native/SkaiDesktop.Core.Tests`
- `DESIGN.md`
