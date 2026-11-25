# Feature: integrate fast-anything across local repositories
Branch: main
Delivery strategy: install pinned toolchain, add one reusable scan pipeline, integrate dotenv setup and docs, run read-only scans across local repos and report optimization candidates
Test runner: `fast-anything doctor`, `bash -n`, `node --check`, `node --test scripts/*.test.mjs`, `bash check-config.sh` in dotenv, `git diff --check`
Risk: item 5 (host toolchain, installer and MCP configuration) and item 1 (a `fast-anything enable` would mutate tracked source; automatic port/enable is explicitly out of scope)

## Specs

S1. User request verbatim: "Puoi anche instalalre https://github.com/EL4CTEO/fast-anything su questo host iniettarlo nella pipilinendis viluppo ed in e ginerinexelelnxe e in setup mio dotenv e procedere ad applicarala adnogni repo per capire dove poter ottmizzare il lavoror e orocesso (sociro serve pe rpinmdoel fit che per pi herder orhcegstarion)"

S2. Structured scope: "Su quali repository vuoi applicare fast-anything?" -> "Tutti i repo locali".

S3. Toolchain: "Vuoi installare anche la toolchain Rust necessaria per port/verify/enable?" -> "Sì, anche Rust".

S4. Integration: "Dove vuoi collegare fast-anything?" -> "Anche MCP globale".

S5. Repository evidence: `EL4CTEO/fast-anything` is MIT, version 0.7.0 on npm and crates.io, npm package `@el4cteo/fast-anything`, CLI commands `doctor`, `scan`, `port`, `verify`, `enable`, `disable`, `bench`, `report`, `mcp`, built-in 8-tool MCP server. Installed npm prebuilt binaries need Node >=18; Rust >=1.88 is required only for port/verify/bench. Access date 2026-11-22.

S6. Safety boundary: this task installs and scans. `port`, `verify`, `enable`, `disable` and `bench` that rewrite tracked source are not automatic. Any actual port needs a separate authorized work unit and review.

S7. Delivery boundary: data-research-stack repair remains committed locally but unpushed/PR-less because the session's RDD native preflight reports the package-local binary unavailable. This task does not bypass that gate.

## Tasks

T1 | S1,S3,S5 | parent inline | done | fast-anything 0.7.0 and rustc 1.88.0 installed and verified per L4; evidence commit `eca1c28`
T2 | S1,S4 | parent inline | done | global MCP server registered, rechecked connected per L4, still listed in `/root/.pi/agent/mcp.json`; evidence commit `eca1c28`
T3 | S1,S2,S5,S6 | parent inline + developer | done | `scripts/fast-anything.mjs` and its tests in worktree commit `dbdb30a` (branch `perf/fast-anything-integration`, unmerged)
T4 | S1,S2 | parent inline | done | 15 worktrees enumerated and scanned, per-repo commits in L6; scan evidence in `dbdb30a`
T5 | S1,S2 | parent inline | done | `reports/2026-11-22-fast-anything-scan.md` in worktree commit `dbdb30a`
T6 | S1-S7 | parent inline | done | GGA PASS on every worktree commit (L6) and independent verifier PASS (L8), both recorded in `eca1c28`; no push or PR was requested

## Log

L1. User request verbatim:

Puoi anche instalalre https://github.com/EL4CTEO/fast-anything su questo host iniettarlo nella pipilinendis viluppo ed in e ginerinexelelnxe e in setup mio dotenv e procedere ad applicarala adnogni repo per capire dove poter ottmizzare il lavoror e orocesso (sociro serve pe rpinmdoel fit che per pi herder orhcegstarion)

L2. 2026-11-22: user selected all local repositories, Rust installation and global MCP integration. Explorer confirmed 0.7.0 npm/crates release, MIT license, no existing performance tooling in pi-model-fit or pi-herdr-orchestration, and dotenv setup insertion points. `port`/`enable` mutate tracked source and are excluded from this pass.

L3. 2026-11-22: data-research-stack delivery remains blocked by native RDD preflight unavailability. Multiple supported remediations were attempted in this session without success because the running session expects a package-local binary path from an older gentle-pi load. No push gate bypass was used.

L4. 2026-11-22: fast-anything v0.7.0 installed through Bun, Rust 1.88.0 installed through rustup, and global Pi MCP server registered and verified connected with all eight `fast_*` tools. A managed Gentle sync changed the MCP file; recheck confirmed the server remained connected.

L5. 2026-11-22: separate permanent worktrees created for 15 allowed repos. Fourteen use branch `perf/fast-anything-integration`; pi-herdr-orchestration uses `feat/fast-anything-integration`. All original checkouts were left untouched.

L6. 2026-11-22: work-unit commits created in every worktree: data-research-stack `5dabe06`, pi-data-search `3edd370`, pi-model-fit `dbdb30a`, pi-skill-fit `d4dd908`, dotenv `1f8ddfe`, setup-ai `4890fde`, pi-herdr-orchestration `9647013` plus ledger `81a6e38`, pi-companion `e2f1106`, pi-atelier `baf1217`, pi-ext-roles `15040b4`, pi-cockpit-tools-sync `a09565a`, gentle-shell `757148012`, pi-codex-image `b5e1ea0`, pi-high-availability `bae55f7`, pi-extensible-workflows `77be4ca`. GGA PASS on all commits. No push or PR was requested for these profiling worktrees.

L7. 2026-11-22: data-search-stack repair separately pushed at `feat/lz4-scrapling` `e6329df` with PR https://github.com/darkrei08/data-research-stack/pull/5 (Fixes #4). Native RDD review closed after restoring the package-local Gentle AI 4.6.0 binary and running the managed sync.

L8. 2026-11-22: independent verifier returned PASS for host tooling, 15 isolated worktrees, wrapper guardrails, four spot-checked repos, PR #5, no credential/env/live-state overreach and honest accounting. Focused tests passed in the four spot-checked repos. Full vitest suites were not rerun for `pi-atelier` and `pi-high-availability` because their worktrees lack local `node_modules`; syntax checks passed there. No port/verify/enable/bench command was executed.
