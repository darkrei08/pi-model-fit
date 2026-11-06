# model-fit: terminal rendering and plan-window fit

Goal: make every model-fit table readable in a narrow Herdr pane without depending on
scrolling, and make each route's plan, published token window and observed draw visible in
the same view. Read only until `## Log` when executing a task.

## Specs

- S1: "noon si vede correttamenet impaginazione se scorro si compirem" — a rendered table must
  never exceed the terminal width; a column that does not fit is dropped or truncated, never
  allowed to wrap. Prose wraps on word boundaries only.
- S2: "non scolla down o up" — the pager must accept arrows, `j`/`k`, `space`/`b`, and
  `n`/`p`, and show `page i/n` in its footer.
- S3: "deve capire anche quale tipo di sottoscriizone dia bbonamento viene letto e capire come
  emtchare al meglio le disponiblita di token mensili settimanali e giornalieire e x 5 h" — the
  usage view must show, per model, the observed tokens in the last 5h, day, week and month, the
  billing domain that pays, the plan detected for it, and the published window it is measured
  against. A published dollar window may be compared to observed cost; an opaque plan's window
  is reported as opaque, never as a percentage.
- S4: "capire quale modello ed effert sonoa datatti per i ruoli" — the role matrix keeps its
  per-role route and effort, and gains the observed 5h draw for that route so a chokepoint is
  visible next to the role that spends it.
- S5: "riscrivi melgio i comandi cnon si capiscono" — every slash command description fits a
  short palette line; no description longer than 70 characters.
- S6: No new provider calls, no credential reads beyond the existing plan detection, and no
  write outside this repository. Effort is not recorded in session logs: it is reported as
  `not recorded`, never inferred from the model name.

## Tasks

| ID | Spec | Route | Commit |
|---|---|---|---|
| T1 | S1 | inline | `scripts/lib/table.mjs` placeholder: priority drop, `max` cap, ellipsis truncation, `wrapWords`, `terminalWidth` |
| T2 | S1 | inline | matrix, quota, inventory, doctor render through the fitter and accept `--width` |
| T3 | S3, S4 | inline | `scripts/usage.mjs` aggregates the local Pi session logs per route and per 5h/day/week/month window |
| T4 | S3, S4 | inline | `planFit` compares dollars against the published window; an opaque plan stays opaque |
| T5 | S2, S5 | inline | pager clips table rows, wraps prose, pages with arrows/j/k/space/b, footer `page i/n`; descriptions shortened |
| T6 | S1-S6 | inline | 52 tests green; README, SKILL and this document updated |

## Log

L1 (verbatim): "poi pi model fit deve capire anche quale tipo di sottosriizone dia bbonamento
viene letto e capire come emtchare al meglio le disponiblita di token mensili settimanali e
giornalieire e x 5 h e capire quale modello ed effert sonoa datatti per i ruoli - noon si vede
correttamenet impaginazione se scorro si compirem ... - renderlo markfow o adatto per herder ui
via terminale e putroppo si comprire ... - non scolla down o up - riscrivi melgio i comandi cnon
si capiscono"

L2 (evidence): Pi session logs at `~/.pi/agent/sessions/**/*.jsonl` record, per assistant
message, `provider`, `model` and `usage.{input,output,cacheRead,cacheWrite,reasoning,totalTokens}`
plus `cost.total`. That is the only honest local source of observed draw; `ccusage` is installed
(20.0.26) but the extension contract here is a self-contained script with no new dependency.

L3 (measured, 2026-11-06): last 7 days, 26 session files, 6167 assistant messages.
`opencode-go` drew $8.04 of its $50 weekly window and of its $100 monthly window;
`openai-codex` (plan `plus`, no published quota) drew 198.21M tokens in the week, reported as
opaque. Rendered widths: matrix saturates at the requested width (100/80/60/45 all fit), doctor
and inventory fit, quota fits. 52 tests pass.

L4 (not verified): the interactive pager was exercised only through its `layout` function
(node --experimental-strip-types), not through a live `/reload` and key press.
