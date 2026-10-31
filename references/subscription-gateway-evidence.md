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

## CLIProxyAPI discovery and classification

1. Inspect registered models with `pi --list-models cliproxyapi` and `node scripts/inventory.mjs`; record the exact route as `cliproxyapi/<model>:<effort>` with its gateway-registered context/max-output limits.
2. Treat the gateway model catalog and registered context/output limits as authoritative over upstream marketing claims.
3. Classify each model by speed tier: Flash / High Throughput, Balanced, or Deep Reasoning / Frontier.
4. Compare quota burn against native provider OAuth, especially where native accounts suffer token refresh expiration.
5. When the gateway exposes an authenticated user/access or billing endpoint, record accessible-model status, key scope, billing period, spend/limit, reset windows, and provider/model group restrictions without printing API keys, OAuth material, or private headers. Mark entitlement and quota `UNKNOWN` when those endpoints are unavailable.
6. Distinguish route health from catalog presence: for a bounded authorized probe record success/failure, latency, timeout/retry behavior, tool/structured-output support, cache behavior, and provider error class. A catalog response is not an inference result; never probe inference without authorization.
7. Separate gateway access from upstream entitlement: a gateway can expose a route the current key or subscription cannot use. Treat a gateway prefix, alias, or static config entry as a routing declaration, not proof that the upstream account can serve the model.
8. Treat native `opencode-go/<model>` and gateway `cliproxyapi/go/<model>` as different routes; do not infer one from the other.
9. Preserve the provider/plan boundary: optimize cost and capability only after the route is proven to consume the intended subscription or API account.

## Scoring dimensions

After the route gates pass, score:

- route correctness: exact provider, gateway prefix, model ID, and effort level;
- role capability and tool contract;
- task fit: tools, structured output, images, reasoning controls, coding/review evidence, and context shape;
- context and output headroom, including compaction reserve;
- reasoning-effort levels supported by the exact route;
- measured reliability and latency;
- quota scope, reset window, concurrency, and cost boundary (token price counts only when it maps to the user's billing boundary, otherwise quota burn is `UNKNOWN`);
- failure-domain independence for reviewer/failover roles: never select the same failure domain as the writer unless explicitly intended;
- cache behavior and expected tool-heavy session economics.

When a dimension is unavailable, report `UNKNOWN`; do not impute it from public token prices or a model family name.

## Free promotional routes

A free route on a subscription plan is a time-limited promotion, never a stable default. Judge it by the gateway-registered limits, not the direct-provider ones, and keep it out of `ha.json`, aliases, and failover chains: it stays an explicit manual choice, and it is never a primary for a role that writes code, reviews, or plans. Track the promotion separately from the paid plan: a vendor can withdraw a free entry without changing the plan.

Status as of 2026-10-31: `beam-free` is `manual-only` on `scout` and `summarizer`, `iceman-contributor-free` is `never`. Evidence: `reports/2026-10-31-free-go-model-fit.md`.

## Sources

- CLIProxyAPI User API: https://github.com/router-for-me/CLIProxyAPIHome/blob/main/docs/user/api.md
- OpenCode Go limits: https://docs.opencode.ai/docs/go/
- Models.dev: https://models.dev/api.json
- LiteLLM model map: https://raw.githubusercontent.com/BerriAI/litellm/main/model_prices_and_context_window.json
- Pi.dev providers: https://pi.dev/api/models/providers/
- pi-extensible-workflows developer docs: https://vekexasia.github.io/pi-extensible-workflows/developers.html

Access date must be recorded in each generated report. Public sources establish documented facts, not the user's account entitlement.
