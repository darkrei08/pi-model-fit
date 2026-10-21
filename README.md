# pi-model-fit

Agent skill that evaluates AI models across native providers and CLIProxyAPI, analyzes context budgets and compaction thresholds under vekexasia engineering practices, and recommends optimal models and reasoning efforts for Pi workflow roles, aliases, and Guardian Angel (GGA) code reviews.

- `scripts/inventory.mjs` inspects installed/logged-in providers, available models with context/output/thinking metadata, and resolves role and alias mappings across `pi-ext-roles` and legacy paths.
- `scripts/plan.mjs` detects your OpenAI and Anthropic subscription tiers from local OAuth metadata (prints plan names only).
- `scripts/catalog.mjs` lists models, prices and accepted thinking levels from pi.dev (openai-codex, anthropic, google, opencode-go) and flags new ones (`--update` records a baseline).
- `scripts/drift.mjs <models.json>` compares a local Pi `models.json` with pi.dev and exits 1 on price, context or level drift.
- `scripts/sources.mjs` fetches bounded, redacted metadata from [models.dev](https://models.dev/api.json), [LiteLLM's model price map](https://raw.githubusercontent.com/BerriAI/litellm/main/model_prices_and_context_window.json), and [Pi.dev provider catalogs](https://pi.dev/api/models/providers/). It treats unavailable catalogs as `UNVERIFIED` rather than as drift-free evidence.
- `scripts/report.mjs` analyzes all available native and CLIProxyAPI models, cross-checks aliases and roles against the three public catalogs, calculates context headroom and reserve tuning, evaluates speed and cost tiers, and generates a date-stamped markdown report saved in `reports/YYYY-MM-DD.md`.
- `references/context-budget.md` specifies context window measurement, output token constraints, reserve calculation formulas, and proactive compaction handling.
- `references/rubric.md` maps workflow roles to capability, context window, output budget, speed tier, and effort requirements.
- `references/claude-code.md` summarizes how Claude Code selects model and effort.
- `scripts/opencode-go-fit.mjs` reads a configured, authenticated CLIProxyAPI `/v1/models` endpoint, filters free OpenCode Go entries, and scores them against the Pi role rubric without changing consumer defaults.

## Install

Install with the Vercel Skills CLI (Node 22+; the repository is private, so `git` must be authenticated for GitHub):

```bash
# Pi (global), same mechanism as Engineering Excellence
npx skills@latest add darkrei08/pi-model-fit --skill pi-model-fit --global --agent pi --copy --yes

# Every supported agent
npx skills@latest add darkrei08/pi-model-fit --skill pi-model-fit \
  --agent codex claude-code antigravity antigravity-cli pi --global
```

From a local checkout, replace `darkrei08/pi-model-fit` with `.`. The scripts need no external npm dependencies:

```bash
node scripts/inventory.mjs   # installed and logged-in providers, usable models, alias/role resolution
node scripts/plan.mjs        # OpenAI and Anthropic plan
node scripts/catalog.mjs     # pi.dev catalog; add --update to record a baseline
node scripts/drift.mjs ~/.pi/agent/models.json   # local models.json vs pi.dev
node scripts/report.mjs      # cross-check models.dev, LiteLLM and Pi.dev; save reports/YYYY-MM-DD.md
node scripts/opencode-go-fit.mjs --url "$CLIPROXYAPI_MODELS_URL" --token-env CLIPROXYAPI_TOKEN --json
node scripts/preflight.mjs --json --refresh   # bounded, redacted Pi catalog + HA matrix
node scripts/benchmark.mjs --json            # static route/context evidence; no inference
node scripts/skillopt.mjs                    # read-only SkillOpt mock dry-run
```

`preflight.mjs` always invokes the full `pi --list-models` catalog without a
pipe-separated filter. It writes a mode `0600` cache atomically, records only
provider/model capability metadata, and marks provider/model routes as
`reachable`, `unavailable`, or `unknown`. `unknown` reachability never selects a
failover route. Catalog visibility is not entitlement, inference, or quota
verification; the command never sends an inference request or prints auth data.
Use `--strict` for a scheduler/CI gate and `--cache`, `--ha-config`, or
`--timeout-ms` to bind the local paths and limits explicitly.

`benchmark.mjs` compares current role routes with up to two prior dated local
reports, checks context/output safety, and marks latency, inference, and quota
as NOT RUN or UNKNOWN unless separately authorized. `skillopt.mjs` invokes only
SkillOpt's staged `dry-run --backend mock` path and never adopts proposals. See
`references/pi-permissions-proposal.md` for the verified Pi trust boundary.
