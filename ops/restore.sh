#!/usr/bin/env bash
# CreatorsHire database restore (HC-02.15 / HC-19.08). Restores a backup made by
# ops/backup.sh into a TARGET database that already has the schema:
#   1. create the target (a new Supabase project, or a local Postgres with the test shim)
#   2. apply every migration in ugc-platform supabase/migrations, in order
#   3. TARGET_DB_URL='postgresql://...' bash ops/restore.sh <backup-dir>
# The script refuses to load into a target whose public tables already hold rows, checks
# the backup checksums first, and compares row counts with the manifest at the end.
# Triggers (immutability, rate limits, hire counting) are disabled only for this session
# while rows are loaded (session_replication_role = replica), so historic rows load as-is.
set -euo pipefail
: "${TARGET_DB_URL:?Set TARGET_DB_URL to the database to restore into}"
DIR="${1:?Usage: ops/restore.sh <backup-dir>}"
[ -f "$DIR/manifest.tsv" ] || { echo "No manifest.tsv in $DIR"; exit 1; }
( cd "$DIR" && sha256sum --quiet -c SHA256SUMS ) || { echo "Checksum mismatch: backup is damaged or edited"; exit 1; }

busy="$(psql "$TARGET_DB_URL" -At -c "
  select coalesce(sum((xpath('/row/c/text()', query_to_xml(format('select count(*) as c from public.%I', c.relname), false, true, '')))[1]::text::bigint), 0)
  from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind = 'r'")"
if [ "$busy" != "0" ] && [ "${FORCE_NONEMPTY:-}" != "1" ]; then
  echo "Target public schema already has $busy rows. Restore only into a fresh target (or set FORCE_NONEMPTY=1 if you know why)."; exit 1
fi

load() {
  { echo "set session_replication_role = replica;"; cat "$1"; } | psql "$TARGET_DB_URL" -v ON_ERROR_STOP=1 -q --single-transaction >/dev/null
}
echo "Loading auth users"; load "$DIR/auth-data.sql"
echo "Loading public data"; load "$DIR/public-data.sql"
if [ -f "$DIR/storage-objects.sql" ] && [ "${SKIP_STORAGE:-}" != "1" ]; then echo "Loading storage metadata"; load "$DIR/storage-objects.sql"; fi

echo "Checking row counts against the manifest"
bad=0
while IFS=$'\t' read -r table expected; do
  got="$(psql "$TARGET_DB_URL" -At -c "select count(*) from $table" 2>/dev/null || echo missing)"
  if [ "$got" != "$expected" ]; then echo "MISMATCH $table: expected $expected, got $got"; bad=1; fi
done < "$DIR/manifest.tsv"
[ "$bad" = 0 ] && echo "Restore verified: every table matches the manifest." || { echo "Restore finished with mismatches."; exit 2; }
