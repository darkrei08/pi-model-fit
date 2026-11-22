# Feature: read-only fast-anything profiling integration
Branch: perf/fast-anything-integration (no commit, push, or PR requested)
Delivery strategy: one small work unit: wrapper, tests, skill section, ledger, one real bounded scan
Test runner: `node --test scripts/*.test.mjs`, `node --test scripts/fast-anything.test.mjs`, `git diff --check`

## Specs

S1. Scope verbatim: "Do NOT commit, push, install, call provider inference, or touch other worktrees. Do NOT use fast-anything port/verify/enable/disable/bench. Use only doctor and scan."
S2. Wrapper verbatim: "scripts/fast-anything.mjs: Node ESM stdlib CLI with allowlisted doctor, scan, list-candidates; spawn arrays, shell:false, bounded capture, dated report under reports/."
S3. Tests verbatim: "scripts/fast-anything.test.mjs: tests for allowlist, no shell interpolation, report shape, exit propagation."
S4. Documentation verbatim: "SKILL.md: short read-only profiling subsection tied to Verify phase; do not touch installed copies."
S5. Hygiene verbatim: ".gitignore: ignore .fast/ if needed."
S6. Evidence verbatim: "odd/tasks/fast-anything-integration-20261122.md: new ledger." and "reports/2026-11-22-fast-anything-scan.md: real bounded scan."
S7. Packaging boundary verbatim: "Do NOT edit package.json because this repo has none."
S8. Candidate rule verbatim: "Safe candidates are deterministic scripts that do not call providers, network or mutate state; inspect before allowlisting."
S9. Final checks verbatim: "Run node --test scripts/*.test.mjs, git diff --check, and one real scan. Report exact results."

## Tasks

T1 | S2,S8 | parent inline | done | wrapper allowlists doctor, scan, list-candidates; candidates table-renderers and cache-audit inspected
T2 | S3 | parent inline | done | `node --test scripts/fast-anything.test.mjs`: 9/9 PASS
T3 | S4 | parent inline | done | SKILL.md read-only profiling section added; installed copies untouched
T4 | S5 | parent inline | done | `.fast/` ignored; scan state does not appear in `git status`
T5 | S6,S9 | parent inline | done | real scan written to `reports/2026-11-22-fast-anything-scan.md`, exit 0
T6 | S9 | parent inline | done | `git diff --check` exit 0; full suite 111/112 with one pre-existing live-data failure

## Log

L1. User request verbatim:

BOUNDED DEVELOPMENT TASK. Work only in:
/root/git/personale/pi.dev/pi-model-fit/.worktrees/fast-anything-integration

Do NOT commit, push, install, call provider inference, or touch other worktrees. Do NOT use fast-anything port/verify/enable/disable/bench. Use only doctor and scan.

Add a small read-only profiling integration consistent with this repo:
- scripts/fast-anything.mjs: Node ESM stdlib CLI with allowlisted doctor, scan, list-candidates; spawn arrays, shell:false, bounded capture, dated report under reports/.
- scripts/fast-anything.test.mjs: tests for allowlist, no shell interpolation, report shape, exit propagation.
- SKILL.md: short read-only profiling subsection tied to Verify phase; do not touch installed copies.
- .gitignore: ignore .fast/ if needed.
- odd/tasks/fast-anything-integration-20261122.md: new ledger.
- reports/2026-11-22-fast-anything-scan.md: real bounded scan.
Do NOT edit package.json because this repo has none. Safe candidates are deterministic scripts that do not call providers, network or mutate state; inspect before allowlisting. Run node --test scripts/*.test.mjs, git diff --check, and one real scan. Report exact results.

L2. Baseline: worktree clean at `07587b3` on `perf/fast-anything-integration`; `fast-anything` 0.7.0 at `/root/.bun/bin/fast-anything`. `fast-anything doctor` exit 0: cargo, python, node, go, php, clang, bun, claude, codex ready; ruby and dotnet absent; java too old; deno absent.

L3. Candidate inspection. `scripts/table.test.mjs` imports only `scripts/lib/table.mjs` and uses in-memory fixtures: no provider, network, filesystem write, or subprocess. `scripts/cache-audit.test.mjs` exercises `analyzeSessionEntries` on synthetic entries: same properties. Both are allowlisted. Scripts that spawn Pi, fetch catalogs, or write files (matrix, quota, inventory, width, doctor, catalog, preflight, report, benchmark) are deliberately excluded.

L4. TDD red: `node --test scripts/fast-anything.test.mjs` failed with `ERR_MODULE_NOT_FOUND` for `scripts/fast-anything.mjs` before implementation. Green after: 9/9 tests PASS.

L5. Wrapper behavior: command allowlist is exactly `doctor`, `scan`, `list-candidates`; any other subcommand throws before spawn. `scan` accepts only a named candidate from `CANDIDATES`, rejects `--` and extra arguments, and builds an argv array. `runBounded` spawns with `shell: false`, a 180 s timeout, and a 64 KiB capture cap that kills the child and sets `truncated`. Exit codes propagate; a timeout maps to 124. Reports are written to `reports/YYYY-MM-DD-fast-anything-<command>.md` unless `--out` is given.

L6. Real scan: `node scripts/fast-anything.mjs scan table-renderers` exit 0, duration 282 ms. The profiler ran `node scripts/table.test.mjs` in 70 ms; top entries were `scripts.lib.table.fitTable` 1.9% and `layoutText` 1.8%, both marked "too small to matter", so no portable hot spot exists. Report: `reports/2026-11-22-fast-anything-scan.md`. The same candidate had been probed directly once before the wrapper existed (78 ms, same conclusion); the dated report holds the wrapper run.

L7. Doctor through the wrapper: `node scripts/fast-anything.mjs doctor --out /tmp/fa-doctor-report.md` exit 0, 14 toolchain lines captured. The report was written outside the repository, so no extra dated report is committed.

L8. Final checks:
- `node --test scripts/fast-anything.test.mjs`: 9/9 PASS, exit 0.
- `node --test scripts/*.test.mjs`: 112 tests, 111 pass, 1 fail, exit 1.
- The one failure is `scripts/report.test.mjs:8` "report derives role and matrix recommendations from current runtime routes": it expects `cliproxyapi/go/deepseek-v4.1-flash` and `cliproxyapi/deepseek-v4.1-flash`, while live role settings resolve `opencode-go/deepseek-v4.1-flash` for scout/developer and `opencode-go/deepseek-v4-pro` for architect/release/sre. This change touches no report code or settings; the failure is live-data drift already present in the worktree.
- `git diff --check`: exit 0.
- `git status --short`: `.gitignore`, `SKILL.md`, new wrapper, new test, and the scan report only; `.fast/` is ignored.
