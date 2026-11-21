# Modelli Google nuovi e quote degli abbonamenti (2026-11-21)

Stato di partenza: quattro ruoli di controllo su `cliproxyapi/gemini-3.8-flash-high`, tetto di compaction 276.000 token, piani OpenAI ~23 €, OpenCode Go ~10 €, Google Pro e free/Antigravity. Nessun commit, nessun `--no-verify`, `ha.json` live non toccato.

## 1. Modelli Google: cosa espone davvero il gateway

Il catalogo del gateway (`GET /v1/models` con la chiave locale) elenca sei modelli Google, tutti già abilitati in Pi: `gemini-3-flash`, `gemini-3.1-flash-image`, `gemini-3.1-flash-lite`, `gemini-3.5-flash-lite`, `gemini-3.8-flash-high`, `gemini-3.8-flash-tiered`.

Probe eseguite (autorizzate), prompt minimo e prompt di review, `max_tokens` 32 e 600:

| Route | Esito | Latenza | Token osservati |
|---|---|---:|---|
| `gemini-3.8-flash-high` | 200 | 3,2 s / 5,3 s | 85 totali (76 reasoning) / 61+214 (183 reasoning) |
| `gemini-3.8-flash-tiered` | 200 | 5,9 s / 5,0 s | 76 (67 reasoning) / 61+212 (190 reasoning) |
| `gemini-3-flash` | 200 | 1,4 s | 9 |
| `gemini-3.5-flash-lite` | 200 | 2,6 s | 10 |
| `gemini-3.1-flash-lite` | 200 | 1,2 s | 9 |
| `gemini-3.1-flash-image` | 200 | 1,7 s | 9 |
| `gemini-4-carbon` | **400 `model_not_found`** | 0,0 s | — |
| `gemini-4-neon` | **400 `model_not_found`** | 0,0 s | — |
| `gemini-4-hydrogen` | **400 `model_not_found`** | 0,0 s | — |

I Gemini 4 che vedi nel piano (Hydrogen = uso quotidiano, Neon = analisi, Carbon = codice, con selettore di ragionamento e "Auto") esistono nel prodotto Google ma **non sono registrati nel gateway**: il servizio risponde `unknown provider for model`. Per la documentazione Google (VENDOR, `ai.google.dev/gemini-api/docs/choosing-a-model`) hanno 1M di contesto, 64K–1M di output e thinking da `low` a `xhigh`; per il gateway sono UNKNOWN finché non vengono registrati.

Nota di nomenclatura: `gemini-3.8-flash-high` e `-tiered` sono alias del gateway, non id pubblici. Google documenta `gemini-3.8-flash` (1M / 64K, thinking low/medium/high, nessun `minimal`). Quindi gli alias locali funzionano, ma non vanno citati come modelli del vendor.

Nessuna inferenza è stata eseguita sui Gemini 4: non esistono nel catalogo, e inventare l'id sarebbe fuori vincolo.

## 2. Stato di CLIProxyAPI e keeper

| Componente | Fatto osservato | Metodo |
|---|---|---|
| CLIProxyAPI | `v8.0.77`, commit `a5e8f69`, build `2026-11-17T22:19:15Z` | `docker exec … CLIProxyAPI --version` |
| Immagine CPA | `eceasy/cli-proxy-api:latest`, container creato `2026-11-18` | `docker inspect` |
| Keeper | `cpa-usage-keeper:local`, immagine costruita `2026-10-31` | `docker inspect` |
| Keeper runtime | porta 8080, Postgres, `CPA_BASE_URL=http://cli-proxy-api:8317` | `docker inspect` env + port |
| Plugin gateway | `keeper-v0.1.1.so` montato in `/CLIProxyAPI/plugins/linux/amd64` | `docker exec ls` |
| API keeper | solo SPA: `/api/health`, `/api/quota`, `/api/usage`, `/api/stats` rispondono 404; `/` restituisce l'HTML dell'app | `curl` |
| Controllo quote | nessuna funzione di blocco o throttling trovata: il keeper registra consumi, il gateway espone solo `429 model_cooldown` a valle | ispezione endpoint + probe |
| Auto-scelta modello | non presente: la scelta resta negli alias `pi-ext-roles` e nei gruppi HA | ispezione config |
| Aggiornamento immagini | nessun pull né riavvio eseguito | fuori scope dichiarato |

Conclusione operativa: il gateway è aggiornato al 17 novembre e non conosce i Gemini 4 rilasciati dal 18; l'unico modo corretto per aggiungerli è aggiornare l'immagine CPA (proposta, non eseguita). Keeper misura, non governa.

## 3. Matrice per piano

Legenda: **V** = dichiarazione del vendor con URL, **I** = evidenza indipendente, **U** = UNKNOWN/non pubblicato.

| Piano | Prezzo | Modello d'uso | Finestre | Contesto / output | Thinking | Token ottenibili | Fonte |
|---|---|---|---|---|---|---|---|
| OpenAI ChatGPT Plus (usato da Codex) | 20 $/mese, EUR U | allowance inclusa, crediti oltre | 5h + settimanale | 256K finestra GPT Reasoning (Plus) | sì | **U** (range messaggi per modello, non token) | V help.openai.com/articles/6950777; V chatgpt.com/codex/pricing |
| OpenAI Pro 100/200/500 | 100 / 200 / 500 $/mese | allowance maggiore, Pro 100+ senza finestra 5h | settimanale (100+) | 400K (Pro) | sì, Fast 2,5x e Ultrafast 8x consumi | **U** | V help.openai.com/articles/9793128 |
| Claude Pro | 20 $/mese (17 $ annuale) | pool unico chat + Claude Code | 5h + settimanale | fino a 1M secondo modello | sì | **U** | V claude.com/pricing |
| Claude Max | 100 $/mese | 5x Pro + 100 $ crediti API | 5h + settimanale | idem | sì | **U** | V claude.com/pricing |
| Claude Ultra | 200 $/mese | 10x Pro settimanale, senza 5h per account verificati | settimanale | idem | sì | **U** | V claude.com/pricing |
| Claude API (Sonnet 4.6 / Opus 4.6) | 3/15 e 5/25 $ per MTok | a consumo | nessuna | Sonnet 1M/128K, Opus 1M/128K (V) | sì | illimitato a consumo | V platform.claude.com/docs/en/about-claude/pricing |
| OpenCode Go | 10 $/mese (Go Plus 40 $) | allowance USD per modello, condivisa | 5h = 20%, settimana = 50%, mese 100% | per modello U | sì | DeepSeek V4.1 Flash 100 $/mese; GPT-6 Luna, Kimi, Grok 15 $; GLM-5.3 500 $ promo | V opencode.ai/docs/console/go |
| Google AI Plus | 4,99 $/4,99 € | moltiplicatori qualitativi | non pubblicate | 1M sui modelli Flash | sì | **U** | V one.google.com/about/google-ai-plans |
| Google AI Pro | 19,99 $/21,99 € | "4x" limiti | 5h + settimanale (Antigravity) | 1M / 64K | sì | **U** (work-based) | V one.google.com/about/google-ai-plans; V antigravity.google/docs/plans |
| Google AI Ultra | da 99,99 $/99,99 € | quota massima | 5h + settimanale | 1M / 64K | sì | **U** | V antigravity.google/pricing |
| Antigravity free | 0 $ | quota agente settimanale | settimanale | Gemini 3.8 Flash, Claude Sonnet/Opus 4.6, GPT-OSS-120b | sì | **U**, "work-based" | V antigravity.google/pricing |
| Gemini API (3.8 Flash) | 0,75/3,75 $ per MTok fino al 31-12-2026, poi 1,50/7,50 | a consumo | nessuna | 1M / 64K | sì | a consumo | V ai.google.dev/gemini-api/docs/pricing |

Regola mantenuta: un allowance in dollari non diventa mai un numero di token. Le celle che il vendor non pubblica restano **U**.

Consumo misurato oggi sul campo (evidenza locale, non vendor): una review di 61 token di input su `gemini-3.8-flash-high` ha prodotto 214 token di output, di cui 183 di ragionamento, in 5,3 s. Su `gemini-3.8-flash-tiered`, 212 output con 190 di ragionamento. `gpt-6.2-sol` ha risposto `429 model_cooldown · usage_limit_reached`; `claude-sonnet-4-6` ha risposto 200 con 48 token in 2,9 s; `deepseek-v4.1-flash` 200 con 103 token in 0,8 s.

## 4. Matrice canonica aggiornata

Applicata ora (backup datati, locale e dotenv identici):

| Ruolo | Route | Effort | Piano / dominio | Motivazione |
|---|---|---|---|---|
| developer, qa, tests-expert, debugger, data-engineer, architect | `cliproxyapi/claude-sonnet-4-6:off` | off (nessun thinking nel gateway) | anthropic via gateway, piano **U** | Codex è esaurito (429), Claude risponde 200; 200K contesto e 64K output superano il floor di authoring |
| researcher, market-researcher, marketing-strategist, release, sre | `cliproxyapi/gemini-3.8-flash-high:medium` | medium | google-antigravity (8 account, free/Pro) | contesto 1M per ricerche e log, reasoning attivo, effort minimo che ragiona |
| scout | `cliproxyapi/deepseek-v4.1-flash:high` | high | opencode-go, allowance 100 $/mese | route più veloce misurata (0,8 s) e allowance pubblicata |
| companion, summarizer, technical-writer | `cliproxyapi/gemini-3.5-flash-lite:low` | low | google-antigravity | costo e latenza minimi per testi brevi |
| product-designer, visual-designer | `cliproxyapi/claude-sonnet-4-6:off` | off | anthropic via gateway | immagini supportate e stessa famiglia degli autori |
| reviewer, oracle, security | `cliproxyapi/gemini-3.8-flash-high:high` | high | google-antigravity | vedi sezione 5 |
| verifier | `cliproxyapi/gemini-3.8-flash-high:medium` | medium | google-antigravity | vedi sezione 5 |

Ogni ruolo ha route, effort e piano. Nessuna cella vuota.

## 5. Proposte per i quattro ruoli di controllo

Restano come sono: nessuna modifica applicata in questa tornata, come richiesto.

| Ruolo | Proposta | Floor superato | Perché |
|---|---|---|---|
| reviewer | `cliproxyapi/gemini-3.8-flash-high:high` (conferma) | 1M contesto, 65,5K output, thinking sì | famiglia diversa dagli autori (ora Claude), 200 misurato oggi |
| oracle | `cliproxyapi/gemini-3.8-flash-high:high` (conferma) | idem | resta distinto da reviewer per prompt e responsabilità, stesso modello per contenere i costi |
| security | `cliproxyapi/gemini-3.8-flash-high:high` (conferma) | idem | analisi trust-boundary con reasoning alto |
| verifier | `cliproxyapi/gemini-3.8-flash-high:medium` (conferma) | 1M / 65,5K / thinking sì | controlli limitati, meno work-unit Antigravity |

Alternativa da valutare quando il gateway registrerà i Gemini 4: `reviewer`/`oracle` su `gemini-4-carbon` (codice, 1M/64K–1M, thinking low..xhigh secondo il vendor) e `verifier` su `gemini-4-hydrogen`, mantenendo il floor 200K/32K/thinking. Non applicabile oggi: il gateway risponde `model_not_found`.

Rischio dichiarato: reviewer e verifier condividono lo stesso dominio Antigravity; un 429 su quell'account fa scattare il failover verso Codex nel gruppo `reviewer`, e la revisione tornerebbe sulla famiglia OpenAI. Il gruppo HA è ordinato e questo passaggio è esplicito.

## 6. File modificati, backup, comandi

| File | Backup |
|---|---|
| `/root/.pi/agent/pi-ext-roles/settings.json` | `settings.json.2026-11-21.bak` (già esistente, conservato) |
| `/root/git/personale/dotenv/pi/agent/pi-ext-roles/settings.json` | `settings.json.2026-11-21.bak` (conservato) |
| `/root/git/personale/dotenv/pi/agent/ha-failover.example.json` | `ha-failover.example.json.2026-11-21.bak` (conservato) |
| `/root/git/personale/dotenv/check-config.sh` | `check-config.sh.2026-11-21.bak` |
| `/root/git/personale/dotenv/README.md` | `README.md.2026-11-21.bak` |
| `/root/git/personale/dotenv/REVIEW_RULES.md` | `REVIEW_RULES.md.2026-11-21.bak` |
| `/root/git/personale/pi.dev/pi-model-fit/references/plan-quota-matrix.md` | `plan-quota-matrix.md.2026-11-21.bak` |
| `/root/git/personale/pi.dev/pi-model-fit/references/comparison-canon.md` | `comparison-canon.md.2026-11-21.bak` (conservato) |
| Test aggiornati: `dotenv/tests/medium-effort-policy.test.mjs`, `dotenv/pi/agent/extensions/pi-ha-bootstrap.test.mjs`, `pi-model-fit/scripts/report.test.mjs` | nessun backup: file tracciati in Git |
| `pi-model-fit/reports/2026-11-21.md` | rigenerato |

Esiti dei check:

| Check | Esito |
|---|---|
| `jq` parse dei sei file di configurazione | 0 |
| `preflight --json --refresh` | 0 |
| `inventory` | 0, 21/21 ruoli `available=true` |
| `matrix --table --aliases` | 0 |
| `dotenv/check-config.sh` | 0, `config check passed` |
| suite `dotenv` | 92/92 |
| `tests/role-tool-policy.sh` | 0 |
| suite `pi-model-fit` | 81/81 |
| `scripts/report.mjs` | 0 |
| blocchi `modelAliases` locale ↔ dotenv | identici |

## 7. UNKNOWN e decisioni tue

- **UNKNOWN**: quota numerica di OpenAI Plus/Pro, Claude Pro/Max/Ultra, Google AI Plus/Pro/Ultra e Antigravity; contesto/output per modello di OpenAI e Claude; allowance OpenCode Go per modello oltre le righe lette; piano reale dell'account Anthropic usato dal gateway.
- **Non applicabile oggi**: i Gemini 4 (Carbon, Neon, Hydrogen) non sono registrati nel gateway; servono un aggiornamento dell'immagine CLIProxyAPI e un riavvio, che non ho eseguito.
- **Decisioni**: (a) autorizzare l'aggiornamento di CLIProxyAPI per esporre i Gemini 4; (b) confermare i quattro ruoli di controllo su Gemini 3.8 o spostarli sui Gemini 4 appena disponibili; (c) decidere se gli autori restano su Claude o tornano su Codex quando la quota si rinnova; (d) allineare `ha.json` live al nuovo ordine del template; (e) autorizzare una review GGA sullo staged, che oggi è anche la prova che il gate funziona.
