# Skai Desktop

<div align="center">
  <img src="assets/branding/skai-workspace-banner.svg" width="880" alt="Skai Desktop: a workspace for local AI" />

  <p><strong>Your local AI workspace for chat, coding, and creative tools.</strong></p>
  <p>Bring your models. Keep conversations, project context, and creative tools together.</p>
  <p><a href="https://github.com/WowLolCoolMan/skai-desktop/releases">Releases</a> &nbsp;·&nbsp; <a href="docs/USER_GUIDE.md">User guide</a> &nbsp;·&nbsp; <a href="docs/README.md">Documentation</a> &nbsp;·&nbsp; <a href="todo.md">Current backlog</a></p>
</div>

## Explore the workspace

| Workspace | What you can do |
| --- | --- |
| Chat | Keep conversations, attach context, and revisit saved threads. |
| Coding | Connect a project, inspect files, and review proposed changes. |
| Models | Discover local runtimes and choose a model explicitly. |
| Media | Explore local image and speech workflows with supported runtimes. |
| Marketplace | Browse supported catalogs and review installations. |

Skai Support is an optional, local reflection preview in source. Companion has a
separate session-only Workspace notebook. Neither is a released clinical service
or a durable Companion diary. See the [User Guide](docs/USER_GUIDE.md#skai-support)
for setup and privacy limits.

See the [Capability Matrix](docs/planning/CAPABILITY_MATRIX.md) for tested paths and limits. The Companion workspace, native calls, and SkaiFall app-window sharing are not release-qualified. Their acceptance criteria live in [release readiness](docs/operations/RELEASE_READINESS.md#current-promotion-gate).

> **Release status:** [v0.1.6](https://github.com/WowLolCoolMan/skai-desktop/releases/tag/v0.1.6) is the latest public **unsigned test build**, not a production release. Passing source checks or inspecting a review artifact does not certify native behavior, installation, or in-app updates.

## Get started

1. Check [Releases](https://github.com/WowLolCoolMan/skai-desktop/releases) and the [release readiness evidence](docs/operations/RELEASE_READINESS.md) for your platform.
2. Start a supported local model runtime and select its model in Skai.
3. Open Chat for a conversation or connect a folder to start a Coding project.

For setup details, see the [User Guide](docs/USER_GUIDE.md) and [local model library](docs/guides/MODEL_LIBRARY.md).

## Build from source

Windows 10 or 11, Node.js 24, and the .NET 10 SDK are the documented development prerequisites. Local AI responses also require a supported runtime.

```sh
npm ci --prefix apps/desktop
npm run desktop:dev
```

Follow [Development & QA](docs/DEVELOPMENT_AND_QA.md) for verification and [Architecture](docs/ARCHITECTURE.md) for the process boundaries.

## Project status

The [current backlog](todo.md) records active priorities and acceptance gates. The [Roadmap & Status](docs/ROADMAP_AND_STATUS.md) contains dated context. The [future features list](docs/planning/FUTURE_FEATURES.md) describes proposals.

## Contribute

Read [Contributing](CONTRIBUTING.md) and the [agent instructions](AGENTS.md) before making changes. Include evidence for user-facing changes and follow the documented review process.

<details>
<summary><strong>Platform, privacy, and licensing notes</strong></summary>

## License and reference use

Skai Desktop is published under a modified MIT-style license. The repository
is open for research, evaluation, learning, and independent implementation.

- You may study how Skai works and use its ideas, workflows, and general
  concepts as reference for your own implementation.
- Please do not copy and paste, adapt, or incorporate Skai source code or
  substantial portions of it into another project without written permission.
- Skai names, logos, and other branding are not licensed for reuse or implied
  endorsement.
- Third-party components and earlier versions that were released under MIT or
  another license remain governed by those original terms.

Read the complete [Skai Desktop Modified MIT License](LICENSE),
[contribution terms](CONTRIBUTING.md), and [third-party notices](THIRD_PARTY_NOTICES.md)
before reusing anything from the repository.

## Local-first, with clear boundaries

Chat inference in the shipped release runs through the local model runtime you select. Skai does not send chat prompts to hosted model providers or silently fall back to a cloud model. Skai does not sell model access; you choose and configure your own runtimes.

Some actions connect to their own services, for example, web search, GitHub operations, or catalog and model downloads. Those integrations use the network to perform the action you selected. Optional user-connected cloud and hybrid **chat model** routes are planned, but are not available in the current release. Before those routes ship, the provider gateway must provide explicit routing, protected credentials, clear data disclosure, and an offline-only mode.

## Safer project commands

Coding Agent commands are isolated by the operating system:

- **Windows:** AppContainer isolation limits project commands to the selected project and required read-only runtime paths, with no network access. A Job Object also limits process count and memory. If Windows cannot establish the sandbox, Skai refuses to run the command.
- **Linux:** Bubblewrap isolates project commands with read-only system paths, a writable selected-project directory, a private temporary directory, and separate process, network, IPC, and UTS namespaces. Resource limits use systemd cgroups. If Bubblewrap or required namespaces are unavailable, Skai refuses to run the command.
- **Other platforms:** Coding Agent commands remain disabled until Skai can establish a supported sandbox. Skai does not fall back to unrestricted project commands.
- **Interactive Terminal:** This is a separately user-opened shell and does not use the Coding Agent command sandbox.

See the [capability matrix](docs/planning/CAPABILITY_MATRIX.md) for acceptance evidence and remaining platform gaps.

## Linux desktop notes

Linux x64 packages use a per-user installer and do not require root for installation. Extract the `Skai-Desktop-electron-linux-x64` archive and run `./install.sh`; `./uninstall.sh` removes the app while keeping your data. The current package and update acceptance status is in the [release readiness report](docs/operations/RELEASE_READINESS.md).

Window behavior depends on your desktop environment:

- **Wayland:** Skai uses XWayland by default so pet windows can be positioned. Set `SKAI_OZONE_PLATFORM=wayland` to use native Wayland; the compositor then controls pet placement and dragging.
- **Tiling window managers:** Pets request a floating window. Add a window rule if your manager tiles them.
- **X11 without a compositor:** Transparent pet windows may appear black. Run a compositor such as `picom`, or hide desktop pets from the tray or Settings.
- **System tray:** Closing the window keeps Skai running only when a tray host is available. Without one, closing quits the app.

macOS is not yet covered by the release acceptance matrix, and Coding Agent commands are disabled there.

## Project structure

```text
apps/desktop/              Electron + React desktop app
services/agent-host/       Persistent .NET host and protocol boundary
native/SkaiDesktop.Core/   Shared provider, persistence, workflow, and safety logic
assets/                    Branding and built-in desktop pet assets
docs/                      Guides, plans, release evidence, and research
```

</details>
