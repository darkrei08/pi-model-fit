# Pi Model Fit benchmarks and SkillOpt evidence
Repository: `darkrei08/pi-model-fit`.
Scope: add historical model-fit comparison, deterministic internal benchmarks, and read-only SkillOpt evidence integration without changing credentials or routing defaults.

## Specs

1. **S1**: "devi analizzare i modelli attuali leggibili da cliproxyapi e dalle mei sottoscrizioni e cosa sconsiglianoonline e dai benchmark e dagli utenti online cosa dicono e quindi personalizzare i modelli e gli effort per mio setting di pi ext roles e per mio dotenv e per mia config locale"
2. **S2**: "devi mettere in paragone anceh i modelli precedenti almeno sino alla seconda versione precedente e metterli a paragone"
3. **S3**: "puoia nche rpogettare dei benckmarj inetrmi per capire corretttezza efficnza velocita consumo ecectera da impelkmnetare in pi model fit e pubblica tutto"
4. **S4**: "e skillopt da poter integarre come altre direttive ricercabili nelle nostre memorie"
5. **S5**: "per i singoli provider ... per avere la comprensione completa di scelta del modello dove e piu portato vantaggi e svantaggi eccetera anceh epr effort costo eccetera"

## Tasks

- T1 (S1-S5): Define a versioned evidence schema for exact routes, historical snapshots through two prior versions, provider/plan/quota gates, effort and context economics, benchmark results, and SkillOpt evidence. Route: design and implementation. Commit: one work-unit commit.
- T2 (S3): Add deterministic public benchmark seams for correctness, efficiency, latency, output consumption, context safety, and route evidence without sending inference or exposing secrets by default. Route: implementation and tests. Commit: same work unit unless independently reviewable.
- T3 (S2, S5): Add historical comparison over current and two prior local reports/snapshots, separating vendor claims, independent results, anecdotal discussion, and gateway observations. Route: implementation and report generation. Commit: same work unit.
- T4 (S4): Add read-only SkillOpt status/dry-run integration and a credentials-free memory directive export suitable for Engram/SkillOpt search, with explicit staging/no-adopt semantics. Route: implementation and tests. Commit: same work unit.
- T5 (S1-S5): Run focused tests, live inventory/report generation, SkillOpt mock dry-run, review gates, and publish the authorized branch/PR artifacts. Route: verification and delivery. Commit: recorded in Log.
- T6 (S1, S5): Make report recommendations fail closed to current Pi-listed routes instead of hardcoded unavailable candidates; preserve unknown entitlement/inference/quota states. Route: audit correction. Commit: same work unit if coherent.

## Log

L1: "devi analizzare i modelli attuali leggibili da cliproxyapi e dalle mei sottoscrizizoni e cosa socnfiglianoonline e dai beckmark e dagli utenti online cosa dicono e quindi eprosnalizzare i mdoelli e gli effort per mio setting di pi ext roles e per mio dotnev e per mia config locale"
L2: "devi mettere in paragone anceh i modelli precedenti almeno sino alla seconda versione precedente e metterli a paragone e capire cosa dice la gente ed ufficialmente e quali parametri sono necesari per pi model fit per avere la comprensione completa di scelta del modello dove e piu portato vantaggi e svantaggi eccetera anceh epr effort costo eccetera"
L3: "e skillopt da poter integarre come altre direttive ricercabili nelle nostre memorie"
L4: "puoia nche rpogettare dei benckmarj inetrmi per capire corretttezza efficnza velocita consumo ecectera da impelkmnetare in pi model fit e pubblica tutto"

2026-10-21: Design frozen before source implementation. The implementation remains read-only with respect to provider credentials, live aliases, role files, dotenv settings, and SkillOpt adoption. Catalog visibility, Pi listing, entitlement, inference, and quota are independent evidence gates. Historical comparison uses local dated reports/snapshots only; missing history is reported as UNVERIFIED.

2026-10-21: Implemented T1-T4 in `scripts/benchmark.mjs`, `scripts/history.mjs`, `scripts/skillopt.mjs`, and `scripts/report.mjs`, with README/SKILL updates and references for SkillOpt memory directives and Pi permission boundaries. Added deterministic tests in `scripts/benchmark.test.mjs`; full suite passed 10/10. Live static benchmark produced 25 routes: correctness PASS, context safety UNKNOWN for incomplete route metadata, inference/latency NOT RUN, quota UNKNOWN. History selected distinct prior dates 2026-10-19 and 2026-10-17. SkillOpt mock dry-run completed with baseline 0.0, candidate 0.0, gate reject, and no staged/adopted edits. Native review assessment was unassessable because the candidate includes untracked files and requires an explicit declaration; no native review was started. Pi permission state was documented without changing trust or settings.

2026-10-24: Audit proved `scripts/report.mjs` hardcodes Claude 5.5 recommendation/GGA routes that current `inventory.mjs` and `preflight.mjs` mark unavailable, and `chooseAvailable` falls back to an unavailable candidate. Official catalog metadata cannot prove entitlement, inference, or quota. T6 is authorized by the audit request: make recommendation selection fail closed to current Pi-listed routes without changing live config or provider state.

2026-10-24: T6 implemented in the work-unit commit at HEAD (`fix(model-fit): fail closed on unavailable recommendations`). `scripts/report.mjs` now selects only Pi-listed candidates, renders the live HA matrix, and marks missing routes UNVERIFIED. Added helper regression coverage and report `reports/2026-10-24-audit.md`; full Node test suite passed 11/11, syntax checks and diff checks passed, and explicit-path SkillOpt mock dry-run returned baseline=1, candidate=1, edits=[], adopted=false.
