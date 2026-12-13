# OI-08 (#254): task-specific generation budgets vs maximum advertised output

Ticket #254 OI-08, parent map #261, dev baseline `75d9cfb` (2026-12-13).

Pain Header (verbatim): "Reserving maximum advertised output for every task
wastes context and invites compaction; enforceability of smaller budgets in
the actual runtime path is unverified (CP-R01..CP-R05 evidence exists)."

## Answer first

**No role-specific smaller generation budget is verifiably enforced in the
actual runtime path today. All seven roles in scope are NOT ENFORCEABLE as
task-specific budgets** (table in "Per-role enforcement" below).

What *is* proven, at one layer only: the installed pi-ai seam honours a
positive finite caller-supplied `options.maxTokens` smaller than both the
registered `model.maxTokens` and the remaining context room — it reaches
the wire verbatim on both exercised serializers (new pin OI-08 W11 in
`scripts/wire-budget.test.mjs`, this ticket). That is a *mechanism*, not a
role wiring: within the evidence set cited below, no harness exercises a
role session that passes `roles.<role>.output` (or any per-task value) as
`options.maxTokens`, and `references/context-budget.md` states the request
path uses the model's registered `maxTokens` clamped to the remaining room
with no request-time override in `settings.json` for the whole-window
routes. Claiming per-role enforcement from W11 alone would be exactly the
unproven claim this ticket exists to refuse.

ADR-0013 is preserved throughout: no automatic context-policy apply.
Production `context-policy --apply` was NOT RUN; paid load tests were NOT
RUN. No settings were written.

Evidence rule: repo evidence only, cited per claim as path + finding/date —
`scripts/wire-budget.test.mjs` (CP-R03 #213 findings, hardened by CP-R04
#222), `references/context-budget.md`,
`scripts/context-policy.mjs` / `readPolicy` thresholds over
`references/threshold-policy.json`, `scripts/compaction-runtime.test.mjs`
(CP-R02 #212 / CP-R04 #222) and `scripts/agent-session-runtime.test.mjs`
(CP-R05 #223), `.ai/decisions/0008`, `.ai/decisions/0009`,
`.ai/decisions/0013` (2026-12-13), and the CP entries in `.ai/todo.md`
(CP-R01 2026-12-12; CP-R02/CP-R03/CP-R04/CP-R05 delivered and merged to
dev). Anything the cited evidence does not prove is marked **UNKNOWN**.

## The eight layers

Eight numbers exist in this stack and none of them is interchangeable
(`references/context-budget.md`, "The seven numbers are not interchangeable"
table; the eighth, the requested task budget, is separated out here
because OI-08 is about it):

| # | Layer | Definition | Source (repo evidence) | Enforced by | Status |
|---|---|---|---|---|---|
| 1 | Native capacity | Effective context window the runtime registry reports for the exact `provider/model` (`contextWindow`). Pi displays it rounded, so the policy reads it as an interval: upper bound = window protected, lower bound = window used to judge a reserve. | `scripts/context-policy.mjs` `parseCountBounds` / `modelsFromInventory` (a "1.0M" display is [950000, 1050000), a "1M" is exactly 1000000); `references/context-budget.md` table row 1 | Pi core (`ctx.model.contextWindow`) | VERIFIED as registry input; exact window behind a rounded display is UNKNOWN by construction |
| 2 | Advertised generation limit | Vendor/gateway claim of maximum output tokens (`maxTokens` / `maxOut`) for the route. Examples in evidence: 128000 on eight `cliproxyapi/gpt-*` routes (catalog-exact, `.ai/decisions/0013`, 2026-12-13); 16384 published by CLIProxyAPI routes and whole-window claims (500000 / 1048576 / 4194304) on direct `opencode-go/*` routes (`references/context-budget.md`, routes of #111–#114) | `references/context-budget.md` table row 2 ("nobody: a claim"); `.ai/decisions/0013` Evidence | Nobody. A claim, not a limit anyone here checks | CLAIM ONLY. Whether the gateway admits 128000 generation on the eight GPT routes is explicitly unverified (`.ai/decisions/0013`: "catalog claim only, no live probe by design") |
| 3 | Verified provider limit | Generation limit actually measured by a probe or request log against the real provider | `references/context-budget.md` table row 3 ("nobody until measured"); wire harness egress boundary in `scripts/wire-budget.test.mjs` header (injected fetch, never resolves a provider); CP-R05 faux provider in `scripts/agent-session-runtime.test.mjs` (`.ai/decisions/0009`) | Nobody until measured | **UNKNOWN for every route in the cited evidence.** Neither harness contacts a provider, so neither proves provider acceptance of any wire value |
| 4 | Requested task budget | A per-task/per-role output ceiling the caller asks for (candidate source: `roles.<role>.output` in `references/threshold-policy.json`, captured 2026-11-29: scout 16000, summarizer 8000, developer/reviewer/researcher/oracle/tests-expert 32768) | `references/threshold-policy.json` `roles`; `scripts/wire-budget.test.mjs` OI-08 W11 (seam honours it if passed) | Nobody in the role path today (see per-role table) | NOT ENFORCEABLE per role today; mechanism proven at the pi-ai seam only |
| 5 | Compaction reserve | `reserveTokens` subtracted from the native window to form the compaction trigger; per-model override > global > default 16384. Derived reserve = `max(effectiveMaxOut, reserveFloor 16384, native − targetTrigger)` | `scripts/context-policy.mjs` `deriveForModel`; CP-R02 in `scripts/compaction-runtime.test.mjs` (SettingsManager precedence, invalid override throws); CP-R05 S4 in `scripts/agent-session-runtime.test.mjs` (model switch recomputes trigger with the new model's reserve, thresholds 4000 vs 1300) | Pi core `shouldCompact` (strict `contextTokens > contextWindow − reserveTokens`, CP-R02 A). **Exception:** the cliproxyapi 1.5.1 proactive path resolves the reserve *without* the model, so per-model overrides are ignored there (CP-R04 DEFECT-REPRO, nothing scheduled at 200k where the core trigger is 144k; schedules at 255616; upstream router-for-me/pi-cliproxyapi-provider#62) | VERIFIED at core; per-model reserve NOT VERIFIED effective on the cliproxyapi proactive path |
| 6 | Operational target | Local orchestration numbers the policy derives against: hard ceiling (`maxContextTokens`) 300000, target trigger 276000, minimum trigger 256000, preferred-operational 256000, delegation threshold 150000, measured in prompt tokens. `readPolicy` rejects a malformed policy (target must be below ceiling, etc.) | `references/threshold-policy.json` `localOrchestration` (accessed 2026-11-29, source `pi-herdr-orchestration/config/context-window.json`); `scripts/context-policy.mjs` `readPolicy` | This policy's declaration. CP-R01 found the 300k ceiling is a declaration, not a hard cap (log sample `tokensBefore` max 325128; `.ai/todo.md` CP-R01 entry, 2026-12-12) | DECLARED, NOT a runtime hard cap |
| 7 | Admission ceiling | The derived per-route prompt ceiling `ceiling = min(trigger, hardCeilingTokens 300000)`, plus the `preferred` / `delegable` flags judged against layer 6. This is the largest prompt the policy is willing to *admit* for the route before compaction should already have fired | `scripts/context-policy.mjs` `deriveForModel` (`ceiling`, `preferred`, `delegable`); `references/context-budget.md` ("a positive trigger …, a prompt ceiling of `targetTriggerTokens`, and the `maxContextTokens` operational cap") | Derivation/reporting only in this repository. No cited harness proves a runtime rejector at the ceiling: CP-R05 compacts *after* a turn crosses the trigger (exactly-once, `tokensBefore` 4592 > trigger 4000), and a large tool result can push the prompt past the threshold before the next compaction opportunity (`references/context-budget.md`, final note on the trigger) | DECLARED ceiling; hard runtime admission UNKNOWN / NOT VERIFIED |
| 8 | Wire budget | The generation field actually handed to fetch: `max_completion_tokens` (openai-completions) or `max_tokens` (anthropic-messages), produced by `buildBaseOptions` → `clampMaxTokensToContext(model, ctx, requested ?? model.maxTokens)` and then the serializer | `scripts/wire-budget.test.mjs` CP-R03 W1–W2, CP-R04 W3–W10 (table below); OI-08 W11 added by this ticket | pi-ai clamp + serializer guards (with the divergences pinned below). Negative/NaN input is *not* sanitised there; `scripts/context-policy.mjs` `deriveForModel` is the rejecting layer for registry claims (`maxOut-invalid` → treated as unknown, never zero/NaN) | VERIFIED for the exercised serializers; see divergences |

### Layer relationships that matter for OI-08

- The compaction reserve (layer 5) is derived from the *advertised* limit
  (layer 2), never from a task budget (layer 4): `deriveForModel` takes
  `maxOut` (the claim) and the reserve floor/target. Reserving the maximum
  advertised output therefore lowers the trigger for every task on the
  route, whatever the task actually needs — the waste named in the Pain
  Header. Worked examples (offline arithmetic via `deriveForModel` +
  `readPolicy`, this ticket, 2026-12-13): native 272000 / advertised
  128000 → reserve 128000, trigger 144000, ceiling 144000 (the eight GPT
  routes of ADR-0013); native 272000 / advertised 16384 → reserve 16384,
  trigger 255616; native 500000 / advertised 500000 → `maxOut-capped`
  local-operational-cap 224000, reserve 224000, trigger 276000; native
  1048576 / advertised 1048576 → capped 772576, trigger 276000.
- A claim at or above the native window is capped locally
  (`maxOut-capped`, provenance `local-operational-cap`): the claim is
  recorded, never reported as a believed vendor limit
  (`references/context-budget.md`, reserve rule 2; `deriveForModel`).
- The local cap bounds the *reserve only*. It is not a request-generation
  limit: the request path uses the registered `maxTokens` clamped to the
  remaining room (`references/context-budget.md`, reserve rule 2,
  paragraph 3). Layer 2, layer 5 and layer 8 are three different numbers
  on the same route.

## Wire budget evidence (CP-R03/CP-R04, extended by OI-08 W11)

All rows are over the actual installed pi-ai 1.10.0 code with injected
fetch (zero egress); expected values are independent CONTRACT bounds unless
marked CONSISTENCY (derived from the clamp itself) or OBSERVED pin
(known malformed behaviour recorded verbatim). Source:
`scripts/wire-budget.test.mjs`.

| Pin | Finding |
|---|---|
| W1 CONTRACT | Default budget reaches the wire as `max_completion_tokens = model.maxTokens` (393216 on the harness model) at small input |
| W2 CONTRACT | Explicit budget 999999999 is clamped to remaining room only (window − estimated input − 4096), **above** `model.maxTokens`: the model cap is not re-applied after the caller value |
| W2 CONSISTENCY | Wire value equals `clampMaxTokensToContext(model, ctx, 999999999)` itself (not an independent oracle) |
| W3 CONTRACT | Input at/over the window clamps the wire budget to the floor of 1 |
| W4 CONTRACT+CONSISTENCY | `maxTokens == contextWindow` (500000/500000) clamps below the window (~495k at tiny input) |
| W5 CONTRACT+CONSISTENCY | `maxTokens > contextWindow` (900000 on 500000) is clamped to room by pi-ai; the policy layer separately marks such claims `maxOut-capped` |
| W6 OBSERVED-DEFECT | Negative registry `maxTokens` (−5) reaches the openai-completions wire **verbatim**. pi-ai does not sanitise it; context-policy derivation is the rejecting layer |
| W6b PIN | Zero `maxTokens` stays 0 at the options layer but is **omitted** from the openai-completions wire body (truthiness guard in the serializer) |
| W7 OBSERVED-DEFECT | NaN propagates through the clamp (`Math.min(NaN, room) === NaN`) and is omitted on the wire (falsy) — for registry and explicit values alike |
| W8 CONTRACT | Infinity collapses to finite remaining room via `Math.min(Infinity, room)` |
| W9 CONTRACT | Anthropic-messages: default = `model.maxTokens`; explicit huge exceeds the model cap, clamped to room (same contract as openai-completions) |
| W10 OBSERVED | Anthropic-messages divergence: zero `maxTokens` reaches its wire as `max_tokens=0` verbatim (no truthiness guard) |
| **W11 CONTRACT (OI-08, new)** | **Explicit smaller budgets 8000 / 16000 / 32768 reach the openai-completions wire verbatim, and 8000 reaches the anthropic-messages wire verbatim, on a model with `maxTokens` 393216 and window 1048576 at tiny input** — i.e. the clamp returns the caller value unchanged when it is positive, finite, below the model claim and below the remaining room |

Consequences for any future task-budget wiring, all proven rather than
assumed: (a) a smaller positive task budget would survive to the wire
*unchanged* on both exercised serializers (W11) — the seam is not the
blocker; (b) the same seam would also pass a budget *above* the advertised
model maximum, clamped only by room (W2/W9), so the seam enforces no
upper bound from layer 2 — a caller must cap against layers 2/3 itself;
(c) negative and NaN values are not rejected by pi-ai (W6/W7), so a caller
must validate positive-finite before the wire, or rely on context-policy
only for registry claims, which says nothing about caller values;
(d) zero means different things per serializer (W6b vs W10), so "0 = no
budget" is not portable across APIs.

## Per-role enforcement

Role floors below are `roles.<role>.output` / `.context` from
`references/threshold-policy.json` (captured 2026-11-29). They are
*minimum capability* numbers a route should meet for the role; nothing in
the cited evidence turns them into a per-task wire cap.

| Role | Context floor | Output floor (candidate task budget) | Smaller task-specific budget verifiably enforced in the actual runtime path? | Evidence / reason |
|---|---|---|---|---|
| scout | 200000 | 16000 | **NOT ENFORCEABLE** | No cited harness passes a role budget to the runtime; request path uses registered `maxTokens` clamped to room (`references/context-budget.md`). Seam mechanism proven by W11 (16000 pinned verbatim) — mechanism only, no role caller |
| developer | 200000 | 32768 | **NOT ENFORCEABLE** | Same as scout; W11 pins 32768 verbatim at the serializer seam only |
| reviewer | 200000 | 32768 | **NOT ENFORCEABLE** | Same as developer |
| researcher | 272000 | 32768 | **NOT ENFORCEABLE** | Same as developer |
| oracle | 200000 | 32768 | **NOT ENFORCEABLE** | Same as developer |
| summarizer | 128000 | 8000 | **NOT ENFORCEABLE** | Same as scout; W11 pins 8000 verbatim on both exercised serializers — mechanism only, no role caller |
| tests-expert | 200000 | 32768 | **NOT ENFORCEABLE** | Same as developer |

What would have to exist before any row flips to ENFORCEABLE: a verified
caller in the AgentSession/role path that (1) computes the task budget,
(2) validates it positive-finite (W6/W7 show the seam will not),
(3) caps it against the advertised *and* verified provider limits
(layers 2/3; W2/W9 show the seam will pass an over-claim budget clamped
only by room), and (4) passes it as `options.maxTokens` — followed by a
harness over that actual path, not over the serializer seam alone. None of
the four steps is in the cited evidence today. This ticket implements
none of them: it adds the seam pin (W11) and states the negative honestly.

## Measured effect, or NOT RUN

**Latency: NOT RUN.** No provider was called (paid load tests excluded by
the ticket; both runtime harnesses use injected fetch / a faux provider
with synthetic streams, which have no decode latency to measure). No
latency number is claimed anywhere in this document.

**Context effect: measured offline, arithmetic only** (deterministic from
`deriveForModel` + the pinned clamp, executed 2026-12-13 during this
ticket; no provider, no session):

- On a 272000-window route advertising 128000 (the ADR-0013 GPT shape),
  the derived reserve is 128000 and the trigger 144000 **regardless of
  task budget**, because the reserve is per-route and derived from the
  advertised claim. A hypothetical summarizer budget of 8000, even if it
  were wired (W11 shows the seam would carry it), would reduce the wire
  generation field from the default 128000 to 8000 at small input — a
  120000-token reduction in *admitted generation headroom on the wire* —
  but would **not** move the compaction trigger, which stays at 144000.
  Smaller wire budgets therefore do not, by themselves, defer compaction;
  only a smaller reserve would, and reserve changes are the deferred
  operator decision of ADR-0013 (Options A/B/C recorded there; the
  cliproxyapi proactive path additionally ignores per-model reserves
  upstream, #62, CP-R04 DEFECT-REPRO).
- On whole-window advertised routes (500000/500000, 1048576/1048576), the
  local-operational-cap already bounds the reserve (224000 / 772576,
  trigger 276000 in both cases): the policy does not reserve the whole
  window, but the wire default is still the registered `maxTokens`
  clamped only by room (W4/W5), so the cap protects the trigger, not the
  wire field.
- At the window edge the clamp floor is 1 token (W3): near-full prompts
  get a degenerate wire budget, which is a context-exhaustion symptom,
  not a task budget.

No other measured effect is claimed. In particular, whether a smaller
wire budget reduces *actual generated tokens*, time, or compaction
frequency in a live session is **NOT VERIFIED** — that needs the missing
caller plus a live-provider measurement, both out of scope here.

## Explicit NOT RUN list

- Production `context-policy --apply` — NOT RUN (ADR-0013 defers all 8
  drifted routes to the operator; this ticket preserves that).
- Any settings write (`~/.pi/agent/settings.json` or role files) — NOT RUN.
- Paid load / live provider generation probe — NOT RUN. Provider
  acceptance of any advertised or task budget (layer 3) stays UNKNOWN.
- Live compaction in a production session — NOT RUN (CP-R02/CP-R05 are
  synthetic harnesses over installed code; `.ai/decisions/0009`).
- Merge / push / tag / branch deletion / worktree removal — NOT RUN by
  this ticket; the branch stays in DEVELOPMENT for the master.

## Verification

- New pin: OI-08 W11 in `scripts/wire-budget.test.mjs` (green on first run
  against installed Pi 1.10.0 — a pinning test for existing seam
  behaviour, not a bug fix; no production code changed, because no test
  went red proving an enforcement bug in this repository's code).
- Commands and counts are recorded in the ticket report, not in this
  document, so the document stays true if the suite grows.
