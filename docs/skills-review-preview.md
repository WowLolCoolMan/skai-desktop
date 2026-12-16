# Skills review preview prototype

This is an isolated, local-only fixture. It is not a production route and does not install, approve, enable, authorize, or execute skills.

## Reproduce

1. From the prototype worktree, run:

   `dotnet run --project native/SkaiDesktop.Core.Tests/SkaiDesktop.Core.Tests.csproj`

   The native test runner creates a temporary manually authored draft, validates it with `SkillDraftValidator`, builds a `SkillReviewPreview`, and checks the exported fields and no-run boundary.
2. Run the headless/static contract check:

   `node scripts/test-skill-review-preview.cjs`

   The browser and test harness use the same checked-in `scripts/skill-review-preview.js` file. The test imports its binder with a small DOM and crypto fixture; it does not extract or execute HTML source.

3. Open `scripts/skill-review-preview.html` in a local browser and optionally load a native `preview.json` fixture when one is exported by a fixture harness. The file input reads JSON locally; it does not make a network request.

## What is authoritative

The native validator and `SkillReviewPreviewBuilder` are authoritative for the fixture’s digest, permissions, status, and reason. The HTML has only presentation and local fixture loading; its draft button is deliberately non-authoritative and does not create approval records.

## Expected states

- `Pending`: valid draft with no approval record.
- `ReapprovalRequired`: current digest or permissions differ from the reviewed record.
- `Denied`: the reviewed decision is denied.
- Invalid drafts return repair messages and cannot confer approval.

## Inspector contract

The read-only inspector reports requested, effective, and blocked capability counts. A capability is effective only when the validated packet is approved and the capability is unchanged from the reviewed permission set. Pending, denied, reapproval-required, added, removed, invalid, or missing-summary states are non-effective.

Review packets are bounded to 64 permission/capability entries. This is a hard packet limit: a valid packet is complete by contract, and larger inventories are rejected before inspection. The packet also requires the exact `skai.skill-review.v1` schema, `local-validation` fixture identity, the declared `read-only-review` and `local-fixture` capabilities, and a matching SHA-256 fingerprint.

The HTML preview is presentation-only. It displays `complete yes` for valid bounded packets and uses a conservative blocked fallback when an older fixture omits the optional summary. It never creates approval records or enables a skill.

The behavior harness uses one local `new Function` call only to load the static preview script into its dependency-free DOM shim. It never evaluates imported fixture text or skill instructions. The production preview HTML itself must remain free of dynamic code construction.

## Current production gap

The prototype is not wired into Marketplace or the installed-skills route. Production integration still needs a native bridge/API that loads the approved record and current validated package, returns the same bounded packet, and renders it in Marketplace without adding implicit activation. That integration must preserve the hard bounds, provenance checks, explicit approval boundary, and no-execution behavior covered here.

Production authoring, approval persistence UI, installation, activation, and runtime execution remain intentionally unimplemented.

## Sources follow-up handoff

The isolated `AnswerSourcesPrototype.tsx` demonstrates the proposed read-only presentation contract without wiring it into Chat. It maps bounded answer-level sources to numbered cards, preserves message identity, treats non-HTTP references as inert, and shows a no-sources state only for research-mode answers. The lead-owned integration points are the renderer `Message` type, native-message mapping in `useChatWorkspace.ts`, and `ChatMessage.tsx`; those files remain untouched in this prototype.

## Production integration checklist

- [ ] Load the current package through the native validator; do not trust renderer-supplied permissions or digests.
- [ ] Load the approval record through the versioned store and project `Pending`, `ReapprovalRequired`, `Approved`, or `Denied`.
- [ ] Emit the exact bounded review packet; reject invalid schema, fixture identity, provenance, permissions, capability state, or fingerprint.
- [ ] Render requested/effective/blocked counts and the complete status in the installed-skill inspector.
- [ ] Keep review read-only. Approval must be a separate explicit human action with its own audit record.
- [ ] Keep installation, enablement, authorization, and execution behind separate explicit controls and gates.
- [ ] Add bridge/API tests for restart, changed digest, changed permissions, denial, malformed packet, oversized packet, and no-run behavior.
- [ ] Add packaged UI tests for visible recovery reasons, keyboard access, and absence of implicit network or process actions.
- [ ] Preserve the local-only boundary unless product/security review explicitly changes it.
