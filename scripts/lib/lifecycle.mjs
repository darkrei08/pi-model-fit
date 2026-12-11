// Per-model lifecycle derivation from dated catalog snapshots (Track F).
// Ladder from references/research/2026-12-11-cmiar-lifecycle.md:
// discovered -> enriched (provider/parameter index row) -> qualified
// (price evidence) -> candidate (benchmark evidence) -> validated
// (assigned to a role) -> active (routed). `degraded` (declared limits
// regressed while routed) and `quarantined` (protocol-incompatible on its
// only route) override the ladder. Route health and subscription
// exhaustion are separate axes and never inputs here.
export function deriveLifecycle({
  previous = [],
  current = [],
  indexedIds = new Set(),
  pricedIds = new Set(),
  benchmarkedIds = new Set(),
} = {}) {
  const prev = new Set(previous.map((r) => r.id).filter(Boolean));
  const curr = new Map(current.filter((r) => r.id).map((r) => [r.id, r]));
  const out = {};
  for (const [id, row] of curr) {
    if (row.quarantined) { out[id] = "quarantined"; continue; }
    if (row.limitsRegressed && row.routed) { out[id] = "degraded"; continue; }
    if (!prev.has(id) || !indexedIds.has(id)) { out[id] = "discovered"; continue; }
    if (!pricedIds.has(id)) { out[id] = "enriched"; continue; }
    if (!benchmarkedIds.has(id)) { out[id] = "qualified"; continue; }
    if (!row.assigned) { out[id] = "candidate"; continue; }
    out[id] = row.routed ? "active" : "validated";
  }
  for (const id of prev) if (!curr.has(id)) out[id] = "retired";
  return out;
}

export function lifecycleCounts(states = {}) {
  const counts = {};
  for (const s of Object.values(states)) counts[s] = (counts[s] ?? 0) + 1;
  return counts;
}
