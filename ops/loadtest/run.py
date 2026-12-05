#!/usr/bin/env python3
"""HC-21.09 runner: python3 run.py load_DB N  -> prints TSV rows (script, clients, tps, avg_ms, slowest statement ms, failed).
N is the creator count the database was seeded with (seed.sql -v n=N). Scratch databases only: refuses names not starting with load_.
Connection comes from PGHOST / PGPORT / PGUSER (defaults 127.0.0.1 / 5432 / postgres)."""
import subprocess, sys, glob, os, re
db, n = sys.argv[1], sys.argv[2]
env = dict(os.environ)
env.setdefault("PGHOST", "127.0.0.1"); env.setdefault("PGPORT", "5432"); env.setdefault("PGUSER", "postgres")
assert db.startswith("load_"), "scratch databases named load_* only"
secs = {"1": 8, "8": 10}
print("script\tclients\ttps\tavg_ms\ttarget_stmt_ms\tfailed")
for f in sorted(glob.glob("scripts/*.sql")):
    name = os.path.basename(f)[:-4]
    for c in ("1", "8"):
        out = subprocess.run(["pgbench", "-n", "-D", "n=" + n, "-f", f, "-c", c, "-j", c, "-T", str(secs[c]), "-r",
                              db], env=env, capture_output=True, text=True).stdout
        tps = re.search(r"tps = ([0-9.]+)", out); avg = re.search(r"latency average = ([0-9.]+)", out)
        fail = re.search(r"number of failed transactions: (\d+) \(([0-9.]+)%\)", out)
        stm = [float(m.group(1)) for m in re.finditer(r"^\s+([0-9.]+)\s+\d+\s+(?!select set_config|set role|reset role|\\set)(.+)$", out, re.M)]
        print(f"{name}\t{c}\t{tps.group(1) if tps else '-'}\t{avg.group(1) if avg else '-'}\t{max(stm) if stm else '-'}\t{fail.group(1)+' ('+fail.group(2)+'%)' if fail else '-'}", flush=True)
