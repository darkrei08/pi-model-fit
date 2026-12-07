import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import test from "node:test";

const skill = readFileSync(new URL("../SKILL.md", import.meta.url), "utf8");
const frontmatter = skill.match(/^---\n([\s\S]*?)\n---\n/)?.[1] ?? "";
const description = frontmatter.match(/^description:\s*"([^"]*)"/m)?.[1] ?? "";

// Pi rejects a description over 1024 characters; this budget is tighter on purpose.
const MAX_DESCRIPTION = 500;
const MIN_DESCRIPTION = 80;

const requiredSections = [
  "## Activation Contract",
  "## Plan Inventory Gate",
  "## Route Evidence Model",
  "## Steps",
  "## Terminal rendering contract",
  "## Research and scraping tool hierarchy",
  "## Hard Rules",
];

test("frontmatter declares the skill name and a bounded routing description", () => {
  assert.match(frontmatter, /^name:\s*pi-model-fit$/m);
  assert.ok(description.length >= MIN_DESCRIPTION, `description is ${description.length} characters, needs at least ${MIN_DESCRIPTION}`);
  assert.ok(description.length <= MAX_DESCRIPTION, `description is ${description.length} characters, allowed at most ${MAX_DESCRIPTION}`);
  assert.match(description, /Trigger:/);
  assert.doesNotMatch(description, /\n/);
});

test("SKILL.md keeps every section the workflows rely on, in order", () => {
  const positions = requiredSections.map((section) => ({ section, at: skill.indexOf(`\n${section}\n`) }));
  for (const { section, at } of positions) assert.ok(at >= 0, `missing section ${section}`);
  const ordered = [...positions].sort((left, right) => left.at - right.at).map(({ section }) => section);
  assert.deepEqual(ordered, requiredSections);
});

test("the skill separates doctor liveness from capability, with the three real probes", () => {
  const section = skill.slice(skill.indexOf("\n## Research and scraping tool hierarchy\n"));
  assert.match(section, /POST \/md/);
  assert.match(section, /POST \/scrape/);
  assert.match(section, /GET \/api\/summary/);
  assert.match(section, /CRAWL4AI_API_TOKEN/);
  assert.match(section, /never print the (token|credential)/i);
});

test("the skill names the SkillOpt evidence record it emits", () => {
  assert.match(skill, /scripts\/skillopt-evidence\.json/);
});

test("every script the skill tells an agent to run exists", () => {
  const referenced = new Set([...skill.matchAll(/node (scripts\/[\w.-]+\.mjs)/g)].map((match) => match[1]));
  assert.ok(referenced.size >= 5, "expected the skill to reference its scripts");
  for (const script of referenced) {
    assert.ok(readFileSync(new URL(`../${script}`, import.meta.url), "utf8").length > 0, `missing ${script}`);
  }
});

// Two layouts for the same spec is how 20 mirrored specs drifted from their flat originals.
test("odd/ keeps one flat layout", () => {
  const root = new URL("../odd/", import.meta.url);
  const mirrored = readdirSync(root, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && entry.name !== "tasks")
    .filter((entry) => readdirSync(new URL(`${entry.name}/`, root)).includes("tasks"))
    .map((entry) => `odd/${entry.name}/tasks`);
  assert.deepEqual(mirrored, [], "use odd/tasks/<slug>.md; the odd/<slug>/tasks mirror is retired");
});
