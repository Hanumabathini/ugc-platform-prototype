#!/usr/bin/env bash
# CreatorsHire database backup (HC-02.15 / HC-19.07). Works on the Supabase Free plan, which
# has no downloadable scheduled backups: this takes a logical backup over a direct Postgres
# connection with pg_dump.
#
#   SUPABASE_DB_URL='postgresql://postgres.<ref>:<db-password>@<pooler-host>:5432/postgres' \
#     bash ops/backup.sh [output-dir]          # default: ~/creator-hub-backups
#
# Get the URL from Supabase Dashboard > Project Settings > Database > Connection string
# (Session pooler). The password is the database password, never the anon or service key.
# NEVER commit a backup or the URL: backups contain personal data (emails, messages).
# This repository is public. Keep backups in private, encrypted storage.
#
# Output: <output-dir>/creator-hub-<UTC timestamp>/
#   schema.sql         public schema DDL, for reference. Rebuild from the versioned
#                      migrations (ugc-platform supabase/migrations) and use this to diff.
#   auth-data.sql      auth.users + auth.identities rows (data only)
#   public-data.sql    every public table's rows (data only)
#   storage-objects.sql storage.objects metadata (data only; file BYTES are not in the
#                      database, see ops/BACKUP-RESTORE.md)
#   manifest.tsv       row count per table at backup time, for the restore check
#   SHA256SUMS         checksums of the files above
set -euo pipefail
: "${SUPABASE_DB_URL:?Set SUPABASE_DB_URL (see the header of this script)}"
OUT_ROOT="${1:-$HOME/creator-hub-backups}"
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
DIR="$OUT_ROOT/creator-hub-$STAMP"
mkdir -p "$DIR"
chmod 700 "$OUT_ROOT" "$DIR" 2>/dev/null || true
umask 077

dump() { pg_dump "$SUPABASE_DB_URL" --no-owner --no-privileges "$@"; }

echo "Backing up to $DIR"
dump --schema-only --schema=public > "$DIR/schema.sql"
dump --data-only --table=auth.users --table=auth.identities > "$DIR/auth-data.sql"
dump --data-only --schema=public > "$DIR/public-data.sql"
if psql "$SUPABASE_DB_URL" -Atc "select to_regclass('storage.objects') is not null" | grep -q t; then
  dump --data-only --table=storage.objects > "$DIR/storage-objects.sql"
fi

psql "$SUPABASE_DB_URL" -At -F $'\t' -c "
  select n.nspname || '.' || c.relname, (xpath('/row/c/text()', query_to_xml(format('select count(*) as c from %I.%I', n.nspname, c.relname), false, true, '')))[1]::text
  from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where c.relkind = 'r' and (n.nspname = 'public' or (n.nspname = 'auth' and c.relname in ('users', 'identities')))
  order by 1" > "$DIR/manifest.tsv"

( cd "$DIR" && sha256sum ./*.sql manifest.tsv > SHA256SUMS )
echo "Done: $(wc -l < "$DIR/manifest.tsv") tables counted."
echo "Store $DIR somewhere private and encrypted, then delete the local copy if needed."
