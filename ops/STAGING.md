# Environments and staging (HC-19.01, HC-19.02, HC-19.04)

## Today
| Environment | Frontend | Backend | Data |
|---|---|---|---|
| Local | `python3 -m http.server 8765` in this repo | Real `creator-hub-beta` (live e2e), or stubbed Supabase (stub suites) | Test accounts only |
| DB tests | — | Disposable local Postgres with the auth/storage shim and every migration (`*.dbtest.cjs`) | Created and dropped per run |
| Beta (this site) | GitHub Pages from `main` | Supabase `creator-hub-beta` (Free) | Test accounts and test data. **Not production.** |
| Production | — | Not created | — |

## Adding a staging project
1. **Blocker:** the Supabase Free plan allows 2 active projects per owner, and the owner already has other active projects (not touched by this work). Staging needs either a free slot (pause or delete a project, the owner's call) or the Pro plan (from $25/month; extra projects from $10/month).
2. Create the project (`creator-hub-staging`) in the same region. Apply every migration in order. Deploy `deal-media` and `feed-media` with JWT verification on. Create the private buckets with the same limits: `deal-media` 50 MB (jpeg/png/webp/mp4/quicktime), `post-media` 5 MB (jpeg/png/webp).
3. Auth settings: Site URL and redirect URLs for the staging frontend (HC-19.04). Turn on email confirmation and set the minimum password length to match beta.
4. Frontend: a second Pages site (a fork or a `staging` repo) whose `js/auth-config.js` points at the staging project. Alternatively serve this repo locally with the config overridden.
5. Grant a platform admin with SQL: `insert into public.platform_admins (user_id, role) values ('<uuid>', 'admin');`
6. Run every live e2e with `BASE_URL=<staging site>`, then `node ops/health-check.mjs <staging site>`.

## Production checklist (owner decisions)
- A separate production project, ideally on Pro (daily backups, no pausing, leaked-password protection).
- Custom domain for the site (HC-19.11) and matching Auth redirect URLs (HC-19.04).
- SMTP provider for Auth and invite emails.
- Error monitoring account (HC-19.06).
- Remove the test accounts and sample data (HC-19.12). Sample data already never reaches real accounts.
- Re-apply the migrations in order from `ugc-platform` after PR #13 is reviewed and merged by the owner.
