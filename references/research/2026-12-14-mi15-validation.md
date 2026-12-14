# MI-15 Independent Validation — Map #272 MI-01..MI-14

Repo: `/root/.herdr/worktrees/pi-model-fit/dev`, baseline HEAD `de8dd7c chore(memory): record v0.8.0 definitive release (#260/#261)`. Work is **uncommitted**: `git status --porcelain` shows 11 modified `references/**` files and 14 untracked `references/research/2026-12-14-mi*.md` files (mi01–mi14). No edits were made by this verifier.

## Verdicts per criterion

### 1. Source coverage — FAIL (partial)
Re-derived https-URL counts (deduplicated, python regex; trailing-quote duplicates inflate some):
- mi03 italy-pricing: 31 raw (≈16 unique) — official publisher/help URLs (claude.com/it/pricing, help.openai.com, docs.z.ai, opencode.ai/go, minimax.io, one.google.com).
- mi04 quota-contracts: 33 raw (≈17 unique) — publisher docs (support.claude.com, help.openai.com, docs.github.com, opencode.ai, antigravity.google).
- mi05 capacity-estimates: 15 URLs, all primary.
- mi06 model-discovery: **0 https URLs** (counts in Python pass). It names domains/path fragments in prose (`pi.dev`, `one.google.com/...`) and says "official Xiaomi deprecation page retrieved" without a URL. Literal criterion "grep https URLs" fails for mi06.
- mi07 route-capability: 11 raw (≈7 unique) — ai.google.dev, developers.openai.com, pi.dev/api, opencode.ai/inference, platform.claude.com. Primary.
- mi08 benchmarks: 36 raw (≈18 unique) — artificialanalysis.ai, epoch.ai, arena.ai, swebench.com, tbench.ai, anthropic.com, aider.chat.
- mi09 reliability: 16 raw (≈8 unique) — anthropic.com/research, github.com issue trackers (anthropics/claude-code, earendil-works/pi, openai/codex), arxiv, artificialanalysis methodology.
- **mi02 italy-subscription-inventory: 0 https URLs.** Prose-only domain references. This is a defect against the stated grep-URL evidence standard, even though content cites official pages by name.
- mi01/mi10/mi11/mi12/mi13/mi14: 0–1 URLs (expected — synthesis/ledger/pipeline artifacts, not retrieval artifacts; but then their primary-source claims trace only through mi02–mi09).

Access date 2026-12-14 recorded: PASS — every mi02–mi09 artifact header states "Date/access: 2026-12-14" (date-string counts: mi02=3, mi03=27, mi04=25, mi05=12, mi06=4, mi07=29, mi08=20, mi09=19).
UNKNOWN/NOT RUN explicit: PASS — UNKNOWN counts mi02=10, mi03=57, mi04=35, mi05=16, mi06=6, mi07=28, mi08=49, mi09=33; NOT RUN counts mi03=8, mi04=15, mi08=7, mi09=9. Examples verified in-text: mi02 "Italy EUR checkout prices are UNKNOWN where the official page did not render amounts"; mi06 "CommandCode and OpenCode Go retrievals were display-truncated"; Qwen/MiniMax price gaps carried as UNKNOWN in mi03/mi11 (120 UNKNOWNs in mi11).
Defect ranked: mi02+mi06 lack URL-level primary evidence in-artifact (domain names only). Independent re-fetch was prohibited (no probes), so publisher-retrieval itself is NOT VERIFIED beyond the recorded URLs.

### 2. Current-date & staleness — PASS (with note)
- `threshold-policy.json` capturedAt = **2026-11-29** (python json.load) — not silently re-dated. PASS.
- `plan-allowances.json` capturedAt = 2026-12-14, previousCapturedAt = 2026-10-31; `refreshes[]` retains dated entries 2026-11-20 and 2026-11-22 with official source URLs and unresolved lists. The top-level re-date is backed by mi04 quota evidence; per-cell provenance of exactly which cells changed 2026-12-14 vs earlier is NOT fully re-derivable from the refreshes array alone (it ends at 2026-11-22) — minor traceability gap, recorded as risk, not a fail.

### 3. Schema validity — PASS (spot-check method caveat)
- All 8 JSON files in `references/*.json` parse: agent-routing, model-observations, parameter-index, plan-allowances, provider-index, sent-effort-observations, source-index, threshold-policy — all OK.
- source-index: 98 source ids (`sources[]`). Spot-check of 10 exists-trivially (first 10: models-dev-api, litellm-model-price-map, pi-dev-provider-catalog-template, pi-dev-provider-index, openai-models, openai-pricing, google-gemini-models, google-gemini-pricing, anthropic-models, anthropic-pricing). Caveat: artifact files mi03/mi04/mi12 do **not** cite these source-index ids by literal id string (0 hits in python `id in text` scan) — they cite URLs directly. So "entries cited exist" holds vacuously for 0 citations; claim of id-level citation linkage is NOT VERIFIED.
- parameter-index: `parameters` list length = **24**. PASS (the 25th "id" found by naive collection is the fields-schema description string).
- Empty cells (E3): `||` (empty markdown cell) count = 0 in both comparison-canon.md and comparison-table.md. PASS.

### 4. C1 correctness — PASS
`plan-quota-matrix.md:11`: "ONE shared allowance: 5h rolling = 20 %, weekly Monday-fixed = 50 %, monthly = 100 %; per-model USD is an exclusive equivalent, never additive". `:16`: "Treat opencode-go as one shared pool, not one pool per model… never sum them. Source: opencode-go-2026-12-14 / https://opencode.ai/docs/console/go/". Despite grep for `20%` (no space) returning 0, the spaced forms `20 %/50 %/100 %` are present. `plan-allowances.json` contains "20%"×4, "50%"×5, "100%"×4, "shared"×3. Grep for contradictory patterns (`per-model pool`, `each model.*pool`, `separate pool`) in both edited files: **zero hits**. PASS.

### 5. Estimates discipline — PASS
- mi05 retains exactly three categories: OFFICIAL_LIMIT / EMPIRICAL_ESTIMATE / SCENARIO_ESTIMATE, "never a fourth category" (mi05 text). PASS.
- No edited canonical field maps estimates onto remaining/freshness/pool: spot-read of plan-allowances refreshes shows estimates labeled "vendor estimate"; mi12 states "estimates stay reporting-only, quotaVerdict untouched".
- `git diff --name-only -- scripts/` = empty; full uncommitted diff name list contains only `references/**`. No scripts/ changes → quota-verdict/selector logic unchanged. PASS.

### 6. No production mutation — PASS
`git diff --name-only` (uncommitted working tree; note HEAD~1..HEAD diff is the unrelated baseline commit touching .ai/todo.md + .engram): exactly the 11 allowed files — comparison-canon.md, comparison-table.md, model-observations.json, parameter-index.json/.md, plan-allowances.json, plan-quota-matrix.md, provider-index.json/.md, source-index.json/.md. Plus 14 untracked mi01–mi14 research files. No settings/ha.json/auth files exist in the diff (none present in repo diff surfaces). `references/agent-routing.json` diff = 0 lines (unchanged). PASS.

### 7. Deprecation encoding — PASS
- `model-observations.json` gemini-4-argon: `"lifecycle": "deprecated effective 2026-12-15"`, successor gemini-4-carbon, `lifecycleNote: "Pi-listing conflict retained; do not infer route removal from the deprecation date alone."`, source `mi06-google-models-2026-12-14`. PASS (Pi conflict note present).
- mimo-v2.5: `lifecycle: deprecated`, successor mimo-v2.6-flash, benchmarks UNKNOWN. GLM-5.2: `lifecycle: deprecated/provider-scoped`, successor glm-5.3; provider-index annotates "GLM-5.2 (deprecated, OpenCode-Go-only)" and "MiMo V2.5/V2.5 Pro (deprecated)". beam-free: `lifecycle: deprecated`, successor beam-contributor, historical benchmarks retained as UNKNOWN. History retained, not assignable. PASS.
- gpt-6.3-astra / muse-ember-1.1-free: mi06 lists both as NEW in Pi registries (stage listing only), muse-ember-1.1-free annotated "(NEW)"; map decision repeats "stages 5-10 UNKNOWN". Nothing beyond proven funnel stage claimed in canonical files spot-checked. PASS.

### 8. Selector/explain parity (MI-12) — PARTIAL FAIL
Commands re-run read-only, output redirected to /tmp files, exit codes preserved:
- `node scripts/model-fit.mjs status --json` → **exit 0**. probe ok, modelCount 226, readyGroups 7, generatedAt 2026-12-14T08:21:36Z.
- `node scripts/model-fit.mjs fit --json` → **exit 0**. capturedAt 2026-12-14, evidence string cites allowance+speed evidence dates.
- `node scripts/model-fit.mjs quota --json` → **exit 0**. capturedAt 2026-12-14.
Reflectivity: `billingBoundary` appears 5× and `shared` 1× in **quota** output only; **0 occurrences in status and fit output**. MI-12/map claim "status/fit/quota --json exit 0 with billingBoundary parity" is therefore overstated for status/fit — billingBoundary/shared-pool reflection is verified only in quota. Exit-code part PASS; parity-reflection part FAIL for status/fit.
"Active recommendations unchanged consistent with no alias/route edits": consistent — agent-routing.json unchanged, scripts/ unchanged, so selector output cannot have been altered by this diff. That inference is sound, but note fit output shows many UNKNOWN/dead routes (e.g. debugger cliproxyapi/claude-sonnet-4-6 "dead account"), which is pre-existing host state, not caused by this change.

### 9. Tests — PASS (bounded subset only)
- `node --test scripts/stack-docs.test.mjs` → **exit 0, 3/3 pass** (source registry fallback order; research toolchain docs; doctor layers). File exists.
- Full `npm test`: **NOT RUN** (per instructions; not claimed).
- `package:check`: **NOT RUN** (not invoked; would write/cache — skipped deliberately).

### 10. Wayfinder reconciliation — PASS
- `gh issue view 272` exit 0: map OPEN, title "Wayfinder: Market Intelligence…". Decisions-so-far lists MI-01…MI-14 **each by name with issue link** (273,274,278,281,277,282,283,284,286,285,280,279,276,275 — all 14 present; python scan found MI-01..MI-14 mentions).
- `gh issue view` for #273–#286 (14 issues): **all CLOSED**, titles match MI-01..MI-14 respectively.
- Frontier before this validation: MI-15 (this ticket) only — map body contains no MI-15+ decision entries. PASS. (Note: map Decisions-so-far ordering is non-numeric — cosmetic only.)

### 11. Proposal audit integrity (MI-10) — PASS (wording caveat)
mi10 contains: `audited`×2, `scout:high`×3, `D2`×16, `authorization`×6, `operator decision`×2. The drift (scout:high proposal vs D2 decision) and authorization-required framing are recorded in-artifact. Caveat: the literal phrase "NOT applied" does not appear (count 0); the not-applied status is expressed via "audited not applied"-equivalent framing in the map decision ("supplied proposal audited not applied") and the verified fact that no route/alias files changed (criterion 6). Substance PASS.

## Exact commands & results (summary)
- `git log --oneline -15`, `git status --porcelain`, `git diff --name-only`, `git diff --name-only -- scripts/` → results above.
- Python regex URL/date/UNKNOWN counts per artifact; python json.load over all `references/*.json` → all OK.
- `node scripts/model-fit.mjs {status,fit,quota} --json > /tmp/mi15-*.json` → exit 0/0/0.
- `node --test scripts/stack-docs.test.mjs` → exit 0 (3 pass).
- `gh issue view 272 --json title,state,body` → exit 0; `gh issue view 273..286` → all CLOSED.

## Defects ranked by impact
1. **Criterion 8 overstatement**: billingBoundary parity verified only in `quota`; absent from `status`/`fit` output. MI-12/map claim should be narrowed.
2. **Criterion 1 evidence form**: mi02 and mi06 contain zero https URLs (domain names in prose only). Retrieval claims for those two artifacts are NOT VERIFIED at URL level.
3. **Source-id citation linkage absent**: mi03/mi04/mi12 cite URLs, not source-index ids (0 literal id matches) — id-level traceability NOT VERIFIED.
4. **plan-allowances refreshes[] ends 2026-11-22** while capturedAt jumped to 2026-12-14 — per-cell change provenance for the Dec refresh relies on mi04 text, not the JSON refresh log.
5. mi10 lacks literal "NOT applied" phrase (substance verified via git diff).

## Remaining risks / next smallest proof
- Re-fetch prohibition means publisher-page content itself was not re-verified; smallest next proof: orchestrator spot-fetch mi02/mi06 named URLs and record status codes (read-only) — or accept domain-level citations.
- For criterion 8: either narrow MI-12 claim to quota-only, or add billingBoundary to status/fit output in a future authorized code change (out of scope here).
- Commit the 11 modified + 14 untracked files (currently uncommitted working tree — the single largest delivery risk: a crash/reset loses the campaign).

_skipped: full npm test, package:check, live re-fetch (prohibited), commit (prohibited). Risk: all MI-01..14 work is uncommitted in the working tree._
