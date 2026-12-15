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

See the [Capability Matrix](docs/planning/CAPABILITY_MATRIX.md) for tested paths and limits. Companion calls remain a prototype. Check the current backlog for routes and runtimes that still need live verification.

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
