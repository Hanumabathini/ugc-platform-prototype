# Review of private backend dependencies and migrations

This is the record for **HC-01.07**. It is a read-only review. No backend pull request was merged or closed, and the live database was not changed.

Sources: the private [Hanumabathini/ugc-platform](https://github.com/Hanumabathini/ugc-platform) repository as of this review (5:14 AM CST, 5 December 2026), the frontend's [docs/REPOSITORIES.md](REPOSITORIES.md) and [SECURITY-SCAN.md](../SECURITY-SCAN.md), and a local file copy of the backend tree. Live `creator-hub-beta` was not queried.

## Repositories and open pull requests

| | |
| --- | --- |
| Canonical backend | Private `ugc-platform`. Holds Postgres migrations, Edge Functions, and operations such as the backup workflow. |
| Backend `main` | `4d149aa`. **Seven** migrations only (`20261203010000` through `20261203050000`). It lags the live beta schema badly. |
| Live database | Supabase project `creator-hub-beta` (ref `fzslnrmxewcthtjnqqhy`), Free plan, beta only. |

Open backend pull requests (none were merged or closed in this review):

1. **[#13 Deal Room connection layer + members-only briefs SELECT](https://github.com/Hanumabathini/ugc-platform/pull/13)** — branch `db/deal-room-connect` at `ed90ff6` (last pushed 4:47 AM CST today). 43 commits, 101 files. This is the working record of migrations and Edge Functions that have been applied to beta. The pull request body still describes only the first three additive files (`060000`–`062000`); the branch has grown far past that. **Leave open. Do not merge until the owner reviews it.**

2. **[#14 HC-19.07 scheduled daily database backup](https://github.com/Hanumabathini/ugc-platform/pull/14)** — branch `ops/db-backup-workflow` at `28c9bdb`, based on the stale `main` at `4d149aa`. It has not been run. The first run waits until the owner saves the `SUPABASE_DB_URL` repository secret. A restore test is explicitly out of scope until the full migration set is on `main`. **Leave open. Do not merge until the owner is ready, and rebase onto current `main` after #13 lands.**

3. **[#10 Add authenticated workroom milestone and activity backend](https://github.com/Hanumabathini/ugc-platform/pull/10)** — still a draft, based on `feature/payments-consent-messages`, not `main`. This was the companion to prototype pull request #9 (an early opt-in workroom adapter, reviewed under HC-01.05 and not to be merged). The live Deal Room schema on #13 superseded it. **Leave open for the owner. Do not merge.**

## Migrations on pull request #13

At `ed90ff6` the branch has **60** SQL files under `supabase/migrations`, from `20261203010000_identity_foundation.sql` through `20261203102000_analytics_speed.sql`. They cover identity, agreements, Handshake, desks, media, the community feed, moderation, notifications, profiles, analytics, portfolio consent, extensions, auto-approval, closure, offer expiry, discovery, renewals, account export, applicant caps, reviews, and later speed/index work.

A local working copy of the same tree also has two later files that are **not yet on the GitHub branch**:

- `20261203103000_deal_milestones.sql`
- `20261203103100_milestones_viewer_read.sql`

Those belong to the other worker's HC-08.07 / HC-02.08 milestones work (prototype pull request #122, left untouched). That pull request's body says they were applied to beta after a drift check and will be recorded on #13. Until they appear on `db/deal-room-connect`, the GitHub branch is one step behind that in-flight work. This review did not verify the live catalog.

## Dependencies the frontend relies on

Authorization is in the database (row-level security and `SECURITY DEFINER` RPCs). The browser is never trusted. The public anon key in `js/auth-config.js` is meant to be public ([SECURITY-SCAN.md](../SECURITY-SCAN.md)).

Edge Functions on the #13 branch, called from the prototype:

| Function | Used for |
| --- | --- |
| `deal-media` | Private deliverable files on a deal |
| `feed-media` | Community post images |
| `portfolio-media` | Portfolio media |

Frontend runtime library: self-hosted `@supabase/supabase-js` 2.119.0 (`js/vendor/supabase-js-2.119.0.min.js`), pinned and scanned. Private backend test packages noted in the security scan: `pg` 8.23.1 and `openid-client` 6.9.1, no audit findings at that scan.

## Recommendation

- **Do not merge ugc-platform #13, #14 or #10.** #13 is the right place to keep recording applied migrations, but backend `main` should only catch up after the owner reviews the whole branch (and, if they have landed, the in-flight milestone files). #14 still needs the secret and a rebase after #13. #10 is a superseded draft.
- Keep applying new beta migrations only through the existing, reviewed process on `db/deal-room-connect`. This review did not apply anything.
- A later schema document (HC-02.01) should be generated from these migration files or from scratch Postgres, not by changing the live database.

This review does not change application code, the private repository, or `creator-hub-beta`.
