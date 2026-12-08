# Role capability requirement schema

Wayfinder ticket #88 of map #66, `darkrei08/pi-model-fit`.

Question: how a role's capability requirement is expressed so a ranking engine can consume it without an LLM call, and how a requirement is distinguished from a preference.

Inputs: #73/#74 (role to alias to ModelSpec chain; effort enum never checked per model), #76 (52 model ids on 122 routes, route-level limits), #84 (nine task classes), `references/threshold-policy.json` (shipped per-role values and floors).

## The schema

One object per role. Every field is either a **floor** (hard filter), a **preference** (tie-break only) or **informational** (never filters).

| Field | Type | Class | Source of truth |
| --- | --- | --- | --- |
| `role` | string | informational | `pi-ext-roles` role name |
| `task_classes` | enum[] | informational | #84 mapping |
| `min_context` | integer | **floor** | `threshold-policy.json` `roles.<role>.context` |
| `min_output` | integer | **floor** | `roles.<role>.output` |
| `preferred_output` | integer | preference | `defaults.preferredOutput` |
| `min_effort` | enum | **floor** (set membership) | `roles.<role>.effort` |
| `needs_reasoning` | boolean | **floor** | `roles.<role>.needsReasoning` |
| `needs_tools` | string[] | **floor** | role definition |
| `needs_structured_output` | boolean | **floor** | role definition |
| `needs_image_input` | boolean | **floor** | role definition |
| `risk_level` | enum (`low`,`medium`,`high`) | informational | #84 class |
| `review_required` | boolean | **floor** on the workflow, not the route | role definition |
| `write_scope` | enum (`none`,`worktree`,`repo`) | informational | role definition |

A floor removes a route from eligibility. A preference only orders routes that already passed every floor. Nothing informational may filter.

## Rules

1. **A floor must be verifiable from a catalog field.** `min_context` compares against the route's registered `contextWindow`, never against a marketing claim. A field with no catalog source cannot be a floor.
2. **`min_output` is a floor because output truncation is silent.** A route below it fails tasks by cutting the answer, not by answering worse.
3. **`needs_reasoning` is a floor only where the effort parameter is delivered** (#78). If `delivery` is `unknown`, the requirement is unmet rather than assumed met.
4. **`min_effort` is set membership, not a comparison.** The declared ladders are sparse: 35 of 80 catalog rows have a non-contiguous or empty ladder, 20 declare no levels at all, and only 35 declare `medium` (see `2026-12-08-free-subq-route.md`). So the requirement is satisfied by the exact level when declared, otherwise by the next declared level up, and never by rounding down. When no level at or above the requirement exists, the route is `unroutable`.
5. **No route meets the floor** produces `unroutable` with the failing field named, never a fallback to a route below the floor. Falling back silently is how a 128K model ends up on a 200K role.
6. **A preference cannot override a floor**, even when the preference is much cheaper.
7. **Floors come from one file.** `threshold-policy.json` is canonical; a role definition that disagrees is a defect, not a second opinion.

## Task class to role mapping

| Class (#84) | Role | Floor set |
| --- | --- | --- |
| `trivial-edit` | `developer` | 200K / 32.8K / medium |
| `bounded-implementation` | `developer` | 200K / 32.8K / medium |
| `multi-step-implementation` | `developer` | 200K / 32.8K / medium |
| `long-horizon-run` | `developer` + orchestration | 200K / 32.8K / high |
| `ambiguous-request` | master session | n/a (no route assignment) |
| `architecture-decision` | `architect` / `oracle` | 200K / 32.8K / high |
| `debugging` | `debugger` | 200K / 32.8K / high |
| `review` | `reviewer` / `qa` | 200K / 32.8K / high |
| `high-risk-change` | `developer` + `security` + human gate | 200K / 32.8K / high |

`researcher` and `market-researcher` carry 272K; `summarizer` carries 128K / 8K / low. All from `threshold-policy.json`.

## Filled examples

```json
{ "role": "developer", "task_classes": ["bounded-implementation","multi-step-implementation"],
  "min_context": 200000, "min_output": 32768, "preferred_output": 64000,
  "min_effort": "medium", "needs_reasoning": false, "needs_tools": ["read","edit","bash"],
  "needs_structured_output": false, "needs_image_input": false,
  "risk_level": "medium", "review_required": false, "write_scope": "worktree" }

{ "role": "reviewer", "task_classes": ["review"],
  "min_context": 200000, "min_output": 32768, "preferred_output": 64000,
  "min_effort": "high", "needs_reasoning": true, "needs_tools": ["read","bash"],
  "needs_structured_output": false, "needs_image_input": false,
  "risk_level": "medium", "review_required": false, "write_scope": "none" }

{ "role": "researcher", "task_classes": ["architecture-decision"],
  "min_context": 272000, "min_output": 32768, "preferred_output": 64000,
  "min_effort": "high", "needs_reasoning": true, "needs_tools": ["read","web_search","exa"],
  "needs_structured_output": false, "needs_image_input": false,
  "risk_level": "low", "review_required": false, "write_scope": "none" }

{ "role": "summarizer", "task_classes": [],
  "min_context": 128000, "min_output": 8000, "preferred_output": 8000,
  "min_effort": "low", "needs_reasoning": false, "needs_tools": [],
  "needs_structured_output": false, "needs_image_input": false,
  "risk_level": "low", "review_required": false, "write_scope": "none" }
```

## Installed roles not yet covered

`scout`, `tests-expert`, `verifier`, `security`, `sre`, `release`, `data-engineer`, `technical-writer`, `visual-designer`, `product-designer`, `marketing-strategist`, `market-researcher`, `companion`, `summarizer`, `architect`, `oracle`, `debugger`, `qa`, `reviewer`, `researcher`, `developer`.

`threshold-policy.json` covers 15 of them. The rest need floors before they can be ranked; until then they are `unroutable by policy`, which is a stated gap, not a guess.

## Uncertainty

- The floor values are shipped policy (level 3 as a local source of truth), not measured outcomes.
- `needs_tools` per role is read from role definitions, not verified against what each route actually supports.
- `risk_level` is informational and must never be used to filter; the human gate lives in the workflow.

## Downstream implications

- **#90 (ranking)**: the eligibility filter is exactly the floor set; the preference set is the tie-break.
- **IMP-014**: role requirement becomes a record, not prose.
- **#76**: every floor is checkable against the live listing, so an `unroutable` verdict is reproducible.

## Sources

- `references/threshold-policy.json` (captured 2026-11-29).
- #73, #74 notes: role to alias to ModelSpec.
- #76 note: route-level limits and effort maps.
- #84 note: task classes.
