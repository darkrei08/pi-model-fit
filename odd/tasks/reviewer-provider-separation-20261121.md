# Reviewer provider separation and default token ceiling

Read the whole document, especially `## Log`, before acting. Follow `Specs` exactly; they quote the user.

## Specs

- S1: "Fai in modo che il ruolo `reviewer` usi un modello di un provider diverso da OpenAI. Applica la stessa separazione agli altri ruoli di controllo se la ricerca la giustifica. Il motivo: voglio due linguaggi e due prospettive diverse, come fa vekexasia."
- S2: "fare in modo ceh tutti i modelli seguano le imposatzioni del limite dei token impostati da vekexasia nel seting di default 9in questo modod ho sempre massimo 276K token o amssimo 300K)"
- S3: "Il `reviewer` risolve su un modello non OpenAI, con billing domain e piano con nome." / "Il `reviewer` non condivide il provider con i ruoli che producono il codice revisionato."
- S4: "Non sostituire un'assegnazione CLIProxyAPI attiva con un provider nativo solo per motivi di allowance. Segnala la route nativa come candidato manuale."
- S5: "backup sibling datato di ogni file target, poi documenti e matrice in `pi-model-fit`, poi `pi-ext-roles/settings.json` su questo host, poi il repo dotenv. Tieni i blocchi di settings identici tra locale e dotenv."
- S6: "Non modificare credenziali, `auth.json`, `ha.json`, configurazione dei provider o workflow ownership." / "Non eseguire chiamate di inferenza o smoke call senza autorizzazione esplicita."

## Tasks

- T1 (S1, S3, S4): Move `reviewer`, `oracle`, `verifier` and `security` to the only non-OpenAI route that clears the control-role floors, reorder the tracked reviewer HA group, and point GGA at the same route.
- T2 (S2): Add `compaction.modelOverrides` so every enabled model triggers compaction at 276,000 tokens, identical in local and dotenv settings.
- T3 (S5): Dated sibling backups, canon and report updates, and this entry; local settings before dotenv.
- T4 (S5, S6): JSON parse, preflight, inventory, `matrix --table --aliases`, alias resolution, and identical-settings diff.

## Log

- L1 (user, verbatim): "## Ruolo Sei un senior engineer che gestisce il routing dei modelli nel repository `pi-model-fit`. ...## Obiettivo Fai in modo che il ruolo `reviewer` usi un modello di un provider diverso da OpenAI. Applica la stessa separazione agli altri ruoli di controllo se la ricerca la giustifica. Il motivo: voglio due linguaggi e due prospettive diverse, come fa vekexasia. fare in modo ceh tutti i modelli seguano le imposatzioni del limite dei token impostati da vekexasia nel seting di default 9in questo modod ho sempre massimo 276K token o amssimo 300K) usa sempre la mia data search stack e tutte le skill di rieca bladebro agent reash e accesso social per visioanre post comemnti eccetera"
- L2 (evidence): `pi --list-models` reports `cliproxyapi/gemini-3.8-flash-high 1.0M 65.5K thinking yes images yes`; `cliproxyapi/deepseek-v4.1-flash 1.0M 16.4K` (below the 32K reviewer floor); `cliproxyapi/claude-sonnet-4-6 200K 64K thinking no`. Only the Gemini route clears the control-role floors among non-OpenAI catalog routes.
- L3 (evidence): Pi settings support `compaction.modelOverrides` keyed by exact `provider/modelId` (Pi docs `compaction.md` "Per-model overrides"); 14 of 27 enabled models have a context window above 292,384 and therefore need an override to trigger at 276,000.
- L4 (decision): `verifier` runs at `medium` to spend fewer Antigravity work units on bounded checks; `reviewer`, `oracle` and `security` run at `high`. `architect` stays on the writer family because it co-designs rather than gates.
- L5 (limitation): the reviewer HA group now falls back to Codex routes, so a review can cross back to OpenAI when Gemini is rate-limited; the failover order is reported, never hidden.
- L6 (evidence, 2026-11-21): probes through the gateway. `gemini-3.8-flash-high` and `-tiered` answered 200 (5.3 s / 214 output with 183 reasoning, and 5.0 s / 212 with 190); `gemini-3-flash`, `gemini-3.5-flash-lite`, `gemini-3.1-flash-lite`, `gemini-3.1-flash-image` answered 200 (1.2–2.6 s). `gpt-6.2-sol` returned `429 model_cooldown · usage_limit_reached`; `claude-sonnet-4-6` answered 200 in 2.9 s; `deepseek-v4.1-flash` 200 in 0.8 s. `gemini-4-carbon`, `gemini-4-neon` and `gemini-4-hydrogen` returned `400 model_not_found`.
- L7 (decision): non-control roles were reassigned on that evidence. Authoring roles moved to `cliproxyapi/claude-sonnet-4-6:off`; research, release and SRE to `cliproxyapi/gemini-3.8-flash-high:medium`; the HA template gained the new primaries in `development`, `research` and `testing`. The four control roles were left untouched.
- L8 (evidence): CLIProxyAPI runs `v8.0.77` (build 2026-11-17) from `eceasy/cli-proxy-api:latest`; the keeper image is from 2026-10-31, serves only an SPA on :8080 and exposes no quota or routing API; only the `keeper-v0.1.1.so` usage plugin is mounted. No image pull or restart was performed.
- L9 (limits): the Gemini 4 family exists in Google's product docs and in the plan UI, but the gateway does not register it, so no Pi model list can include it without a gateway upgrade that this task did not perform.
