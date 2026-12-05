#!/usr/bin/env bash
# Run live e2e suites ONE AT A TIME against the real Supabase project, with a pause between them.
#   LIVE_CREDS=... [BASE_URL=...] [GAP=90] bash tests/run-live-serial.sh <outdir> <suite> [suite...]
#   e.g. tests/run-live-serial.sh /tmp/live live-deal live-feed live-media
# - A machine-wide lock refuses to start while another live run is going (never run concurrently).
# - Before each suite, one auth health request must answer within 3 s, or the batch stops.
# - Stops the batch at the first suite that times out (a TimeoutError, or any Playwright "Timeout 30000ms exceeded" message in its log), so a slow project is not hammered.
# Writes <outdir>/<suite>.log, <outdir>/summary and <outdir>/.done.
set -u
OUT=${1:?outdir}; shift
GAP=${GAP:-90}
HERE=$(cd "$(dirname "$0")/.." && pwd)
mkdir -p "$OUT"
exec 9>/tmp/creator-hub-live-e2e.lock
flock -n 9 || { echo "another live e2e run holds /tmp/creator-hub-live-e2e.lock; not starting" | tee -a "$OUT/summary"; exit 2; }
API=$(grep -o "url: *'[^']*'" "$HERE/js/auth-config.js" | head -1 | sed "s/url: *'//;s/'//")
KEY=$(tr -d '\n' < "$HERE/js/auth-config.js" | grep -o "publishableKey: *'[^']*'" | head -1 | sed "s/publishableKey: *'//;s/'//")
first=1
for s in "$@"; do
  [ $first = 1 ] || sleep "$GAP"; first=0
  t=$(curl -s -o /dev/null -m 10 -w "%{http_code} %{time_total}" "$API/auth/v1/health" -H "apikey: $KEY")
  code=${t% *}; secs=${t#* }
  if [ "$code" != 200 ] || awk "BEGIN{exit !($secs > 3)}"; then
    echo "$(date +%H:%M:%S) preflight before $s: auth health $code in ${secs}s; stopping batch" | tee -a "$OUT/summary"; break
  fi
  (cd "$HERE" && timeout 1200 node "tests/$s.e2e.js" "$OUT/$s" > "$OUT/$s.log" 2>&1); rc=$?
  echo "$(date +%H:%M:%S) $s exit=$rc $(tail -1 "$OUT/$s.log")" | tee -a "$OUT/summary"
  if [ $rc -ne 0 ] && grep -qE "TimeoutError|Timeout [0-9]+ms exceeded|timed out" "$OUT/$s.log"; then
    echo "$(date +%H:%M:%S) $s timed out; stopping batch so the project is not hammered" | tee -a "$OUT/summary"; break
  fi
done
touch "$OUT/.done"
