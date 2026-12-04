# Technology Stack

## 1) Runtime Summary

| Area | Value | Evidence |
|---|---|---|
| Renderer language | TypeScript 7 with React 19 JSX | `apps/desktop/tsconfig.json`, `apps/desktop/package.json` |
| Desktop runtime | Electron 45.4.1 with Vite 8.3.8 bundling | `apps/desktop/package.json` |
| Host runtime | .NET 10 console Agent Host | `services/agent-host/SkaiDesktop.AgentHost.csproj` |
| Core runtime | .NET 10 class library shared by host and tests | `native/SkaiDesktop.Core/SkaiDesktop.Core.csproj` |
| Package manager | npm with lockfile v3 | `package.json`, `package-lock.json`, `apps/desktop/package-lock.json` |
| Module/build system | Vite renderer build, Electron Builder packaging, `dotnet build` | `apps/desktop/vite.config.ts`, `package.json`, `.github/workflows/electron-ci.yml` |

## 2) Production Frameworks and Dependencies

| Dependency | Version | Role | Evidence |
|---|---:|---|---|
| React / React DOM | 19.3.1 | Renderer UI | `apps/desktop/package.json` |
| Electron | 45.4.1 | Desktop shell and IPC host | `apps/desktop/package.json`, `apps/desktop/electron/main.cjs` |
| Monaco Editor | 0.57.0 | Coding editor | `apps/desktop/package.json`, `apps/desktop/src/features/coding` |
| PDF.js / Tesseract.js | 6.5.438 / 7.0.0 | Local PDF rendering and OCR | `apps/desktop/package.json`, `apps/desktop/electron/pdf-ocr.cjs` |
| PdfPig / Porta.Pty / XTerm.NET | pinned centrally | Core PDF and terminal capabilities | `native/SkaiDesktop.Core/SkaiDesktop.Core.csproj` |

## 3) Development Toolchain

| Tool | Purpose | Evidence |
|---|---|---|
| TypeScript compiler | Strict renderer typecheck | `apps/desktop/tsconfig.json`, `apps/desktop/package.json` |
| Vite | Renderer production build | `apps/desktop/vite.config.ts` |
| Renderer bundle guard | Startup/lazy Monaco and per-language import boundaries | `scripts/check-renderer-bundle.cjs`, `package.json` |
| Electron Builder | Portable/installer packaging | `apps/desktop/package.json`, `scripts/package-electron.cjs` |
| Node syntax/audit scripts | Boundary, hygiene, release, and smoke checks | `package.json`, `scripts/` |
| .NET test project | Core behavior and safety tests | `native/SkaiDesktop.Core.Tests` |

No root ESLint or Prettier configuration was found; formatting is enforced by review and the existing TypeScript/C# build checks. `[TODO]` Add a formatter/linter only if the project adopts one as a deliberate convention.

## 4) Key Commands

```bash
npm ci --prefix apps/desktop
npm run desktop:typecheck
npm run desktop:build
npm run package:electron
npm test
npm run smoke:electron:ui-matrix
npm run smoke:electron:ui-matrix # with UI_MATRIX_EXERCISE_CODING=1 and UI_MATRIX_EXERCISE_SIDE_CHAT=1 for the model-backed split
npm run smoke:agent-host
```

## 5) Environment and Config

- Config is held in local profile JSON stores and process environment overrides; no committed `.env.example` or `.env.template` exists (`docs/engineering/INTEGRATIONS.md`, `services/agent-host/README.md`).
- Runtime targets include local Ollama/OpenAI-compatible loopback servers, local image/voice runtimes, and optional AirLLM; hosted chat inference is intentionally unavailable (`README.md`, `docs/engineering/INTEGRATIONS.md`).
- CI provisions Node 24 and .NET 10 on Ubuntu 24.04/Windows 2022 (`.github/workflows/electron-ci.yml`).
- Deployment is Electron packaging plus a self-contained Agent Host; production signing remains deferred (`docs/operations/RELEASE_READINESS.md`).

## 6) Evidence

- `package.json`
- `apps/desktop/package.json`
- `apps/desktop/tsconfig.json`
- `services/agent-host/SkaiDesktop.AgentHost.csproj`
- `native/SkaiDesktop.Core/SkaiDesktop.Core.csproj`
- `.github/workflows/electron-ci.yml`
- `docs/codebase/.codebase-scan.txt`
