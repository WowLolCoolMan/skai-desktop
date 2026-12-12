# ARTEX External App integration scope

Status: discovery only. This document does not install, start, connect to, or invoke ARTEX.

## Product boundary

ARTEX is an optional external application integration. Marketplace may describe it and expose a reviewed details page, but must not imply that it is installed, healthy, authenticated, or usable until a local capability probe proves those facts.

The default boundary is loopback-only. Remote hosts, Docker sockets, PostgreSQL credentials, arbitrary shell commands, and cloud endpoints are not accepted by the initial integration.

## Marketplace experience

The External apps entry should show:

- publisher, source URL, version, license, and package provenance;
- whether ARTEX is detected, connected, unavailable, or unhealthy;
- exact local endpoint and health-check scope;
- requested permissions, including database/network/process access;
- install, connect, disconnect, update, and remove actions only when each action has a reviewed adapter;
- a clear “not installed” fallback with no fake Open/Use action.

No install or update action should appear until the adapter can show bounded paths, package hash, license, rollback behavior, and removal scope.

### Truthful adapter states

The adapter state machine must distinguish `not-installed`, `blocked-non-loopback`, `unhealthy`, `detected-not-connected`, and `connected`. Each state exposes only actions valid for that state; a missing or unhealthy service must never render an Open/Use action.

Read-only operations may proceed after health validation. Mutating operations remain blocked until a separate explicit approval is recorded for the exact operation and target.

## Security requirements

1. Validate endpoint as loopback (`127.0.0.1`, `localhost`, or `::1`) and reject redirects to non-loopback hosts.
2. Store credentials only through the OS-protected credential path; never localStorage, logs, support bundles, or Marketplace metadata.
3. Use an allowlisted protocol/API surface. Do not expose arbitrary SQL, shell, Docker, filesystem, or process controls.
4. Require explicit approval for every mutating operation and display the target database/project before execution.
5. Bound request size, timeout, response size, retries, and concurrent operations.
6. Redact tokens, connection strings, SQL values, and user content from diagnostics.
7. Disconnect must revoke the saved credential and remove only Skai-owned metadata; it must not delete ARTEX data.

## Licensing and supply chain

Before implementation, record the exact ARTEX repository/ref, license text, transitive runtime licenses, package hashes, installer source, and whether AGPL-3.0 obligations affect distribution, linking, or network interaction. Do not copy source or assets. A legal/product review is required before shipping an adapter.

The minimum install/update provenance record is: publisher, HTTPS source URL, version, license, package SHA-256, rollback version, and bounded `user-local-isolated` install scope. Missing or invalid fields fail closed and keep install/update unavailable.

### Lifecycle rules

Install, connect, update, rollback, disconnect, and removal are separate approval-gated transitions. A failed update enters `rollback-required` and cannot report success until the previously verified version is restored. Disconnect and removal revoke Skai-owned registration only; external ARTEX data is preserved.

Each transition records only bounded sanitized metadata: operation, target type/id, result, approval ID when applicable, and version when applicable. Credentials, connection strings, SQL values, external content, and full package output are excluded from audit records.

## Capability disclosure

Before connection, Marketplace exposes only health/discovery information. After a verified connected state, read-only capabilities may be listed, while create/update/delete capabilities remain visibly approval-gated; destructive operations require an additional confirmation. Timeout, unauthorized, malformed-response, and oversized-response errors map to concise recovery guidance without exposing raw service output.

## Acceptance checklist

- [ ] Synthetic no-install state shows details and no executable action.
- [ ] Loopback health probe succeeds only against a disposable local fixture.
- [ ] Non-loopback endpoint and redirect are rejected.
- [ ] Credential save/load/revoke uses the protected store and emits no secret-shaped logs.
- [ ] Read-only catalog/list operation works with bounded response data.
- [ ] Mutating operation pauses for approval and records sanitized audit metadata.
- [ ] Timeout, malformed response, oversized response, and unavailable service show truthful recovery states.
- [ ] Disconnect preserves external data and removes only Skai-owned registration.
- [ ] Package/license/hash provenance is visible before install/update.
- [ ] Legal/security review approves the final distribution boundary.
