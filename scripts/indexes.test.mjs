import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const root = new URL('../', import.meta.url);
const read = (path) => readFileSync(new URL(path, root), 'utf8');
const parse = (path) => JSON.parse(read(path));

test('parameter index has a stable schema and a complete parameter registry', () => {
  const index = parse('references/parameter-index.json');
  assert.equal(index.schemaVersion, 1);
  assert.equal(index.indexId, 'pi-model-fit-parameter-index');
  assert.ok(index.parameters.length >= 24);
  const ids = index.parameters.map((parameter) => parameter.id);
  assert.equal(new Set(ids).size, ids.length, 'parameter ids must be unique');
  for (const parameter of index.parameters) {
    for (const field of ['id', 'label', 'group', 'unit', 'sourceOfTruth', 'gate', 'refresh', 'comparability', 'unknownValue']) {
      assert.ok(parameter[field], `${parameter.id} is missing ${field}`);
    }
  }
  assert.match(read('references/parameter-index.md'), /## Parameters/);
});

test('source index uses permitted verification statuses and preserves partial-check caveat', () => {
  const index = parse('references/source-index.json');
  const permitted = new Set(['verified', 'partially_verified', 'unavailable', 'deployment_specific']);
  for (const source of index.sources) {
    assert.ok(permitted.has(source.verification?.status), `${source.id} has an invalid verification status`);
  }
  const benchmark = index.sources.find((source) => source.id === 'llmbenchmark-dataset');
  assert.equal(benchmark.verification.status, 'partially_verified');
  assert.match(benchmark.caveat, /Shape confirmed, full parse not performed/);
});

test('provider index covers every provider and plan family in scope', () => {
  const index = parse('references/provider-index.json');
  assert.equal(index.schemaVersion, 1);
  const ids = index.providers.map((provider) => provider.id);
  for (const id of ['cliproxyapi', 'opencode-go', 'openai-codex', 'google-antigravity', 'anthropic', 'zhipu-glm', 'deepseek']) {
    assert.ok(ids.includes(id), `missing provider ${id}`);
  }
  const tiers = new Set(index.providers.flatMap((provider) => provider.tiers ?? []));
  for (const tier of ['go', 'plus', 'pro', 'free', 'api']) {
    assert.ok(tiers.has(tier), `missing tier ${tier}`);
  }
  assert.match(read('references/provider-index.md'), /## Providers/);
});

test('comparison table cross-links both indexes and preserves evidence gates', () => {
  const table = read('references/comparison-table.md');
  assert.match(table, /parameter-index\.md/);
  assert.match(table, /provider-index\.md/);
  assert.match(table, /pi-listed/);
  assert.match(table, /remaining quota UNKNOWN|quota UNVERIFIED/);
  assert.match(table, /UNKNOWN/);
});
