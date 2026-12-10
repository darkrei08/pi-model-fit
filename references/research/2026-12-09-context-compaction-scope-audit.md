# Context Intelligence Audit: Compaction Scope, Root vs Child Sessions (E1-E4)

Date: 2026-12-09
Repo state: `/root/.herdr/worktrees/pi-model-fit/evolution`
Task source: `odd/tasks/unified-context-compaction-20261026.md`

## E1. Runtime config

| Item | Value | Source |
| --- | --- | --- |
| Pi | `1.8.0` (`@earendil-works/pi-coding-agent`) | `pi --version` |
| vcc | `0.13.1` (`@sting8k/pi-vcc`) | `package.json` |
| Session model | `opencode-go/subq-savant-1.4-free` | session metadata |
| Global settings | `/root/.pi/agent/settings.json` (17155 bytes) | `ls -la` |
| Project settings | none in this worktree (`.pi/settings.json` absent) | `ls -la` |
| Pi compaction defaults | `enabled: true`, `reserveTokens: 16384`, `keepRecentTokens: 20000` | `dist/core/settings-defaults.js:8-12` |
| Live compaction block | `enabled: true`, `reserveTokens: 16384`, `keepRecentTokens: 20000`, `modelOverrides`: 136 entries | `jq` on settings |

The 136 `modelOverrides` entries each carry a per-model `reserveTokens`. Most follow
`reserve = providerWindow - trigger`, e.g. `opencode-go/deepseek-v4-pro`: window 1000000,
reserve 724000, trigger 276000. The three subq entries do not:

| Override key | reserveTokens |
| --- | --- |
| `cliproxyapi/subq-savant-1.4-free` | 4194304 |
| `cliproxyapi/go/subq-savant-1.4-free` | 4194304 |
| `opencode-go/subq-savant-1.4-free` | 4200000 |

## E2. Threshold owner and precedence

The only runtime owner of the compaction trigger is Pi core:

```js
// dist/core/compaction/compaction.js:173
export function shouldCompact(contextTokens, contextWindow, settings) {
    if (!settings.enabled) return false;
    return contextTokens > contextWindow - settings.reserveTokens;
}
```

`reserveTokens` is resolved from settings, with the per-model `modelOverrides` entry taking
precedence when the model id matches.

Other layers, checked and ruled out as threshold owners:

- **vcc 0.13.1**: hooks `before-compact` only; no threshold logic, no per-role or per-session
  scope, global config, `skipForProviders` empty (applies to every model).
- **pi-ext-roles**: role files carry model aliases only; no `contextWindow`, `reserveTokens`
  or compaction settings.
- **pi-herdr-orchestration**: `config/context-window.json` declares `maxContextTokens: 300000`,
  `targetTriggerTokens: 276000`, `minimumTriggerTokens: 256000`, `scope: [orchestrator, child]`
  and `modelWindows` for 22 models. The package ships only
  `scripts/check-context-window.mjs` (a validator); nothing enforces the policy at runtime.

Precedence in practice: Pi core > nothing else. The herdr policy is declarative.

Validator state (`node scripts/check-context-window.mjs --settings /root/.pi/agent/settings.json`,
exit 1): `ok: false`, with issues including
`opencode-go/subq-savant-1.4-free: missing contextWindow in policy config`,
`cliproxyapi/go/subq-savant-1.4-free: missing contextWindow in policy config`,
and `cliproxyapi/deepseek-v4-pro: trigger 324576 exceeds 300000`.

## E3. subq-savant-1.4-free metadata and reserve formula

From `~/.pi/agent/models-store.json` (`opencode-go/subq-savant-1.4-free`):
`contextWindow: 4194304`, `maxTokens: 4194304`, `reasoning: true`, `cost: 0`,
text + image input.

Effective trigger with the current overrides:

| Override | Window | Reserve | Trigger (`window - reserve`) |
| --- | --- | --- | --- |
| `opencode-go/subq-savant-1.4-free` | 4194304 | 4200000 | **-5664** |
| `cliproxyapi/subq-savant-1.4-free` | 4194304 | 4194304 | **0** |
| `cliproxyapi/go/subq-savant-1.4-free` | 4194304 | 4194304 | **0** |

`shouldCompact` is `contextTokens > trigger`, so for all three the condition is true for any
non-empty context: the session compacts on every turn, before the context is anywhere near
the window.

Intended value under the herdr policy (`targetTriggerTokens: 276000`):
`reserve = 4194304 - 276000 = 3918304`. The `opencode-go` override is 281696 above that.

Second anomaly: `maxTokens` equals `contextWindow`. The reserve must also cover the response
budget, so an output cap of 4194304 leaves no reserve able to protect a turn.

Unresolved: an earlier catalog read (`cliproxyapi-models.json`) reported `maxTokens: 16384`
for the same model id, while `models-store.json` reports 4194304. Two catalogs disagree;
the served value was not verified against the provider.

## E4. Root vs child session scope

There is no scope separation today:

- Settings are global (`~/.pi/agent/settings.json`); no project-level settings exist in this
  worktree, so root and child sessions resolve the same compaction block and the same
  `modelOverrides`.
- Role child sessions launched through pi-ext-roles select a model alias, not context or
  compaction knobs: a child on subq inherits the same pathological trigger.
- vcc runs process-wide with no per-provider skip, so its hooks fire identically in root and
  children.
- The herdr `context-window.json` declares `scope: [orchestrator, child]`, but since nothing
  enforces it, both scopes are governed only by Pi core.

Net effect: a bad per-model override is global. There is no place where a child session gets
a different, safer threshold.

## E5. Cross-check against the repo-owned policy (2026-12-10)

`dev` (commit `1752aa8`, `feat(context): derive one context-budget policy for every model`)
owns `scripts/context-policy.mjs`, which derives each reserve from
`references/threshold-policy.json` (`targetTriggerTokens: 276000`, `maxContextTokens: 300000`,
`reserveFloor: 16384`) and compares it with settings. Run from a detached worktree on `dev`
(this worktree lacks the script):

```
cliproxyapi/go/subq-savant-1.4-free  native=4194304 ceiling=0 trigger=0 reserve=4194304  settings=4194304 match
cliproxyapi/subq-savant-1.4-free     native=4194304 ceiling=0 trigger=0 reserve=4194304  settings=4194304 match
opencode-go/subq-savant-1.4-free    native=4200000 ceiling=0 trigger=0 reserve=4200000  settings=4200000 match
check   0 model overrides differ from the policy (advisory)
```

So, before the fix, the three entries were not drift: the policy derived the same values. The chain is
`maxOut >= native` -> `reserveFloor = maxOut` -> `reserve = maxOut` -> `trigger = 0`, and
`--check` reported `match` because the metadata, not the reserve, was the defect. Editing the
three overrides by hand would be reverted by the next `--apply` and is the wrong fix.
`deriveForModel` had no guard for an output limit at or above the native window.

## E6. Semantic guard in `deriveForModel` (2026-12-10, branch `fix/context-policy-semantic-guard`)

`deriveForModel` now:

- rejects a generation budget that is not a positive finite number (`maxOut-invalid`) and treats
  it as unknown instead of leaking `NaN` into the reserve;
- rejects `maxOut >= native` (`maxOut-not-below-native`) unless an independent fallback source is
  strictly below the window, in which case it uses the fallback and records the resolution;
- rejects a non-positive trigger or `reserve >= native` (`trigger-not-positive`) instead of
  returning `trigger=0`;
- keeps the chosen budget and its source in the row, and marks the row `valid: false` when it
  cannot derive a safe reserve.

`compareWithSettings` reports an invalid row as `unresolved` and never as `match`, `--apply` skips
those rows and prints a remediation line, and `liveModels` supplies `pi --list-models` as an
independent fallback when the gateway catalog claims the whole window (or omits the output limit).

Post-fix run from the branch worktree (`node scripts/context-policy.mjs --check`):

```
cliproxyapi/subq-savant-1.4-free     native=4194304 out=16400@pi --list-models ceiling=276000 trigger=276000 reserve=3918304  settings=4194304 drift
cliproxyapi/go/subq-savant-1.4-free  native=4194304 out=16400@pi --list-models ceiling=276000 trigger=276000 reserve=3918304  settings=4194304 drift
opencode-go/subq-savant-1.4-free     native=4200000 out=4200000@pi --list-models  UNRESOLVED maxOut-not-below-native  settings=4200000 unresolved
check   16 model overrides differ from the policy (advisory), 8 unresolved
```

The cliproxyapi rows now derive the intended 276K trigger from the runtime's 16400 budget; the
opencode-go row stays unresolved because both sources report the whole window. The other
unresolved rows are embedders (`trigger-not-positive`) and `opencode-go/grok-4.7`, `kimi-k3`,
`kimi-k3.1-pro`, whose runtime output limit equals the window. Tests: 12/12 in
`scripts/context-policy.test.mjs`.

## Findings

1. The subq `modelOverrides` produced a trigger of 0 and forced compaction on every turn. Root
   cause: the reported output limit was the whole window, so the reserve swallowed it. The guard
   in `deriveForModel` now rejects that metadata instead of deriving it silently.
2. Fixed for `cliproxyapi` (2 routes) via the runtime fallback budget; still open for
   `opencode-go/subq-savant-1.4-free` and for `opencode-go/grok-4.7`, `kimi-k3`,
   `kimi-k3.1-pro`, where no source reports an output limit below the window.
3. The herdr context-window policy is unenforced and currently failing validation; subq is
   absent from its `modelWindows`.
4. Root and child sessions share one compaction configuration; there is no scope resolution
   to audit beyond "global applies everywhere".
5. Catalog disagreement on subq `maxTokens` (16384 vs 4194304) is resolved in favor of the
   catalog's vendor claim being unusable at the window, with the runtime value as fallback.

## Not verified

- Actual served context window and max output for subq at each provider (metadata only).
- Whether compaction on every turn was observed in a live session, versus inferred from the
  formula (the formula is exact and the trigger is negative/zero).
