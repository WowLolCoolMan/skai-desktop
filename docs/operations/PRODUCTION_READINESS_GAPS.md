# Skai Desktop — Production Readiness Gaps

> Historical readiness snapshot last updated 2026-12-03. Its release and
> product status is specific to that audit and is not current. Use
> [Roadmap & Status](../ROADMAP_AND_STATUS.md) for the checked-in product
> snapshot and [Release Readiness](RELEASE_READINESS.md) for artifact gates.

This snapshot recorded gaps remaining at the time of its audit before Skai
Desktop could be described as a production-ready Electron desktop application
and signed public release. Stable local data and credential identifiers
remain unchanged across the product rename.

The 2026-12-02 Windows evidence pass is green: 22 staged smoke checks,
packaged artifact startup, the 22-route UI matrix across five window sizes,
accessibility (zero WCAG violations), overflow, themes, and five consecutive
fresh-launch release-loop runs. A fresh packaged quick-matrix regression on
2026-12-03 also passed all 22 routes × five window sizes after the Marketplace
optional-runtime changes. These checks reduce renderer and packaged-workflow
risk but do not replace the platform, signing, live-service, or manual acceptance
listed below.

## P0 — release blockers

- Maintain the capability matrix and close the remaining Electron release gates.
- Run the final smoke, bug-check, accessibility, overflow, theme, and UI checklist against the exact packaged artifacts, not only development builds. The Windows release workflow now invokes the packaged quick UI matrix plus overflow and theme gates after artifact accessibility; the published-run evidence is still required before release.
- Configure and verify code signing for every published desktop target, including certificate provenance, timestamping, notarization where applicable, and published checksums.
- Produce trusted Electron installers/uninstallers and verify clean install, upgrade, data retention, uninstall, and rollback behavior.
- Validate packaged runtime behavior on Windows 11, supported Windows 10 editions, Ubuntu, Debian, Fedora, and Arch; record architecture and runtime versions separately.
- Validate import of a user-provided legacy chat archive on Windows and Linux, including preview, cancel/no-write, restart, duplicate protection, edited-chat preservation, interruption recovery, and keyboard focus restoration.
- Establish a signed update channel with an explicit rollback strategy and verify the published artifact URL and digest from a clean machine.

## P1 — platform parity and reliability

- Keep current local inference behavior stable while implementing the approved
  local, cloud, and hybrid provider direction. Hosted routing is not enabled in
  the current release; the provider gateway must add explicit user consent,
  OS-protected credentials, clear data-destination disclosure, no silent
  fallback, and a verified offline-only mode before it is advertised as ready.
- Finish coverage for scanned-PDF OCR, audio input, spreadsheet/data analysis, and model capability/vision compatibility discovery.
- Verify Linux keyring setup and provide actionable installation guidance when Secret Service is unavailable.
- Exercise GitHub empty-permission, permission-denied, network-failure, clone-conflict, cancellation, and retry states in isolated profiles with real credentials.
- Verify the Claude Code bridge on supported OSes with the official CLI installed, including sign-in, reauthorization, cancellation, missing-CLI guidance, and no-key secret isolation.
- Keep provider failures actionable without exposing secrets, and complete live keyboard-focus acceptance for every retry/edit recovery path. Send, retry, and edit now preserve provider/model context with redaction in the packaged Chat path.

## P1 — interaction and accessibility acceptance

- Run live keyboard and Narrator/assistive-technology passes across navigation, dialogs, composer, model library, GitHub, terminal, import/export, and error recovery.
- Complete Linux/Skia and narrow-layout interaction smoke; static UI contracts are necessary but cannot prove runtime focus behavior.
- Visually verify the Electron Settings redesign in a running packaged build.
- Complete live acceptance of pet attacks, cursor targeting, multi-monitor placement, activity indicators, and collision behavior across workspace sizes. The asset and behavior checks pass, but they do not validate visual timing or every compositor.
- Consolidate transient success/error feedback into a consistent status system while keeping actionable failures visible until dismissed.
- Keep all visual and interaction behavior in the Electron renderer; no second desktop UI stack is permitted.

## P2 — polish and product quality

- Improve model-library explanations for compatibility, task support, licensing, download size, import progress, and failure recovery.
- Add clearer per-provider capability messaging before a user attaches unsupported media.
- Voice Marketplace availability and setup messaging is now explicit: supported
  engines remain discoverable, installable entries provide a local setup action,
  and voice controls stay hidden until a runtime is installed. Native speech
  quality, OS speech-service differences, and recovery still need live
  platform acceptance.
- Keep the packaged UI matrix green across supported window sizes; live keyboard and assistive-technology behavior still needs acceptance on each supported platform.
- Keep the redacted, exportable diagnostics report stable and easy to attach to a bug report. The current `skai-diagnostics.v1` export includes check metadata and a local report ID, but no prompts, attachments, or credentials; cross-process operation tracing remains optional future work.

## Exit criteria

The project is ready to publish only when every P0 item has attached evidence, all required P1 acceptance runs pass on packaged artifacts, signing and rollback are verified, and the release workflow's fail-closed gates are configured. Current automated coverage is strong, but passing tests alone does not close the platform, signing, or live-runtime gaps above.

Authoritative detail and historical evidence:

- [Architecture](../ARCHITECTURE.md)
- [Capability matrix](../planning/CAPABILITY_MATRIX.md)
- [UI reference progress](../planning/SKAI_PREMIUM_UI_PROGRESS.md)
- [Rolling updates](ROLLING_UPDATES.md)
