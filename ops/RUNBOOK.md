# Runbook (HC-19.05, HC-19.08, HC-19.09)

## Moving parts
- **Frontend**: static files in this repo, served by GitHub Pages from `main` at https://creatorshire.com (custom domain since go-live; https://hanumabathini.github.io/ugc-platform-prototype/ redirects there). The "pages build
  and deployment" workflow publishes on every merge.
- **Database / Auth / Storage / Edge Functions**: Supabase project `creator-hub-beta`
  (ref `fzslnrmxewcthtjnqqhy`). Migrations live in the private repo `ugc-platform`
  (`supabase/migrations`, PR #13) and are applied in order. Edge Functions: `deal-media` and
  `feed-media` (JWT verification on).
- **Authorization lives in the database** (RLS and SECURITY DEFINER functions). The browser
  is never trusted.

## Deploying a change
1. Branch, open a PR, and get the tests green: local stub suites, the live e2e against the real project, and CI ("Responsive design QA" on the PR; after the merge, "Release checks" runs every offline test with `bash tests/run-offline-suite.sh`, which picks up new tests by itself, so a test never has to be added to a workflow list to count).
2. If there is a database change, write a **new** migration (never edit an applied one). Run the DB suite: `TEST_DATABASE_URL=… node --test *.dbtest.cjs`. Apply it to the project. Then **immediately** run the live tests that use the Edge Functions and the pre-request hook:
   ```
   BASE_URL=https://creatorshire.com LIVE_CREDS=… node tests/live-feed.e2e.js
   BASE_URL=… LIVE_CREDS=… node tests/live-media.e2e.js
   ```
   (On 2026-12-03 a new pre-request hook broke the Edge Functions for 19 minutes. These two runs caught it.)
3. Merge. Wait for the Pages run, then **verify the deployed commit**: every changed file served by Pages must be byte-identical to `main`:
   ```
   for f in <changed files>; do curl -s "https://creatorshire.com/$f?cb=$RANDOM" | cmp - "$f"; done
   ```
4. Re-run the relevant live e2e against Pages, one suite at a time (see Testing below). Run `node ops/health-check.mjs`.

## Testing against the live project (throttled)
The beta runs on a small Supabase instance. On 2026-12-04 several live e2e suites run at once (about 2,800 API requests every 5 minutes) exhausted it: from about 06:09 America/Chicago, sign-in and the REST API timed out for over an hour, even with no traffic left.
- **Never run live suites concurrently.** Use the serial runner, which holds a machine-wide lock (`/tmp/creator-hub-live-e2e.lock`) and refuses to start while another live run is going:
  ```
  LIVE_CREDS=… [BASE_URL=…] [GAP=90] bash tests/run-live-serial.sh <outdir> live-deal live-feed live-media
  ```
- It waits `GAP` seconds (default 90) between suites, and before each suite checks that one auth health request answers within 3 s; if not, it stops the batch.
- It stops the batch at the first suite whose log shows a timeout (`TimeoutError` or Playwright's `Timeout 30000ms exceeded`), rather than retrying into a slow project. (Until 2026-12-05 it matched only `TimeoutError`, so a batch carried on after a `waitForSelector` timeout.)
- **2026-12-05 finding:** at 08:04-08:17 America/Chicago, about 170 requests in 13 minutes (two suites) were enough to push origin time to 20-185 s for trivial reads, although health probes at 08:03 and 08:05 had answered in 0.3 s. The instance recovers only after a long idle and collapses within minutes of a test session, which points to CPU or disk-IO starvation. One suite per long idle period is the most it can take until the compute is upgraded (owner decision).
- The desks fan out one `payment_summary` call per executed deal. The test accounts collect a new deal on every e2e run (about 169 by Dec 4, 2026), so that fan-out is capped at 4 in flight (`mapLimit` in `js/deal-data.js`). Keep any new per-deal call capped the same way.
- Run only the suites a change touches. Stub (demo) suites hit no backend and can run any time.
- **If the project is slow or timing out:** stop all live runs. Probe gently, one request (an auth health check or a single sign-in) about every 10 minutes. Resume only after 3 consecutive fast probes (under 2 s). Do not restart the project without the owner's approval.

## Rolling back
- **Frontend**: revert the merge commit on `main` (a new PR "Revert #N"). Pages republishes within about a minute. Then verify the files as above. Never force-push `main`.
- **Database**: Postgres migrations are rolled **forward**. Write a new migration that undoes the change, for example `create or replace` the previous function body (copy it from the earlier migration file), or `drop trigger …`. Apply it, then run the DB suite and live-feed/live-media.
  - Data loss: restore from the latest backup into a **new** project (BACKUP-RESTORE.md), then point `js/auth-config.js` at it.
- **Edge Functions**: redeploy the previous source from `ugc-platform` (`supabase/functions/<name>/index.ts`).

## Emergency switches (SQL editor, as the project owner)
| Situation | Do this |
|---|---|
| The pre-request hook breaks every API call | `alter role authenticator reset pgrst.db_pre_request; notify pgrst, 'reload config';` (suspensions are then enforced only by the Auth ban until it is restored) |
| An abusive account | Admin console (`admin.html`): Suspend, with a reason. This is audited. |
| Harmful post or comment | Admin console: Moderation queue, then Remove. Reports in a severe category (violence, self-harm, child safety, hate) or from 3+ reporters are hidden automatically, marked *Escalated* and listed first, and every admin and moderator gets a Moderation notification (HC-15.09). Keep restores the content; Remove keeps it hidden. |
| Spam burst | Rate limits are triggers (`rate_limit_guard`). Lower a limit by recreating the trigger with a smaller number in a new migration. |
| Leaked publishable key | It is public by design; RLS protects data. Rotate it only if abused (Dashboard > API keys), then update `js/auth-config.js`. |
| Leaked service-role key or DB password | Rotate it in the Dashboard **immediately**, redeploy the Edge Functions, and review `audit_events`. |

## Incidents
1. Confirm the failure: `node ops/health-check.mjs`, `status.html`, and the failing live e2e.
2. Find the change: the last merged PR and the last applied migration (`list_migrations` / `supabase_migrations.schema_migrations`).
3. Roll back or forward-fix (above). Record what happened, the times (America/Chicago) and the fix in `run-notes.md` and the PR.
4. Look for data effects in `audit_events` (admin console, Audit log).

## Accounts used for verification
Test accounts (brand, creator, an unrelated third business, and a platform admin) are kept outside this repository. Their passwords are never committed or printed. The test brand organization has a raised free-hire allowance, recorded in the audit log, because the e2e suites create hires on every run.

### Scheduled: renew the test-account limit overrides before **Mar 4, 2027**
The brand, creator and third test accounts have per-account daily-limit overrides (HC-15.08, `account_limit_overrides`), set for 90 days on Dec 4, 2026, so repeated e2e runs are not blocked by the defaults that real users keep. They expire around **Mar 4, 2027**; after that the live e2e suites start hitting "too many … today" again.
1. Before Mar 4, 2027 (America/Chicago): as the platform admin, call `admin_set_limit_override(target_user, limit_key, new_max, override_note, days)` again for each test account and limit key (messages, briefs, invitations, applications, org_email_invitations, post_reports, support_grants, posts), at most 366 days. Each call is audited as `admin.limit_override_set`.
2. Check with `admin_limit_overrides()` (new `expires_at`), then re-run `tests/live-limits.e2e.js` and `tests/live-deal.e2e.js` (rehire step) against the live site.
3. Never apply overrides to real accounts.
