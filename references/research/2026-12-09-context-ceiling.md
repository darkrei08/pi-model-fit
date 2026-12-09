# Operational context ceiling: 276K trigger, 300K admission, 256K preferred, 150K delegation

Date: 2026-12-09. Ticket: #106 (map #96). Directive: context-budget policy.

## Question

Which operational context ceiling should this installation use, and how does it relate to each
model's native capacity?

## What is verified locally

- Pi VCC 0.13.1 is the only compaction extension installed (#99).
- Two real compactions were measured there: 355,674 -> 127,457 prompt tokens (64.1%) and
  227,135 -> 90,539 (60.1%); `cacheRead` collapsed in both.
- The trigger is per model (`contextWindow - reserveTokens`), and `~/.pi/agent/settings.json`
  already holds per-model overrides.
- Those overrides already encode a 276K trigger by hand: `reserve = native - 276000`
  (1,048,576 -> 772,576; 500,000 -> 224,000; 1,000,000 -> 724,000), and 16,384 where the window
  cannot reach 276K.
- The gateway catalog is authoritative for native context (272K on many `cliproxyapi/*`
  routes, 1M on the `go/*` overlay), and `pi-herdr-orchestration/config/context-window.json`
  already declares a 300,000 ceiling and a 276,000 target.

## Candidate values

| Value | Meaning | Verdict |
| --- | --- | --- |
| 150K | delegation threshold | kept: advisory, not a ceiling |
| 200K | role context floor | kept: a floor, not a ceiling |
| 256K | preferred operational size | kept: preferred band, below the trigger |
| 272K | native window of many gateway routes | preserved: triggers at 255,616 with the 16,384 floor |
| 276K | compaction trigger | **selected**: matches the operator's existing overrides |
| 300K | admission ceiling | **selected**: a task needing more is not admitted |
| native max | per model | preserved as capacity, never overwritten |

300K is rejected as the trigger: on a 300K-class window it would leave a 24K reserve, below the
128K max output of many routes, and on a 1M window it buys 24K more prompt with no local
evidence of better quality.

## Decision

- Single source: `references/threshold-policy.json` `localOrchestration`.
- Every threshold measures **prompt-token occupancy**, never total context with the completion:
  the output side is what the reserve covers.
- Admission ceiling = `min(native - reserve, 300000)`: the reserve is subtracted exactly once,
  so prompt tokens plus reserved generation never exceed the native window.
- Because the trigger is `native - reserve`, the capacity equals the trigger for every model:
  the 300K value only binds if the trigger is ever raised above it. It is a guard, not an
  active threshold today.
- `maxOut` provenance: the exact gateway catalog value, the rounded inventory value as a
  fallback, and the 16,384 floor when the value is missing or invalid.
- Reasoning tokens: where a provider counts them inside completion tokens, the output reserve
  covers them; the accounting is not assumed identical across providers and stays UNKNOWN
  per provider until measured.
- The per-model reserve is derived, not hand-maintained: `scripts/context-policy.mjs --check`
  compares the installed settings with the policy and `--apply` writes them after a backup.
- Drift on 2026-12-09 before applying: 97 of 123 overrides differ (most models still on the
  16,384 global reserve; several routes no longer exist).

## Not established

- External literature research on context rot and lost-in-the-middle was NOT RUN: web search
  has no usable provider credentials and Exa has no API key in this environment. The numbers
  rest on the local measurements and the operator's existing overrides, not on a fresh review.
- No inference probe was run, so no claim is made about quality at any of these sizes.
