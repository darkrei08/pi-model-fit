# Reload preparation and de-overlap

Authorized local work in `pi-model-fit` and the `unified-ui-port` worktree of `pi-atelier`, followed by publication of `pi-model-fit` only.

## Specs

S1. "Usa sempre `pi-extensible-workflows` come scheduler primario dei workflow."
S2. "Valuta una forma ibrida con `gentle-ai` solo in altre circostanze."
S3. "Impedisci che `gentle-ai`, herdr e `pi-extensible-workflows` sovrappongano prompt, hook o routing."
S4. "Pubblica solo `pi-model-fit` su GitHub e npm."
S5. "Per `pi-atelier` prepara, commita, testa e apri o pusha la PR, senza npm publish."

## Tasks

T1 | S1-S3 | inspect + reproduce + fix | done | settings backup, two filters, documented fallback
T2 | S3 | evidence file | done | `docs/reviews/2026-11-30-reviewloop-overlap.md`
T3 | S1-S5 | tests + ephemeral reload | done | 185/185, 236 parity, 12 routing rows, 476/476 atelier, ephemeral OK
T4 | S4 | commit + push + release | in_progress | GitHub and npm
T5 | S5 | commit + PR | pending | pi-atelier only
T6 | S1-S5 | report | done | `reports/2026-11-30-reload-preparation.md`

## Log

L1. User request verbatim: "Prepara il reload della sessione `pi` dopo aver corretto, testato e committato ogni modifica richiesta. Riporta lo stato prima di qualsiasi reload reale della sessione corrente."
