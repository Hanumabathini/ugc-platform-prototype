#!/usr/bin/env bash
# Run EVERY offline test (browser e2e on stubs, unit tests) one after another and print one summary (HC-18.18).
#   [PORT=8765] bash tests/run-offline-suite.sh [outdir]   starts its own local server (refuses if the port is taken) unless BASE_URL is set
# Not included, on purpose:
#   live-*.e2e.js   talk to the real Supabase project; run by hand, one at a time, with tests/run-live-serial.sh
#   status.e2e.js   reads the real project's health (the scheduled health-check workflow covers it)
# Exit code is 1 if any test failed. A test is any tests/*.e2e.js or tests/*.test.js, so a new test is picked up without editing this file.
set -u
OUT=${1:-qa-release}
HERE=$(cd "$(dirname "$0")/.." && pwd)
cd "$HERE"
mkdir -p "$OUT"
EXCLUDE=" status.e2e.js "
if [ -z "${BASE_URL:-}" ]; then
  PORT=${PORT:-8765}
  if curl -fsS -m 3 "http://127.0.0.1:$PORT/index.html" >/dev/null 2>&1; then
    echo "port $PORT already serves something; set PORT=<free port> so the tests run against THIS checkout" >&2; exit 2
  fi
  python3 -m http.server "$PORT" --bind 127.0.0.1 >"$OUT/server.log" 2>&1 &
  SERVER=$!
  trap 'kill $SERVER 2>/dev/null' EXIT
  for i in $(seq 1 20); do curl -fsS "http://127.0.0.1:$PORT/index.html" >/dev/null 2>&1 && break; sleep 1; done
  export BASE_URL=http://127.0.0.1:$PORT
fi
failed=0; total=0; : > "$OUT/summary"
for f in tests/*.e2e.js tests/*.test.js; do
  n=$(basename "$f")
  case "$n" in live-*) continue;; esac
  case "$EXCLUDE" in *" $n "*) continue;; esac
  total=$((total+1))
  start=$(date +%s)
  arg="$OUT/${n%.js}"; [ "$n" = links-audit.e2e.js ] && arg="$OUT/links-audit-report.json"   # that one takes a report file, the others a screenshots folder
  timeout 900 node "$f" "$arg" > "$OUT/$n.log" 2>&1; rc=$?
  line="$(printf '%-34s rc=%s %4ss  %s' "$n" "$rc" "$(( $(date +%s) - start ))" "$(tail -1 "$OUT/$n.log" | cut -c1-70)")"
  echo "$line" | tee -a "$OUT/summary"
  [ $rc -eq 0 ] || { failed=$((failed+1)); echo "  --- last lines of $n ---"; grep -E "FAIL|Error" "$OUT/$n.log" | head -5; }
done
echo "$total tests, $failed failed" | tee -a "$OUT/summary"
[ $failed -eq 0 ]
