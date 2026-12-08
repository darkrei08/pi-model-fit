# Local model registry drift against the route shape

Wayfinder ticket #95, child of map #91, `darkrei08/pi-model-fit`.

## Question

The local Pi registry (`~/.pi/agent/models.json`) disagrees with the Pi route catalog for
`openai-codex/gpt-6.1-sol` on `contextWindow`. Classify every disagreement in the whole
registry, decide each class with the precedence rule of
`references/research/2026-12-08-pricing-source-precedence.md`, and propose the smallest
change that makes the drift check exit 0 for the genuinely stale cases without touching a
runtime file.

## Scope and method

- Worktree: `/root/.herdr/worktrees/pi-model-fit/evolution`, 2026-12-08.
- Registry read: `~/.pi/agent/models.json`, 6502 bytes (from `wc -c`). It declares two
  providers: `openrouter` (only `modelOverrides`, no `models[]`) and `openai-codex`
  (7 models), from a `python3` count over the parsed JSON.
- Sources read on 2026-12-08:
  - `https://pi.dev/api/models/providers/openai-codex`, HTTP 200 (from `curl`, 7864 bytes
    saved to `/tmp/pi-oai.json`): the Pi route shape, 10 models.
  - `https://developers.openai.com/api/docs/models/gpt-6.1-sol`, HTTP 200 (from `curl`,
    500413 bytes): the vendor model page.
  - `https://models.dev/api.json` and the LiteLLM price map: cross-checks only.
- No credential was used, no quota was spent, no inference call was made.
- No runtime file was written. `~/.pi/agent/models.json` is unchanged; the patch below was
  produced by editing a copy in `/tmp` and diffing it against the original.
- Confidence labels follow `references/research/2026-12-08-evidence-confidence.md`.

## 1. The drift check

Command, run from the worktree root:

```
node scripts/drift.mjs ~/.pi/agent/models.json
```

Full output (captured with `tee /tmp/drift.out`):

```
DRIFT openai-codex/gpt-6.1-sol: contextWindow 272000 -> 500000
1 model(s) drift from pi.dev
```

Exit code 1. Line by line:

| Line | Meaning |
| --- | --- |
| `DRIFT openai-codex/gpt-6.1-sol: contextWindow 272000 -> 500000` | For the route `openai-codex/gpt-6.1-sol`, the local value is 272000 and the pi.dev value is 500000. No cost or thinking-level difference is reported for that model, so those fields agreed. |
| `1 model(s) drift from pi.dev` | Exactly one of the 7 local models drifted. The other 6 matched pi.dev on every field `drift.mjs` compares. |

`drift.mjs` compares `cost.input`, `cost.output`, `cost.cacheRead`, `cost.cacheWrite`,
`contextWindow` and the non-null entries of `thinkingLevelMap`. It does not compare
`maxTokens`, `cost.tiers`, `api`, `name` or `input`. It also skips a provider whose
`models[]` is empty, and prints `provider: pi.dev HTTP N, skipped` when a provider endpoint
fails; neither happened on this run (no such line in the output).

## 2. The full-registry sweep

`drift.mjs` already iterates every provider and model, but to classify honestly I also
compared every declared field, not only the six `drift.mjs` checks. Read-only script, run
as `node /tmp/fullcheck.mjs ~/.pi/agent/models.json`:

```js
import { readFileSync } from "node:fs";
const local = JSON.parse(readFileSync(process.argv[2], "utf8")).providers ?? {};
for (const [provider, { models = [] }] of Object.entries(local)) {
  if (!models.length) { console.log(`SKIP ${provider}: no models[] entry`); continue; }
  const res = await fetch(`https://pi.dev/api/models/providers/${provider}`, { signal: AbortSignal.timeout(20000) });
  console.log(`FETCH ${provider}: HTTP ${res.status}`);
  if (!res.ok) continue;
  const official = await res.json();
  const localIds = new Set(models.map(m => m.id));
  console.log(`LOCAL-ONLY ${provider}: ${[...localIds].filter(id => !official[id]).join(", ") || "none"}`);
  console.log(`PI-ONLY ${provider}: ${Object.keys(official).filter(id => !localIds.has(id)).join(", ") || "none"}`);
  for (const m of models) {
    const o = official[m.id]; if (!o) continue;
    const keys = new Set([...Object.keys(m), ...Object.keys(o)]);
    for (const k of keys) {
      const a = JSON.stringify(m[k] ?? null), b = JSON.stringify(o[k] ?? null);
      if (a !== b) console.log(`FIELD ${provider}/${m.id} ${k}: local=${a} pi.dev=${b}`);
    }
  }
}
```

Output, abbreviated only where noted:

```
SKIP openrouter: no models[] entry
FETCH openai-codex: HTTP 200
LOCAL-ONLY openai-codex: none
PI-ONLY openai-codex: gpt-6.1-terra, gpt-6.2-astra, gpt-6.2-sol
FIELD openai-codex/gpt-6.1-sol contextWindow: local=272000 pi.dev=500000
... 35 lines of the form FIELD <provider>/<id> <key>: local=null pi.dev=<value>
    for key in {provider, baseUrl, compat, inputLimits, type} on each of the 7 models
```

Tally from that output:

| Observation | Count |
| --- | --- |
| Providers swept | 2 (`openrouter` skipped, `openai-codex` fetched) |
| Local models compared | 7 |
| pi.dev models for the same provider | 10 |
| Local models absent from pi.dev | 0 |
| pi.dev models absent locally | 3 (`gpt-6.1-terra`, `gpt-6.2-astra`, `gpt-6.2-sol`) |
| Substantive field disagreements | 1 (`gpt-6.1-sol` `contextWindow`) |
| Fields present upstream but not declared locally | 35 (5 keys x 7 models) |

The 35 `local=null` lines are not disagreements: `models.json` is an override file, so an
absent key means "inherit from the built-in catalog". `provider`, `baseUrl`, `compat`,
`inputLimits` and `type` are all inherit-only metadata. Every declared field that
`drift.mjs` does not check agrees: `maxTokens` is 128000 for all 7 local models and 128000
upstream, and `cost.tiers` match entry by entry.

## 3. Classification

The three classes are applied to the disagreements on a route both sides declare. That is
one item.

| Class | Count | Routes |
| --- | --- | --- |
| stale local value | 1 | `openai-codex/gpt-6.1-sol` (`contextWindow` 272000) |
| vendor-specific limit | 0 | none |
| genuinely different route shape | 0 | none |

The 3 pi.dev-only models are not in any class: the local file is an override subset, not a
route inventory, so their absence is a coverage difference and not a conflicting value
(see section 6).

## 4. Decision per class

### stale local value: 1 route, `openai-codex/gpt-6.1-sol` `contextWindow`

Decision: stale. Adopt 500000. Confidence: `artifact-backed`.

Reasoning, values side by side:

| Source | Value | What it is |
| --- | --- | --- |
| LOCAL (`~/.pi/agent/models.json`) | 272000 | the value the local override declares |
| PI-OAI (pi.dev, openai-codex) | 500000 | the runtime route shape |
| OAI-M (vendor page, quoted) | 500000 | "GPT-6.1 Sol uses a default context window of 500K tokens in Codex and ChatGPT Work." |
| OAI-M (same page) | 272000 | not a limit: "API prompts with more than 272K input tokens are priced at 2x input and cache rates and 1.5x output for the full request." |
| MD (models.dev, openai) | 1050000 context, 922000 input | the API model ceiling, not the Codex route |
| LL (LiteLLM, `openai/gpt-6.1-sol`) | 1050000 `max_input_tokens` | an input cap, different semantics again |

- The precedence note says runtime shape wins for what a harness accepts, and the vendor
  page wins for what the model can do. Here they do not conflict on the route value: the
  vendor page states 500K for Codex itself, and pi.dev publishes 500000. Two independent
  primary sources agree.
- 272000 is exactly the long-context pricing threshold, and that threshold also appears as
  `cost.tiers[0].inputTokensAbove` in the local entry. It is a price boundary, not a
  context window. No source states 272000 as a context limit for this route.
- The other 6 local models carry 272000 and pi.dev also publishes 272000 for them, so the
  local file looks like a snapshot of pi.dev taken when `gpt-6.1-sol` was still 272000.
  Upstream moved to 500000; the snapshot did not.
- The vendor ceiling 1050000 (models.dev) and 922000 (LiteLLM input cap) are reported next
  to the route value, not substituted for it. The route is capped at 500000.

### vendor-specific limit: 0 routes in the drift output

Decision: no drift entry. Confidence: `artifact-backed` for the values, no-op.

The concept still applies to this route and is recorded separately rather than counted as a
disagreement: 500000 is the Codex- and ChatGPT-Work-specific cap the vendor publishes,
against an API ceiling of 1050000. That is a route cap, not a vendor error, so it stays at
500000 and is documented as deliberate. The one route involved is `openai-codex/gpt-6.1-sol`.

### genuinely different route shape: 0 routes

Decision: no drift entry, no-op. Confidence: `artifact-backed`.

Every shared route has the same `api` (`openai-codex-responses`), the same `input`
(`["text","image"]`), the same `maxTokens` (128000), the same cost and the same non-null
thinking levels. No shared model id differs in identity or shape. The only shape difference
in the sweep is the 3 upstream routes the local file does not declare.

## 5. Proposed patch

One hunk in `providers.openai-codex.models[]`, entry with `"id": "gpt-6.1-sol"`
(index 6 of the array), field `contextWindow`. Nothing else changes; in particular
`cost.tiers[0].inputTokensAbove` stays at 272000 because that is the price threshold.

```diff
--- /root/.pi/agent/models.json	2026-11-07 19:10:58.380765943 +0100
+++ /tmp/models.patched.json	2026-12-08 21:49:19.345125195 +0100
@@ -238,7 +238,7 @@
             "text",
             "image"
           ],
-          "contextWindow": 272000,
+          "contextWindow": 500000,
           "maxTokens": 128000,
           "cost": {
             "input": 2,
```

Verification of the proposal, run on the copy only:

```
node scripts/drift.mjs /tmp/models.patched.json
no drift from pi.dev
EXIT=0
```

Not applied: `~/.pi/agent/models.json` still holds 272000 and `drift.mjs` on it still exits
1. Applying it needs operator approval.

No-op cases, stated explicitly:

| Case | Decision |
| --- | --- |
| `vendor-specific limit` (500000 Codex cap vs 1050000 ceiling) | no-op, keep 500000, deliberate |
| `genuinely different route shape` | no-op, nothing to change |
| `pi --list-models` openai-codex rows | no-op, see section 6 |
| `openrouter` provider (modelOverrides only) | no-op, not checked by `drift.mjs` |
| 3 pi.dev-only models (`gpt-6.1-terra`, `gpt-6.2-astra`, `gpt-6.2-sol`) | no-op, adding routes is a registry decision, not a drift fix |

## 6. What remains unexplained

1. **Why the local file says 272000.** The file is outside the repository and has no
   version history, so the origin cannot be proven. The two candidates are a snapshot of an
   older pi.dev value and a copy of the 272K price threshold. The second is the more likely
   given that the same number is the tier boundary in the same entry, but that is an
   inference (`opinion`), not an artifact.
2. **Runtime acceptance is unverified.** `pi --list-models` in this worktree lists no
   `openai-codex` rows at all (it prints 90 `cliproxyapi`, 32 `opencode-go` and 5
   `workflow*` rows), so the live harness could not confirm that it accepts 500000 for this
   route. pi.dev is the only runtime-shape evidence available here, and it says 500000.
   Why the provider is absent from the listing was not investigated.
3. **`drift.mjs` blind spots.** It does not compare `maxTokens`, `cost.tiers`, `api` or
   `input`. Those fields agree today (checked by the sweep), but a future drift in them
   would not fail the check. It also skips a provider with an empty `models[]`, so the
   `openrouter` overrides are never checked.
4. **The 3 pi.dev-only models.** Whether `gpt-6.1-terra`, `gpt-6.2-astra` and `gpt-6.2-sol`
   should be added locally is an operator decision; nothing in the drift check requires it.

## Commands run

| Command | Exit | Result |
| --- | --- | --- |
| `node scripts/drift.mjs ~/.pi/agent/models.json` | 1 | 1 drift, `gpt-6.1-sol` contextWindow 272000 -> 500000 |
| `node /tmp/fullcheck.mjs ~/.pi/agent/models.json` | 0 | 1 substantive disagreement, 3 pi-only models, 35 inherited metadata fields |
| `node scripts/drift.mjs /tmp/models.patched.json` | 0 | `no drift from pi.dev` |
| `npm test` | 0 | 188 tests, 188 pass, 0 fail |
