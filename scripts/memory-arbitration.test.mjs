#!/usr/bin/env node
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import test from "node:test";

const script = new URL("./memory-arbitration.mjs", import.meta.url).pathname;
const repoRoot = new URL("..", import.meta.url).pathname;

function memoryTree(files) {
  const root = mkdtempSync(join(tmpdir(), "memory-arbitration-"));
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), `${content.trim()}\n`);
  }
  return root;
}

function run(root) {
  return spawnSync(process.execPath, [script, root], { encoding: "utf8" });
}

const conventions = (order) => `# Conventions

## Arbitration

When sources disagree, this order decides:

1. ${order[0]}
2. ${order[1]}
3. ${order[2]}
4. ${order[3]}
`;

const decision = `# 0001 — Memory arbitration

- **Status:** Accepted

## Decision

**Arbitration.** Git state and runtime probes win over memory; \`.ai/\` wins over Engram and session recall.
\`.ai/\` is the authoritative memory.
`;

test("the repository memory has no contradiction", () => {
  const result = run(repoRoot);
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.match(result.stdout, /no contradiction/);
});

test("a reversed arbitration order in conventions is a contradiction", () => {
  const root = memoryTree({
    ".ai/conventions.md": conventions(["Current Git state.", "Engram cache and session recall.", "`.ai/` memory, newest ADR first.", "The operator's general habits."]),
    ".ai/decisions/0001-arbitration.md": decision,
  });
  try {
    const result = run(root);
    assert.equal(result.status, 1, result.stdout + result.stderr);
    assert.match(result.stdout, /CONTRADICTION precedence/);
    assert.match(result.stdout, /\.ai\/conventions\.md/);
    assert.match(result.stdout, /\.ai\/decisions\/0001-arbitration\.md/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("a directive citing a decision that does not exist is a contradiction", () => {
  const root = memoryTree({
    ".ai/conventions.md": conventions(["Current Git state.", "`.ai/` memory, newest ADR first.", "Engram cache and session recall.", "The operator's general habits."]),
    ".ai/directives.md": "# Directives\n\n- Route substitution is authorized only by `.ai/decisions/0042-missing.md`.",
    ".ai/decisions/0001-arbitration.md": decision,
  });
  try {
    const result = run(root);
    assert.equal(result.status, 1, result.stdout + result.stderr);
    assert.match(result.stdout, /CONTRADICTION decision/);
    assert.match(result.stdout, /0042-missing\.md/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("an ADR that makes Engram authoritative contradicts the conventions", () => {
  const root = memoryTree({
    ".ai/conventions.md": `${conventions(["Current Git state.", "\`.ai/\` memory, newest ADR first.", "Engram cache and session recall.", "The operator's general habits."])}\n\`.ai/\` is authoritative.`,
    ".ai/decisions/0001-arbitration.md": "# 0001 — Memory\n\n## Decision\n\n`.engram/` is the authoritative memory.\n",
  });
  try {
    const result = run(root);
    assert.equal(result.status, 1, result.stdout + result.stderr);
    assert.match(result.stdout, /CONTRADICTION authority/);
    assert.match(result.stdout, /engram/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
