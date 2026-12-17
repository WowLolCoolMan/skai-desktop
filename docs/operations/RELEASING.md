# Skai Desktop release guide

This is the operational source of truth for preparing a public Skai Desktop
release. A green local build does not establish that an installed app can update
through the published feed or that every desktop platform is accepted.

> **Current publication status:** [v0.1.6](https://github.com/WowLolCoolMan/skai-desktop/releases/tag/v0.1.6)
> was published on 2026-12-06 (UTC). Its public record lists the Windows setup
> package, Ubuntu AppImage, Windows lifecycle evidence JSON, checksums, and
> signature metadata. This confirms publication and attached assets only;
> assess the artifact evidence separately. The linked readiness report is a
> 2026-12-03 prepublication snapshot.

## Historical 0.1.6 targets

- Windows 11 x64: unsigned per-user NSIS installer for testing.
- Ubuntu 24.04 x64: unsigned AppImage for testing, with SHA-256 checksum.
- macOS and other Linux distributions are not release targets for 0.1.6.

The owner has deferred code signing until the app is more complete. Do not
describe the 0.1.6 test artifacts as signed or as a trusted production release.

The Windows installer and Linux AppImage are the auto-update packages. Their
electron-builder metadata (`latest.yml` and `latest-linux.yml`) must be
published with the exact files those manifests reference. A portable ZIP or
tarball may be offered as a supplementary download, but it is not the in-app
update path.

## Before tagging a future version

1. Set the matching version for the planned future release in the root and desktop package
   metadata.
2. Run `npm ci`, `npm ci --prefix apps/desktop`, `npm run check:syntax`,
   `npm run check:hygiene`, `npm run check:release-config`,
   `npm run audit:release-workflow`, `npm test`,
   `npm run desktop:typecheck`, `npm run desktop:build`, and
   `npm run agent-host:build`.
3. Exercise the exact packaged artifacts on clean Windows and Ubuntu machines;
   retain install, upgrade, uninstall, startup, update, and rollback evidence.
4. Complete keyboard, accessibility, contrast, and platform acceptance recorded
   in [release readiness](RELEASE_READINESS.md).
5. Confirm the repository Actions variables and secrets listed in
   [Windows installer release evidence](WINDOWS_INSTALLER.md) are configured.

Do not tag a future version while its required workflow gates or acceptance
items are unresolved. Keep the unsigned testing path explicit; production
signing is deferred by the owner.

## Update publishing contract

The Windows NSIS package and Linux AppImage are built from the same versioned
Electron payload as the rest of the release. The builder creates SHA-512 update
metadata. The workflow attaches each metadata file beside its corresponding
installer or AppImage. Do not rename those referenced assets after building.
Checksums, signatures, and supplementary archives are additional release
assets; they do not replace the updater metadata. The current updater validates
the downloaded artifact against SHA-512 metadata served over GitHub HTTPS, but
does not cryptographically verify the metadata itself. Treat signed updater
metadata as a remaining hardening item; do not describe this path as a signed
manifest until a supported, fail-closed verification path is shipped.

Automatic checking and background downloading are enabled by default in
packaged builds. Users can disable them or run an explicit manual check in
Settings. The app verifies downloads before staging them and asks the user to
restart. Release tags and update files must remain immutable after publication.

## Current status

Version [v0.1.6](https://github.com/WowLolCoolMan/skai-desktop/releases/tag/v0.1.6) was published on 2026-12-06 (UTC) for Windows and Ubuntu Linux. Its release record lists the installer, AppImage, lifecycle evidence, checksums, and signature metadata. The published-feed and install evidence from 0.1.4 remains historical and does not validate v0.1.6. The [release readiness report](RELEASE_READINESS.md) is a 2026-12-03 snapshot; check it alongside the exact v0.1.6 assets and newer acceptance evidence.

### Candidate evidence preflight

Set **exactly one** of `RELEASE_SIGNING_READY` and `RELEASE_UNSIGNED_TEST` to
the literal `true`. Leave the other unset or use `false`. Shared, non-secret
candidate flags are checked before packaging, before staging and at seal time.
A signed candidate's `SIGNATURES.txt` must be the exact Windows report followed
by the Linux report. Windows must report `Valid` for the desktop, Agent Host
and installer. Unsigned test inventories must carry the explicit test warning
and cannot be promoted. Check the mode and inventory contracts locally with
`node --test scripts/test-release-candidate.cjs scripts/test-release-workflow-order.cjs`.
These checks reject contradictory records, not forged signatures; independently
verify the actual signatures and publisher before approving any release.

### Windows signing script preflight

PowerShell reserves `$Host` regardless of case. The Windows signing step uses
`$agentHostExe` to target the packaged Agent Host alongside the desktop executable.
After both Authenticode checks pass, the provenance finalizer refreshes the
manifest and receipt against the exact checkout commit. The installer step
verifies that receipt again before packaging.

Run `node scripts/audit-release-workflow.cjs` and
`node --test scripts/test-release-signing-audit.cjs scripts/test-finalize-windows-provenance.cjs`
for source and synthetic checks. These do not prove native signing or installation.
