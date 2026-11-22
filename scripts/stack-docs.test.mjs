import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { SOURCE_INDEX } from "./sources.mjs";
import { layers } from "./doctor.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const toolchain = readFileSync(join(root, "references/research-toolchain.md"), "utf8");
const playbook = readFileSync(join(root, "docs/adr/periodic-model-fit-playbook.md"), "utf8");

test("source registry fallback order names every non-HTTP research layer", () => {
  for (const id of ["crawl4ai", "scrape01", "agent-reach", "lightpanda", "browseros-authorized"]) {
    assert.ok(SOURCE_INDEX.refreshPolicy.fallbackOrder.includes(id), `missing fallback layer ${id}`);
  }
});

test("research toolchain and playbook document agent-reach and scrape01", () => {
  for (const text of [toolchain, playbook]) {
    assert.match(text, /Agent Reach/);
    assert.match(text, /Scrape01/);
  }
});

test("doctor layers used by the docs are the layers that exist", () => {
  const ids = new Set(layers.map((entry) => entry.id));
  assert.ok(ids.has("agent-reach"));
  assert.ok(ids.has("scrape01"));
  assert.ok(ids.has("bladebro"));
  assert.equal(layers.find((entry) => entry.id === "playwright-chromium").target, "http://127.0.0.1:3000/health");
});
