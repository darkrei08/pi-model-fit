# Feature: complete model research and canonical fit 2026-11-22
Branch: main (push of release-evidence commit authorized; new work-unit commits follow repository policy)
Delivery strategy: restore research gate, run full online research, update canonical matrix, regenerate proposal artifacts, verify and commit in reviewable slices
Test runner: `node --test scripts/*.test.mjs`, `git diff --check`, `patch -p1 --dry-run` on generated proposal, `bash check-config.sh` in dotenv where relevant
Risk: item 3 (canonical model/alias assignments are consumed by workflows and GGA)

## Specs

S1. Original request verbatim: "prosegui col lavoro in sospeso e dei modelli ricercati". Expanded objective verbatim: "Porta a termine il lavoro in sospeso nella directory `pi-model-fit` e completa i modelli ricercati."

S2. Push decision verbatim: "Sì, pusha ora". Scope: commit `2b58bc7 docs(model-fit): record v0.3.0 release evidence` on `origin/main`; tag `v0.3.0` remains on `da08ff8`.

S3. Research decision verbatim: "Ricerca online completa". Interpretation: restore the data-search gate (Bladebro missing, `feat/agent-reach-bridge` not on origin) and then research the still-unprobed catalog models using official sources plus explicitly weak social feedback, saving evidence in the source index.

S4. Control-role decision verbatim: "Passa a gemini-3.8-flash-high". Scope: assign `security`, `reviewer` and `oracle` to `cliproxyapi/gemini-3.8-flash-high` in the canonical matrix and every derived alias map, replacing the same-provider `cliproxyapi/gpt-6-sol:high` control-route conflict.

S5. Output-floor decision verbatim: "devi trovare la migliore soluzione ottimizzata per avere la amssima effiecnza e capacita dei modelli e quidni alcune volte non ha senso usare cliproxy api ma usare direttamente il provider (tipico caso di opencode go)". Interpretation: choose per-role the route that maximizes measured capability and efficiency, allowing direct-provider routes such as `opencode-go/*` when the gateway route fails the known 32K output floor or is otherwise worse.

S6. No npm registry publish: the repository has no package manifest and both candidate names returned E404; this stays `NOT RUN` until a human chooses a package name and manifest.

## Tasks

T1 | S1,S2 | parent inline | done | push `2b58bc7` and verify origin main/tag release state
T2 | S1,S3 | delegated researcher + parent | done | Bladebro v4.8.3 installed with SHA-256 check, Agent Reach up, doctor verdict full, both external branches pushed and RDD review closed
T3 | S3 | delegated researcher + parent | done | 24 models researched, 29 source records saved in source index and report
T4 | S4 | parent inline + verifier | done | control roles set to cliproxyapi/gemini-3.8-flash-high in canon, aliases, HA and dotenv checkers
T5 | S5 | parent inline + verifier | done | developer/tests-expert moved to direct opencode-go/deepseek-v4.1-flash:high with verified 384K output
T6 | S1-S5 | parent inline | blocked | main work units are committed and reviewed (L10), but the two dotenv fixes are still uncommitted: `git -C /root/git/personale/dotenv status --short` lists `setup_env.sh`, `pi/agent/extensions/model-preflight.mjs` and `model-preflight.test.mjs` modified, and the GGA findings in L10/L11 stay outside this scope

## Log

L1. User request verbatim:

prosegui col lavoro in sospeso e dei modelli ricercati

L2. Structured objective verbatim from the same turn: "Porta a termine il lavoro in sospeso nella directory `pi-model-fit` e completa i modelli ricercati."

L3. 2026-11-22: reconstructed state. Genuinely open items after cross-checking commits were: stale generated periodic-recommendation artifacts, unpushed release-evidence commit `2b58bc7`, unresolved canonical control-role conflict, unresolved 32K output floor for authoring roles, data-search gate FAIL with research NOT RUN, and npm publish NOT RUN. Previously completed benchmark, provider-aware independence, release tag and local installation were not redone.

L4. 2026-11-22: regenerated `reports/2026-11-22-periodic-recommendation.{md,json,diff}` from fixed generator; determinism and canonical-hash guards passed; reconciled stale ledger rows that were already closed by `ed7a969`. Stale family-independence text removed; control rows now honestly report CONFLICT UNVERIFIED and human decision required.

L5. 2026-11-22: user answered the four batched decisions: push now; full online research; switch control roles to `gemini-3.8-flash-high`; optimize output floor with direct provider where appropriate. Push executed and verified: `git push origin main` moved `origin/main` from `da08ff8` to `2b58bc7`; remote tag `v0.3.0` still points at tag object `e55ecb9` for commit `da08ff8`.

L6. 2026-11-22: data-search gate restored. `bladebro` v4.8.3 installed from the official release to `/root/.local/bin/bladebro` with `sha256sum -c` OK and valid `help --json`; `AGENT_REACH_ENABLED=1 node scripts/doctor.mjs --json` reports verdict `full`. Published `feat/agent-reach-bridge` at `e8f2c82` and the enabled-by-default adapter delta on `feat/lz4-scrapling` at `dec90f8`; native RDD review for the bridge range closed as approved and the delta range assessed as not due. Data-search stack `make test` passed 42/42.

L7. 2026-11-22: online research completed with the restored stack. 24 previously unprobed catalog models were researched against 29 saved source records (26 official/gateway and 3 weak/community); evidence saved in `references/source-index.json`, `references/source-index.md` and `reports/2026-11-22-online-model-research.md`. `references/model-observations.json` was intentionally unchanged because its schema only stores Artificial Analysis throughput/index observations. Real contradictions found: `grok-4.7` max output 500K is undocumented, and named effort levels for `qwen3.8-flash`/`qwen3.7-plus`/`qwen3.8-max` are unsupported. Binary-unit differences (131K/128K, 66K/64K, 262K/256K, 1049K/1M) are convention, not disagreement.

L8. 2026-11-22: canonical decisions applied. Control roles `security`, `oracle`, `reviewer` use `cliproxyapi/gemini-3.8-flash-high`. Two bounded live probes of that route timed out (90 s and 120 s), as did `cliproxyapi/gemini-3.8-flash-tiered`; the user explicitly confirmed the gateway route anyway, stating: "sono sicuro ceh tra pco verranno rialsciati i nuovi modelli direttamente per la cli ed acount gemini collegati e che quinid possa poi usarli direttamente in cliproxy api con i miei abbonamenti". Entitlement and quota therefore remain UNVERIFIED and the canon records USER-CONFIRMED, not measured OK. For the 32K output floor, `developer` and `tests-expert` moved to direct `opencode-go/deepseek-v4.1-flash:high`; its bounded live probe returned OK and the route publishes 384K output. Other roles stayed unchanged. Alias maps, HA entries, dotenv `check-config.sh`, and `tests/medium-effort-policy.test.mjs` were aligned to the approved matrix; pi-model-fit tests 103/103, dotenv focused tests 28/28, both `git diff --check` PASS, and `bash check-config.sh` PASS after restoring the missing canonical Herdr package reference in live settings.

L9. 2026-11-22: `.gga` was intentionally left on `kilo:cliproxyapi/gpt-6-sol:high`. It remains the reviewer HA fallback and changing it would point the pre-commit reviewer at a route with two live timeouts; migrating GGA to the new Gemini primary remains a separate decision after live verification.

L10. 2026-11-22: work-unit commits passed GGA: pi-model-fit `d1137a4` (regenerated artifacts), `9a9a336` (approved matrix in canon), `40302f8` (research evidence and ledger); dotenv `59717d6` (pinned skill docs) and `a252800` (approved matrix in aliases, HA, checkers and REVIEW_RULES). Verification: pi-model-fit 103/103, dotenv focused 28/28, `bash check-config.sh` PASS, both `git diff --check` PASS. Two dotenv fixes remain uncommitted because GGA opened pre-existing findings outside this decision scope: `setup_env.sh` (web_search duplicate, Neovim replacement safety and further installer findings) and the unbound-route `model-preflight.mjs` fix (HA group selection, explicit path fallback, apply-lock rollback, rollback permissions). The live `~/.pi/agent/extensions/model-preflight.mjs` still contains the unbound-route fix and was proven with `pi -p --model opencode-go/hy4-flash-free 'ping'` -> exit 0 / `pong`.

L11. 2026-11-22: independent verifier returned FAIL on the delivered state. Fixed within scope: live `ha.json` had lost 13 fallback entry slots across 7 groups (4 distinct routes); restored from `ha.json.2026-11-21.bak` while keeping the new primaries first, and preserved a pre-restore copy. Regenerated `reports/2026-11-22-periodic-recommendation.*` after the canon and role changes so `canonicalFilesUnchanged` hashes are current. Updated stale `README.md` and `docs/pi-configuration.md` policy text, corrected research counts to 24 models and 28 source records, and fixed report effort rendering for model ids with encoded effort (`cliproxyapi/gemini-3.8-flash-high` no longer renders `:UNKNOWN`). Still open from the verifier: live `~/.pi/agent/extensions/model-preflight.mjs` contains undisclosed `checkExtensionIntegrity` code absent from the repo; it was not removed because it is outside this decision scope and may belong to another operator/agent. The uncommitted fail-closed-to-warning change and setup_env hardening also remain blocked by pre-existing GGA findings.
