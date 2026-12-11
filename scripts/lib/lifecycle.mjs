// Per-model lifecycle derivation from dated catalog snapshots (Track F).
// Pure function over snapshot rows {id, ...}: diff newest vs previous,
// classify each model. Route health and subscription exhaustion are
// separate axes and never inputs here.
export function deriveLifecycle({ previous = [], current = [], pricedIds = new Set(), benchmarkedIds = new Set() } = {}) {
  const prev = new Set(previous.map((r) => r.id).filter(Boolean));
  const curr = new Map(current.filter((r) => r.id).map((r) => [r.id, r]));
  const out = {};
  for (const [id, row] of curr) {
    if (!prev.has(id)) out[id] = "discovered";
    else if (!pricedIds.has(id)) out[id] = "enriched";
    else if (!benchmarkedIds.has(id)) out[id] = "qualified";
    else out[id] = row && row.assigned ? "validated" : "candidate";
  }
  for (const id of prev) if (!curr.has(id)) out[id] = "retired";
  return out;
}

export function lifecycleCounts(states = {}) {
  const counts = {};
  for (const s of Object.values(states)) counts[s] = (counts[s] ?? 0) + 1;
  return counts;
}
