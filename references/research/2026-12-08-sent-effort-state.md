# Sent reasoning effort: measured state and ranking wiring

Wayfinder ticket #93, child of map #91, `darkrei08/pi-model-fit`.
Scope of this run: record the post-clamp sent effort, never labeled applied.
Gateway-side instrumentation is out of scope (see the last section).

All data below comes from commands run on this machine on 2026-12-09. The
gateway container was read only: no restart, no config change, no request-log.

## 1. Part A: the sent value in the running gateway log

Command:

```
docker logs cliproxy-stack-cli-proxy-api-1 > /tmp/gw.log 2>&1
```

The container is `cliproxy-stack-cli-proxy-api-1`, image
`cli-proxy-api:v8.1.8`, up 32 hours at capture time. The log has 109381 lines.

Thinking lines:

```
grep -c 'thinking:' /tmp/gw.log                                   -> 16356
grep -c 'thinking: processed config to apply' /tmp/gw.log         -> 8118
grep -c 'thinking: original config from request' /tmp/gw.log      -> 7296
grep -c 'thinking: config from model suffix' /tmp/gw.log          -> 822
grep -c 'thinking: no config found, passthrough' /tmp/gw.log      -> 120
```

The four kinds sum to 16356. The sent value is the `processed config to apply`
line, printed immediately before the gateway applies the validated config.
Log window of those 8118 lines: 2026-12-04 08:07:11 to 2026-12-08 21:57:26.

Levels on the 8118 processed lines:

```
high    7820
medium   269
low       29
```

No `off`, `minimal`, `xhigh` or `max` was sent in this window.

Providers (executor type, not billing domain):

```
codex        4236
openai       3060
antigravity   822
```

Distinct model names: 15. Per model and level:

| Model | high | medium | low |
| --- | --- | --- | --- |
| beam-contributor | 766 | | |
| beam-free | 3 | | 1 |
| codex-auto-review | | 4 | |
| deepseek-v4-pro | 40 | | |
| deepseek-v4.1-flash | 2133 | | 8 |
| gemini-4-hydrogen-high | 822 | | |
| gpt-5.6-luna | 1634 | | 2 |
| gpt-5.6-sol | 908 | | |
| gpt-6-luna | 18 | 265 | 2 |
| gpt-6-sol | 14 | | |
| gpt-6.1-sol | 1 | | |
| gpt-6.1-terra | 1308 | | 3 |
| gpt-6.2-sol | 75 | | 4 |
| iceman-contributor-free | 2 | | |
| subq-savant-1.4-free | 96 | | 9 |

Request id: absent. Every one of the 16356 thinking lines carries the literal
id field `[--------]`:

```
grep 'thinking:' /tmp/gw.log | sed -E 's/^\[[^]]*\] (\[[^]]*\]).*/\1/' | sort | uniq -c
```

returns only `16356 [--------]`. The `[--------]` field is also what the earlier
finding reported.

Clamp observed between the original and processed lines: pair each
`original config from request` with the following `processed config to apply`
of the same provider and model:

```
paired=7296 level_changed=0
```

So in this window the gateway's own clamp changed no level on those 7296
requests. The remaining 822 processed lines are antigravity requests, which log
`config from model suffix` instead of an original line; their model suffix
already carries `(high)`.

### What the sent value can and cannot be attributed to

Can be attributed to:

- one gateway request at a timestamp, with executor type, upstream model name,
  mode `level`, budget 0 and the post-clamp level;
- a model and a level as a distribution over the window (the counts above).

Cannot be attributed to:

- a specific request: no request id, execution id or trace id on the line;
- a specific route or role: the line has no route field and no role; the model
  name only maps to `cliproxyapi/<model>` when the catalog uses the same
  upstream id;
- the client's requested level: that is the separate `original` line (or the
  model suffix);
- the level the backend actually used: nothing on the response side reports it;
- a session, a prompt or a response: those are not in this line.

## 2. What `sent` means and does not mean

`sent` means: the gateway validated and applied a thinking config with this
level, and this is the value it put in the outbound request after its clamp.

`sent` does not mean: that the provider honored the level, that the model
reasoned at that level, or that the request succeeded. It is not `verified` and
it is never `applied`.

The ranking encodes exactly this: a delivery row with state `sent` never
satisfies the `needsReasoning` floor. It only changes the why-not code from
`needs_reasoning_unverified` to `delivery_sent_unverified`, and the report says
that the backend's honoring of the level is still unobserved.

## 3. Static input

`references/sent-effort-observations.json` (1432 bytes) holds the counts above
with provenance: container, image, capture date, the exact log line, the log
window, the line count, the absent request id, and the statement that the value
is the post-clamp sent effort and never the level the backend used. It was generated from
`/tmp/gw.log` by a Node one-liner, not transcribed by hand.

Provenance limitation recorded here: attribution is per upstream model name.
Two routes that share an upstream model name would share the row, and the log's
`provider` field is the executor type, not the billing domain.

## 4. Code change

- `scripts/lib/delivery.mjs` (new): `sentRowsFor`, `verifiedRows`,
  `countSentRows`, `deliverySatisfied`, `deliveryWhy`. `verified` is the only
  state that satisfies the floor; `sent` only selects the why-not code.
- `scripts/rank-check.mjs`: loads the static observations, builds delivery rows
  with state `sent`, uses the lib for the floor and the why-not code, prints a
  `delivery N sent, M verified` line per role, and appends `sent=` to the
  summary line. No clock, no network, no randomness was added.
- `scripts/rank-check.test.mjs` (new): sent never satisfies the floor, sent
  changes the why-not code, a verified row clears it, and the summary counts
  sent rows separately.

## 5. Before and after `node scripts/rank-check.mjs`

Before:

```
universe  catalog 100, listed 127, gap 39 (listed routes with no catalog row)
summary  roles=15 assigned=3 insufficient=12 capacity-blocked=0 unroutable=0
```

After:

```
universe  catalog 100, listed 127, gap 39 (listed routes with no catalog row)
summary  roles=15 assigned=3 insufficient=12 capacity-blocked=0 unroutable=0 sent=38
```

The per-role evidence groups changed only in the why-not code. Example,
`reviewer` before:

```
  - evidence:needs_reasoning_unverified  x7  cliproxyapi/gemini-3-flash:high, ...
```

after:

```
  - evidence:delivery_sent_unverified  x2  cliproxyapi/gpt-5.6-luna:high, cliproxyapi/gpt-6-luna:high
  - evidence:needs_reasoning_unverified  x5  cliproxyapi/gemini-3-flash:high, ...
```

The same x2/x5 split appears in the 12 reasoning roles. The non-reasoning roles
`developer`, `scout` and `summarizer` also carry sent rows (2, 6 and 6) but the
delivery facet is not a floor for them, so they stay assigned.

`sent=38` is the sum of sent rows across the 15 role reports (2 for each of 12
roles, 6 for `scout`, 6 for `summarizer`, 2 for `developer`). It is a row count
per role evaluation, not a count of distinct requests.

## 6. Verdict delta per role

None. All 15 roles keep their verdict:

| Role | Before | After |
| --- | --- | --- |
| architect | insufficient evidence | insufficient evidence |
| debugger | insufficient evidence | insufficient evidence |
| developer | assigned cliproxyapi/gpt-6-luna:medium | assigned cliproxyapi/gpt-6-luna:medium |
| market-researcher | insufficient evidence | insufficient evidence |
| marketing-strategist | insufficient evidence | insufficient evidence |
| oracle | insufficient evidence | insufficient evidence |
| release | insufficient evidence | insufficient evidence |
| researcher | insufficient evidence | insufficient evidence |
| reviewer | insufficient evidence | insufficient evidence |
| scout | assigned cliproxyapi/go/iceman-contributor-free:low | assigned cliproxyapi/go/iceman-contributor-free:low |
| security | insufficient evidence | insufficient evidence |
| sre | insufficient evidence | insufficient evidence |
| summarizer | assigned cliproxyapi/go/iceman-contributor-free:low | assigned cliproxyapi/go/iceman-contributor-free:low |
| tests-expert | insufficient evidence | insufficient evidence |
| verifier | insufficient evidence | insufficient evidence |

This is expected: `sent` is weaker than `verified`, so no candidate can newly
satisfy a delivery floor.

## 7. Tests

`npm test` in this worktree: 192 tests, 192 pass, 0 fail. One earlier run had a
single failure that did not reproduce in the two following runs; it was not in
the new tests.

## 8. What still requires operator authorization

Two steps remain, both out of this run:

1. A gateway code change that captures the validated thinking config at the
   applier call site into the usage record, with a rebuild and a restart of the
   running service. This is the only way to join the sent value to a request id.
2. Enabling request-log on the gateway, which retains full prompts and
   responses on disk, to cross-check the exact outbound payload.

Neither was done. The gateway container was only read with `docker logs`.
