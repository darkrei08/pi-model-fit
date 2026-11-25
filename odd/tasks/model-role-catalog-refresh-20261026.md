# Model and role catalog refresh (2026-10-26)

Scope: refresh model-release and benchmark evidence, preserve researched role contracts, and research a safe expansion of role prompts and aliases for local Px Rolls/P-workflow integration.

## Specs

1. **S1**: "Da quanto so, sono stati eseguiti dei nuovi rilasci dei nuovi modelli all linea lì secondo i benchmark, eseguendo appunto delle ricerche di data scraping e benchmark alla nuova matrice, analizzando appunto tutti i modelli attualmente disponibili secondo gli abbonamenti che sono collegati e disponibili a CLI Proxy Api."
2. **S2**: "Attenzione a non rimuovere i ruoli QR, SR, che sono quelli che noi abbiamo effettuato attraverso delle ricerche, però se ti è utile possiamo implementare e poi associare al rispettivo modello ed effort, dei nuovi alias e quindi dei nuovi ruoli che puoi eseguire delle ricerche online per individuare, ad esempio, team CLI o tanti altri software di Arnes che hanno specificato determinati ruoli per lo sviluppo, per le ricerche, per il marketing e quant'altro. E quindi poi devi creare esattamente il prompt system di questi ruoli esegui delle ricerche complessive online dei principali ruoli di cui noi abbiamo bisogno e che possiamo poi pushare sia nel nostra versione locale di PX Rolls e di Porkflow, sia nei repo remoti di Vex Asia."
3. Preserve exact provider/model/effort targets unless current evidence and consumer checks authorize a role-alias-only cleanup.
4. Separate catalog-listed, Pi-listed, entitled, inference-verified, and quota-verified evidence; unknown evidence must not authorize a model substitution.
5. Do not push to remote repositories without an explicit delivery decision after the researched proposal is reviewed.

## Tasks

- T1 (S1, S3-S4): Refresh local Pi/CLIProxyAPI inventory, public release sources, independent benchmark evidence, and bounded data-research-stack evidence. Route: research. Commit: 898da7c.
- T2 (S2-S3): Preserve the existing QA/SRE-class roles and any researched role contracts; do not delete them. Audit duplicate aliases only after the preserved role set is confirmed. Route: configuration review. Commit: e7990d7.
- T3 (S2-S4): Research established role taxonomies and system-prompt conventions, then propose only the roles needed by the local Px Rolls/P-workflow integration. Route: research/proposal. Commit: 898da7c.
- T4 (S1-S4): Generate the dated model-fit report and role/failover matrix evidence, including research-stack services used or excluded. Route: documentation/reporting. Commit: 898da7c.
- T5 (S1-S4): Verify canonical and live configuration parity, role discovery, alias resolution, JSON/config checks, and focused tests. Route: verification. Commit: e7990d7, 898da7c.
- T6 (S2-S4): Implement debugger, verifier, market-researcher, and marketing-strategist role contracts with role-based CLIProxyAPI aliases, HA bindings, tests, and documentation. Route: implementation. Commit: e7990d7, 898da7c.

## Log

L1: "Da quanto so, sono stati eseguiti dei nuovi rilasci dei nuovi modelli all linea lì secondo i benchmark, eseguendo appunto delle ricerche di data scraping e benchmark alla nuova matrice, analizzando appunto tutti i modelli attualmente disponibili secondo gli abbonamenti che sono collegati e disponibili a CLI Proxy Api. Dopodiché, esegui un aggiornamento eliminando i ruoli non utilizzati in P-Workflow e in PEXtense roles, in modo tale che non ci sia poi l'alias etichettato con lo stesso nome del modello, ma che siano designati secondo i solo i ruoli che abbiamo applicato in PX Rolls, quindi evita duplicazioni di etichette e quant'altro ma allineati prevalentemente ai ruoli che abbiamo integrato in px rolls e che anche vechx ansia ha usato"

2026-10-26: Initial exploration found 15 CLIProxyAPI routes in the active Pi catalog, 12 configured pi-ext-roles role files, no active P-workflow role files, and a legacy P-workflow role directory retained only as a backup. P-workflow extension scripts currently use developer, reviewer, security, scout, oracle, and tests-expert role names; the pi-ext-roles adapter's packaged fallback roles are developer, oracle, researcher, reviewer, and scout. CLIProxyAPI base URL is configured locally, but unauthenticated model endpoints return 401; entitlement, inference, and quota remain unknown unless a bounded authorized probe succeeds.

2026-10-26 correction: "Attenzione a non rimuovere i ruoli QR, SR, che sono quelli che noi abbiamo effettuato attraverso delle ricerche, però se ti è utile possiamo implementare e poi associare al rispettivo modello ed effort, dei nuovi alias e quindi dei nuovi ruoli che puoi eseguire delle ricerche online per individuare, ad esempio, team CLI o tanti altri software di Arnes che hanno specificato determinati ruoli per lo sviluppo, per le ricerche, per il marketing e quant'altro. E quindi poi devi creare esattamente il prompt system di questi ruoli esegui delle ricerche complessive online dei principali ruoli di cui noi abbiamo bisogno e che possiamo poi pushare sia nel nostra versione locale di PX Rolls e di Porkflow, sia nei repo remoti di Vex Asia."

2026-10-26: Completed bounded role-taxonomy research. See `reports/2026-10-26-role-taxonomy-research.md` for primary sources, preservation boundary, and exact prompt drafts. Proposal only; no role files, aliases, or remote repositories changed.

2026-10-26 implementation: Added `debugger`, `verifier`, `market-researcher`, and `marketing-strategist` to canonical and live `pi-ext-roles`, with role-based CLIProxyAPI aliases, HA role-group bindings, model-fit budget/benchmark mappings, role-tool policy coverage, and configuration documentation. Existing `qa`, `release`, and `sre` roles were preserved. Delivery was closed by merged PR #16 (`43b26c1`), which landed this ledger and the role pack.
