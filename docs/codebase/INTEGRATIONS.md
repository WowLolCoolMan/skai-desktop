# External Integrations

## 1) Integration Inventory

| System | Type | Purpose | Auth model | Criticality | Evidence |
|---|---|---|---|---|---|
| Electron IPC | local process boundary | Window lifecycle, file pickers, host process, protected APIs | sender validation and context isolation | high | `apps/desktop/electron/main.cjs`, `preload.cjs` |
| Agent Host | local stdio protocol | Model, task, project, conversation, media, MCP, and settings operations | local profile/process boundary | high | `services/agent-host/Protocol` |
| Ollama / OpenAI-compatible loopback APIs | local HTTP | Chat/model discovery and local inference | endpoint-local; optional local auth | high | `native/SkaiDesktop.Core/Services`, `docs/guides/MODEL_LIBRARY.md` |
| AirLLM | optional local Python worker | Disk-streamed Hugging Face inference for models that do not fit the usual local runtime | explicit Marketplace install into a user-local environment; hidden from default provider choices, Settings callouts, Integrations copy, Model Library guidance and install-path filters, Chat primary picker/retry/vision preflight/context labels, Workspace Search model results/filter, Coding Activity specialist-model dropdown/project context/task-history/active-agent labels, Coding Project default picker/profile restore, Settings Agents subagent picker/profile restore, A/B Compare selectors, Onboarding labels, capacity disclosure, default model catalog searches, and server model inventories until dependencies are ready; explicit unready `models.list` requests return an empty inventory instead of ordinary endpoint models; missing-runtime recovery guidance points only to Marketplace → Tools; native `IsInstalled` means dependency readiness, not merely a staged worker; automatic capacity fallback is disabled for new profiles and only enabled by an explicit Settings toggle when the runtime is installed; a successful Marketplace install broadcasts `skai:airllm-status-updated` so open surfaces refresh without a reload | medium | `native/SkaiDesktop.Core/Services/AirLlmProvider.cs`, `apps/desktop/src/features/catalog/MarketplacePage.tsx`, `apps/desktop/src/features/catalog/marketplaceModelFilters.ts`, `apps/desktop/src/features/catalog/useMarketplaceModelSearch.ts`, `apps/desktop/src/features/catalog/ModelsPage.tsx`, `apps/desktop/src/components/ui/ModelPicker.tsx`, `apps/desktop/src/features/chat/ChatCapacityPopover.tsx`, `apps/desktop/src/features/chat/ChatComposer.tsx`, `apps/desktop/src/features/chat/ChatMessage.tsx`, `apps/desktop/src/features/chat/ChatPage.tsx`, `apps/desktop/src/features/chat/ComparePage.tsx`, `apps/desktop/src/features/coding/CodingPage.tsx`, `apps/desktop/src/features/coding/CodingTaskInspector.tsx`, `apps/desktop/src/features/onboarding/OnboardingPage.tsx`, `apps/desktop/src/features/search/WorkspaceSearchPage.tsx`, `apps/desktop/src/features/settings/SettingsPage.tsx`, `services/agent-host/Protocol/AgentHostLoop.MarketplaceModels.cs`, `services/agent-host/Protocol/AgentHostLoop.Models.cs` |
| ComfyUI / Diffusers | local HTTP or worker process | Image generation/edit workflows | local endpoint or managed runtime | medium | `docs/guides/LOCAL_IMAGE_GENERATION.md` |
| Local voice runtimes | local process/native API | TTS and Whisper transcription | local files/processes; install is explicit through Marketplace → Voices | medium | `docs/engineering/ELECTRON_CSHARP_VOICE_ARCHITECTURE.md`, `apps/desktop/src/features/catalog/MarketplacePage.tsx`, `apps/desktop/src/features/catalog/PluginsPage.tsx` |
| Git/GitHub | local Git plus user-authorized remote | Repository status, review, commit, push, and PR workflows | credential store / GitHub CLI | high for coding workflows | `docs/guides/GITHUB_INTEGRATION.md`, `native/SkaiDesktop.Core/Infrastructure` |
| MCP stdio/loopback HTTP | local tool protocol | Reviewed tools and server health | connection-specific credentials/approval | medium | `native/SkaiDesktop.Core/Services`, `scripts/smoke-rea-mcp.cjs` |

## 2) Data Stores

| Store | Role | Access layer | Key risk | Evidence |
|---|---|---|---|---|
| Local JSON profile files | Settings, chats, tasks, projects, memory, schedules | Agent Host/Core stores | Growth/recovery is not transactional | `docs/engineering/ARCHITECTURE.md`, `services/agent-host` |
| Local IndexedDB | Voice clips and generated media metadata | Renderer feature modules | Browser storage lifecycle and retention | `apps/desktop/src/features/catalog/VoiceWorkbench.tsx` |
| Model/runtime directories | Downloaded models, voice/image runtimes | Core runtime installers | Disk use, checksum, cleanup, and licensing | `docs/guides/MODEL_LIBRARY.md`, `services/airllm` |

## 3) Secrets and Credentials Handling

- Credentials are stored through local protected mechanisms where implemented (Windows DPAPI or Linux Secret Service) rather than in renderer state (`docs/engineering/INTEGRATIONS.md`, `native/SkaiDesktop.Core/Infrastructure`).
- GitHub and MCP credentials are scoped to the integration/connection; hosted chat model credentials are not a shipped route. Agent Host exposes `github.status`, the device-flow `github.auth.*` methods, repository listing, and guarded `github.repositories.clone.start/status/cancel` without projecting credentials into the renderer. Settings → Integrations stores only the public GitHub App client ID, guides the user through device authorization, and keeps the resulting access token inside protected host storage. Projects exposes a connection-gated repository browser and an explicit destination-folder clone action; bounded partial-clone cleanup has native regression evidence, while live account consent/refresh and conflict/cancellation/retry lifecycle remain open.
- The local-only audit and repository hygiene checks reject forbidden hosted inference routes and secret-like artifacts (`scripts/audit-local-only.cjs`, `scripts/check-repo-hygiene.cjs`).
- Rotation and revocation are integration-specific; MCP revocation uses immutable connection IDs. `[TODO]` Document a single cross-integration credential rotation contract.

## 4) Reliability and Failure Behavior

- Requests use bounded sizes, cancellation, and timeouts in host/provider adapters; long-running work is scheduled in the background with durable task state (`services/agent-host/Protocol/AgentHostLoop.Host.cs`).
- The client/host protocol version and advertised `runtime.health` method
  surface have a focused drift guard (`scripts/check-agent-protocol-contract.cjs`).
  It fails closed for advertised methods without dispatchers and for duplicate
  method names; the current dispatcher and capability surfaces are reconciled.
- Marketplace model downloads expose progress/cancel and ModelScope-managed resume; not every runtime-owned download is resumable (`docs/engineering/INTEGRATIONS.md`).
- There is no uniform retry/backoff/circuit-breaker layer across all integrations. Provider health and resumable-download behavior remain partial.
- Unsupported hosted routes and unavailable sandboxes fail closed rather than silently switching to another provider (`README.md`, `docs/engineering/ARCHITECTURE.md`).

## 5) Observability for Integrations

- User-visible status, errors, progress, and cancellation are surfaced through protocol responses and feature state.
- Acceptance scripts record concise pass/fail evidence and sanitized diagnostics; no telemetry vendor or hosted observability pipeline is configured. Advanced diagnostics can export a redacted `skai-diagnostics.v1` report with a local report ID for support conversations; prompts, attachments, and credentials are not included.
- Missing visibility: unified provider health, structured cross-process tracing, and an end-to-end operation correlation view. The diagnostics report ID identifies one snapshot only; `[TODO]` add cross-process operation correlation IDs if the product adopts a support trace format.

The packaged Coding acceptance path uses a disposable loopback
OpenAI-compatible endpoint for the model-backed Side chat check. It intentionally
verifies the real renderer bridge, Agent Host task queue, project file read, and
conversation linkage without requiring Ollama, GitHub, or hosted credentials.

## 6) Evidence

- `docs/engineering/INTEGRATIONS.md`
- `docs/engineering/ARCHITECTURE.md`
- `apps/desktop/electron/main.cjs`
- `apps/desktop/electron/preload.cjs`
- `services/agent-host/Protocol/AgentHostLoop.Dispatch.cs`
- `native/SkaiDesktop.Core/Infrastructure`
- `docs/guides/MODEL_LIBRARY.md`
- `docs/guides/LOCAL_IMAGE_GENERATION.md`
