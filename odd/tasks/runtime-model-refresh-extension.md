# Runtime model refresh extension
Repository: `darkrei08/pi-model-fit`.
Issue: #13. This document is the implementation contract for the runtime model/effort refresh and canonical HA failover integration.

## Specs

1. **S1**: "Anche po model fit deve eessere una estensione che a runtime pssa vsriare i modelli e gli effirt per matrice canonica e failover"
2. **S2**: "Sì, ma come ti ho detto prima sarebbe utile appunto che P Model Fit si ha un'estensione di Pagent che permetta in runtime nella stessa sessione ad automaticamente ad applicare la matrice di failover dopo appunto la richiesta dell'utente di rianalizzare il mercato attuale di tutti gli agenti secondo quali modelli ad effort disponibilmente a quelli collegati dalle sottoscrizioni e dagli abbonamenti in CLI Proxy App sono disponibili."
3. **S3**: "E allora qual è la soluzione migliore per far funzionare il failover? Applicala eseguendo P workflow con il rispettivo modello failover e fai dei test continui fin tanto che non risolvi."
4. **S4**: "Hai pieno controllo vai usa anche pi eorkflow"
5. **S5**: "Guarda che se ti è utile potremmo creare un'estensione P agent che faccia da failover e che si inietti in P-model fit oppure P-model fit abbia al suo interno anche la funzione di failover, e quindi che siano tutte un'estensione P per P agent."

## Tasks

- T1 (S1-S2): Extend the preflight artifact with the canonical runtime selection, default group, and non-secret HA entry metadata required by the runtime adapter; preserve fail-closed freshness and probe states. Route: implementation. Commit: f104a47.
- T2 (S1-S3): Add the provider-neutral Pi extension entry point under `extensions/` using the repository's existing Node ESM convention; refresh the artifact on explicit command/session use, apply only reachable model and effort selections to the active session, and persist the canonical HA matrix with locked read-modify-write semantics while preserving unrelated settings. Route: implementation. Commit: f104a47.
- T3 (S1-S3): Add deterministic public-interface tests for valid refresh, stale/unknown/malformed evidence, unavailable routes, model/effort application, HA persistence, lock failure, and preservation of unrelated settings. Route: verification. Commit: f104a47.
- T4 (S1-S4): Document the extension invocation, artifact contract, fail-closed behavior, persistence boundary, and Pi Workflow responsibility boundary in `SKILL.md` and the relevant reference/README section. Route: documentation. Commit: f104a47.
- T5 (S1-S4): Run the existing Node ESM test suite plus the focused extension tests, record exact pass/fail evidence, and update this task document and mirror. Route: verification. Commit: f104a47.

## Log

L1: "Anche po model fit deve eessere una estensione che a runtime pssa vsriare i modelli e gli effirt per matrice canonica e failover"
L2: "Sì, ma come ti ho detto prima sarebbe utile appunto che P Model Fit si ha un'estensione di Pagent che permetta in runtime nella stessa sessione ad automaticamente ad applicare la matrice di failover dopo appunto la richiesta dell'utente di rianalizzare il mercato attuale di tutti gli agenti secondo quali modelli ad effort disponibilmente a quelli collegati dalle sottoscrizioni e dagli abbonamenti in CLI Proxy App sono disponibili."
L3: "E allora qual è la soluzione migliore per far funzionare il failover? Applicala eseguendo P workflow con il rispettivo modello failover e fai dei test continui fin tanto che non risolvi."
L4: "Hai pieno controllo vai usa anche pi eorkflow"
L5: 2026-10-23: Issue #13 was created with `enhancement`, `status:approved`, and `type:feature`. The Pi workflow read-only audit confirmed that this repository has Node ESM scripts and no package.json or extension scaffold; the implementation must therefore reuse the existing ESM conventions without inventing a build system.
L6: 2026-10-23: Implemented in `f104a47` (`feat(model-fit): add runtime model refresh extension`). Focused preflight/runtime checks passed 23/23 and the full `node --test scripts/*.test.mjs` suite passed 27/27. The extension uses Pi's model registry, a bounded exclusive lock with atomic HA writes, normalized HA entries, and fail-closed stale/unknown/malformed/unavailable handling. The unrelated untracked `reports/2026-10-21-live.md` was preserved. The commit is a reviewable slice; no push or PR was performed.
L7: 2026-10-23: Native Gentle review lineage `review-e672046278483f2e` completed all four lenses (risk, resilience, readability, reliability) and the exact approved acknowledgement burned authority successfully. The committed-only candidate covered `f104a47` and `24526a8`; the unrelated untracked report was excluded. No push or PR was performed.
