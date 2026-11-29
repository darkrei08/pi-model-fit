# Feature: publish pi-model-fit as an npm Pi package
Branch: feat/orchestrated-task-completion-20261125
Issue: https://github.com/darkrei08/pi-model-fit/issues/49
Delivery strategy: package metadata and documentation first; publish only after package checks and credential gates pass

## Specs

S1. "Configura la pubblicazione di questa estensione su npm e su “packages di oi dev”."

S2. "La richiesta originale contiene “nom” e “packages di oi dev”. Verifica nei file quale registro intende il progetto."

S3. "Risolvi direttamente il problema: ti autorizzo a modificare i file necessari."

S4. "Configura i metadati e gli script richiesti per npm."

S5. "Configura il secondo registro identificato come “packages di oi dev”."

S6. "Riutilizza gli script e le convenzioni già presenti."

S7. "Evita di pubblicare pacchetti se mancano credenziali o permessi."

S8. "Esegui build, test e controlli del pacchetto prima della pubblicazione."

S9. "Se puoi pubblicare senza rischi, pubblica l’estensione nei registri configurati."

S10. "Se non puoi pubblicare, prepara tutto e indica i comandi manuali esatti."

S11. "Non esporre token, credenziali o dati sensibili."

S12. "Aggiorna la github action per usare nodejs 24, seguendo le convenzioni già presenti."

S13. "Configura l’approvazione manuale tramite GitHub Environment, se manca un meccanismo equivalente."

S14. "Usa npm Trusted Publishing con GitHub Actions OIDC; non usare un token npm nel workflow."

S15. "Non scrivere mai il valore del token nei file o nei log."

S16. "Mantieni invariati trigger e comportamenti esistenti, salvo modifiche necessarie."

S17. "Esegui controlli locali, test e una validazione equivalente a `npm publish --dry-run`."

S18. "Non eseguire una pubblicazione reale."

## Tasks

- T1 (S1-S2): Identify the npm registry and Pi package-gallery mechanism from repository evidence and authoritative docs. Commit: evidence confirmed; implementation proceeds.
- T2 (S3-S6): Add npm/Pi package metadata, package checks, and installation/publishing documentation while preserving GitHub Skills CLI distribution. Commit: 26d6c9f.
- T3 (S7-S11): Run tests and package inspection, verify credentials without exposing them, publish only if all gates pass, and record the result. Commit: 26d6c9f, 51e01d0.
- T4 (S12-S18): Update the Node.js 24 workflow, use npm Trusted Publishing OIDC, retain the GitHub Environment gate where available, document setup, and validate without publishing. Commit: 26d6c9f, 7ca66df, 51e01d0.

## Log

L1. Se volessi oubblicare questa estensione anche su nom e anche su packages di oi dev cosa devo fare? Risolvi tu ri autorizzo

L2. The repository and authoritative Pi documentation identify “packages di pi.dev” as Pi package gallery discovery for npm/git packages, not a separate Pi-hosted artifact registry. No separate second registry URL will be invented.

L3. come approviamo pubblicazione con github action che supprota nodejs 24 ? e token npm ?

L4. ## Obiettivo

Configura e documenta il flusso per approvare la pubblicazione tramite github action, con supporto a nodejs 24 e npm token.

## Analisi

Lavora nella directory `pi-model-fit`.
Leggi `package.json`, il lockfile, `.github/workflows` e la documentazione esistente.
Identifica il package manager, il comando di pubblicazione, i trigger, i permessi e gli environment configurati.
Verifica come il repository gestisce oggi nodejs 24, npm token e l’approvazione della pubblicazione.

## Requisiti

- Aggiorna la github action per usare nodejs 24, seguendo le convenzioni già presenti.
- Configura l’approvazione manuale tramite GitHub Environment, se manca un meccanismo equivalente.
- Usa un secret GitHub per npm token.
- Non scrivere mai il valore del token nei file o nei log.
- Mantieni invariati trigger e comportamenti esistenti, salvo modifiche necessarie.
- Esegui controlli locali, test e una validazione equivalente a `npm publish --dry-run`.
- Non eseguire una pubblicazione reale.

## Output

Riporta i file modificati e le motivazioni.
Spiega come configurare l’environment, i revisori richiesti e npm token nelle impostazioni GitHub.
Indica i comandi eseguiti, i risultati e ogni verifica non eseguibile.

L5. The user selected the npm Trusted Publishing OIDC route used by `pi-herdr-orchestration`: retain `v*` tags and Node.js 24, grant `id-token: write`, publish with `npm publish --access public --provenance`, and avoid reading `NPM_TOKEN`. Add a pre-publish registry check so an already published version is skipped.

L6. Commit `26d6c9f` contains the package metadata, Node.js 24 OIDC workflow, release documentation, package checks, and release task records. The slice is larger than 400 authored lines because it includes the previously untracked package foundation and required task evidence; keep delivery review focused on this package-release slice.

L7. The first `v0.4.2` GitHub Actions run failed before npm publication because `actions/setup-node@v4` rejected the unsupported `package-manager-cache` input. Commit `7ca66df` removes that input and adds a regression assertion; commit `51e01d0` bumps the release to `0.4.3` and updates the package documentation. Local checks pass; publish `v0.4.3` with a new tag.

L8. Tag `v0.4.4` reached GitHub Actions and passed all 145 tests, but npm rejected `--provenance` with E422 because the source repository is private; npm has no `0.4.4`. The `0.4.5` correction removes `--provenance` while retaining `id-token: write` and OIDC Trusted Publishing, updates the regression test and docs, and passes local package/test/pack checks. Commit `99ea87d`, tag `v0.4.5`, Actions run `46273924025`, and npm metadata confirm successful publication.
