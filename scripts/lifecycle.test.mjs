#!/usr/bin/env node
import assert from "node:assert/strict";
import test from "node:test";
import { deriveLifecycle, lifecycleCounts } from "./lib/lifecycle.mjs";

test("Track F: new model enters discovered, removed model retires, priced+benchmarked assigned validates", () => {
  const previous = [{ id: "a" }, { id: "b" }, { id: "c" }, { id: "gone" }];
  const current = [{ id: "a" }, { id: "b" }, { id: "c", assigned: true }, { id: "new-model" }];
  const states = deriveLifecycle({
    previous, current,
    pricedIds: new Set(["a", "c"]),
    benchmarkedIds: new Set(["c"]),
  });
  assert.equal(states["new-model"], "discovered");
  assert.equal(states.gone, "retired");
  assert.equal(states.b, "enriched"); // present before, no price evidence
  assert.equal(states.a, "qualified"); // priced, no benchmark
  assert.equal(states.c, "validated"); // benchmarked + assigned
  assert.deepEqual(lifecycleCounts(states), { qualified: 1, enriched: 1, validated: 1, discovered: 1, retired: 1 });
});

test("Track F: empty snapshots derive empty state, never throw", () => {
  assert.deepEqual(deriveLifecycle({}), {});
  assert.deepEqual(deriveLifecycle({ previous: [{ id: "x" }], current: [] }), { x: "retired" });
});
