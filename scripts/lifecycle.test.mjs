#!/usr/bin/env node
import assert from "node:assert/strict";
import test from "node:test";
import { deriveLifecycle, lifecycleCounts } from "./lib/lifecycle.mjs";

const indexed = new Set(["enriched-m", "qualified-m", "candidate-m", "validated-m", "active-m", "degraded-m", "quarantined-m"]);
const priced = new Set(["qualified-m", "candidate-m", "validated-m", "active-m", "degraded-m", "quarantined-m"]);
const benchmarked = new Set(["candidate-m", "validated-m", "active-m", "degraded-m", "quarantined-m"]);

test("Track F ladder: discovered -> enriched -> qualified -> candidate -> validated -> active; retired; overrides", () => {
  const previous = [
    { id: "indexed-new" }, { id: "enriched-m" }, { id: "qualified-m" }, { id: "candidate-m" },
    { id: "validated-m" }, { id: "active-m" }, { id: "degraded-m" }, { id: "quarantined-m" }, { id: "gone" },
  ];
  const current = [
    { id: "new-m" }, // absent from previous -> discovered
    { id: "indexed-new" }, // in previous + indexed, but no price -> enriched
    { id: "enriched-m" }, // indexed, no price -> enriched
    { id: "qualified-m" }, // indexed + priced, no benchmark -> qualified
    { id: "candidate-m" }, // + benchmark, unassigned -> candidate
    { id: "validated-m", assigned: true }, // assigned, not routed -> validated
    { id: "active-m", assigned: true, routed: true }, // routed -> active
    { id: "degraded-m", assigned: true, routed: true, limitsRegressed: true }, // override
    { id: "quarantined-m", quarantined: true }, // override wins over ladder
  ];
  const states = deriveLifecycle({
    previous, current,
    indexedIds: new Set([...indexed, "indexed-new"]),
    pricedIds: priced,
    benchmarkedIds: benchmarked,
  });
  assert.equal(states["new-m"], "discovered");
  assert.equal(states["indexed-new"], "enriched");
  assert.equal(states["enriched-m"], "enriched");
  assert.equal(states["qualified-m"], "qualified");
  assert.equal(states["candidate-m"], "candidate");
  assert.equal(states["validated-m"], "validated");
  assert.equal(states["active-m"], "active");
  assert.equal(states["degraded-m"], "degraded");
  assert.equal(states["quarantined-m"], "quarantined");
  assert.equal(states.gone, "retired");
  assert.deepEqual(lifecycleCounts(states), {
    discovered: 1, enriched: 2, qualified: 1, candidate: 1,
    validated: 1, active: 1, degraded: 1, quarantined: 1, retired: 1,
  });
});

test("Track F: absent from index stays discovered even when priced (index gates enriched)", () => {
  const states = deriveLifecycle({
    previous: [{ id: "x" }], current: [{ id: "x" }],
    pricedIds: new Set(["x"]), benchmarkedIds: new Set(["x"]),
  });
  assert.equal(states.x, "discovered");
});

test("Track F: empty snapshots derive empty state, never throw", () => {
  assert.deepEqual(deriveLifecycle({}), {});
  assert.deepEqual(deriveLifecycle({ previous: [{ id: "x" }], current: [] }), { x: "retired" });
});
