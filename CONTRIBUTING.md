# Contributing to Skai Desktop

Thanks for helping improve Skai Desktop. Read this guide before opening an
issue or pull request.

## Before you start

- Follow [the repository instructions](AGENTS.md) and choose a task from [the active TODO](todo.md). Only the active TODO controls the work gate. Run the docs check, keep the task and evidence up to date, and use the PR template.

- Check [Roadmap & Status](docs/ROADMAP_AND_STATUS.md), the [capability
  matrix](docs/planning/CAPABILITY_MATRIX.md), and [future features](docs/planning/FUTURE_FEATURES.md)
  to see current plans and avoid duplicate work. Follow [Development & QA](docs/DEVELOPMENT_AND_QA.md)
  for setup and verification commands.
- For substantial changes, open an issue first to agree on scope and approach.
- Keep Skai local-first. Current releases use local model inference. The
  approved provider-gateway plan adds optional user-connected remote routes;
  any implementation must disclose remote data, protect credentials with the
  OS, honor offline-only mode, and never silently switch providers. Do not add
  unreviewed data collection.
- Keep the Electron + React UI, isolated preload bridge, .NET Agent Host, and
  headless Core architecture. Do not introduce a second desktop UI stack.
- Do not submit copied code, assets, model weights, or documentation unless you
  have the rights to contribute them and have documented their source and
  license.

## License and contribution terms

The Skai-owned source is published under the [Skai Desktop Modified MIT
License](LICENSE). Research, evaluation, learning, and independent
implementations of ideas and workflows are welcome. Please do not copy and
paste, adapt, or incorporate Skai source code or substantial portions of it
into another project without written permission. Skai branding is not licensed
for reuse. Third-party components retain their own licenses; see
[THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

Before a pull request can be merged, each contributor must agree to the
[Contributor License Agreement](CONTRIBUTOR_LICENSE_AGREEMENT.md) by checking
the confirmation in the pull request template. This lets Skai Desktop accept,
maintain, and distribute contributions under the project's licensing terms.

## Development

1. Install Node.js 24 and the .NET 10 SDK for the checked desktop workflows.
2. Clone the repository and install desktop dependencies with
   `npm ci --prefix apps/desktop`.
3. Follow [Development & QA](docs/DEVELOPMENT_AND_QA.md) to run the desktop
   and choose checks for your change.
4. Make a focused change and add or update targeted automated coverage where it
   materially protects behavior.

Run the checks relevant to your change as described in [Development & QA](docs/DEVELOPMENT_AND_QA.md).
Do not claim a check passed unless you ran it. If a required runtime, device,
or platform is unavailable, report that limitation.

## Pull requests

- Keep each pull request focused and explain the user-visible result.
- Link the issue or roadmap entry and summarize the agreed implementation
  approach.
- List checks run and their results. Include screenshots for visual changes.
- Call out changes to local data, permissions, security boundaries, third-party
  notices, or supported platforms.
- Do not include secrets, private user data, generated build output, or unrelated
  changes.
- Maintainers may request revisions or close work that falls outside the
  project's product boundary or license.

## Reporting security issues

Please do not report a suspected vulnerability in a public issue. Follow
[SECURITY.md](SECURITY.md) instead.
