# Roadmap & Status

> Historical product snapshot. For the active queue, work gate and current acceptance evidence see [todo.md](../todo.md). This page does not override the current ledger.

This page is a compact status snapshot for the repository at commit
`d265a8cba46a7d4de5151671574d032a5c2b1d4e`, the clean main tip used for this
documentation pass. It distinguishes released work, tested paths, known gaps,
and proposals. The [Capability Matrix](planning/CAPABILITY_MATRIX.md) is the
detailed feature-status source; the [Acceptance Evidence contract](operations/ACCEPTANCE_EVIDENCE.md)
and [Release Readiness report](operations/RELEASE_READINESS.md) hold test and
artifact detail.

## Release status

| Label | What the checked-in record says |
|---|---|
| Latest published version | [`v0.1.6`](https://github.com/WowLolCoolMan/skai-desktop/releases/tag/v0.1.6), published as a testing release on 2026-12-06 (UTC), per the official GitHub record. |
| Current source package version | `0.1.6`. The changelog has a `0.1.6` entry dated 2026-12-05. |
| Published assets and acceptance evidence | The official release includes the Windows installer, Ubuntu AppImage, Windows install-lifecycle evidence JSON, checksums, and signature metadata. The checked-in readiness report is dated 2026-12-03, before publication; it does not evaluate these published assets. Publication confirms availability, not that every platform or exact-artifact gate passed. |

This source snapshot's release table was checked against the official GitHub release record on 2026-12-11. Before installing or sharing a version claim, check [GitHub Releases](https://github.com/WowLolCoolMan/skai-desktop/releases) and review the dated [Release Readiness report](operations/RELEASE_READINESS.md) alongside the evidence attached to the specific release.

## Product status

The [Capability Matrix](planning/CAPABILITY_MATRIX.md) defines `working` as an
implemented path with focused test or smoke evidence, `partial` as a path with
an important workflow or platform gap, and `planned` as not implemented. Its
current snapshot is dated 2026-12-03; evidence below remains scoped to the
listed checks and environments.

| Area | Status | Practical boundary |
|---|---|---|
| Electron shell, navigation, settings | Working | Packaged route, accessibility, overflow, and theme matrices exist; manual visual review and native Linux acceptance remain incomplete. |
| Local Chat and model discovery | Working | Local conversations, model discovery, and several attachment paths have focused evidence. Some audio, OCR, multimodal timestamp, and broader hardware cases remain open. |
| Projects and Coding Agent | Partial | Project-linked threads, editor, review, undo, and guarded commands exist. External harnesses, some GitHub states, compact/platform acceptance, and parallel capacity remain limited. |
| Images and local media | Partial | Local workflows, saved history, cancellation, and missing-runtime recovery are covered. Optional 3D GLB generation and SkinTokens rigging require separately configured local runtimes and assets; live ComfyUI, 3D, and broader hardware acceptance remain open. |
| Voice, personas, and desktop pets | Partial | Local voice engines, speech input/output paths, personas, and optional desktop pets exist. Live device, speech quality, and platform behavior still need acceptance. |
| Skai Companion (AI) | Prototype; not shipped | This is separate from the older desktop-pet/Companion demo. Live voice calls and game interaction have not been verified; do not present either as a released capability. |
| Terminal, schedules, and integrations | Partial | Local surfaces and focused host tests exist; event dispatch, failure combinations, external-service states, and cross-platform coverage remain incomplete. |
| Hosted model inference | Planned | It is not available in the checked-in release. Skai does not silently fall back from a local model to a hosted provider. |
| Native macOS app and Coding sandbox | Not supported | No native macOS package or supported macOS Coding command sandbox is in the release acceptance matrix. |

See each row in the [Capability Matrix](planning/CAPABILITY_MATRIX.md) for the
specific scripts and remaining conditions. A passing source test does not
establish exact-artifact, real-hardware, or native-platform acceptance.

## Next release gates

1. Refresh the release record for the intended version and verify the exact
   Windows and Ubuntu artifacts, startup, install/update lifecycle, data
   retention, rollback, checksums, and user-visible failure recovery.
2. Complete the exact-artifact keyboard, accessibility, contrast, and
   supported-platform checks listed in [Release Readiness](operations/RELEASE_READINESS.md).
3. Keep local-provider readiness honest: test real local hardware/runtime
   combinations before widening model, voice, or image-generation claims.
4. Preserve fail-closed behavior when local providers, Coding isolation, or
   platform services are unavailable.

Code signing and signed update metadata remain explicitly deferred in the
release record. Do not infer they are complete from a green build.

## Proposals and prototypes

Items in [Future Features](planning/FUTURE_FEATURES.md),
[Skai Overhaul Opportunities](planning/SKAI_OVERHAUL_OPPORTUNITIES.md), UI
research, and implementation plans are proposals or technical references. A
checked box or implementation note in those documents does not mean a feature
is released. Use changelog entries for release history, the capability matrix
for feature status, and exact acceptance records for tested behavior.

## Documentation roles

- [User Guide](USER_GUIDE.md) explains everyday workflows.
- [Architecture](ARCHITECTURE.md) describes boundaries and data flow.
- [Development & QA](DEVELOPMENT_AND_QA.md) lists setup and reproducible gates.
- [Release Readiness](operations/RELEASE_READINESS.md) owns candidate evidence
  and blockers.
- [Changelog](../CHANGELOG.md) records versioned changes; an entry alone does
  not prove publication.

Use [the active TODO](../todo.md) for the current work queue, work gate, and
candidate acceptance. This historical snapshot and the
[Capability Matrix](planning/CAPABILITY_MATRIX.md) are evidence references,
not substitutes for retesting the exact candidate.
[Future Features](planning/FUTURE_FEATURES.md) records longer-term proposals.
