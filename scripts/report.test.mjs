import test from "node:test";
import assert from "node:assert/strict";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";

const repoRoot = join(import.meta.dirname, "..");
const reportOutDir = () => mkdtempSync(join(repoRoot, "reports", ".tmp-report-test-"));

test("report derives role and matrix recommendations from current runtime routes", () => {
  const dir = reportOutDir();
  const runtimeDir = mkdtempSync(join(tmpdir(), "pi-model-fit-runtime-"));
  const piDir = join(runtimeDir, "agent");
  const rolesDir = join(piDir, "pi-ext-roles", "roles");
  const binDir = join(runtimeDir, "bin");
  const output = join(dir, "report.md");
  try {
    mkdirSync(rolesDir, { recursive: true });
    mkdirSync(binDir, { recursive: true });
    writeFileSync(join(rolesDir, "developer.md"), "---\nmodel: cliproxyapi/go/deepseek-v4.1-flash\n---\n");
    writeFileSync(join(rolesDir, "tests-expert.md"), "---\nmodel: opencode-go/deepseek-v4.1-flash\n---\n");
    writeFileSync(join(rolesDir, "architect.md"), "---\nmodel: cliproxyapi/go/deepseek-v4-pro\n---\n");
    writeFileSync(join(rolesDir, "reviewer.md"), "---\nmodel: cliproxyapi/gpt-6-sol\n---\n");
    writeFileSync(join(piDir, "pi-ha-role-groups.json"), JSON.stringify({
      roleGroups: { developer: "development", "tests-expert": "testing", architect: "architecture", reviewer: "review" },
    }));
    writeFileSync(join(piDir, "ha.json"), JSON.stringify({
      groups: {
        development: { entries: [{ id: "cliproxyapi/go/deepseek-v4.1-flash" }] },
        testing: { entries: [{ id: "opencode-go/deepseek-v4.1-flash" }] },
        architecture: { entries: [{ id: "cliproxyapi/go/deepseek-v4-pro" }, { id: "cliproxyapi/gpt-6-sol" }] },
        review: { entries: [{ id: "cliproxyapi/gpt-6-sol" }] },
      },
    }));
    const pi = join(binDir, "pi");
    writeFileSync(pi, [
      "#!/usr/bin/env bash",
      "cat <<'OUT'",
      "provider model context max-out thinking images",
      "cliproxyapi go/deepseek-v4.1-flash 1000000 64000 yes no",
      "opencode-go deepseek-v4.1-flash 384000 64000 yes no",
      "cliproxyapi go/deepseek-v4-pro 1000000 64000 yes no",
      "cliproxyapi gpt-6-sol 1000000 64000 yes no",
      "OUT",
    ].join("\n"));
    chmodSync(pi, 0o755);
    const result = spawnSync(process.execPath, ["scripts/report.mjs", "--out", output], {
      encoding: "utf8",
      timeout: 180_000,
      env: {
        ...process.env,
        PATH: `${binDir}:${process.env.PATH}`,
        PI_CODING_AGENT_DIR: piDir,
        PI_MODEL_PREFLIGHT_HA_CONFIG: join(piDir, "ha.json"),
        PI_MODEL_PREFLIGHT_CACHE: join(runtimeDir, "preflight.json"),
      },
    });
    assert.equal(result.status, 0, result.stderr || result.stdout);
    const report = readFileSync(output, "utf8");
    const roleSections = report.slice(report.indexOf("## 5."), report.indexOf("## 6."));
    const haSections = report.slice(report.indexOf("## 6."), report.indexOf("## 8."));
    assert.ok(roleSections.includes("cliproxyapi/go/deepseek-v4.1-flash"));
    assert.ok(haSections.includes("cliproxyapi/gpt-6-sol"));
    assert.match(roleSections, /cliproxyapi\/go\/deepseek-v4\.1-flash/);
    assert.match(haSections, /cliproxyapi\/go\/deepseek-v4-pro/);
    assert.match(roleSections, /opencode-go\/deepseek-v4\.1-flash/);
    assert.doesNotMatch(roleSections, /cliproxyapi\/(?:claude-sonnet-4-6|gemini-3\.8-flash-tiered|gemini-3\.5-flash-lite)/);
    assert.doesNotMatch(roleSections, /claude-(?:sonnet|opus)-5-5|cat-jam-free|gemini-pro-agent/);
    assert.doesNotMatch(report, /:(?:off|minimal|low|medium|high|xhigh|max):UNKNOWN/);
    assert.doesNotMatch(report, /All configured groups are reachable/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
    rmSync(runtimeDir, { recursive: true, force: true });
  }
});

test("report follows the runtime role binding and normalizes suffixed role routes", () => {
  const dir = mkdtempSync(join(tmpdir(), "pi-model-fit-fixture-"));
  const agentDir = join(dir, "agent");
  const rolesDir = join(agentDir, "pi-ext-roles", "roles");
  const binDir = join(dir, "bin");
  const outDir = reportOutDir();
  const output = join(outDir, "report.md");
  try {
    mkdirSync(rolesDir, { recursive: true });
    mkdirSync(binDir, { recursive: true });
    writeFileSync(join(rolesDir, "reviewer.md"), "---\nmodel: cliproxyapi/gpt-6.2-sol:high\n---\n");
    writeFileSync(join(rolesDir, "architect.md"), "---\nmodel: cliproxyapi/gpt-6.1-sol:medium\n---\n");
    writeFileSync(join(agentDir, "pi-ext-roles", "settings.json"), JSON.stringify({ modelAliases: {} }));
    writeFileSync(join(agentDir, "pi-ha-role-groups.json"), JSON.stringify({ roleGroups: { reviewer: "reviewer", architect: "custom" } }));
    const haPath = join(dir, "ha.json");
    writeFileSync(haPath, JSON.stringify({
      groups: {
        reviewer: { entries: [{ id: "cliproxyapi/gpt-6.2-sol:medium" }, { id: "cliproxyapi/review-fb" }] },
        custom: { entries: [{ id: "cliproxyapi/gpt-6.1-sol" }, { id: "cliproxyapi/custom-fb" }] },
      },
    }));
    writeFileSync(join(binDir, "pi"), [
      "#!/usr/bin/env bash",
      "cat <<'OUT'",
      "provider model context max-out thinking images",
      "cliproxyapi gpt-6.2-sol 1050000 128000 yes no",
      "cliproxyapi gpt-6.1-sol 1050000 128000 yes no",
      "cliproxyapi review-fb 400000 64000 yes no",
      "cliproxyapi custom-fb 400000 64000 yes no",
      "OUT",
    ].join("\n"));
    chmodSync(join(binDir, "pi"), 0o755);
    const result = spawnSync(process.execPath, ["scripts/report.mjs", "--out", output], {
      encoding: "utf8",
      timeout: 180_000,
      env: {
        ...process.env,
        PATH: `${binDir}:${process.env.PATH}`,
        PI_CODING_AGENT_DIR: agentDir,
        PI_MODEL_PREFLIGHT_HA_CONFIG: haPath,
        PI_MODEL_PREFLIGHT_CACHE: join(dir, "preflight.json"),
      },
    });
    assert.equal(result.status, 0, result.stderr || result.stdout);
    const report = readFileSync(output, "utf8");
    assert.match(report, /\| \*\*architect\*\* \| `cliproxyapi\/gpt-6\.1-sol:medium` \| `custom` \| cliproxyapi\/custom-fb/);
    assert.match(report, /\| \*\*reviewer\*\* \| `cliproxyapi\/gpt-6\.2-sol:high` \| `reviewer` \| cliproxyapi\/review-fb/);
    assert.match(report, /\| \*\*reviewer\*\* \| `cliproxyapi\/gpt-6\.2-sol` \| Pi-listed;/);
    assert.doesNotMatch(report, /:(?:off|minimal|low|medium|high|xhigh|max):UNKNOWN/);

    const jsonOutput = join(outDir, "report.json");
    const jsonResult = spawnSync(process.execPath, ["scripts/report.mjs", "--json", "--out", jsonOutput], {
      encoding: "utf8",
      timeout: 180_000,
      env: {
        ...process.env,
        PATH: `${binDir}:${process.env.PATH}`,
        PI_CODING_AGENT_DIR: agentDir,
        PI_MODEL_PREFLIGHT_HA_CONFIG: haPath,
        PI_MODEL_PREFLIGHT_CACHE: join(dir, "preflight.json"),
      },
    });
    assert.equal(jsonResult.status, 0, jsonResult.stderr || jsonResult.stdout);
    const snapshot = JSON.parse(readFileSync(jsonOutput, "utf8"));
    const reviewerRoute = snapshot.benchmark.routes.find((row) => row.source === "role:reviewer");
    assert.equal(reviewerRoute.route, "cliproxyapi/gpt-6.2-sol:high");
    assert.equal(reviewerRoute.model, "cliproxyapi/gpt-6.2-sol");
    assert.equal(reviewerRoute.effort, "high");
    assert.equal(reviewerRoute.evidence.piListed, "PASS");
    const inventoryRole = snapshot.inventory.roles.find((role) => role.role === "reviewer");
    assert.equal(inventoryRole.available, true);
    assert.equal(inventoryRole.context, "1050000");
    assert.equal(inventoryRole.effort, "high");
  } finally {
    rmSync(dir, { recursive: true, force: true });
    rmSync(outDir, { recursive: true, force: true });
  }
});

test("report refuses an output path outside a git worktree or installed skill directory", () => {
  const dir = mkdtempSync(join(tmpdir(), "pi-model-fit-outside-"));
  const output = join(dir, "report.md");
  try {
    const result = spawnSync(process.execPath, [join(repoRoot, "scripts", "report.mjs"), "--out", output], {
      encoding: "utf8",
      timeout: 180_000,
    });
    assert.notEqual(result.status, 0, "report must refuse an output path outside every allowed root");
    assert.match(result.stderr, /outside a git worktree or installed skill directory/);
    assert.equal(existsSync(output), false);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("report writes the default report inside the repository report directory", () => {
  const date = new Date().toISOString().slice(0, 10);
  const expected = join(repoRoot, "reports", `${date}.md`);
  const original = existsSync(expected) ? readFileSync(expected) : null;
  try {
    const result = spawnSync(process.execPath, [join(repoRoot, "scripts", "report.mjs")], {
      encoding: "utf8",
      timeout: 180_000,
      cwd: tmpdir(),
    });
    assert.equal(result.status, 0, result.stderr || result.stdout);
    assert.match(result.stdout, new RegExp(`Report written to ${expected.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`));
    assert.equal(existsSync(expected), true);
  } finally {
    //NOTE: a dated report is tracked state; restore it so a suite run leaves the worktree clean.
    if (original) writeFileSync(expected, original);
    else rmSync(expected, { force: true });
  }
  if (original) assert.deepEqual(readFileSync(expected), original, "the suite must leave a preexisting dated report byte-identical");
});
