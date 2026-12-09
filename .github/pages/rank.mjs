// The flash card ranks only routes that were measured here. A route with no local run has
// no rank: listing order and a published price are not evidence of quality.
//
// Order is fixed and documented on the page: passes, then the independent benchmark score, then median
// latency, then cost. No weights, so anyone can recompute the top three from the table.

export function rankMeasured(routes, limit = 3) {
  return routes
    .filter((row) => row.benchmark)
    .sort((a, b) =>
      (b.benchmark.passes ?? 0) - (a.benchmark.passes ?? 0)
      || (b.community?.solvedPct ?? -1) - (a.community?.solvedPct ?? -1)
      || (a.benchmark.median_sec ?? Number.POSITIVE_INFINITY) - (b.benchmark.median_sec ?? Number.POSITIVE_INFINITY)
      || (a.benchmark.total_cost ?? Number.POSITIVE_INFINITY) - (b.benchmark.total_cost ?? Number.POSITIVE_INFINITY)
      || a.route.localeCompare(b.route))
    .slice(0, limit);
}

// Why this route is on the card, in the same order the ranking used.
export function rankReason(row) {
  const reasons = [`${row.benchmark.passes}/4 tasks`];
  if (row.community?.solvedPct !== null && row.community?.solvedPct !== undefined) {
    reasons.push(`${row.community.solvedPct.toFixed(1)}% independent benchmark`);
  }
  if (row.benchmark.median_sec !== null && row.benchmark.median_sec !== undefined) {
    reasons.push(`${row.benchmark.median_sec}s median`);
  }
  if (row.cost) reasons.push(row.cost.input === 0 && row.cost.output === 0 ? "free" : `$${row.cost.input}/1M in`);
  return reasons.join(" · ");
}
