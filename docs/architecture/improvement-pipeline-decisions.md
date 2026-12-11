# Improvement pipeline: decision map (#40 completion)

Status: adopted decision map. Date: 2026-12-10. Parent:
[#40 Wayfinder map: integrated improvement pipeline across gateway, model-fit,
research stack, and repository memory](https://github.com/darkrei08/pi-model-fit/issues/40).

## Destination and completion definition

Issue #40 completes when there is an initial, linked decision map that
identifies which improvements to adopt in the CLIProxyAPI stack, the private
store, CPA Usage Keeper, pi-model-fit, the data-search stack, and
ai-memory-kit, and which research pipeline and MCP choices become the default
for future model research. The map ends with decisions, not implementation.

This document is that map. It compiles decisions already taken and recorded
in this repository (ADRs, `.ai/` memory, dated research, shipped code) plus
the operator decisions relayed in the #40 completion brief of 2026-12-10 for
#62 and #65. It implements nothing: no alias, route, credential, provider
configuration, or installed-package change is made or authorized here.

## How to read this map

- One row per decision, numbered D01-D35. Status is one of `adopted`,
  `deferred`, or `rejected`.
- `adopted` means the choice is the standing default; implementation, where
  still missing, happens in the owning domain under its own ticket.
- `deferred` means a named open thread owns the remaining choice.
- `rejected` means the alternative was considered and refused as a default.
- Every row cites a path that exists in this repository (or the GitHub issue
  that owns the decision). `.ai/` Markdown is authoritative memory; Engram,
  reports, and session recall are inputs, never overrides
  (`.ai/decisions/0001-wayfinder-implementation.md`).
- Domain ownership throughout: the gateway stack owns runtime, the private
  store owns config and auth secrets, the Keeper owns usage data, and this
  repository owns evidence and decisions (`.ai/CONTEXT.md`).

## Decisions

| ID | Area | Decision | Rationale | Evidence | Status |
| --- | --- | --- | --- | --- | --- |
| D01 | CLIProxyAPI stack | CPA v8 credentials plus `/v1/models` are authoritative for account and model inventory when available; user-declared inventory is the labeled fallback; a CPA observation of disabled/unavailable wins over a conflicting declaration. | One authoritative inventory source, with an explicit degraded mode instead of silence. | `docs/adr/0001-provider-inventory-source-of-truth.md` | adopted |
| D02 | CLIProxyAPI stack / Keeper | Gateway management and Keeper reads are used read-only, only after explicit user-supplied base URLs and scoped credentials; listing, entitlement, inference, and quota stay separate gates. | A catalog listing is never entitlement, inference, or quota proof. | `references/research/2026-12-08-cliproxyapi-surfaces.md`; `references/research/2026-12-08-cpa-usage-keeper-surfaces.md` | adopted |
| D03 | CLIProxyAPI stack / Keeper | Price and model refresh treats Keeper `/api/v1/pricing` as read-only evidence and Compose dry-run checks as read-only; no official CPA pricing endpoint is assumed. | CPA has model/credential discovery but no official pricing endpoint; refresh must not mutate to learn a price. | `references/research/2026-12-08-cpa-usage-keeper-surfaces.md` | adopted |
| D04 | CLIProxyAPI stack / pi-model-fit | The OpenCode Console catalog is the price and limit source for `opencode/*`, `opencode-go/*`, and `cliproxyapi/go/*` routes; the derived Pi overlay in this repo is a proposal only, and applying it stays with the gateway stack and store domains. | Prices must trace to the vendor catalog row dated; an untraceable price is `UNKNOWN`, never quoted from a third-party catalog. | `.ai/decisions/0005-opencode-price-evidence.md`; `scripts/opencode-overlay.mjs` | adopted |
| D05 | CLIProxyAPI stack | Secret-bearing management/config endpoints and the destructive usage-queue pop are not read paths for evidence or telemetry. | A read that pops records or exposes secrets is a write and a leak risk, not observation. | `references/research/2026-12-10-telemetry-owners.md` | adopted |
| D06 | CLIProxyAPI stack | The CLIProxyAPI v8.1.2 delta set (Antigravity thinking-group routing, Copilot, `/v0/management` retained, no config migration, keeper aggregation via variant ids) is the recorded capability baseline; no migration work is adopted from it. | The research ticket closed with capability deltas, not a mandate to reconfigure the gateway. | [issue #42](https://github.com/darkrei08/pi-model-fit/issues/42), recorded in the #40 decisions-so-far index | adopted |
| D07 | Private store | The store owns gateway config and auth secrets. This repository reads another domain's state and records the finding; it never writes aliases, role values, credentials, or provider configuration without a recorded per-change authorization. | Secrets and routing mutation belong to one owner; evidence work must not become silent configuration drift. | `.ai/decisions/0001-wayfinder-implementation.md`; `.ai/CONTEXT.md`; `.ai/directives.md` | adopted |
| D08 | Private store / pi-model-fit | "Canonical" means a versioned schema with source, access date, and confidence, not raw response bodies. Reports show only a visible account label; emails, keys, cookies, tokens, and raw billing bodies are never written to reports or memory. | Traceability without republishing secret-bearing payloads. | `docs/adr/0001-provider-inventory-source-of-truth.md` | adopted |
| D09 | Private store / all domains | Cross-repository duplication is limited to non-secret pointers and hashes; each domain's facts stay in the owning repository. | Prevents divergent copies of secrets and runtime state across the stack. | `.ai/decisions/0001-wayfinder-implementation.md`; `.ai/CONTEXT.md` | adopted |
| D10 | CPA Usage Keeper | The Keeper owns usage data. Its health, version, and usage routes are the read-only evidence surface, reached only with explicit base URL and scoped credentials. | One owner for per-request usage; this repo consumes, never re-records, it. | `references/research/2026-12-08-cpa-usage-keeper-surfaces.md` | adopted |
| D11 | CPA Usage Keeper / pi-model-fit | An absent or unreachable Keeper degrades its own row to `absent`/`unreachable` with the exact reason and never blocks the Pi JSONL or Beacon observation paths. | Telemetry availability must not depend on one optional service being credentialed on this host. | `references/research/2026-12-10-telemetry-owners.md`; `scripts/lib/telemetry-sources.mjs` | adopted |
| D12 | CPA Usage Keeper / pi-model-fit | Emitted cost is reported as provider-accounted cost-equivalent (`api-equivalent` unless the source itself marks it provider-billed), never named spend; opaque subscription quota stays `null` (unknown). | Gateway `cost_usd` is price-rule accounting, and a dollar allowance is never converted into a token quota. | `references/research/2026-12-10-telemetry-owners.md`; `scripts/lib/telemetry-sources.mjs` | adopted |
| D13 | pi-model-fit | Stay on Node. Neither the Go nor the Rust prototype qualifies under the predeclared rule: both win ratios on at least two workloads but save only 106-143 ms against the 500 ms gate on a 165 ms optimized-Node representative path, while one `pi --list-models` probe costs about 5 s. Revisit only on a production-scale usage scan. | The measured bottleneck is the probe, not the language; a rewrite buys nothing the gate can see. | `references/research/2026-12-10-node-go-rust-benchmark.md`; `.ai/todo.md` | adopted |
| D14 | pi-model-fit | One inventory snapshot per logical operation, single-flight: concurrent or duplicate requests in one process share the one in-flight/acquired promise, and `refresh: false` reuses the fresh preflight cache. | Every sub-CLI used to pay the multi-second probe once per child process. | `scripts/lib/inventory-snapshot.mjs`; `.ai/changelog.md` | adopted |
| D15 | pi-model-fit | Selection is quota-safe and deterministic: eligibility gates run in declared order before any ranking, unknown evidence never passes, quota exhaustion closes every gate including paid routes, no composite score, and no `remaining` number is invented where no source emits one. | A selector that opens a gate on invented quota or averaged scores is unsafe exactly when quota matters. | `scripts/lib/selector.mjs`; `README.md` | adopted |
| D16 | pi-model-fit | Telemetry is one normalized view built only from existing measurement owners (Pi session JSONL, Beacon endpoint log, Keeper API): no new collector, no daemon, no invented fields; a field is copied only when the source literally emits it, otherwise `null` plus `missingFields`. | A second collector would fork parsers and semantics for data three owners already emit. | `references/research/2026-12-10-telemetry-owners.md`; `scripts/lib/telemetry-sources.mjs` | adopted |
| D17 | pi-model-fit | No incremental telemetry parsing now. The normalization cost is negligible over the incumbent scanner; the real cost is the pre-existing full scan, and incremental offset state is new machinery for a path this feature does not slow. | Revisit only if a future consumer needs repeated scans in a tight loop. | `references/research/2026-12-10-telemetry-owners.md` | deferred |
| D18 | pi-model-fit | This repo owns the normalized effort-capability registry and recommends only; it never applies. The shared API is a versioned JSON CLI with two verbs (`capabilities`, `recommend`); no MCP server and no HTTP service. | One decision owner for effort facts, with consumers reading a regenerated file instead of a network call on the runtime critical path. | `.ai/decisions/0005-effort-intelligence-boundaries.md` | adopted |
| D19 | pi-model-fit | Context policy has one trigger owner (the Pi runtime), one rewrite owner (pi-vcc), and one declarative policy in this repo; nothing here triggers, schedules, or verifies a compaction. | Double owners produced double compactions and relabeled ceilings in the past. | `docs/adr/0006-local-context-policy-ownership.md`; `scripts/context-policy.mjs` | adopted |
| D20 | pi-model-fit | Context and max-output thresholds are a configurable recommendation in a single home, never a hard block. | A floor the evidence cannot support must advise, not veto. | `references/threshold-policy.json`; `docs/adr/0006-local-context-policy-ownership.md` | adopted |
| D21 | pi-model-fit / ai-memory-kit | SkillOpt proposals stay staged; adoption is a separate explicit decision. The mock run proves no textual skill change, so evidence-backed work is contract, schema, provenance, and test hardening, not auto-adoption. | A proposal generator is not an approval path. | `.ai/CONTEXT.md`; [issue #44](https://github.com/darkrei08/pi-model-fit/issues/44) via the #40 index | adopted |
| D22 | pi-model-fit / ai-memory-kit | Memory arbitration is testable, not prose only: `scripts/memory-arbitration.mjs` must exit 0 with no contradiction recorded across the memory files. | ADR and `.ai/` drift is detectable mechanically. | `scripts/memory-arbitration.mjs`; `.ai/todo.md` | adopted |
| D23 | Data-search stack / research pipeline | The default research hierarchy is HTTP first (`fetch`/`curl`), then crawlers, then browser layers, then full Chromium/Playwright as last resort. | Cheapest reproducible layer that answers wins; heavier layers earn their cost per source. | `references/research-toolchain.md`; `scripts/doctor.mjs` | adopted |
| D24 | Data-search stack / MCP | The bounded default layers are Firecrawl (API and MCP), Crawl4AI, and Scrape01, with Lightpanda CDP as a fast fallback only (narrower compatibility, never universal proof). | These layers have bounded functional proof; coverage claims stay per-layer. | `references/research-toolchain.md`; `scripts/doctor.mjs`; [issue #43](https://github.com/darkrei08/pi-model-fit/issues/43) via the #40 index | adopted |
| D25 | Data-search stack / MCP | BrowserOS neo is reserved for logged-in, interactive, replayable workflows under explicit authorization; it is never an unattended bulk scraper by default. Its persistent profile is the only layer that may carry operator sessions. | Logged-in browsing has credential and side-effect boundaries the other layers do not. | `references/research-toolchain.md`; `scripts/doctor.mjs` | adopted |
| D26 | Data-search stack / MCP | Agent Reach is gated opt-in (`AGENT_REACH_ENABLED=1`, `public-read` profile) and is rejected as a default layer; its absence is reported, never assumed away. | A fallback reader that may not have run cannot be the silent default path. | `references/research-toolchain.md`; `scripts/doctor.mjs` | rejected |
| D27 | Data-search stack | Liveness is not capability: `doctor` separates probe states and runs functional probes per layer, and an `up` layer is never reported as proof it can do the work. | Health endpoints passing while extraction fails is the observed failure mode this prevents. | `scripts/doctor.mjs`; `.ai/directives.md` | adopted |
| D28 | Research pipeline | Future model research follows the discover-extract-normalize-deduplicate-verify-score-report loop, preferring the earliest primary source; community posts and videos may prioritize a hypothesis but cannot prove entitlement, quota, route health, or superiority. Sources are registered in `references/source-index.json`. | Keeps evidence gates separate from discovery noise. | `references/research-toolchain.md`; `references/source-index.json` | adopted |
| D29 | ai-memory-kit | `.ai/` Markdown is the authoritative, committed memory; Engram is a derived cache that never outranks a file. `manifest.yml` pins `engram_name: pi-model-fit` because worktree checkouts otherwise resolve to a different project. | Recall must survive the cache and the checkout name. | `.ai/manifest.yml`; `.ai/decisions/0001-wayfinder-implementation.md` | adopted |
| D30 | ai-memory-kit | ai-memory-kit stays a CLI plus skill, becomes a first-class `setup-ai` module, and is a contract consumed by pi-herdr-orchestrator. It is not a Pi extension, and Engram does not replace committed `.ai/` Markdown. | One memory contract, consumed by orchestration, without a new runtime surface. | `.ai/decisions/0001-wayfinder-implementation.md` | adopted |
| D31 | ai-memory-kit / gateway stack | Backup is a local restic repository under `data/backups` with a protected local password, 30-day retention, and a mandatory verified restore drill; without a completed drill the contract is `unproven`, never done. Execution belongs to the gateway stack domain; this repo records the contract and cites drill evidence. | "Local + drill" was the operator's accepted option, and an undrilled backup proves nothing. | `.ai/directives.md`; `.ai/decisions/0001-wayfinder-implementation.md`; `.ai/todo.md` | adopted |
| D32 | Public snapshots / evidence site | Publish only derived aggregates (per-route context, price, evidence badge); raw vendor snapshots stay local. This is the operator decision relayed in the #40 brief on 2026-12-10 for issue #62. | The repo is public and republishes full vendor payloads; traceability does not require redistributing raw snapshots. Already-committed dated snapshots are historical evidence; remediation of the published tree belongs to #62/#61 implementation, not to this map. | [issue #62](https://github.com/darkrei08/pi-model-fit/issues/62); `references/opencode-api/`; `references/gateway-sync/` (directories cited for scope, not as a new publication) | adopted |
| D33 | Weekly refresh | A failed or partial weekly refresh must reach the operator; journal-only visibility is rejected. This surfacing principle is the operator decision relayed in the #40 brief on 2026-12-10 for issue #65; the exact mechanism (issue, report line plus exit code, or Herdr notification) is still to be recorded on #65 before any implementation. | Automation that commits evidence silently also fails silently without an explicit surface. | [issue #65](https://github.com/darkrei08/pi-model-fit/issues/65); `scripts/weekly-refresh.mjs` | adopted |
| D34 | Weekly refresh / evidence site | The weekly refresh is all-or-nothing: any step failure commits nothing, exits non-zero, and the previously committed evidence stands; a partial snapshot is never the published state. | A half-refreshed evidence set is worse than a stale complete one. | `scripts/weekly-refresh.mjs` | adopted |
| D35 | Bootstrap evidence | The canonical bootstrap evidence record is adopted: one JSON record per bootstrap run, deduplicated by `runId` at the capture layer (first record wins, repeats only increment `duplicatesSuppressed`); the `BOOTSTRAP_<id>` marker stays a human-readable pointer. Full schema and correction plan in `references/research/2026-12-10-bootstrap-evidence-plan.md`; decision `docs/adr/0007-bootstrap-evidence-record.md`. Herdr-side emitter/capture implementation is the remaining execution step, owned per #58 (this repo defines, Herdr executes). | One execution must not present as two: without one record identity, deduplication and truthful counters have nothing to key on. | `docs/adr/0007-bootstrap-evidence-record.md`; `.ai/decisions/0007-bootstrap-evidence-record.md`; `references/research/2026-12-10-bootstrap-evidence-plan.md`; [issue #59](https://github.com/darkrei08/pi-model-fit/issues/59); [issue #56](https://github.com/darkrei08/pi-model-fit/issues/56) | adopted |

## Adopted, deferred, rejected: summary

- Adopted: D01-D16, D18-D25, D27-D35 (33 decisions).
- Deferred: D17 (incremental telemetry parsing, revisit trigger recorded).
- Rejected as defaults: D26 (Agent Reach as a default layer). Also
  rejected, per the rationale columns: a Go/Rust rewrite now (D13), a second
  telemetry collector or daemon (D16), an MCP server or HTTP service for the
  effort API (D18), converting a dollar allowance into a token quota (D12),
  publishing raw vendor snapshots (D32), journal-only refresh failures
  (D33), ai-memory-kit as a Pi extension (D30), and Engram replacing `.ai/`
  Markdown (D29/D30).

Counting note: the three lists above partition D01-D35 (33 + 1 + 1 = 35).
D26 is the only row whose status is `rejected`; the other rejections are
the refused alternatives inside adopted rows.

## Open threads

States verified with `gh` on 2026-12-10. This map does not close, amend, or
re-decide any of them.

| Map | State | What it still owns | Relation to this map |
| --- | --- | --- | --- |
| [#19 routing that survives quota exhaustion](https://github.com/darkrei08/pi-model-fit/issues/19) | OPEN (`wayfinder:map`) | The automatic quota gate: recovery signal, per-family primaries, recorded move reasons. Canonical primaries stay unchanged until the gate exists. | D15 (selector) and D32 (snapshot posture, per the #62 triage comment) are inputs; the gate itself is not decided here. |
| [#20 verifiability and review harness](https://github.com/darkrei08/pi-model-fit/issues/20) | OPEN (`wayfinder:map`) | One widened global GGA profile covering `.mjs`/`.md` with a working provider, proven by a real review; dated evidence behind every recommendation. | D20 (advisory thresholds in one home) and D22 (testable memory arbitration) are inputs; review policy is not decided here. |
| [#56 authoritative bootstrap evidence for Herdr worktrees](https://github.com/darkrei08/pi-model-fit/issues/56) | OPEN (`wayfinder:map`); child #57 resolved (telemetry provenance research), #59/#58 decision recorded in ADR 0007 | Duplicate presentation origin located (#60: operator printf, assistant reprint, TUI rendering); canonical record, dedupe semantics and correction plan are decided in ADR 0007 + `references/research/2026-12-10-bootstrap-evidence-plan.md`. Still open: Herdr-side emitter/capture implementation and its verification rerun. | D35 adopts the bootstrap record from ADR 0007; this map no longer defers it. |
| [#61 self-updating evidence site with an observable agent stack](https://github.com/darkrei08/pi-model-fit/issues/61) | OPEN (`wayfinder:map`); #63 (keyless independent-benchmark ingest research) and #64 (live Beacon capture verification) recorded in its index | How the site presents independent benchmarks beside local ranking, and the ToS posture endgame. | D32 and D33/D34 are inputs this map records for #61; the site and its ingest design are decided there, not here. |

Related tickets whose posture this map records but does not close: #62
(snapshot redistribution; D32 records the operator posture, the ticket
remains OPEN pending its own close-out and exact path list) and #65 (refresh
surfacing; D33 records the principle, the mechanism decision remains on the
ticket). The 2026-12-10 triage comments on #59, #62, and #65 order these
decisions first (#62, then #65, then the #56/#58/#59/#60 bootstrap cluster,
with #40 and #20 last); this map is the compilation step of that order, and
ticket close-out remains the owner's action.

## Explicit non-goals

This map, and its completion of #40, do not:

- implement any improvement it lists (no code, config, workflow, or
  installed-package change);
- substitute any route, alias, role `model:` value, or reviewer slot, or
  touch credentials, `auth.json`, `ha.json`, or provider configuration;
- publish to npm, tag, or release anything;
- run live inference probes, quota experiments, or authenticated gateway
  reads;
- duplicate or replace the route decisions of #19 or the review decisions
  of #20, which stay separate maps;
- decide the #59 bootstrap contract for the human owner, the #65 surfacing
  mechanism, or the #61 site design;
- run backups or hold the restic password (gateway stack domain, D31);
- trigger, schedule, or verify any context compaction (Pi runtime and
  pi-vcc domains, D19).

## Evidence and verification

Compiled from `.ai/`, `.ai/decisions/`, `docs/adr/`,
`references/research/`, `references/research-toolchain.md`, shipped
`scripts/`, and the #40-family GitHub issues (#41-#52 via the #40 index;
#57, #62, #63, #64, #65 as cited). Verification for this document:
`npm run package:check` exits 0, and every repository path cited above
exists in the tree. Decision count: 35 (D01-D35).
