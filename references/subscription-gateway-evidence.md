# Subscription and gateway evidence

Use this checklist when model-fit must decide whether a model is compatible with the user's account rather than merely visible in a catalog.

## Evidence states

| State | Meaning | Permitted use |
|---|---|---|
| `catalog-listed` | A public or gateway catalog names the model. | Documentation only. |
| `pi-listed` | Local `pi --list-models` exposes the exact provider/model. | Candidate inventory. |
| `entitled` | The authenticated account, key, or subscription has access. | Candidate recommendation. |
| `inference-verified` | An authorized bounded request completed. | Runtime recommendation. |
| `quota-verified` | Scope, reset, allowance, and billing boundary are known. | Automatic/default recommendation. |
| `unverified` | One or more required facts are missing. | Never a silent default. |

## CLIProxyAPI checklist

1. Record the exact route as `cliproxyapi/<model>:<effort>` and the gateway-registered context/max-output limits.
2. If supported by the deployment, inspect authenticated accessible-model and billing/quota endpoints. Never print API keys, OAuth material, or private headers.
3. Separate gateway access from upstream entitlement. CLIProxyAPI can expose a route that is not usable by the current key or subscription.
4. For a bounded authorized probe, record success/failure, latency, timeout/error class, tool/structured-output support, and retry behavior. A catalog response is not an inference result.
5. Treat native `opencode-go/<model>` and gateway `cliproxyapi/go/<model>` as different routes. Do not infer one from the other.

## Scoring dimensions

After the route gates pass, score:

- role capability and tool contract;
- context and output headroom, including compaction reserve;
- reasoning-effort levels supported by the exact route;
- measured reliability and latency;
- quota scope, reset window, concurrency, and cost boundary;
- failure-domain independence for reviewer/failover roles;
- cache behavior and expected tool-heavy session economics.

When a dimension is unavailable, report `UNKNOWN`; do not impute it from public token prices or a model family name.

## Sources

- CLIProxyAPI User API: https://github.com/router-for-me/CLIProxyAPIHome/blob/main/docs/user/api.md
- OpenCode Go limits: https://docs.opencode.ai/docs/go/
- Models.dev: https://models.dev/api.json
- LiteLLM model map: https://raw.githubusercontent.com/BerriAI/litellm/main/model_prices_and_context_window.json
- Pi.dev providers: https://pi.dev/api/models/providers/
- pi-extensible-workflows developer docs: https://vekexasia.github.io/pi-extensible-workflows/developers.html

Access date must be recorded in each generated report. Public sources establish documented facts, not the user's account entitlement.
