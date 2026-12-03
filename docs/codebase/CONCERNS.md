# Codebase Concerns

## 1) Top Risks (Prioritized)

| Severity | Concern | Evidence | Impact | Suggested action |
|---|---|---|---|---|
| high | Production signing and signed update metadata are not complete | `docs/operations/RELEASE_READINESS.md` | Unsigned artifacts are unsuitable for broad trusted release | Keep release blocked until CI signing, clean-machine lifecycle, and signed metadata evidence exist |
| high | Manual accessibility and native Linux/compositor acceptance remain open | `docs/operations/PRODUCTION_READINESS_GAPS.md` | Automated UI checks cannot prove screen-reader or compositor quality | Run platform acceptance and record artifacts before release |
| medium | Handwritten client/host protocol contracts can drift | `apps/desktop/shared/contracts.ts`, `services/agent-host/Protocol/AgentHostLoop.Dispatch.cs` | Runtime failures can occur after a successful TypeScript build | Keep the protocol drift guard green when adding or removing a method |
| medium | Monaco editing still uses synthetic keyboard input in the packaged matrix | `docs/planning/SKAI_PREMIUM_UI_PROGRESS.md`, `scripts/smoke-electron-ui-matrix.cjs` | A real user project or native compositor can still expose editor focus, first-use, or layout issues outside the fixture flow | Keep the focused fixture smoke and five-run release loop green; host-backed content now proves Save/Undo persistence; compact split header containment is covered at 1280/1440/1920; record first-use timing and add manual/live project acceptance before release |
| resolved / watch | Coding project and thread selection could be lost across a renderer reload, creating an unlinked Side chat task | `apps/desktop/src/features/coding/useCodingWorkspace.ts`, `apps/desktop/src/app/useWorkspaceSessionTabs.ts` | Main-thread/subagent linkage was not durable during restart | Persisted project restore and project-thread fallback now pass the model-backed packaged smoke; keep restart coverage in future tab changes |
| medium | Local JSON stores are non-transactional and can grow with history | `services/agent-host`, `docs/engineering/ARCHITECTURE.md` | Recovery, cleanup, and corruption handling are harder at scale | Measure growth and add bounded recovery tests |
| medium | GitHub clone and live auth acceptance are only partially wired | `services/agent-host/Protocol/AgentHostLoop.GitHub.cs`, `apps/desktop/src/features/settings/SettingsPage.tsx`, `apps/desktop/src/features/coding/CodingPage.tsx`, `native/SkaiDesktop.Core/Services/GitHubWorkspaceService.cs`, `docs/guides/GITHUB_INTEGRATION.md` | Users can configure a public client ID, browse a connected account, and explicitly start a guarded clone into a local project. The bounded partial-clone cleanup contract has native regression evidence, but live consent/denial, refresh, conflict, cancellation, and retry behavior are not yet accepted | Keep credentials host-side and finish refresh-token lifecycle, live auth, isolated clone acceptance, conflict, cancellation, and retry acceptance |
| medium | Optional local runtimes still depend on readiness and hardware acceptance | `native/SkaiDesktop.Core/Services/AirLlmProvider.cs`, `apps/desktop/src/features/catalog/MarketplacePage.tsx`, `docs/operations/PRODUCTION_READINESS_GAPS.md` | AirLLM is intentionally hidden until its isolated dependencies are installed, but a ready dependency probe is not proof of usable GPU capacity or successful inference on every supported machine | Keep the default artifact free of Python environments, packages, and model weights (only the two-file Marketplace seam is staged), route setup through Marketplace, and add installed-runtime acceptance on representative hardware before broad release |
| resolved / watch | Provider failures and diagnostics were difficult to hand off safely | `apps/desktop/src/features/chat/useChatWorkspace.ts`, `apps/desktop/src/features/settings/DiagnosticsPanel.tsx` | Raw provider details could be noisy or credential-shaped, and exported snapshots had no stable support reference | Send, retry, and edit now preserve provider/model context with redaction; diagnostics export only check metadata and includes a local report ID. Keep adding operation correlation only if a future support trace format needs it |

## 2) Technical Debt

| Debt item | Why it exists | Where | Risk if ignored | Suggested fix |
|---|---|---|---|---|
| Large coordinators | State must currently move as a cohesive responsibility | `apps/desktop/src/app/useDesktopWorkspace.ts`, `PluginsPage.tsx`, `electron/main.cjs` | Changes become high-churn and regression-prone | Continue only with bounded owner extraction (`docs/planning/implementation-plans/codebase-refactor.md`) |
| No formatter/linter contract | Repo relies on review and compiler/audit scripts | root config scan | Inconsistent style and slower review | `[ASK USER]` choose a formatter/linter before adding one |
| No coverage threshold | Acceptance is scenario-based | `package.json`, `.github/workflows` | Untested paths can hide behind green smoke suites | Add coverage only with a meaningful boundary and runtime budget |
| Generated artifacts can pollute scans | Build/smoke outputs appear under `.tmp` and `dist` | `docs/codebase/.codebase-scan.txt` | Inventory and hygiene reports become noisy | Keep generated paths excluded from source mapping and clean before release |

## 3) Security Concerns

| Risk | OWASP category | Evidence | Current mitigation | Gap |
|---|---|---|---|---|
| Privileged renderer access | A01 Broken Access Control | `apps/desktop/electron/preload.cjs` | Context isolation, sender checks, typed bridge | Continue bridge audit for every new IPC method |
| Project command escape | A01/A05 | `docs/engineering/ARCHITECTURE.md`, Agent Host sandbox code | Windows AppContainer/PSEC and Linux Bubblewrap/cgroup fail-closed boundaries | Broader platform/profile acceptance remains open |
| Credential leakage | A02 Cryptographic Failures | `native/SkaiDesktop.Core/Infrastructure`, `SECURITY.md` | DPAPI/Secret Service where implemented; local-only policy | Cross-platform credential lifecycle and rotation are not uniform |
| Untrusted document/media content | A03/A05 | `docs/guides/CONVERSATION_IMPORT.md`, safe preview plans | Bounded extraction, sanitization, local-only execution | Broader format coverage and provenance remain limited |

## 4) Performance and Scaling Concerns

| Concern | Evidence | Current symptom | Scaling risk | Suggested improvement |
|---|---|---|---|---|
| Large renderer/Monaco chunks | `docs/planning/SKAI_PREMIUM_UI_PROGRESS.md`, `scripts/check-renderer-bundle.cjs` | Vite warns about large bundles; first-use and markdown language timing now have packaged baselines | Slower first load and memory pressure | Keep Monaco and language registries lazy; `npm run check:renderer-bundle` guards both boundaries and use `[monaco-first-use]`/`[monaco-language-load]` evidence for regressions |
| Sequential provider/runtime work | `docs/engineering/INTEGRATIONS.md` | Adapters have local bounds but no shared retry/backoff | Slow or repeated failures under poor runtimes | Add a shared health/backoff contract only after evidence |
| Growing conversation/task stores | `docs/codebase/.codebase-scan.txt`, Agent Host stores | JSON reads/recovery become more expensive | Startup and cleanup latency grows with history | Measure real profile growth and add retention/indexing slices |

## 5) Fragile/High-Churn Areas

| Area | Why fragile | Churn signal | Safe change strategy |
|---|---|---|---|
| `apps/desktop/src/styles.css` | Shared layout/theme foundation | top high-churn file in scan | Use semantic tokens and package matrix after every layout change |
| `apps/desktop/src/app/useDesktopWorkspace.ts` | App-wide route/tab/chat coordination | top high-churn coordinator | Extract one cohesive state owner without changing contracts |
| `services/agent-host/Protocol` | Many method handlers and background lifecycles | repeated recent partial extractions | Preserve method names, cancellation, and response shapes |
| `apps/desktop/src/features/coding` | Monaco, files, diff, side panes, task state | active Revision 4 acceptance surface | Use fixture projects and focused packaged smoke before broad matrix |

## 6) `[ASK USER]` Questions

1. `[ASK USER]` Should Skai adopt a repository-wide formatter/linter, and if so which toolchain should be authoritative?
2. `[ASK USER]` Which supported release platforms should receive manual screen-reader and native-compositor acceptance first: Windows, Ubuntu Linux, or both?

## 7) Evidence

- `docs/codebase/.codebase-scan.txt`
- `docs/planning/SKAI_PREMIUM_UI_PROGRESS.md`
- `docs/operations/RELEASE_READINESS.md`
- `docs/operations/PRODUCTION_READINESS_GAPS.md`
- `docs/engineering/ARCHITECTURE.md`
- `docs/planning/implementation-plans/codebase-refactor.md`
- `apps/desktop/electron/preload.cjs`
