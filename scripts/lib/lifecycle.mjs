// Per-model lifecycle derivation from dated catalog snapshots (Track F,
// wave-3 Track 4 conditions). Ladder, each rung an explicit evidence set:
// discovered -> enriched (indexed AND context known) -> qualified
// (priced AND capability/protocol/context/effort verified when capableIds
// is supplied) -> candidate (benchmark evidence) -> validated (replay /
// acceptance evidence in validatedIds when supplied, else assignment) ->
// active (routed AND approved promotion when approvedIds is supplied).
// `degraded` (declared limits regressed while routed) and `quarantined`
// (protocol-incompatible on its only route) override the ladder. Retired
// requires confirmed removal when confirmedRemovedIds is supplied; a
// transient catalog absence alone never retires (state stays absent from
// the map, counted separately by callers). Route health and subscription
// exhaustion are separate axes and never inputs here. Pricing alone never
// qualifies; assignment alone never validates.
export function deriveLifecycle({
  previous = [],
  current = [],
  indexedIds = new Set(),
  pricedIds = new Set(),
  benchmarkedIds = new Set(),
  capableIds = undefined,
  validatedIds = undefined,
  approvedIds = undefined,
  confirmedRemovedIds = undefined,
  contextKnownIds = undefined,
} = {}) {
  const detailed = deriveLifecycleDetailed({ previous, current, indexedIds, pricedIds, benchmarkedIds, capableIds, validatedIds, approvedIds, confirmedRemovedIds, contextKnownIds });
  const out = {};
  for (const [id, d] of Object.entries(detailed)) out[id] = d.state;
  return out;
}

export function deriveLifecycleDetailed({
  previous = [],
  current = [],
  indexedIds = new Set(),
  pricedIds = new Set(),
  benchmarkedIds = new Set(),
  capableIds = undefined,
  validatedIds = undefined,
  approvedIds = undefined,
  confirmedRemovedIds = undefined,
  contextKnownIds = undefined,
} = {}) {
  const has = (set, id) => set != null && typeof set.has === "function" ? set.has(id) : false;
  const prev = new Set(previous.map((r) => r.id).filter(Boolean));
  const curr = new Map(current.filter((r) => r.id).map((r) => [r.id, r]));
  const out = {};
  const put = (id, state, reason, provenance) => { out[id] = { state, reason, provenance: provenance ?? {} }; };
  for (const [id, row] of curr) {
    if (row.quarantined) { put(id, "quarantined", "protocol-incompatible on its only route", { override: true }); continue; }
    if (row.limitsRegressed && row.routed) { put(id, "degraded", "declared limits regressed while routed", { override: true }); continue; }
    if (!prev.has(id) || !has(indexedIds, id)) { put(id, "discovered", !prev.has(id) ? "absent from previous snapshot" : "absent from provider/parameter index", { indexed: has(indexedIds, id), inPrevious: prev.has(id) }); continue; }
    const contextOk = contextKnownIds === undefined ? true : has(contextKnownIds, id);
    if (!contextOk) { put(id, "discovered", "indexed but context window unproven", { indexed: true, contextKnown: false }); continue; }
    if (!has(pricedIds, id)) { put(id, "enriched", "indexed, context known, no price evidence", { indexed: true }); continue; }
    if (capableIds !== undefined && !has(capableIds, id)) { put(id, "enriched", "priced but capabilities/protocol/context/effort unverified; pricing alone never qualifies", { priced: true, capable: false }); continue; }
    if (!has(benchmarkedIds, id)) { put(id, "qualified", "price (+capability when supplied) verified, no benchmark evidence", { priced: true, capable: capableIds === undefined ? null : has(capableIds, id) }); continue; }
    const validated = validatedIds !== undefined ? has(validatedIds, id) : Boolean(row.assigned);
    if (!validated) { put(id, "candidate", validatedIds !== undefined ? "benchmarked but no replay/acceptance evidence" : "benchmarked, unassigned", { benchmarked: true }); continue; }
    const approved = approvedIds !== undefined ? has(approvedIds, id) : true;
    const routed = Boolean(row.routed);
    if (routed && approved) put(id, "active", "validated, routed, promotion approved", { validated: true, routed, approved });
    else put(id, "validated", !approved ? "validated but promotion not approved" : "validated (replay/acceptance evidence), not routed", { validated: true, routed, approved });
  }
  for (const id of prev) if (!curr.has(id)) {
    if (confirmedRemovedIds !== undefined) {
      if (has(confirmedRemovedIds, id)) put(id, "retired", "confirmed removal from catalog", { confirmedRemoved: true });
    } else put(id, "retired", "absent from current snapshot (legacy: no confirmation set supplied)", { confirmedRemoved: null });
  }
  return out;
}

export function lifecycleCounts(states = {}) {
  const counts = {};
  for (const s of Object.values(states)) counts[s] = (counts[s] ?? 0) + 1;
  return counts;
}
