import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildProposedAliases } from "./recommend-periodic.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const script = join(root, "scripts/recommend-periodic.mjs");
const hash = (p) => createHash("sha256").update(readFileSync(p)).digest("hex");
const CONTROL_ROLES = ["reviewer", "oracle", "verifier", "security"];

function run(outDir, rolesPath, date = "2026-11-21") {
  return spawnSync(process.execPath, [script, "--weekly", "--date", date, "--out-dir", outDir, "--roles", rolesPath], { encoding: "utf8", cwd: root });
}

// Writes a role fixture, runs the generator once and returns report, payload and diff.
function generate(dir, name, aliases, date = "2026-11-21") {
  const rolesPath = join(dir, `${name}.json`);
  writeFileSync(rolesPath, JSON.stringify({ modelAliases: aliases }, null, 2) + "\n");
  const outDir = join(dir, name);
  const result = run(outDir, rolesPath, date);
  assert.equal(result.status, 0, result.stderr);
  const read = (extension) => readFileSync(join(outDir, `${date}-periodic-recommendation.${extension}`), "utf8");
  return { rolesPath, report: read("md"), payload: JSON.parse(read("json")), diff: read("diff") };
}

const role = (payload, name) => payload.recommendations.find((r) => r.role === name);

test("periodic recommendation is deterministic and does not touch canonical files", () => {
  const dir = mkdtempSync(join(tmpdir(), "periodic-fit-"));
  const canon = join(root, "references/comparison-canon.md");
  const observations = join(root, "references/model-observations.json");
  const allowances = join(root, "references/plan-allowances.json");
  try {
    const aliases = {
      "developer-model": "cliproxyapi/go/deepseek-v4.1-flash:high",
      "reviewer-model": "cliproxyapi/gpt-6-sol:high",
      "summarizer-model": "cliproxyapi/go/deepseek-v4.1-flash:low",
    };
    const before = [hash(canon), hash(observations), hash(allowances)];
    const rolesPath = join(dir, "settings.json");
    writeFileSync(rolesPath, JSON.stringify({ modelAliases: aliases }, null, 2) + "\n");
    before.push(hash(rolesPath));
    const outputs = [];
    for (const name of ["a", "b"]) {
      const outDir = join(dir, name);
      const result = run(outDir, rolesPath);
      assert.equal(result.status, 0, result.stderr);
      outputs.push({
        report: readFileSync(join(outDir, "2026-11-21-periodic-recommendation.md"), "utf8"),
        diff: readFileSync(join(outDir, "2026-11-21-periodic-recommendation.diff"), "utf8"),
      });
    }
    for (const { report } of outputs) {
      assert.match(report, /Source weights/);
      assert.match(report, /D1-D6 outcomes/);
      assert.match(report, /Independence check/);
      assert.match(report, /CONFLICT|KEEP CURRENT \(UNRESOLVED\)/);
      assert.match(report, /WEAK/);
      assert.match(report, /canonical files were not modified/);
    }
    for (const { diff } of outputs) {
      assert.match(diff, /references\/comparison-canon\.md/);
      assert.match(diff, /settings\.json/);
    }
    for (const name of ["2026-11-21-periodic-recommendation.md", "2026-11-21-periodic-recommendation.json", "2026-11-21-periodic-recommendation.diff"]) {
      assert.equal(hash(join(dir, "a", name)), hash(join(dir, "b", name)), `${name} is not repeatable`);
    }
    const stale = generate(dir, "stale", aliases, "2026-11-22");
    assert.match(stale.report, /STALE/);
    for (const r of stale.payload.recommendations) assert.equal(r.proposed, r.current, `${r.role} changed on stale measurement`);
    assert.deepEqual([hash(canon), hash(observations), hash(allowances), hash(rolesPath)], before, "canonical or role fixture changed");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("proposed aliases are written once from final recommendations", () => {
  const roles = { modelAliases: { "reviewer-model": "cliproxyapi/old-reviewer:high", "developer-model": "cliproxyapi/old-developer:high" } };
  const recommendations = [
    { alias: "reviewer-model", proposed: "cliproxyapi/first-reviewer:high" },
    { alias: "developer-model", proposed: "cliproxyapi/new-developer:low" },
    { alias: "reviewer-model", proposed: null },
  ];
  assert.deepEqual(buildProposedAliases(roles, recommendations).modelAliases, {
    "reviewer-model": "cliproxyapi/old-reviewer:high",
    "developer-model": "cliproxyapi/new-developer:low",
  });
});

test("alias diff contains only final proposed routes", () => {
  const dir = mkdtempSync(join(tmpdir(), "periodic-fit-aliases-"));
  try {
    const { diff, payload } = generate(dir, "alias-diff", {
      "developer-model": "cliproxyapi/go/deepseek-v4.1-flash:high",
      "reviewer-model": "cliproxyapi/gpt-6-sol:high",
      "oracle-model": "cliproxyapi/gpt-6-sol:high",
    });
    const section = diff.split("--- a/.pi/agent/pi-ext-roles/settings.json")[1];
    assert.ok(section, "missing alias diff section");
    for (const [, alias, route] of section.matchAll(/^\+\s+"([^"]+-model)":\s+"([^"]+)",?$/gm)) {
      const entry = payload.recommendations.find((r) => r.alias === alias);
      assert.ok(entry, `unknown alias ${alias}`);
      assert.equal(route, entry.proposed, `${alias} changed without a final recommendation`);
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("writer on another provider gives all control roles an OpenAI reviewer", () => {
  const dir = mkdtempSync(join(tmpdir(), "periodic-fit-diff-"));
  try {
    const { report, payload } = generate(dir, "deepseek-writer", {
      "developer-model": "cliproxyapi/go/deepseek-v4.1-flash:high",
      "qa-model": "cliproxyapi/go/deepseek-v4.1-flash:high",
      "reviewer-model": "cliproxyapi/gpt-6-sol:high",
      "oracle-model": "cliproxyapi/gpt-6-sol:high",
      "verifier-model": "cliproxyapi/gpt-6-sol:high",
      "security-model": "cliproxyapi/gpt-6-sol:high",
    });
    assert.deepEqual(payload.writerProviders.pairs, []);
    assert.ok(payload.writerProviders.unverified.length > 0);
    for (const name of CONTROL_ROLES) {
      const entry = role(payload, name);
      assert.equal(entry.proposed, null, `${name} claimed an unverified reviewer`);
      assert.match(entry.independence, /^CONFLICT /);
    }
    const independenceSection = report.split("## Independence check")[1].split("## Canonical hashes")[0];
    assert.equal(independenceSection.split("\n").filter((line) => line.startsWith("| ") && !line.startsWith("| Role")).length, 4);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("same-provider writer and reviewer keep current routes with CONFLICT", () => {
  const dir = mkdtempSync(join(tmpdir(), "periodic-fit-same-"));
  try {
    const { payload } = generate(dir, "openai-writer", {
      "developer-model": "cliproxyapi/gpt-6-luna:high",
      "reviewer-model": "cliproxyapi/gpt-6-sol:high",
      "oracle-model": "cliproxyapi/gpt-6-sol:high",
      "verifier-model": "cliproxyapi/gpt-6-sol:high",
      "security-model": "cliproxyapi/gpt-6-sol:high",
    });
    assert.deepEqual(payload.writerProviders.pairs, []);
    for (const name of CONTROL_ROLES) {
      const entry = role(payload, name);
      assert.equal(entry.proposed, null, `${name} accepted a same-provider reviewer`);
      assert.match(entry.independence, /^CONFLICT /, `${name} did not report a conflict`);
      assert.match(entry.independence, /human decision required/);
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("mixed verified and unknown writer providers block every control role", () => {
  const dir = mkdtempSync(join(tmpdir(), "periodic-fit-mixed-"));
  try {
    const { payload } = generate(dir, "mixed-writer", {
      "developer-model": "cliproxyapi/go/deepseek-v4.1-flash:high",
      "qa-model": "cliproxyapi/iceman-contributor-free:high",
      "reviewer-model": "cliproxyapi/gpt-6-sol:high",
    });
    assert.equal(payload.writerProviders.blocked, true);
    for (const name of CONTROL_ROLES) {
      const entry = role(payload, name);
      assert.equal(entry.proposed, null, `${name} changed with an unknown writer alias`);
      assert.match(entry.independence, /CONFLICT UNVERIFIED writer provider/);
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("proposed writer provider cannot erase control independence", () => {
  const dir = mkdtempSync(join(tmpdir(), "periodic-fit-proposed-"));
  try {
    const { payload } = generate(dir, "proposed-writer", {
      "developer-model": "cliproxyapi/go/deepseek-v4.1-flash:high",
      "reviewer-model": "cliproxyapi/gpt-6-sol:high",
      "oracle-model": "cliproxyapi/gpt-6-sol:high",
      "verifier-model": "cliproxyapi/gpt-6-sol:high",
      "security-model": "cliproxyapi/gpt-6-sol:high",
    });
    const proposedWriter = role(payload, "developer");
    assert.equal(proposedWriter.proposed, proposedWriter.current, "writer change was not rejected");
    assert.equal(proposedWriter.sourceKind, "proposal withheld: no verified independent control candidate");
    for (const name of CONTROL_ROLES) {
      const entry = role(payload, name);
      assert.equal(entry.proposed, null, `${name} claimed an unverified reviewer`);
      assert.match(entry.independence, /^CONFLICT /);
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("unknown writer provider blocks every control role", () => {
  const dir = mkdtempSync(join(tmpdir(), "periodic-fit-unknown-"));
  try {
    const { payload } = generate(dir, "unknown-writer", {
      "developer-model": "cliproxyapi/iceman-contributor-free:high",
      "reviewer-model": "cliproxyapi/gpt-6-sol:high",
    });
    assert.deepEqual(payload.writerProviders.unverified, ["cliproxyapi/iceman-contributor-free:high"]);
    assert.equal(payload.writerProviders.blocked, true);
    for (const name of CONTROL_ROLES) {
      const entry = role(payload, name);
      assert.equal(entry.proposed, null, `${name} changed without a verified writer provider`);
      assert.match(entry.independence, /CONFLICT UNVERIFIED writer provider/);
      assert.match(entry.independence, /human decision required/);
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
