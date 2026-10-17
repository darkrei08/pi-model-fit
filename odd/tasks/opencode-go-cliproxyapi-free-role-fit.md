# CLIProxyAPI OpenCode Go free-model role fit

Scope: make the authenticated CLIProxyAPI catalog the source of truth for free OpenCode Go discovery, then map exposed models to Pi roles and effort levels without changing consumer defaults automatically.

## Specs

1. **S1**: "aggiungi al task anche tutti  i modelli free denonno essere letti da cliprorxyapi per opencodego e pi model fit deve trovare quali modelli free di opencodego sono adattati per quali ruoli pi role e con quali efferot, quindia ggiungi quesat specifica di controllo opencode go anceh per mia repo estensione pi model fit"
2. **S2**: "ti ricordo che cliproxyapi e keeper sono eseguiti su questa macchian come docker compose e sono nello stack mio cliproxy api stack"

## Tasks

- T1 (S1-S2): Add a read-only CLIProxyAPI catalog collector for the local Docker Compose gateway, with secret-safe status handling and explicit NOT RUN/UNVERIFIED states; route: implementation; commit: `a341cda`.
- T2 (S1): Filter the catalog to free OpenCode Go entries, retaining provider/provider_id metadata, and capture provider model id, context window, max output, modalities, reasoning levels, and gateway availability; return explicit NO_FREE_MODELS when none are exposed; route: implementation; commit: `a341cda`.
- T3 (S1): Score free models against the existing Pi role rubric and emit role/effort recommendations with evidence, disqualifiers, and a clear distinction between catalog suitability and successful inference; route: implementation; commit: `a341cda`.
- T4 (S1-S2): Add deterministic checks and a dated report fixture or command output that proves the control handles running, unauthorized, empty, malformed, partially malformed, no-free-model, and unavailable gateway states without printing credentials; route: verification; commit: `a341cda`.

## Log

L1: "aggiungi al task anche tutti  i modelli free denonno essere letti da cliprorxyapi per opencodego e pi model fit deve trovare quali modelli free di opencodego sono adattati per quali ruoli pi role e con quali efferot, quindia ggiungi quesat specifica di controllo opencode go anceh per mia repo estensione pi model fit"

L2: "ti ricordo che cliproxyapi e keeper sono eseguiti su questa macchian come docker compose e sono nello stack mio cliproxy api stack"

L3: 2026-10-17: The consumer dotenv task now requires free OpenCode Go discovery from the authenticated CLIProxyAPI catalog. Direct Pi `opencode-go` metadata remains descriptive and cannot prove that a free model is exposed through the user's gateway.

L4: 2026-10-17: T1-T4 implemented in `scripts/opencode-go-fit.mjs`, with deterministic state checks in `scripts/opencode-go-fit.test.mjs` and the dated verification fixture `references/opencode-go-cliproxyapi-check-2026-10-17.md`. Consumer defaults and reports were not changed.

L5: 2026-10-17: Review findings fixed: normalized provider/provider_id metadata is retained for filtering; valid catalogs with no free OpenCode Go entries return `NO_FREE_MODELS`; partially malformed catalogs return `MALFORMED` without silently dropping entries.

L6: 2026-10-17: The `cliproxy-stack` Docker Compose services are running and healthy. The CLIProxyAPI root endpoint returned HTTP 200; unauthenticated `/v1/models` returned the expected HTTP 401 without exposing a key. Pi's authenticated `cliproxyapi` catalog listing returned 38 models and zero `opencode` rows, so free OpenCode Go exposure through the current gateway is `NO_FREE_MODELS`/not configured. No inference was run.

L7: 2026-10-17: Existing report changes in `reports/2026-10-14.md` and `reports/2026-10-17.md` were preserved as repository state and are outside this focused control change; this task does not claim ownership of or revert them.

L8: 2026-10-17: Focused work-unit commit `a341cda` created on `feat/opencode-go-free-role-fit`. No push or PR was performed.
