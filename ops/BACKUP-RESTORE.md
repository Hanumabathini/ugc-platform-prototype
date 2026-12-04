# Backup and restore (HC-02.15, HC-19.07, HC-19.08)

The Supabase **Free plan has no automatic backups** (daily backups start on Pro, and PITR is a paid add-on). Until the project moves to a paid plan, take logical backups with `ops/backup.sh`.

## Taking a backup
Requirements: `pg_dump` and `psql` (version 15 or newer, matching or newer than the server), and the project's database password.
```
SUPABASE_DB_URL='postgresql://postgres.fzslnrmxewcthtjnqqhy:<DB PASSWORD>@<session-pooler-host>:5432/postgres' \
  bash ops/backup.sh ~/creator-hub-backups
```
- The connection string comes from Dashboard > Project Settings > Database (Session pooler). The password is the **database** password, not an API key.
- Output: schema DDL (reference), auth users and identities, all public rows, storage object metadata, a per-table row-count manifest, and SHA-256 checksums.
- **Backups contain personal data.** Keep them in private, encrypted storage the owner controls. Never put them in this public repo, its Actions artifacts, or chat.
- Suggested cadence on Free: before every migration, and weekly.

## What is not in a database backup
- **Storage file bytes** (`deal-media` and `post-media` buckets): the database holds only their metadata. To copy the files, use the Supabase CLI (`supabase storage cp -r ss:///deal-media ./deal-media --experimental`) or the Storage API with the service-role key, run by the owner. On a restored project, upload them back to the same paths. Rows in `deal_media` and `post_images` already point to those paths.
- **Edge Functions and project settings** (Auth redirect URLs, email templates, the pre-request hook): these are in source control (`ugc-platform`) or documented in RUNBOOK.md and STAGING.md.

## Restoring
Always restore into a **fresh** target, never over the live project.
1. Create the target (a new Supabase project, or local Postgres with `supabase/tests/supabase-auth-shim.sql`).
2. Apply every migration in `ugc-platform/supabase/migrations`, in order.
3. Run:
   ```
   TARGET_DB_URL='postgresql://…target…' bash ops/restore.sh ~/creator-hub-backups/creator-hub-<stamp>
   ```
   The script:
   - refuses a damaged backup (checksum check) and a non-empty target;
   - loads rows with triggers disabled for its own session only, so immutable and ledger tables restore exactly;
   - compares every table's row count with the manifest.
4. Copy the storage files, deploy the Edge Functions, and set the Auth redirect URLs. Then switch `js/auth-config.js` to the new project in a PR, and run the live e2e and `ops/health-check.mjs`.

## Verified
On 2026-12-03 (box, local Postgres 17) the following round trip passed:
- a source database built from all migrations was seeded with accounts, an organization, a deal with an executed agreement (and its hire-ledger row), a post, a report and a follow;
- backed up with `backup.sh`, then restored with `restore.sh` into a fresh database built from the migrations;
- the restore reported "every table matches the manifest", and the ledger and acceptances were intact;
- a second restore into the now non-empty target was refused;
- a tampered backup was refused.

The hosted project itself has not been backed up from here, because that needs the database password. Supabase documents `session_replication_role = replica` for restores as the `postgres` role. Confirm on the first real restore drill.
