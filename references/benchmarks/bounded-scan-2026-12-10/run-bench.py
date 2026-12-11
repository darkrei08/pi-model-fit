#!/usr/bin/env python3
"""Bounded-scan benchmark runner (ticket #53 research, stdlib only).

Peak-RSS method: GNU /usr/bin/time is absent on this host. Each measured run
executes in a fresh `--single` invocation of this script, which spawns exactly
one child command (or one two-stage pipeline), then reports
resource.getrusage(RUSAGE_CHILDREN).ru_maxrss (KiB on Linux) for that child.
Because the --single process has only that child, the value is that child's
peak RSS (for a pipeline, the max of the two stages). Stdout is redirected to
a temp file (not a pipe) so the runner never buffers tool output itself.

Usage:
  python3 run-bench.py             # full driver: inventory + arms + probes -> results.json
  python3 run-bench.py --single ID # one measured run, prints one JSON line
"""
import json
import os
import resource
import shutil
import statistics
import subprocess
import sys
import tempfile
import time
from pathlib import Path

HERE = Path(__file__).resolve().parent
FIXTURE = HERE / "fixtures" / "bundle.min.js"
NEEDLE = "NEEDLE_TOKEN_9f27"
RUNS = 5

# argv templates; "{F}" is replaced with the fixture path.
CASES = [
    ("fdfind-list-files", ["fdfind", "--type", "f", ".", "{D}", "--max-results", "100"], "fdfind"),
    ("rg-line-uncapped", ["rg", "-F", NEEDLE, "{F}"], "rg"),
    ("rg-only-matching", ["rg", "-F", "-o", NEEDLE, "{F}"], "rg"),
    ("rg-count", ["rg", "-F", "-c", NEEDLE, "{F}"], "rg"),
    ("rg-count-matches", ["rg", "-F", "--count-matches", NEEDLE, "{F}"], "rg"),
    ("rg-only-maxcount5", ["rg", "-F", "-o", "-m", "5", NEEDLE, "{F}"], "rg"),
    ("rg-maxcolumns120-preview", ["rg", "-F", "--max-columns", "120", "--max-columns-preview", NEEDLE, "{F}"], "rg"),
    ("rg-json-only-maxcount5", ["rg", "--json", "-F", "-o", "-m", "5", NEEDLE, "{F}"], "rg"),
    ("rg-maxfilesize1M-file", ["rg", "-F", "--max-filesize", "1M", NEEDLE, "{F}"], "rg"),
    ("rg-maxfilesize1M-dir", ["rg", "-F", "--max-filesize", "1M", NEEDLE, "{D}"], "rg"),
    ("rg-files-with-matches", ["rg", "-F", "-l", NEEDLE, "{F}"], "rg"),
    ("grep-line-uncapped", ["grep", "-F", NEEDLE, "{F}"], "grep"),
    ("grep-only-matching", ["grep", "-F", "-o", NEEDLE, "{F}"], "grep"),
    ("grep-count", ["grep", "-F", "-c", NEEDLE, "{F}"], "grep"),
    ("grep-only-maxcount5", ["grep", "-F", "-o", "-m", "5", NEEDLE, "{F}"], "grep"),
    ("node-count-control", ["node", "-e",
        "const fs=require('fs');const s=fs.readFileSync(process.argv[1],'utf8');"
        "console.log(s.split(process.argv[2]).length-1)", "{F}", NEEDLE], "node"),
    ("node-print-line-uncapped", ["node", "-e",
        "const fs=require('fs');process.stdout.write(fs.readFileSync(process.argv[1],'utf8'))",
        "{F}"], "node"),
]
# Two-stage pipelines: producer argv | head -c N. Exit reported is head's;
# producer exit (SIGPIPE) reported separately as producer_exit.
PIPELINES = [
    ("rg-pipe-head4096", ["rg", "-F", NEEDLE, "{F}"], ["head", "-c", "4096"], "rg"),
    ("grep-pipe-head4096", ["grep", "-F", NEEDLE, "{F}"], ["head", "-c", "4096"], "grep"),
    ("rg-only-pipe-headn5", ["rg", "-F", "-o", NEEDLE, "{F}"], ["head", "-n", "5"], "rg"),
    ("grep-only-pipe-headn5", ["grep", "-F", "-o", NEEDLE, "{F}"], ["head", "-n", "5"], "grep"),
]
SKIPPED_TOOLS = [
    ("fd", ["fd", "fdfind"]),
    ("ast-grep", ["ast-grep", "sg-ast-grep"]),  # /usr/bin/sg is util-linux, NOT ast-grep
]


def subst(argv):
    return [a.replace("{F}", str(FIXTURE)).replace("{D}", str(HERE / "fixtures")) for a in argv]


def run_single(case_id):
    """One measured run in this fresh process; prints one JSON line."""
    simple = {cid: (argv, tool) for cid, argv, tool in CASES}
    pipes = {cid: (prod, cons, tool) for cid, prod, cons, tool in PIPELINES}
    tmp = tempfile.NamedTemporaryFile(delete=False, dir="/tmp")
    tmp_path = tmp.name
    producer_exit = None
    try:
        start = time.perf_counter()
        if case_id in simple:
            argv, _ = simple[case_id]
            with open(tmp_path, "wb") as out:
                proc = subprocess.run(subst(argv), stdout=out,
                                      stderr=subprocess.DEVNULL)
            exit_code = proc.returncode
        elif case_id in pipes:
            prod_argv, cons_argv, _ = pipes[case_id]
            left = subprocess.Popen(subst(prod_argv), stdout=subprocess.PIPE,
                                    stderr=subprocess.DEVNULL)
            with open(tmp_path, "wb") as out:
                right = subprocess.Popen(subst(cons_argv), stdin=left.stdout, stdout=out)
                left.stdout.close()
                exit_code = right.wait()
                producer_exit = left.wait()
        else:
            raise SystemExit(f"unknown case {case_id}")
        wall_ms = (time.perf_counter() - start) * 1000.0
        peak_kib = resource.getrusage(resource.RUSAGE_CHILDREN).ru_maxrss
        size = os.path.getsize(tmp_path)
    finally:
        try:
            os.unlink(tmp_path)
        except OSError:
            pass
    result = {"id": case_id, "wall_ms": round(wall_ms, 2),
              "peak_rss_kib": int(peak_kib), "exit": exit_code,
              "output_bytes": size}
    if producer_exit is not None:
        result["producer_exit"] = producer_exit
    print(json.dumps(result))
    return result


def tool_present(names):
    for name in names:
        path = shutil.which(name)
        if path:
            return path
    return None


def version_of(path):
    try:
        out = subprocess.run([path, "--version"], capture_output=True, text=True, timeout=10)
        text = (out.stdout or out.stderr).strip().splitlines()
        return text[0] if text else ""
    except Exception as exc:  # noqa: BLE001 - inventory only
        return f"<--version failed: {exc}>"


def median_round(values):
    return round(statistics.median(values), 2)


def probe_truncation():
    """Exit behavior when downstream closes the pipe early (head -c)."""
    probes = []
    specs = [
        ("rg-line | head -c 4096", ["rg", "-F", NEEDLE, str(FIXTURE)]),
        ("grep-line | head -c 4096", ["grep", "-F", NEEDLE, str(FIXTURE)]),
        ("rg-only | head -c 64", ["rg", "-F", "-o", NEEDLE, str(FIXTURE)]),
        ("grep-only | head -c 64", ["grep", "-F", "-o", NEEDLE, str(FIXTURE)]),
    ]
    caps = {"rg-line | head -c 4096": "4096", "grep-line | head -c 4096": "4096",
            "rg-only | head -c 64": "64", "grep-only | head -c 64": "64"}
    for label, argv in specs:
        with tempfile.TemporaryFile() as out:
            left = subprocess.Popen(argv, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL)
            right = subprocess.Popen(["head", "-c", caps[label]], stdin=left.stdout, stdout=out)
            left.stdout.close()
            head_exit = right.wait()
            producer_exit = left.wait()
            out.seek(0, os.SEEK_END)
            size = out.tell()
        probes.append({"probe": label, "producer_exit": producer_exit,
                       "head_exit": head_exit, "output_bytes": size})
    return probes


def main():
    if len(sys.argv) >= 3 and sys.argv[1] == "--single":
        run_single(sys.argv[2])
        return
    if not FIXTURE.exists():
        subprocess.run(["node", str(HERE / "generate-fixture.mjs")], check=True)
    inventory = {}
    for name in ["rg", "fd", "fdfind", "ast-grep", "sg", "grep", "node", "python3"]:
        path = shutil.which(name)
        inventory[name] = {"path": path, "version": version_of(path) if path else None}
    inventory["/usr/bin/time"] = {"path": "/usr/bin/time" if Path("/usr/bin/time").exists() else None,
                                  "version": None}

    def run_case(case_id):
        # One warm-up run (discarded), then RUNS measured single runs.
        subprocess.run([sys.executable, str(HERE / "run-bench.py"), "--single", case_id],
                       capture_output=True, text=True, check=True)
        samples = []
        for _ in range(RUNS):
            out = subprocess.run([sys.executable, str(HERE / "run-bench.py"), "--single", case_id],
                                 capture_output=True, text=True, check=True)
            samples.append(json.loads(out.stdout.strip().splitlines()[-1]))
        return {
            "runs": RUNS,
            "median_wall_ms": median_round([s["wall_ms"] for s in samples]),
            "median_peak_rss_kib": int(statistics.median([s["peak_rss_kib"] for s in samples])),
            "max_peak_rss_kib": max(s["peak_rss_kib"] for s in samples),
            "exit": samples[0]["exit"],
            "producer_exit": samples[0].get("producer_exit"),
            "output_bytes": samples[0]["output_bytes"],
            "samples": samples,
        }

    results = {"fixture": {"bytes": FIXTURE.stat().st_size},
               "inventory": inventory, "cases": {}, "skipped": [], "truncation_probes": []}
    all_simple = [(cid, tool) for cid, _, tool in CASES]
    all_pipes = [(cid, tool) for cid, _, _, tool in PIPELINES]
    for case_id, tool in all_simple + all_pipes:
        if not shutil.which(tool):
            results["skipped"].append({"id": case_id, "tool": tool, "reason": "not installed"})
            continue
        results["cases"][case_id] = run_case(case_id)
        print(case_id, results["cases"][case_id]["output_bytes"],
              results["cases"][case_id]["median_wall_ms"],
              results["cases"][case_id]["median_peak_rss_kib"], flush=True)
    for tool, names in SKIPPED_TOOLS:
        if tool_present(names) is None:
            results["skipped"].append({"id": tool, "tool": tool,
                                       "reason": "not installed (no binary found); NOT RUN, not re-measured"})
    results["truncation_probes"] = probe_truncation()
    out_path = HERE / "results.json"
    out_path.write_text(json.dumps(results, indent=1) + "\n")
    print("wrote", out_path)


if __name__ == "__main__":
    main()
