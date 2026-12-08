# Adaptive effort escalation

Wayfinder ticket #86 of map #66, `darkrei08/pi-model-fit`.

Question: when may effort be escalated during a task, by how much, and when must it stop or change strategy instead.

Inputs: #84 (classes, overrides, effort buys reasoning not information), #80 (diminishing returns), #78 (labels differ per family, clamps), #82 (comparison rules).

## The ladder

Escalation is one step at a time, and only inside a class where success is verifiable.

| Class | Start | May escalate to | Hard stop |
| --- | --- | --- | --- |
| `trivial-edit` | low | medium | never above medium |
| `bounded-implementation` | medium | high | high |
| `multi-step-implementation` | medium | high | high |
| `long-horizon-run` | high | high | high (no escalation, split the run instead) |
| `debugging` | high | high | high (change hypothesis, not level) |
| `review` | medium | high | high |
| `architecture-decision` | medium | high | high |
| `ambiguous-request` | n/a | n/a | forbidden: ask a question |
| `high-risk-change` | high | high | high (add a reviewer, not a level) |

`xhigh` and `max` are not in the ladder: no verified row in this map shows a gain at that level, and the marginal cost per point is already rising steeply at the step below (#80). They are reachable only by explicit operator choice, recorded as such.

## Escalation triggers

A trigger must be evidence, not discomfort:

1. A failing test or command whose output the current level already had in front of it.
2. A verifier rejection that names a concrete defect.
3. Two consecutive hypotheses about the same root cause, both disproved by evidence.
4. A plan that was valid but whose steps keep failing on detail, while the plan itself is confirmed.

Not triggers: the task feels hard, the diff is large, the user is impatient, or the model produced an answer that was merely not preferred.

## Strategy change before a second escalation

Before escalating twice at the same level, one of these must be tried and recorded:

- replan (different decomposition),
- different tool or a feedback loop that was missing,
- read the primary source instead of inferring,
- ask a question, when the trigger was ambiguity.

Escalating twice without a strategy change is a loop with a higher bill.

## De-escalation

Lower the level when:

- the task is reclassified downward with evidence (the blast radius turned out small),
- the remaining work is mechanical and the tests already cover it,
- the provider reports a clamp, so the selected level is not being delivered (#78).

## Forbidden escalations

1. Escalating an `ambiguous-request`; raise a question instead (#84).
2. Escalating past the class's hard stop.
3. Escalating after two failures without a strategy change.
4. Escalating to buy missing information, tools or permissions.
5. Escalating when `delivery` is `unknown`: the extra level may not be applied at all, so the result cannot be attributed.
6. Escalating in the same turn as a failed attempt with an unchanged prompt.

## Record fields

```
{ task_id, class, from_level, to_level, trigger, trigger_evidence, strategy_change,
  cost_delta, delivery_state, outcome }
```

`trigger_evidence` is a path, a command output or a verifier reference, never a sentence like "seemed stuck".

## Worked example

`bounded-implementation` starts at medium. The test fails with a concrete assertion the model already saw. One escalation to high is allowed. If it fails again on the same assertion, the next step is a strategy change (read the failing module, or ask a question), not `xhigh`. At high with a second failure and no strategy change available, the task stops and reports the blocker: paying more for the same attempt is not progress.

## Evidence level

- The ladder structure is level 1-2: a design derived from #80 and #84, not a measured policy.
- The diminishing-returns basis is level 3 for gpt-5 on Aider only.
- No evidence supports any specific trigger threshold beyond "one step, then strategy change".

## Downstream implications

- **IMP-014**: the escalation record becomes part of the task record.
- **#87**: an escalation changes the token estimate, so the reservation must be recomputed, not scaled by taste.
- **Operator rule**: `xhigh` and `max` require an explicit choice, and the choice is recorded in the run.

## Sources

- #80 research note: diminishing returns, marginal cost per point.
- #84 note: classes, overrides, what effort cannot buy.
- #78 note: clamps and delivery.
- #82 note: comparison rules.
