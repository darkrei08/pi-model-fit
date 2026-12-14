# Parameter index

Canonical registry of the parameters used to compare model routes, prices, context budgets and subscription tiers. Machine-readable twin: [`parameter-index.json`](parameter-index.json). Source registry: [`source-index.md`](source-index.md).

Read this file before any model comparison. Every material cell in a report must name one id below plus a source id from the source index and one evidence gate. A missing value is written `UNKNOWN (reason)`, `not published` or `NOT RUN`; never left empty and never inferred.

## Parameters

| # | Id | Label | Unit | Source of truth | Gate | Unknown looks like |
|---:|---|---|---|---|---|---|
| 1 | `pi-route` | Pi route | provider/model | `pi --list-models` | pi-listed | UNNOTED (not listed by Pi) |
| 2 | `effort-level` | Effort in use | enum | alias resolution in `settings.json` | pi-listed | UNKNOWN (alias has no effort suffix) |
| 3 | `accepted-effort-levels` | Accepted effort levels | enum[] | `node scripts/catalog.mjs --json` | catalog-listed | UNKNOWN (catalog map empty) |
| 4 | `billing-domain` | Billing domain | enum | `node scripts/quota.mjs` | quota-verified | UNKNOWN (route not attributable) |
| 5 | `plan-tier` | Paying plan | enum | `node scripts/plan.mjs`, vendor page | quota-verified | UNKNOWN (not detectable locally) |
| 6 | `subscription-price-usd-month` | Subscription price | USD/month | vendor plan page | catalog-listed | not published |
| 7 | `five-hour-window` | 5-hour window | percent or enum | vendor plan page | quota-verified | not published |
| 8 | `weekly-window` | Weekly window | percent or enum | vendor plan page | quota-verified | not published |
| 9 | `monthly-allowance-usd` | Monthly allowance or exclusive-model equivalent | USD/month | vendor plan page | quota-verified | UNKNOWN (shared pool; model value is not additive) |
| 10 | `vendor-request-estimate` | Vendor request estimate | requests/window | vendor plan page | catalog-listed | UNKNOWN (no vendor estimate) |
| 11 | `price-input-per-mtok` | Price in / 1M | USD/1M | vendor pricing + `scripts/prices.mjs` | catalog-listed | UNKNOWN (no published API price) |
| 12 | `price-output-per-mtok` | Price out / 1M | USD/1M | vendor pricing + `scripts/prices.mjs` | catalog-listed | UNKNOWN (no published API price) |
| 13 | `cache-read-price` | Cached read / 1M | USD/1M | vendor pricing page | catalog-listed | UNKNOWN (no cache price published) |
| 14 | `cache-write-price` | Cached write / 1M | USD/1M | vendor pricing page | catalog-listed | UNKNOWN (no cache write price published) |
| 15 | `peak-offpeak-variant` | Peak / off-peak | object | vendor pricing page | catalog-listed | none published |
| 16 | `context-window` | Context window | tokens | `pi --list-models` + catalogs | pi-listed | UNKNOWN (no published limit) |
| 17 | `max-output-tokens` | Max output | tokens | `pi --list-models` + vendor model page | pi-listed | UNKNOWN (no separate output ceiling) |
| 18 | `decode-tokens-per-second` | Decode speed | tokens/s | `model-observations.json` | inference-verified | NOT RUN (no bounded probe) |
| 19 | `ttft-answer-seconds` | Time to first answer | seconds | `model-observations.json` | inference-verified | NOT RUN (no bounded probe) |
| 20 | `coding-index` | Coding index / TB / Vibe | score | observations + benchmark | catalog-listed | UNKNOWN (no task-matched score) |
| 21 | `intelligence-index` | Intelligence index | score | observations + benchmark | catalog-listed | UNKNOWN (no comparable score) |
| 22 | `retention-and-training` | Retention / training use | days + enum | vendor privacy terms | catalog-listed | UNKNOWN (vendor terms not read) |
| 23 | `evidence-state` | Four-gate evidence state | enum set | derived | pi-listed | UNVERIFIED |
| 24 | `provenance` | Source id, URL, date, confidence | object | `source-index.json` | pi-listed | UNKNOWN (source must be indexed before use) |

## Evidence rules

- **E1** One gate per cell: `pi-listed`, `entitled`, `inference-verified`, `quota-verified`. A success promotes exactly one gate.
- **E2** Every value cites an `evidenceSourceIds` entry that exists in `source-index.json`. An unindexed URL is a defect.
- **E3** `UNKNOWN`, `not published` and `UNVERIFIED` with a reason beat an inferred number. An empty cell is a defect.
- **E4** Quotas and prices never substitute. No allowance-to-token conversion without a vendor formula. OpenCode Go model dollar figures are exclusive-use equivalents within one shared pool and must never be summed.
- **E5** Vendor request estimates carry "vendor estimate, not quota" plus the assumed request shape.
- **E6** Route caps are not vendor limits; record both when they disagree.
- **E7** Benchmark cells carry index version, effort, filter state and capture date. Disputed values stay paired, never averaged.
- **E8** Time-bound prices require `validUntil`; expired cells revert to list price.
- **E9** Peak/off-peak cells require UTC window, workday scope and holiday exclusion when published.
- **E10** No tokens, keys, OAuth material or authenticated bodies in this index.
- **E11** Prices and allowances refresh every run; benchmarks every report; methodology on change.
- **E12** Any loader must reuse `refreshPolicy.fallbackOrder` verbatim, because `scripts/stack-docs.test.mjs` asserts those layer ids.

## Cell pattern

```text
value [src:<source-id>] <gate>
$100/mo [src:opencode-go-pricing-and-plans] quota-verified
UNKNOWN (vendor does not publish a token quota)
```
