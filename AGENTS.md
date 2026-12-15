# Skai Desktop contributor instructions

Scope: entire repository. A nearer AGENTS.md may add subsystem checks, but may not weaken these gates.

## Before editing
1. Read [todo.md](todo.md), the only active execution backlog and live status ledger. Check its work gate, pick one task ID and confirm that another person or agent does not already own that slice.
2. Read [Development & QA](docs/DEVELOPMENT_AND_QA.md) and the relevant [Architecture](docs/ARCHITECTURE.md) section. The [docs index](docs/README.md) says which documents are authoritative. Old plans, capability snapshots, archive notes and previous test packages are references, not current instructions.
3. Record task ID, owner, baseline commit, intended files and acceptance check before editing. Do not stage or overwrite unrelated dirty changes. Keep one scoped branch per independently reviewable change, based on current origin/main; use a fresh worktree if needed.

## While the docs gate is on HOLD
Only documentation alignment, repository inventory, evidence review and checks of this documentation workflow are in scope. Preserve work in progress; do not start new feature coding, packaging, cleanup deletes or releases. Only the maintainer can reopen the gate in todo.md after the docs PR passes review. A passing link check cannot release the hold by itself.

## Evidence and handoff
- Reproduce a failure before fixing it. Capture the user workflow and a failing regression test where possible. Never remove an assertion or loosen a security check just to get green.
- Report exact command and exit code, baseline commit, affected files, observed result, evidence grade (LIVE, MOUNTED, FIXTURE, FAIL, BLOCKED, NOT RUN) and what remains unverified. Attach shareable evidence, not absolute local paths or user data. An unrelated run, a screenshot, a fake backend or a different artifact cannot certify the requested release.
- Keep user-facing behavior, the appropriate guide and the same TODO record in the same patch. Mark done only when its declared proof exists. A blocker needs a cause, next action and owner or dependency, not a vague status.
- Respect local-only choices and explicit project scope; use synthetic profiles for tests. No unrequested microphone, external tools, downloaded code, destructive cleanup, main push, tag or release. Use the least costly capable model for routine work; reserve a stronger model for a bounded blocker.
- Before handoff run `node scripts/check-project-docs.cjs`, `git diff --check`, and the focused tests listed for the task. For even small docs changes, verify links and claims. Close or reassign the task when done.

## GitHub
Use main as the integration branch and a scoped reviewed PR as the normal route. Match the [PR template](.github/PULL_REQUEST_TEMPLATE.md). Before proposing to remove any branch, verify its exact remote tip, PR/disposition, ancestry to main and linked local worktrees. Preserve unique or uncertain work. Protected settings and branch deletions require explicit maintainer approval.
