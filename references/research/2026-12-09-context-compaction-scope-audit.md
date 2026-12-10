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
- rejects `maxOut >= native` (`maxOut-not-below-native`). It uses the runtime budget only when
  that budget is strictly below the window, and records the resolution; otherwise the row is
  `valid: false`;
- rejects a non-positive trigger or `reserve >= native` (`trigger-not-positive`) instead of
  returning `trigger=0`;
- keeps the chosen budget and its source in the row, and marks the row `valid: false` when it
  cannot derive a safe reserve.

The runtime budget (`pi --list-models` through the inventory) is a second metadata source, not
an independent one: the catalog and the runtime registry can both derive from the same upstream.
The fallback is therefore only used when it is strictly below the window, and the provenance is
kept in the row (`out=16400@pi --list-models`).

`compareWithSettings` now distinguishes three states for a row without a derived reserve:

- `invalid`: an installed override (or the global reserve) is at or above the native window, so
  the runtime compacts on every turn;
- `unresolved`: no usable reserve is installed either;
- `not-applicable`: the route is non-generative (an embedder, recognised by route name because
  the catalog has no capability field) and gets no generative compaction policy at all.

`--apply` removes an active invalid override so the global reserve applies again, leaves valid
overrides untouched, and is idempotent (a second run removes nothing). `--check` exits 1 while an
invalid active override remains.

Post-fix run from the branch worktree (`node scripts/context-policy.mjs --check`, exit 1):

```
cliproxyapi/subq-savant-1.4-free     native=4194304 out=16400@pi --list-models ceiling=276000 trigger=276000 reserve=3918304  settings=4194304 drift
cliproxyapi/go/subq-savant-1.4-free  native=4194304 out=16400@pi --list-models ceiling=276000 trigger=276000 reserve=3918304  settings=4194304 drift
opencode-go/subq-savant-1.4-free     native=4200000 out=4200000@pi --list-models  UNRESOLVED maxOut-not-below-native  settings=4200000 invalid
cliproxyapi/gemini-embedding-2       native=8192  N/A non-generative  settings=16384 not-applicable
check   12 model overrides differ from the policy (advisory), 0 unresolved, 4 invalid active
```

The cliproxyapi rows derive the intended 276K trigger from the runtime's 16400 budget. The four
invalid rows are `opencode-go/subq-savant-1.4-free`, `grok-4.7`, `kimi-k3` and `kimi-k3.1-pro`,
where both sources report the whole window; `--apply` removes their overrides and the global
reserve (16384) applies, which restores a very late trigger instead of a zero one. The 8 embedder
routes are reported N/A and keep their installed overrides. Tests: 15/15 in
`scripts/context-policy.test.mjs`.

## Findings

1. The subq `modelOverrides` produced a trigger of 0 and forced compaction on every turn. Root
   cause: the reported output limit was the whole window, so the reserve swallowed it. The guard
   in `deriveForModel` now rejects that metadata instead of deriving it silently.
2. Fixed for `cliproxyapi` (2 routes) via the runtime fallback budget; still open for
   `opencode-go/subq-savant-1.4-free` and for `opencode-go/grok-4.7`, `kimi-k3`,
   `kimi-k3.1-pro`, where no source reports an output limit below the window. `--apply` removes
   those overrides, so the residual risk is an overflow on a very large output rather than
   compaction on every turn; the runtime rejects such a request loudly.
3. The herdr context-window policy is unenforced and currently failing validation; subq is
   absent from its `modelWindows`.
4. Root and child sessions share one compaction configuration; there is no scope resolution
   to audit beyond "global applies everywhere".
5. Catalog disagreement on subq `maxTokens` (16384 vs 4194304) is resolved in favor of the
   catalog's vendor claim being unusable at the window, with the runtime value as fallback only
   when it is strictly below the window.
6. Embedder routes receive no generative compaction policy. This is decided from the route name,
   since no metadata source exposes a capability field.

## Not verified

- Actual served context window and max output for subq at each provider (metadata only).
- Whether compaction on every turn was observed in a live session, versus inferred from the
  formula (the formula is exact and the trigger is negative/zero).
- The real output limit of the four `opencode-go` routes. Removing their overrides avoids the
  compaction storm but does not prove the global reserve is enough for their output.

## E7. Installed-package crash: excluded gateway-sync (2026-12-10, branch `fix/installed-cli-missing-gateway-sync`)

The npm package's `files` field excludes `references/gateway-sync/**`, but
`newestCatalog()` called `readdirSync` on it unconditionally, so the installed CLI
(pi-model-fit@0.4.15 from the registry) crashed on every `--check` / `--models` run
with ENOENT. Fix: return an empty catalog when the directory is absent; the
inventory values are then used alone, which is the same layout the package check
already validates. Regression test: `newestCatalog("missing-gateway-root")` returns
`[]`. Verified in a simulated install (scripts + references, gateway-sync removed):
`--check` exits 0 and prints the full table.

Lesson: a code path that reads a directory must treat "excluded from the package"
as a supported layout, not as corruption. `npm run package:check` proves the
metadata but never executes the installed entrypoint, so the crash only appeared
after `pi install`.
