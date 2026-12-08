# Repositories and branches

This is the record for **HC-01.01**: the canonical production repository and branch for CreatorsHire.

## Frontend (this repository)

| | |
| --- | --- |
| Repository | [Hanumabathini/ugc-platform-prototype](https://github.com/Hanumabathini/ugc-platform-prototype) |
| Canonical branch | `main` |
| What it is | The static single-page app (HTML, CSS and JavaScript) |
| Live site | https://hanumabathini.github.io/ugc-platform-prototype/ (brand domain https://creatorshire.com is bought but not live; see [DOMAIN.md](DOMAIN.md)) |
| How it ships | GitHub Pages publishes from `main` on every merge. After a merge, every changed file served by Pages must be byte-identical to `main`. See [ops/RUNBOOK.md](../ops/RUNBOOK.md). |

Do not force-push `main`. Roll back with a revert pull request.

## Backend (private repository)

| | |
| --- | --- |
| Repository | [Hanumabathini/ugc-platform](https://github.com/Hanumabathini/ugc-platform) (private) |
| What it holds | Postgres migrations (`supabase/migrations`), Edge Functions, and operations such as the backup workflow |
| Live database | Supabase project `creator-hub-beta` (ref `fzslnrmxewcthtjnqqhy`), currently on the Free plan. This is the **beta** environment. A separate production project has not been created. |
| Migrations | Applied in order to `creator-hub-beta`. The complete set as applied is recorded on **ugc-platform pull request #13** (branch `db/deal-room-connect`). That pull request is open and is **not merged** until the owner reviews it. Backend `main` may lag that branch. |
| Backups | **ugc-platform pull request #14** adds a scheduled daily backup. It is not merged and has not been run. The first run waits until the owner saves the `SUPABASE_DB_URL` repository secret. |

Authorization lives in the database (row-level security and `SECURITY DEFINER` functions). The browser is never trusted.

## What is not canonical

- Feature, audit, checklist and `claude/project-thread-*` branches on this repository are historical working branches. After a pull request is merged, `main` is the source of truth. The branch and commit audit is in [BRANCH-AUDIT.md](BRANCH-AUDIT.md) (HC-01.02).
- Open prototype pull requests #3, #8, #9 and #11 predate the Deal Room work now on `main`. They are reviewed under HC-01.03–01.06 and 01.08. They must not be merged or closed without the owner's decision.
- Other Supabase projects used for unrelated products are out of scope and must not be changed.
- This public repository must not hold database passwords, test logins, or other secrets.

## Related documents

- [ops/RUNBOOK.md](../ops/RUNBOOK.md) — deploy, verify and roll back
- [ops/STAGING.md](../ops/STAGING.md) — environments, and what blocks a staging project
- [ops/BACKUP-RESTORE.md](../ops/BACKUP-RESTORE.md) — backups and restore
- [BRANCH-AUDIT.md](BRANCH-AUDIT.md) — branch and commit audit (HC-01.02)
- [BACKEND-REVIEW.md](BACKEND-REVIEW.md) — private backend dependencies and migrations (HC-01.07)
- [SCHEMA.md](SCHEMA.md) and [SCHEMA-REFERENCE.md](SCHEMA-REFERENCE.md) — database schema from the migrations (HC-02.01)
- [PR-RECONCILE.md](PR-RECONCILE.md) — reconcile open early prototype pull requests (HC-01.08)
- [OBSOLETE.md](OBSOLETE.md) — obsolete-implementation check; nothing was removed (HC-01.09)
- [ARCHITECTURE.md](ARCHITECTURE.md) and [AGENTS.md](../AGENTS.md) — architecture and contributor notes (HC-01.10)
- [CHECKLIST-STATUS.md](../CHECKLIST-STATUS.md) — execution tracker for the HC Master Execution Checklist
- [SECURITY-SCAN.md](../SECURITY-SCAN.md) — dependency and secret-scan notes
