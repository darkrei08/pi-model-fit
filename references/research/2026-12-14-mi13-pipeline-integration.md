# MI-13: Pi Data Search Stack integration and recurring pipeline repair

- Ticket: MI-13 / #285
- Map: #272
- Date: 2026-12-14
- Scope: inspect the existing recurring refresh path and define the smallest safe integration design.
- Edit policy: this artifact only. No production routes, settings, credentials, timers, commits, pushes, or auto-apply operations were changed.

## Summary

The installed weekly path is a deterministic evidence refresh, not full market research. It runs the existing local gateway/catalog synchronization, OpenCode overlay validation, observed-usage capture, optional quota evaluation, benchmark ingestion, report generation, and Pages-site build. The refresh prompt describes a deeper agent-led research loop, but `weekly-refresh.mjs` does not invoke that prompt, a research CLI, a crawler, or an agent.

The chain contains a potentially mutating `fit select --apply` subprocess, but it is a separate, strict opt-in quota leg. It is skipped on every dry run; it is also a no-op when `PI_MODEL_FIT_WEEKLY_QUOTA_MOVE` is absent or false. When enabled on a non-dry run, the selector still writes only for a quota-exhaustion move or an eligible recovery under fresh evidence and the existing guards. A non-move or unavailable source is recorded as `unknown` and does not fail the weekly refresh.

The data-search stack should be integrated as staged evidence production, not as an unattended market-research or routing writer. The existing systemd timer should remain the scheduler. Its deterministic run should produce a bounded handoff manifest; external retrieval and deep research should consume that manifest, preserve unavailable/unknown states, and produce reviewable artifacts. Canonical validation, matrix regeneration, and shadow recommendations must happen before any operator-approved apply. Market-intelligence output must remain read-only with respect to routing; the existing quota move and any route projection remain separately audited operations.

## Evidence convention

- **PROVEN**: directly observed in repository source, repository documentation, or the recorded #259 issue evidence.
- **INFERRED**: design implication or interpretation derived from proven behavior; it is not an implemented fact.
- **SESSION INPUT**: the provider status supplied for this investigation; it is not persisted in the repository.
- **UNKNOWN**: not established by the inspected sources.

## 1. Current scheduled chain

### Scheduler

**PROVEN**

- `ops/weekly-refresh.timer:5-7` schedules `OnCalendar=Mon 06:15` with `Persistent=true`.
- `ops/weekly-refresh.service:10-12` runs `/usr/bin/node scripts/weekly-refresh.mjs`, after `network-online.target`, with a 30-minute start timeout. The service documentation states that the live gateway is on the host, so this is not a GitHub-runner job.
- `docs/weekly-refresh.md:42-50` documents installation as a system-level timer and says the Monday run is visible through `journalctl -u weekly-refresh -n 50`.
- No `.github/workflows/*weekly*` workflow was found. The inspected GitHub workflows are publication/site workflows, not the weekly scheduler. No repository crontab entry was found; the host user's crontab was not inspected.

### Steps

**PROVEN**

The ordered step map is in `scripts/weekly-refresh.mjs:48-66`:

1. `sync`: `node scripts/cliproxyapi-sync.mjs`.
2. `overlay`: `node scripts/opencode-overlay.mjs --check`.
3. `usage`: `node scripts/observed-usage.mjs --days 7`.
4. `quota-move`: evaluate the existing owner through `node scripts/model-fit.mjs fit select --apply --json`, subject to the gate described in section 2.
5. `ingest`: `node scripts/ingest-benchmarks.mjs`.
6. `report`: `node scripts/report.mjs --out reports/<date>.md`, with `WEEKLY_REFRESH_OUTCOME` passed in the environment.
7. `site`: `.github/pages/build.mjs` against a scratch output directory.

`docs/weekly-refresh.md:9-20` describes the same path and the commit/push behavior. `scripts/lib/weekly-refresh-outcome.mjs:205-214` makes the chain stop at the first failing step; the site is built only after the gate steps are green. `scripts/weekly-refresh.mjs:90-98` keeps the last good site on failure and does not commit a failed run. `scripts/weekly-refresh.mjs:116-124` commits evidence and pushes it after a successful non-dry run unless `--no-push` is used.

### What the chain does not do

**PROVEN**

- `docs/weekly-refresh.md:52-59` says it does not fetch the official OpenCode catalog, touch live Pi `models.json`, or run the local benchmark.
- `scripts/lib/command-registry.mjs:34,101` marks research as deferred: no research CLI exists; `/model-fit-refresh` drives an agent-led refresh and `doctor` reports stack readiness.
- `prompts/model-fit-refresh.md:21-39` is an agent prompt. It instructs an agent to read the source registry, run deterministic preflight/catalog commands, then follow the research-toolchain hierarchy. It is not called by `weekly-refresh.mjs`.

Therefore a scheduled green refresh updates the repository's catalog/usage/benchmark-ingestion/report evidence, but it does not establish new market claims that require source selection, navigation, reconciliation, or reasoning across conflicting evidence.

## 2. Exact `fit select --apply` behavior

### Invocation gate

**PROVEN**

`scripts/lib/weekly-refresh-outcome.mjs:158-166` defines `PI_MODEL_FIT_WEEKLY_QUOTA_MOVE` and accepts only `1`, `true`, `yes`, or `on` after trimming and lower-casing. Any absent, empty, `0`, `false`, `no`, or other value returns:

```text
outcome=unknown, ran=false, env PI_MODEL_FIT_WEEKLY_QUOTA_MOVE unset; no quota source evaluated (no-op)
```

The detail says "unset" even for a present but false value; the behavior is still disabled.

`scripts/lib/weekly-refresh-outcome.mjs:196-198` is the dry-run gate:

```text
if dryRun: outcome=unknown, ran=false, dry-run: quota-move evaluation skipped (no routing change)
otherwise: evaluateQuotaMove({ env, run })
```

`scripts/weekly-refresh.mjs:56-59` supplies the exact subprocess only to the non-skipped evaluator:

```text
node scripts/model-fit.mjs fit select --apply --json
```

Consequently, the weekly chain invokes that subprocess exactly when both conditions hold:

1. `--dry-run` is absent; and
2. `PI_MODEL_FIT_WEEKLY_QUOTA_MOVE` is one of `1|true|yes|on`.

It does not invoke it when either condition fails.

### What `--apply` can write

**PROVEN**

- `scripts/lib/command-registry.mjs:82` marks `fit select` as `applyCapable`; `scripts/model-fit.mjs:75-78` rejects `--apply` only for commands that are not apply-capable and passes it through for this command.
- `scripts/lib/command-registry.mjs:1010-1012,1017-1049` keeps selector computation read-only without `--apply`; with `--apply`, it calls `persistQuotaMove` and returns a non-zero status for a blocked move.
- `scripts/lib/quota-move.mjs:23-35,65-111` requires the selected replacement or recovery to satisfy the quota policy and the relevant eligibility guards. A move requires an explicit `quota-exhausted` primary verdict on fresh evidence, a selected eligible replacement, and a different route. A return requires fresh positive evidence, prior decision history, an older switch, all gates passing, and fewer than three move/return alternations; same-operation return is blocked.
- The write owner is the existing agent-routing projection into gentle-pi `models.json`; each applied or blocked outcome also gets a dated JSONL decision record under the user reports directory. The operation retains pin/active-profile guards and dated backup behavior.
- `scripts/lib/cache-policy.mjs:209-219` treats evidence as fresh when it has an explicit reusable/fresh marker, was acquired in the current operation, or the operation-level freshness flag is true. Stale or thin evidence does not authorize a move.

### Outcome semantics

**PROVEN**

`evaluateQuotaMove` in `scripts/lib/weekly-refresh-outcome.mjs:164-194` records:

| Condition | `outcome` | `ran` | Refresh effect |
|---|---:|---:|---|
| env disabled | `unknown` | `false` | no quota source evaluated; refresh continues |
| dry run | `unknown` | `false` | quota leg skipped; no routing change |
| enabled, no move/return, no usable source | `unknown` | `true` | selector result recorded; refresh continues |
| applied move | `move` | `true` | quota move was applied by the existing owner; refresh continues |
| applied recovery | `return` | `true` | quota return was applied by the existing owner; refresh continues |
| guarded blocked move/return | `blocked` | `true` | blocked result recorded; refresh still does not fail |
| evaluator error or unavailable result | `unknown` | `true` | error head recorded; refresh still does not fail |

The catch path explicitly says the fit-select process can exit 1 for a blocked move while still emitting JSON; the wrapper converts that into a recorded `blocked` outcome instead of failing the weekly chain. Thus "the weekly chain invokes `fit select --apply`" must not be read as "the weekly chain always changes routing". The actual routing write requires the inner fresh-evidence and eligibility gates above.

## 3. Why the current refresh is catalog evidence, not full market research

### Deterministic work

**PROVEN**

- The source registry is fixed and is read every run: `references/source-index.json:5-20`. Its `fallbackOrder` is `http`, `firecrawl-local`, `crawl4ai`, `lightpanda`, `browseros-authorized`; a failed layer is recorded unavailable, not silently treated as verified.
- `scripts/cliproxyapi-sync.mjs` deterministically captures the live CLIProxyAPI catalog and public models.dev price data, subject to its configured cache/source policy.
- `scripts/opencode-overlay.mjs --check` validates the pinned/derived OpenCode overlay; it does not fetch the official catalog (`docs/weekly-refresh.md:54-57`).
- `scripts/observed-usage.mjs --days 7` captures local observed-usage evidence.
- `scripts/ingest-benchmarks.mjs` normalizes already available benchmark artifacts. The weekly path does not run the local four-task benchmark (`docs/weekly-refresh.md:58-59`).
- `scripts/report.mjs` and `.github/pages/build.mjs` render derived report/site outputs from available inputs. They do not themselves establish an external claim.
- `scripts/doctor.mjs:47-68,111-178,217-259` distinguishes liveness from capability and keeps unknown/unproven states explicit. It does not turn an unavailable or unproven provider into verified evidence.

### Work requiring agent reasoning or external retrieval

**PROVEN**

`references/research-toolchain.md:5-35` defines the retrieval hierarchy and says to record skipped layers. `prompts/model-fit-refresh.md:36-39` requires an agent to choose provider scope, follow source order, name skipped layers, reconcile evidence, and update the report. That involves work not present in the scheduled script:

- choosing and navigating sources beyond the deterministic public catalog inputs;
- external retrieval through crawler/search/browser layers when HTTP is insufficient;
- extracting claims from pages/PDFs or interactive pages;
- comparing dates, scope, quota definitions, regional pricing, and evidence quality;
- resolving contradictory or incomplete provider statements;
- deciding whether a result is canonical, stale, unknown, or only a hypothesis;
- running/delegating deep research and writing its findings into the dated research artifacts.

**INFERRED**

A timer can safely automate the mechanical first pass and handoff, but it cannot claim to have completed this reasoning merely because `doctor` is green or a report was rendered. The current report may contain derived catalog evidence and `UNKNOWN` fields; it is not a substitute for a deep research run.

## 4. Research provider status and safe unblock

### Status for this investigation

**SESSION INPUT**

The reported `research_status` for this session is:

```text
discovery_unconfigured
donsetch: blocked_by_policy (allowHostedKeyless=false)
direct-fetch: allowed
```

The provider status is not persisted in the repository files inspected here. It must not be presented as a durable host verification without a fresh `doctor`/provider probe record.

### Safe configuration change

**PROVEN**

- `references/research-toolchain.md:32-35,62-66` separates provider runtime configuration from credentials and says secrets belong only in environment/ignored runtime files, never reports, fixtures, Git, or prompts. BrowserOS is explicitly authorized interactive fallback only, not unattended bulk scraping.
- `references/source-index.json:6-20` already permits direct HTTP first and records unavailable layers instead of silently treating them as verified.
- `scripts/doctor.mjs:125-178,217-259` supports capability checks and reports configuration/probe states without exposing secrets; probes redact configured secrets in error evidence.

**INFERRED**

The minimal unblock is configuration-only: enable the approved discovery route in the host's ignored runtime/provider configuration, while keeping hosted keyless access disabled unless the operator explicitly authorizes it. For this reported state, that means either:

1. configure a permitted local/self-hosted discovery endpoint and its non-committed runtime metadata, or
2. explicitly authorize the hosted discovery path by changing the policy that currently sets `allowHostedKeyless=false`, only if the operator accepts that provider and its terms.

In both cases, credentials must be injected through the provider's existing environment/ignored runtime mechanism, never through `source-index.json`, prompts, reports, fixtures, GitHub workflow files, or this artifact. A configuration change alone must not be reported as capability: run the existing doctor capability probe afterward and record `usable`, `unproven`, or `unavailable`. Direct fetch remains the no-credential fallback while discovery is unconfigured.

**UNKNOWN**

The repository does not identify a single `research_status` configuration key or a checked-in provider manifest that would prove the exact host file or environment variable to edit. Do not invent one. The operator must inspect the provider/runtime configuration outside this artifact before changing it.

## 5. Minimal integration through the existing scheduler

The following is a design proposal, not an applied change.

### Stage A: deterministic refresh

**PROVEN baseline; INFERRED extension**

Keep `weekly-refresh.timer` and `weekly-refresh.service` as the only scheduler. Extend the existing successful deterministic run with a run manifest containing run ID, source registry revision/hash, timestamps, step outcomes, tool capability verdicts, and paths to the captured inputs. Do not put credentials or raw secret-bearing payloads in the manifest. Preserve the existing all-or-nothing publication behavior.

### Stage B: external retrieval

**INFERRED**

Consume the manifest and `references/source-index.json`. Follow the existing `fallbackOrder`: direct HTTP first, then the configured local crawler/search layers, then browser automation only when explicitly authorized. Store only bounded, provenance-bearing retrieval results: URL, access time, source record, retrieval layer, response/capture hash, evidence status, and any redaction marker. A failed layer becomes unavailable; no fallback is silently promoted to verified evidence.

This stage may be invoked by the operator or by a separately approved data-search runner, but it must not write routing settings or credentials.

### Stage C: deep research agent

**INFERRED**

Run `/model-fit-refresh` or its equivalent agent workflow against the retrieval manifest. The agent resolves source scope, reads primary material, reconciles conflicts, records `proven` versus `inferred` claims, and writes a dated research artifact. The existing repository has no research CLI (`scripts/lib/command-registry.mjs:34,101`), so the scheduled Node script must not pretend to be the deep-research agent.

### Stage D: canonical validation

**INFERRED**

Before matrix regeneration, validate each candidate claim against a small schema and the canonical policy from MI-12:

- required source URL/access date and retrieval layer;
- evidence class and claim scope;
- model/provider/plan identity and region/currency where applicable;
- no invented token, quota, price, entitlement, or availability value;
- explicit `UNKNOWN` for missing or stale fields;
- conflict records retained rather than resolved by silent precedence;
- source age and registry fallback provenance visible.

Validation failure blocks promotion of the candidate artifact but does not mutate live routing.

### Stage E: matrix regeneration

**INFERRED**

Regenerate the canonical comparison/provider/parameter/quota/matrix views from validated artifacts using the existing deterministic scripts. Write to a dated candidate or staging area first. Compare the candidate against the current canonical files and require an operator-visible diff. The matrix generator must not call `routes apply` or modify live Pi settings.

### Stage F: shadow recommendations

**PROVEN capability; INFERRED pipeline placement**

Run the read-only fit/report commands against the staged matrix. `fit select` without `--apply` is the shadow selection path; `fit explain`, `routes check`, `routes preview`, and `recommend-periodic` are also advisory/read-only paths. `scripts/recommend-periodic.mjs` documents proposal-only output (`scripts/recommend-periodic.mjs:328-330`). Capture proposed model/role changes, evidence age, quota verdict, and conflicts in a shadow report.

Market intelligence must be read-only regarding routing. In particular, it must not call `routes apply --apply`, rewrite gentle-pi `models.json`, or use the weekly quota move as a proxy for market-research acceptance.

### Stage G: operator-approved apply

**INFERRED, constrained by PROVEN apply gates**

Require an explicit operator approval over the validated diff and shadow recommendation. Apply is a separate audited operation with its own command, timestamp, actor, evidence revision, and decision record. Keep the existing quota `fit select --apply` leg separately audited and opt-in; do not broaden its env gate to mean "accept market intelligence". Keep route projection (`routes apply --apply`) separately audited as well.

The safe promotion rule is therefore:

```text
deterministic refresh
  -> external retrieval
  -> deep research agent
  -> canonical validation
  -> staged matrix regeneration
  -> read-only shadow recommendation
  -> human/operator approval
  -> separately audited apply
```

No new daemon, timer, silent apply path, credential store, or scheduler is required by this design.

## 6. #259 scheduled-run state

**PROVEN from the latest recorded issue evidence; current host state UNKNOWN**

Issue #259 (`OI-13: automated periodic intelligence actually runs on this host`) is recorded as OPEN. Its latest host evidence says:

- `weekly-refresh.timer` was installed and enabled, active/waiting, with the first scheduled trigger set for 2026-12-14 06:17:13 CET.
- `systemctl list-timers` showed `LAST = -` and `LastTriggerUSec` was empty; `journalctl -u weekly-refresh` had no entries.
- A 2026-12-14 dry run passed, but that is not proof of a real scheduled run.
- The recorded acceptance condition was a post-elapse check in the main checkout: `journalctl -u weekly-refresh.service -n 50 --no-pager` plus the main-checkout git log, expecting `chore(evidence): weekly refresh 2026-12-14` if the real run was green.

No host command was executed by this inspection to force or mutate the scheduler. Therefore the first real scheduled run remains **NOT VERIFIED in this artifact** unless a newer host-side journal/log record is supplied. A timer being enabled is not evidence that the chain has successfully executed.

## 7. Conflicts and unresolved fields

### Conflicts

1. **Prompt versus scheduler:** `prompts/model-fit-refresh.md` defines an agent research loop, while `weekly-refresh.mjs` has no research-agent step. The scheduled path is catalog/evidence refresh only.
2. **Apply wording versus actual scope:** the weekly map contains `fit select --apply`, but that call is a quota-specific, env-gated operation. It is not a general market-intelligence apply and does not imply live route change on every run.
3. **Documentation versus current implementation:** `scripts/model-fit.mjs:76` has an error message that lists only `routes apply, context apply` as apply commands even though `scripts/lib/command-registry.mjs:82` correctly marks `fit select` as apply-capable. This is a message inconsistency, not evidence that the weekly call is rejected.
4. **Timer evidence versus dry-run evidence:** the recorded #259 dry run is green, but it cannot replace the missing post-elapse systemd journal/log evidence.
5. **Provider status versus repository state:** `discovery_unconfigured` and `allowHostedKeyless=false` are session input, not a checked-in configuration proof.

### Unknown fields

- Exact current post-06:17 host timer result, journal output, generated commit, and main-checkout state.
- Whether a host user crontab contains an additional scheduler; no repository crontab entry was found.
- Exact external discovery provider/configuration key and host file; no such key is identified by the inspected repository.
- Whether a future operator has authorized hosted keyless discovery or accepted a provider's terms.
- Freshness and completeness of any market-research claims not represented in the validated dated artifacts.
- Whether provider entitlement, regional availability, or plan limits changed after the last canonical artifact; catalog presence alone is not entitlement.

## 8. Required regression tests for the reproduced/observed defect

The reproduced operational defect is not a selector algorithm failure; it is the gap between a successful dry run/timer installation and proof of a real scheduled execution. The existing focused suite covers outcome semantics, but it cannot prove the host systemd elapse.

### Repository regression tests

**PROPOSAL, not applied**

Add or retain focused tests in `scripts/weekly-refresh.test.mjs` for:

1. `quotaMoveStepOutcome({ dryRun: true, env: { PI_MODEL_FIT_WEEKLY_QUOTA_MOVE: "true" }, run })` returns `unknown`, `ran:false`, and never calls `run`.
2. A disabled or false env returns `unknown`, `ran:false`, and never calls `run`.
3. An enabled non-dry evaluation calls exactly `node scripts/model-fit.mjs fit select --apply --json` through the injected runner.
4. A `fit select` JSON result with a `move`, `return`, or `blocked` action maps to the same outcome without failing the refresh; an absent-source result maps to `unknown`.
5. Dirty-tree guard exits before any evidence subprocess when not in dry-run mode.
6. A failed step leaves the last-good site/report state and does not reach commit/push.
7. A successful dry run reaches all deterministic steps but never invokes quota apply, commit, or push.

Most quota freshness/apply cases already exist in `scripts/quota-remaining.test.mjs:472-879`; preserve those tests as the inner-gate regression suite rather than duplicating selector logic in the weekly test.

### Host acceptance check

**PROPOSAL**

After the next authorized real elapse, collect without forcing a run:

```bash
systemctl show weekly-refresh.timer -p ActiveState -p LastTriggerUSec -p NextElapseUSecRealtime
journalctl -u weekly-refresh.service -n 50 --no-pager
git -C /root/git/personale/pi.dev/pi-model-fit log --oneline -3
```

The evidence must show a non-empty `LastTriggerUSec`, a service result, and either a green dated evidence commit or a surfaced failure/issue. A dry run alone must remain classified as manual verification.

## 9. Exact patch status

No code change is required to answer MI-13. No patch was applied. The only permitted edit is this artifact:

```diff
# No code patch. The proposed integration is intentionally left for operator review.
```

## Sources

### Repository sources

- `scripts/weekly-refresh.mjs:35-125`
- `scripts/lib/weekly-refresh-outcome.mjs:158-214`
- `scripts/lib/command-registry.mjs:34,82,101,912-1049`
- `scripts/lib/quota-move.mjs:23-35,65-170`
- `scripts/lib/cache-policy.mjs:209-219`
- `scripts/model-fit.mjs:75-78`
- `scripts/doctor.mjs:47-68,111-178,217-259`
- `scripts/cliproxyapi-sync.mjs`
- `scripts/opencode-overlay.mjs`
- `scripts/observed-usage.mjs`
- `scripts/ingest-benchmarks.mjs`
- `scripts/report.mjs:524-526`
- `prompts/model-fit-refresh.md:21-39`
- `references/source-index.json:5-20`
- `references/research-toolchain.md:5-35,62-66`
- `docs/weekly-refresh.md:7-59`
- `ops/weekly-refresh.service:1-12`
- `ops/weekly-refresh.timer:1-7`
- `.github/workflows/pages.yml`
- `.github/workflows/publish.yml`
- `scripts/recommend-periodic.mjs:328-330`

### Investigation sources

- Session-provided `research_status`: `discovery_unconfigured`; `donsetch blocked_by_policy allowHostedKeyless=false`; `direct-fetch allowed`.
- GitHub issue `darkrei08/pi-model-fit#259`, recorded comments and host-verification evidence as of 2026-12-14. Current host state was not re-probed in this artifact.

## Summary object

```json
{
  "ticket": "MI-13 / #285",
  "sources": [
    "scripts/weekly-refresh.mjs",
    "scripts/lib/weekly-refresh-outcome.mjs",
    "scripts/lib/command-registry.mjs",
    "scripts/lib/quota-move.mjs",
    "scripts/lib/cache-policy.mjs",
    "scripts/model-fit.mjs",
    "scripts/doctor.mjs",
    "prompts/model-fit-refresh.md",
    "references/source-index.json",
    "references/research-toolchain.md",
    "docs/weekly-refresh.md",
    "ops/weekly-refresh.service",
    "ops/weekly-refresh.timer",
    ".github/workflows/pages.yml",
    ".github/workflows/publish.yml",
    "GitHub issue #259 evidence"
  ],
  "unknown_fields": [
    "post-elapse systemd/journal/main-checkout evidence for #259",
    "exact host discovery provider configuration key/file",
    "host authorization/terms state for hosted discovery",
    "freshness/completeness of research claims outside validated artifacts",
    "current provider entitlement and regional availability"
  ],
  "conflicts": [
    "agent-led research prompt is not invoked by the deterministic weekly script",
    "weekly fit select --apply is quota-gated and is not market-intelligence acceptance",
    "model-fit --apply usage text omits fit select although the registry permits it",
    "dry-run success and enabled timer do not prove a real scheduled run",
    "session provider status is not repository configuration evidence"
  ],
  "blocked": [
    "full market research cannot be claimed from the current timer chain",
    "provider discovery is unconfigured/blocked by policy for the supplied session status",
    "#259 real scheduled-run acceptance remains unverified without newer host evidence"
  ],
  "summary": "The existing systemd weekly chain deterministically refreshes catalog, usage, benchmark-ingestion and report/site evidence. It does not run the agent research loop. The only fit-select apply path is a non-dry, strict-env quota leg whose inner fresh-evidence and eligibility gates still control writes. Integrate data-search as staged retrieval plus agent research, canonical validation, staged matrix regeneration and read-only shadow recommendations; keep operator-approved apply and quota moves separately audited. No code patch was applied."
}
```
