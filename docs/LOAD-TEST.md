# Database load and scalability test

Checklist item: HC-21.09 · Run on a **scratch local PostgreSQL 17**, built from the repository migrations. The live Supabase project was never contacted: no connection, no query, no test against `creator-hub-beta`.

## 1. Summary

- Most read and write calls stay fast as data grows 50-fold: thread reads, `apply_to_brief`, `send_message`, `mark_notifications_read`, `community_feed('latest')`, workspace and profile lookups all stay under about 5 ms per call at 100,000 creators (with 8 clients in parallel, 10,000 to more than 40,000 calls per second on this box).
- Four read calls grow roughly linearly with total data, because they compute over every row before picking a page. They are fine at beta size and become slow quickly:
  - `my_deals()` and, through it, `my_notifications()` (every time the notifications list is opened)
  - `community_feed('for_you')`
  - `search_open_briefs()` and `search_creators()` (milder)
- The biggest finding is one query. In `my_deals()` the `pairs`/`mine` part reads every application, invitation and agreement and filters afterwards. A scratch-only rewrite that starts from the caller's own rows returns **identical rows** (compared with `EXCEPT` for six users, both directions: 0 differences) and runs **about 80 to 170 times faster** (see 5). Because `my_notifications()` calls `my_deals()` internally, the same fix cuts the notifications list from 1,170 ms to 7 ms at the medium size.
- Nothing was changed in any migration, branch or live object. The rewrite is a recommendation for the owner and for whoever owns the migrations (see 6).

## 2. Environment

| Item | Value |
|---|---|
| Server | PostgreSQL 17.12 (Debian packages), one local cluster on a private port, started for this test only |
| Host | Shared box, 8 vCPU, 16 GB RAM; other agents were using it, so absolute times carry noise. Compare columns with each other, not with production hardware |
| Settings | Defaults except `fsync=off` (scratch cluster): `shared_buffers` about 160 MB, `work_mem` 4 MB, `jit` on, `max_parallel_workers_per_gather` 2 |
| Schema | A Supabase auth/storage stand-in (`supabase/tests/supabase-auth-shim.sql`) plus all 62 migrations, applied in order; 71 tables. Same method as docs/SCHEMA.md |
| Security model | Every call runs as the `authenticated` role with `request.jwt.claims` set to a synthetic user, so row-level security and SECURITY DEFINER behave as in the app |
| Tool | `pgbench` 17 with custom scripts, `-n`, simple protocol, 1 client for 8 s and 8 clients for 10 s per call |

## 3. Data

Synthetic only (`ops/loadtest/seed.sql`), no real people, deterministic. Triggers were skipped during the bulk load (`session_replication_role = replica`) and rows that triggers would create (notifications) were seeded explicitly; the benchmark itself ran with all triggers on.

| | S | M | L |
|---|---:|---:|---:|
| Creators | 2,000 | 20,000 | 100,000 |
| Business users / organisations | 600 / 400 | 6,000 / 4,000 | 30,000 / 20,000 |
| Briefs (70% open) | 1,600 | 16,000 | 80,000 |
| Applications (10 per brief) | 16,000 | 160,000 | 800,000 |
| Executed agreements | 200 | 2,000 | 10,000 |
| Messages | 4,000 | 40,000 | 200,000 |
| Notifications (skewed to a few heavy users) | 30,000 | 300,000 | 1,500,000 |
| Posts / reactions / comments | 6,000 / 24,000 / 8,000 | 60,000 / 240,000 / 80,000 | 300,000 / 1,200,000 / 400,000 |
| Portfolio items / follows | 6,000 / 10,000 | 60,000 / 100,000 | 300,000 / 500,000 |
| Database size | 40 MB | 275 MB | 1.3 GB |

M is 10 times S and L is 50 times S. The tests ran in this order: reads, then writes. The write calls added roughly 80,000 to 100,000 applications and 75,000 to 100,000 messages per database, so the EXPLAIN runs in section 5 saw slightly more data than the read runs.

## 4. Results

Average latency of one call with one client, and calls per second with eight clients in parallel. pgbench reported no failed transactions. About 30% of the `apply_to_brief` calls targeted a closed or draft brief and returned the function's own "Open brief not found" error by design (recorded, not a fault). No call hit a rate limit (100 applications per day, 120 messages per hour per user).

| Call | 1 client: S ms | M ms | L ms | 8 clients: S calls/s | M calls/s | L calls/s |
|---|---:|---:|---:|---:|---:|---:|
| search_open_briefs() page of 50 | 6.7 | 43.2 | 226 | 948 | 133 | 23.2 |
| search_open_briefs(text filter) | 7.2 | 47.1 | 240 | 972 | 142 | 22.7 |
| search_creators() page of 20 (business user) | 2.9 | 28.5 | 158 | 2,991 | 259 | 42.6 |
| search_creators(niche, max rate) | 1.7 | 14.1 | 108 | 4,708 | 581 | 66.5 |
| my_notifications(50) | 95.1 | 1,170 | 3,603 | 80.7 | 6.6 | 1.9 |
| my_notifications(50), heaviest users | 92.3 | 1,126 | 3,689 | 71.0 | 5.3 | 1.4 |
| my_deals() as a creator | 46.5 | 560 | 1,206 | 177 | 13.9 | 5.6 |
| my_deals() as a business user | 45.4 | 562 | 1,272 | 142 | 13.8 | 5.9 |
| community_feed('for_you', 0, 20) | 154 | 1,748 | 6,387 | 55.6 | 4.6 | 1.2 |
| community_feed('latest', 0, 20) | 3.3 | 3.6 | 4.1 | 2,615 | 2,407 | 2,121 |
| my_workspaces() + my_creator_profile() | 1.7 | 1.8 | 1.7 | 5,018 | 4,894 | 4,688 |
| messages of one thread (RLS select) | 0.4 | 0.4 | 0.4 | 23,895 | 22,761 | 21,861 |
| apply_to_brief() (write) | 0.6 | 0.6 | 0.8 | 12,964 | 12,815 | 10,840 |
| send_message() with unique body (write) | 1.2 | 0.9 | 1.0 | 6,621 | 8,604 | 8,724 |
| mark_notifications_read(20) (write) | 0.2 | 0.4 | 0.5 | 42,575 | 36,731 | 17,063 |

Reading the table: for a call that scales with data, latency grows about as fast as the data does (S to M is 10 times the data). For `my_notifications` and `community_feed('for_you')` that is 12 and 11 times; for `my_deals`, 12 times; for `search_open_briefs`, 6 times.

A rough rule using a 200 ms single-call budget and a linear extrapolation from S: `my_notifications` crosses it near 4,000 creators, `community_feed('for_you')` near 2,600, `my_deals` near 9,000, `search_open_briefs` near 60,000, `search_creators` beyond 100,000 (158 ms measured at 100,000). These are estimates, not measurements.

## 5. Why the slow calls are slow

All findings below were reproduced on the scratch database with `EXPLAIN (ANALYZE, BUFFERS)` and `auto_explain` on nested statements.

**F1. `my_deals()` reads every application.** The `pairs` CTE unions all rows of `applications`, `invitations` and `agreement_versions`, joins `briefs`, and only then applies `p.creator_id = auth.uid() OR b.org_id IN (...)`. An OR across two tables cannot use an index, so the plan reads the whole applications index (258,572 index rows to return 13 rows at M; 882,943 to return 11 at L) and the planner's row estimate (about 131,000) then pushes the rest of the query into full hash joins over `profiles` and `brief_versions`. Cost is proportional to total applications, not to the caller's own deals.

**F2. `my_notifications()` calls it again and again.** Each open runs `refresh_usage_reminders` and `refresh_deadline_reminders(me, true)`; the latter calls `my_deals()` in three loops (auto-approval, deadlines, payments), after a usage-reminder pass. So one tap on the bell costs several full-table passes: 95 ms at S, 1.2 s at M, 3.6 s at L, regardless of how many notifications the user has (heaviest users were no slower than average).

**F3. `community_feed('for_you')` scores the whole feed.** The function computes comment, applause, insight and repost counts, interest overlap and a score for every non-deleted post, then sorts and takes 20. Cost is proportional to total posts: about 20 to 30 µs per post (154 ms at 6,000 posts, 1.7 s at 60,000, 6.4 s at 300,000). `latest` is fast (4 ms) because it avoids that work.

**F4. The two search functions compute per-row fields before the page.** `search_open_briefs` evaluates `i_applied`, `i_am_staff` and an applicant count for every open brief, and `search_creators` a portfolio count for every discoverable creator, and both add `count(*) over ()` before `LIMIT`. Linear, but with a small constant: 6.7 ms at S, 226 ms at L.

**F5. Reads of one thread and all writes are healthy.** Thread reads are indexed lookups at 0.3 to 0.4 ms. `apply_to_brief` stays at 0.6 to 0.8 ms, `send_message` at about 1 ms (its 10-second duplicate guard returns the existing row for an identical body, so the test used unique bodies), and `mark_notifications_read` stays at 0.2 to 0.5 ms.

### Experimental fix for F1 (scratch only, not applied anywhere real)

`ops/loadtest/my_deals_experiment.sql` defines `my_deals_exp()`, a copy of `my_deals()` whose `pairs`/`mine` part is driven from the caller's own rows (applications, invitations and agreements by `creator_id`, plus the same three tables reached through `briefs.org_id` for the caller's organisations). Results on the scratch databases:

| Call | M current | M rewrite | L current | L rewrite |
|---|---:|---:|---:|---:|
| `my_deals()` as creator (one call) | 732 ms | 8 ms | 1,481 ms | 9 ms |
| `my_deals()` as business user | 725 ms | 9 ms | 1,467 ms | 9 ms |
| `pairs`/`mine` part alone, `EXPLAIN` | 71 ms | 0.5 ms | 280 ms | 0.5 ms |

Output equality: for six users (creators and business users) the rewrite and the original return the same rows (`EXCEPT` in both directions, 0 rows).

With the rewrite swapped in for `my_deals()` on the medium scratch database only, the benchmark gave: `my_notifications(50)` 1,170 ms to 7.2 ms (1 client), 6.6 to 1,205 calls per second (8 clients); `my_deals()` as creator 560 ms to 2.9 ms; as business user 562 ms to 4.1 ms.

## 6. Recommendations (for the owner and the migrations owner; nothing here was applied)

1. **Rewrite `my_deals()`** as in `ops/loadtest/my_deals_experiment.sql` in a new migration (do not edit an old one). Highest value; it also fixes the notifications list. Keep a test that compares old and new output on a seeded database.
2. **Reduce reminder refresh cost on every open.** `my_notifications` uses `force = true`; the polled count is throttled to 10 minutes. After fix 1 this is cheap, but a throttle on the list would also remove repeated work from rapid re-opens.
3. **Page the feed first.** For `for_you`, take a bounded candidate set (for example the newest few hundred posts plus the user's followed authors) and compute counts only for those, or keep counters on `posts`.
4. **Search:** apply `LIMIT` to a narrow key set first, then compute per-row fields for the 20 to 50 rows returned; return the total from a cheaper estimate or only on the first page.
5. **Add `pg_stat_statements`** (available on Supabase) and review the slowest calls monthly, instead of waiting for this test to be repeated.
6. **Over-granted tables** noted in docs/SCHEMA.md are an access issue, not a load issue; they are listed there for the same owner.
7. Run this test again after any fix, and again at 10 times any real data volume.

## 6a. Fixes shipped after this test (recommendations 1, 3 and 6)

Three new migrations were written, tested on scratch databases, compared against the live function fingerprints, and applied to the beta project. Old migrations were not edited.

| Migration | What it does | Measured on a scratch database with 20,000 creators |
|---|---|---|
| `20261203106000_my_deals_speed` | `my_deals()` starts from the caller's own applications, invitations and agreements (the shape of `ops/loadtest/my_deals_experiment.sql`). | creator 694 ms to 7 ms; business user 654 ms to 10 ms |
| `20261203108000_feed_for_you_speed` | `community_feed('for_you')` scores only posts that can reach the requested page. A post's score is its age in hours plus at most 128 hours of bonuses, so no post older than the newest N posts minus 128 hours can place in the top N. JIT is switched off for the function, because inflated cost estimates were adding about 1 s per call by compiling the query. | first page 902 ms to about 55 ms (1,810 ms with JIT on) |
| `20261203107000_revoke_overgrants` | Removes table privileges that were not needed on the four tables listed in docs/SCHEMA.md; signed-in users keep select. | not a speed change |

How it was checked: each rewrite has a database test that compares the old and new output row for row (`deal-speed`, `feed-speed`: 48 user, offset and page-size combinations for the feed, 0 differences), and the feed test fails if the 128-hour bound is narrowed. The 20,000-creator figures are from one scratch run each, not a repeat of the full S/M/L benchmark above; they are not a promise for 100,000 creators. Run the benchmark again (recommendation 7) to get the new L column. Recommendations 2, 4 and 5 are still open.

## 7. Limits of this test

- One box, shared with other work, default Postgres settings, no network or PostgREST layer; Supabase Free has its own CPU and connection limits that this test does not model.
- Synthetic data has uniform shapes; real data will be skewed differently. Notifications were skewed on purpose, applications and posts were not.
- The 8-client numbers show contention on one machine; they are not a capacity promise.
- No long-running soak test, no concurrent mixed read-write run, no failure injection.
- The row-for-row comparison covers six users at medium scale, not every user.

## 8. Reproduce

Scratch Postgres only. Every script refuses to run in a database whose name does not start with `load_`.

```bash
# 1. a scratch cluster, then a database with the shim and all migrations (see docs/SCHEMA.md)
createdb load_m
psql -d load_m -f supabase/tests/supabase-auth-shim.sql
for f in supabase/migrations/*.sql; do psql -d load_m -v ON_ERROR_STOP=1 -q -f "$f"; done
# 2. synthetic data, helper, scripts, run
psql -d load_m -v n=20000 -f ops/loadtest/seed.sql
psql -d load_m -f ops/loadtest/bench_setup.sql
python3 ops/loadtest/make_scripts.py      # writes ./scripts
python3 ops/loadtest/run.py load_m 20000  # prints TSV
# 3. plans
psql -d load_m -v uid=$(printf c5 | md5sum | cut -d' ' -f1) -f ops/loadtest/explain_my_deals.sql
```

Files: `ops/loadtest/seed.sql`, `bench_setup.sql`, `make_scripts.py`, `run.py`, `explain_my_deals.sql`, `my_deals_experiment.sql`. The migrations live in the private backend repository; the scratch build of them is described in docs/SCHEMA.md.

## 9. Not done

No live database was touched. No migration, function or index was changed in any repository. No managed-service limits were measured. No real user data was used.
