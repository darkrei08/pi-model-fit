# Context Budget, Reserve Tuning and Proactive Compaction

Treat model context and output token limits as finite, measurable runtime constraints. Measure effective limits for the exact `provider/model` before recommending a model for an agent role; never infer limits from marketing names or upstream family claims.

## Compaction Ownership

Compaction belongs to the runtime, not to this skill. The Pi runtime and the `@router-for-me/pi-cliproxyapi-provider` extension own the trigger, the reserve, the message-history rewrite and the WebSocket reset; this repository only computes and documents the numbers, so a recommendation states the reserve a role needs and never claims that anything here compacts, schedules or verifies a session. An operator who observes a missing or mistimed compaction raises it against the runtime, not against these references.

## Core Formula and Compaction Trigger

For runtimes running Pi or `@router-for-me/pi-cliproxyapi-provider`, automatic proactive compaction triggers when:

```text
contextTokens > contextWindow - reserveTokens
```

- `contextWindow` ($C$): The effective context window recognized by the provider or gateway.
- `reserveTokens`: Buffer reserved for model generation and safety headroom (default: 16,384 tokens).
- `maxTokens` / `max-out`: Maximum output tokens the model can generate in a single turn.

The effective trigger percentage $p$ varies directly with context window size when `reserveTokens` is fixed. The shipped reserve floor and trigger targets are defined once in `references/threshold-policy.json`; compute the trigger values from that policy instead of copying numbers into this document.

## Reserve Tuning Rules (vekexasia Best Practices)

1. **Calculate reserve from desired trigger percentage**:
   For a desired trigger percentage $p$ from `references/threshold-policy.json` (long, tool-heavy sessions use the policy target and floor):
   $$\text{reserveTokens} = C - \lfloor p \times C \rfloor$$
2. **Floor Constraint**:
   Always keep $\text{reserveTokens} \ge \max(\text{maxTokens}, \text{defaults.reserveFloor})$. The value is defined in `references/threshold-policy.json`. A reserve smaller than `maxTokens` risks context overflow during large generations.
   One exception: when a route claims a `maxTokens` at or above its own context window, that claim is unusable and cannot be protected. The effective budget is then capped at $C - \text{targetTriggerTokens}$, the row records `maxOut-capped` with `provenance: local-operational-cap`, and the provider claim is kept in the issue, never reported as a limit we believe. The prompt ceiling is enforced; generation beyond the remaining room is refused loudly by the provider, and Pi retries are off in this installation, so a refusal cannot become a retry storm.

   Two concepts stay separate. *Metadata confidence* is what the provider says about its generation limit (`maxOut`, `maxOut-capped`, `maxOut-invalid`). *Local enforcement* is what this policy can guarantee without it: a positive trigger from the registered window, a prompt ceiling of `targetTriggerTokens`, and the `maxContextTokens` operational cap. An unresolved claim never removes a route from an HA group, never invents a vendor limit, and never silently widens the prompt budget.

   The seven numbers are not interchangeable:

   | Term | Where it comes from | Enforced by |
   | --- | --- | --- |
   | native context window | Pi model registry (`ctx.model.contextWindow`), displayed rounded | Pi core |
   | advertised maximum generation | vendor or gateway claim (`maxTokens`) | nobody: a claim |
   | verified generation budget | a probe or request log | nobody until measured |
   | local generation cap | this policy's arithmetic when the claim is unusable | the reserve only |
   | compaction reserve | `settings.compaction`, per model or global | Pi core `shouldCompact` |
   | effective prompt trigger | `contextWindow - reserveTokens` | Pi core |
   | operational context ceiling | `references/threshold-policy.json` | this policy's declaration |

   The local cap is arithmetic, not a request-generation limit: it only bounds the reserve. The request path uses the model's registered `maxTokens` (`buildBaseOptions` in pi-ai, clamped to the remaining context room), and no vendor `maxTokens` is ever labelled verified. For the `cliproxyapi/*` routes the provider publishes 16384; for the direct `opencode-go/*` routes the registered `maxTokens` equals the whole window (500000, 1048576, 4194304 on the four routes of #111-#114, from the bundled pi-ai catalog and the pi.dev overlay in `models-store.json`), so the wire value is the window itself, clamped only by the context room. No request-time override exists in `settings.json` for them.

   Finally, the trigger is a compaction threshold, not an absolute prompt guarantee: a large tool result can push the prompt past the threshold before the next compaction opportunity, and the reserve only bounds prompt plus generation at the moment compaction fires.
3. **Gateway Authority**:
   For gateways such as CLIProxyAPI (`cliproxyapi/*`), the gateway's model catalog and configured limits are authoritative. Upstream models may claim 2M tokens, but if the gateway or provider extension registers 272K or 1M, 272K or 1M is the hard runtime limit.
4. **Output Budget Matching**:
   Models whose `max-out` is below the role threshold in `references/threshold-policy.json` must not be assigned to roles generating extensive code, deep diffs, or comprehensive test suites. Prefer a route that meets the role's `preferredOutput` when the exact catalog exposes it.
5. **WebSocket / State Invalidation**:
   In CLIProxyAPI, Codex context is stateful across WebSockets. When compaction occurs, the client message history is rewritten and the underlying WebSocket session is reset to prevent stale server-side cache amplification.

## Role Context Thresholds

Role-specific context and output values are defined in `references/threshold-policy.json` under `roles` with fallbacks under `defaults`. Read that file before evaluating a route; do not copy values into this document.

The policy keeps local orchestration limits separate from model capability recommendations. Reports print below-threshold cells as `ADVISORY`, never `FAIL`, and keep entitlement, inference and quota gates separate.

## Runtime model refresh (#13)

`/model-fit-apply` and the `session_start` hook apply the preflight snapshot to the active session and persist the HA failover matrix. The logic is shared with any CLI consumer in `scripts/lib/runtime-refresh.mjs`. The `/model-fit-refresh` prompt template is a different thing: it researches and reports, and does not apply anything.

- **Artifact contract**: the preflight snapshot at `~/.cache/pi-model-fit/preflight.json` (or `PI_MODEL_PREFLIGHT_CACHE`): `expiresAt` (ISO), `probe.status`, `matrix.<group>.{state, entries[].{route, state}, cooldownMs?}`, `runtime.{defaultGroup, selection{provider, model, effort, route, state}}`. The selection must agree with its route (`provider/model[:effort]`) and appear in its group.
- **Fail-closed**: a missing or invalid expiry, a non-ok probe, a missing matrix or runtime selection, a blocked group, an unreachable or incomplete selection, a selection that disagrees with its route, or a selection outside its group is rejected before any session or HA config change.
- **Apply**: the model is resolved from the live Pi registry; the effort is set only when the snapshot carries one.
- **Persist**: `~/.pi/agent/ha.json` is read and written under an ownership-checked lock (`<path>.lock`, the pid inside), through a temporary file in the same directory with an atomic rename, preserving unrelated groups and fields and the file mode. A foreign or stale lock is never removed; a malformed config is never overwritten.
- **Rollback**: if persistence fails after the model was applied, the session is restored to the captured model and effort (the level is read from the context or the live getter). A failed rollback is reported explicitly: the filesystem and the session are not one atomic unit.
- **Concurrency**: one refresh at a time per process (`createSingleFlight`); a concurrent call joins the running one instead of starting a second probe.
- **Startup**: the `session_start` hook runs only for a fresh session (`startup` or `new`), applies only a fresh cached snapshot, never probes, and a failure never blocks the session.
