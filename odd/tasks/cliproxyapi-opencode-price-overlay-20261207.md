# Ticket: apply the OpenCode price and limit overlay to the gateway routes

Repo: `cliproxy-stack` and `cliproxy-store` (the gateway stack domain), branch `dev`
Raised by: `pi-model-fit` (evidence and decisions domain)
Date: 2026-12-07
Status: ready for the stack session. Not applied from `pi-model-fit`.

## Why

Every `cliproxyapi/go/*` route currently advertises the `openai-compatibility` block defaults: **272K context, 16.4K output**, and **no price at all**. The gateway `/v1/models` response carries only `id`, `object`, `created`, `owned_by`.

The real values are published by OpenCode and are already captured as dated evidence, so the defect is a configuration gap, not a missing source:

| Route | Advertised today | Real value | Source |
|---|---|---|---|
| `go/deepseek-v4.1-flash` | 272K / 16.4K, no price | 1,000,000 / 384,000, $0.15 / $0.60 per 1M | official catalog |
| `go/kimi-k3` | 272K / 16.4K, no price | 1,048,576 / 1,048,576, $3 / $15 | official catalog |
| `go/beam-contributor` | 272K / 16.4K, no price | 1,048,576 / 131,072, $0 | official catalog |

Two consequences today: a model-fit decision made from a gateway row is wrong, and a role cannot be compared on cost because the gateway reports none.

## Scope

In scope:

1. Declare per-model `max-context-length` for every model in the `opencode-go` `openai-compatibility` block, from the overlay file.
2. Make the gateway expose the real context and output values on `/v1/models`.
3. Remove or replace the deprecated `beam-free` entry, which answers HTTP 410 `ModelDeprecated` with replacement `beam-contributor`.
4. Record, in the stack repository memory, which limits are declared and which are still defaulted.

Out of scope:

- Applying anything to Pi's live `models.json`. That is a separate, explicit decision; the overlay is a proposal.
- Changing credentials, `auth.json`, aliases, role `model:` values, or the gateway port.
- Adding the `opencode` Console catalog to the gateway. The Console catalog is a different billing domain.
- Any region-block work: `tinsel-alpha-free` is blocked upstream and geography is not a gateway setting.

## Inputs

- `pi-model-fit` `references/opencode-api/2026-12-06-models-overlay.json` - per-model `contextWindow`, `maxTokens`, `cost` for `opencode-go`, `cliproxyapi/go/*` and the Console catalog. Generated and trace-checked by `scripts/opencode-overlay.mjs`.
- `pi-model-fit` `references/opencode-api/2026-12-06-catalog.json` - the official snapshot the overlay derives from.
- `pi-model-fit` `references/opencode-api/2026-12-07-probes.md` - probe evidence: the catalog does not expose a per-model monthly usage or restricted-region block; the usage export is UTC-day only.
- `pi-model-fit` `references/opencode-apis.md` - the API map, including the documented `max-context-length` behaviour and the batch and usage-export surfaces.

## Steps

1. Read the overlay file and list the models currently declared in `cliproxy-store/config/config.yaml` under `api-keys.opencode-compatibility`. Confirm the two lists before editing.
2. Take a dated backup of the config file with `0600` preserved. The file holds a provider key in plaintext by design of the loader; never print it, never commit it.
3. Add `max-context-length` for every declared model. Leave a model out of the allowlist only when the overlay does not list it, and record the omission.
4. Decide the output ceiling: if the block format accepts only context, record that output stays defaulted and say so in memory. Do not invent a field name.
5. Replace `beam-free` with `beam-contributor`, or drop it. Never keep a route that answers 410.
6. Restart the container: the configuration is not hot-reloaded.
7. Verify with a read-only call to `/v1/models` that each `go/*` entry reports the new context value, and that the count matches the declared allowlist.
8. Record the result in the stack repository memory, including the models still on defaults.

## Acceptance criteria

| # | Check | Command | Pass condition |
|---|---|---|---|
| A1 | Config parses | gateway restart, then `curl -s -o /dev/null -w '%{http_code}' localhost:8317/v1/models` with the client key | `200` |
| A2 | Context declared | `curl -s -H "Authorization: Bearer $KEY" localhost:8317/v1/models` and inspect a model with a known value | `go/deepseek-v4.1-flash` reports `1000000`, not `272000` |
| A3 | Output ceiling | same response | either the real per-model value, or a memory note that the block cannot carry it |
| A4 | Deprecated route gone | same response | no `go/beam-free` entry |
| A5 | Count matches the allowlist | compare the response to the declared models | equal, with every difference named |
| A6 | No credential change | `git diff` on the config file | only `max-context-length` lines and the `beam-free`/`beam-contributor` swap |
| A7 | Backup exists | `ls -l` on the dated backup | present, `0600`, non-empty |
| A8 | Evidence recorded | stack repo memory | names the models still defaulted and the date of the overlay used |

A2 is the only check that proves the change; A1 alone does not, because the gateway answers 200 with defaults.

## Risks

- **Wrong field name.** If the block does not support `max-context-length`, the loader may ignore it silently and A2 keeps failing. Prove the field is honoured before declaring done; an ignored field is a documented failure, not a pass.
- **Allowlist drift.** The overlay derives from a catalog that changed 37 to 36 models within one day. Declare only models the block already routes; adding an upstream model is a separate decision with its own probe.
- **Plaintext key.** The config file stores the provider key. Any diff review must exclude it, and the backup inherits the secret.
- **Output ceiling.** Context and output are separate limits. Fixing context does not fix a 16.4K output cap, and a role with a 32K output floor can still fail.

## Definition of done

A2, A4, A5, A7 and A8 pass on the real gateway, the backup is dated and present, the stack memory records the remaining defaults, and `pi-model-fit` is told the outcome so the gateway row limits stop being reported as a defect.

## Directive for the stack session

```text
Lavora in cliproxy-stack / cliproxy-store sul ramo dev.

Obiettivo: le route cliproxyapi/go/* devono dichiarare i limiti reali per modello
invece dei default del blocco openai-compatibility (272K contesto, 16.4K output),
e la route deprecata go/beam-free deve sparire.

Input (leggi prima di toccare la config):
- pi-model-fit references/opencode-api/2026-12-06-models-overlay.json
- pi-model-fit references/opencode-api/2026-12-07-probes.md
- pi-model-fit references/opencode-apis.md

Regole:
- backup datato del config prima di ogni scrittura, permessi 0600 preservati;
- nessuna modifica a credenziali, key, auth.json, alias, ruoli o porte;
- nessuna scrittura su ~/.pi/agent/models.json: l'overlay e' una proposta;
- non aggiungere il catalogo Console (dominio di billing diverso);
- nessun lavoro sul blocco region di tinsel-alpha-free.

Passi: elenca i modelli dichiarati, aggiungi max-context-length per ciascuno,
sostituisci beam-free con beam-contributor, riavvia il container (la config non e'
hot-reloaded), verifica /v1/models.

Accettazione: deepseek-v4.1-flash riporta 1000000; niente go/beam-free; il conteggio
corrisponde all'allowlist; backup presente e 0600; nessuna riga di credenziale nel
diff; memoria del repo stack aggiornata con i modelli ancora sui default.

Riporta: comandi eseguiti, status code, modello per modello cosa riporta ora
/v1/models, e cio' che resta non verificato. Nessun push.
```

## Log

2026-12-07 applied in the gateway stack domain. The block is `api-keys.openai-compatibility`
with `name: "opencode-go"`, not `opencode-compatibility` as this ticket wrote it, and the
live config is `cliproxy-stack/data/cliproxy/gitstore/config/config.yaml`, not the
`cliproxy-store` workspace checkout, which was 306 diff lines behind and still held a
four-model allowlist.

What the probe changed about the ticket's premise: `/v1/models` without a query string
carries only `id`, `object`, `created`, `owned_by`, so it can never prove a limit. The
gateway exposes limits on `/v1/models?client_version=pi`, where `max-context-length`
becomes `context_window`. Before the change four models declared it and 35 did not, so Pi
saw 272000 for 35 of 39 routes.

Declared now: 37 of 38 routes carry `max-context-length` from
`references/opencode-api/2026-12-06-models-overlay.json`; `go/beam-free` is removed;
`go/hy4-preview` keeps the 272000 default because the official catalog publishes no
window for it. `max_tokens` is absent on every route and the block has no output-token
field, so the 16384 output default stands.

Verification after `docker restart cliproxy-stack-cli-proxy-api-1`: `/v1/models?client_version=pi`
answers 200 with 38 `go/*` routes, `go/deepseek-v4.1-flash` 1000000,
`go/kimi-k3` 1048576, `go/beam-contributor` 1048576, no `go/beam-free`, and a
`go/deepseek-v4.1-flash` chat completion answers 200. Pi needed
`~/.pi/agent/cliproxyapi-models.json` removed before `pi --list-models` reported the new
values, because the provider caches the catalog.

Evidence: backup `data/cliproxy/backups/20261207T155625Z/config.yaml` (0600), config
committed by the GitStore keeper as `cffa73e`, memory in `374a6ff` with ADR 0005.
Not verified: the output ceiling, any route added upstream after 2026-12-06, and whether
a Go Plus workspace exposes the per-model `go` block.
