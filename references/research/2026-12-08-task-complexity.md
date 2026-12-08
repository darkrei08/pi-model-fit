# Task-complexity classification

Wayfinder ticket #84 of map #66, `darkrei08/pi-model-fit`.

Purpose: decide the class of a task before picking a model and an effort, so routing comes from evidence instead of from the length of the request.

## Classes

Each class is defined by observable signals, not by how hard the task feels.

| Class | Observable signals | Typical route | Effort range |
| --- | --- | --- | --- |
| `trivial-edit` | one file, one concern, reversible, no tool beyond read/edit | developer inline | low |
| `bounded-implementation` | 1-3 files, tests already cover the area, reversible | developer inline | medium |
| `multi-step-implementation` | several files, a plan is needed, tests must be written | developer with a todo list | medium to high |
| `long-horizon-run` | many steps, context grows past the reading budget, needs checkpoints or resumption | workflow with isolated sessions | high |
| `ambiguous-request` | the acceptance criteria cannot be written from the request alone | master clarification, then reclassify | whatever the clarified class needs |
| `architecture-decision` | trade-offs, no code, a decision must be recorded | architect or oracle | medium to high |
| `debugging` | a failing behaviour, no root cause yet, needs a feedback loop | debugger | high |
| `review` | an artifact to evaluate independently of its producer | reviewer or qa | medium to high |
| `high-risk-change` | auth, payments, data migrations, destructive paths, shared symbols | developer plus security review plus human gate | high |

## Signals, in the order they are checked

1. **Blast radius**: what breaks if this is wrong, and is it reversible. One line in an auth check outranks a 200-line UI refactor.
2. **Information sufficiency**: can acceptance criteria be written now. If not, the class is `ambiguous-request` regardless of size.
3. **Context size**: how much must be read before editing. If it exceeds the reading budget, the class is `long-horizon-run` even when the diff is tiny.
4. **Verifiability**: is there a command that goes red on this and green when fixed. A task without one is `debugging` or `ambiguous-request` first.
5. **File count and coupling**: the conventional size signal, checked last.

## Override rules

- **Ambiguity overrides size.** A short request with no acceptance criteria is not `trivial-edit`. Raising effort does not resolve ambiguity; it produces confident wrong work (#75: overthinking).
- **Risk overrides size.** A one-line change in `auth`, `payments`, migrations or a destructive path is `high-risk-change` and carries the human gate.
- **Context size overrides size.** A task that needs 300K tokens of reading is a long-horizon run even if the edit is one line.
- **Effort is not a substitute for capability.** Missing tools, permissions or information are solved by providing them, not by a higher effort level.
- **A class can only move up.** If evidence later shows a larger blast radius or a missing criterion, reclassify upward; never down without evidence.

## What the effort setting can and cannot buy

- It can buy more reasoning tokens per step, which helps on verifiable, multi-step problems.
- It cannot buy missing information, missing tools, a missing feedback loop, or context that does not fit.
- Its returns diminish: the second step cost 56% more than the first for a quarter of the gain on gpt-5/Aider (#80).

## Evidence level per class

- `trivial-edit` and `bounded-implementation`: level 3. The Aider low/medium/high rows show that low is not free but is often enough, and medium buys the largest share of the gain.
- `long-horizon-run`: level 2. Context degradation is widely reported; nothing reproducible has been collected (#81).
- `debugging` and `review`: level 2. The practice is established, the effort evidence is not.
- `ambiguous-request` and `architecture-decision`: level 1-2. Hypothesis, not measurement.
- `high-risk-change`: policy, not a benchmark claim.

## Mapping to the installed roles

The local `pi-ext-roles` set already names the classes: `developer`, `debugger`, `reviewer`, `qa`, `architect`, `oracle`, `scout`, `security`, `verifier`. Routing should pick the role from the class, then the model and effort from the role's evidence (see the model-fit skill), not the reverse.

## Downstream implications

- **WF-017 (adaptive effort escalation)**: escalation is allowed only inside a class that is verifiable, and must stop at diminishing returns; ambiguity escalates to a question, never to a higher effort.
- **#85 (capacity)**: `long-horizon-run` is the class that consumes capacity across windows, so it is the one the reservation policy must protect.
- **IMP-014**: the classification is a field on the task record, with the signals that produced it.

## Sources

- #75 research note: overthinking and compute-optimal allocation.
- #78 research note: effort labels and clamps.
- #80 research note: diminishing returns and marginal cost.
- #82 methodology note: what a comparison is allowed to claim.
- #83 confidence note: the levels used above.
