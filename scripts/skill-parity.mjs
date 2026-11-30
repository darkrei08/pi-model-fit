#!/usr/bin/env node
// Compare the repository tracked tree with the deployed Pi skill copy.
// Repository is authoritative; refresh is one-way and backs up changed files.
import { spawnSync } from "node:child_process";
import { copyFileSync, existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, unlinkSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const DEFAULT_DEPLOYED = "/root/.agents/skills/pi-model-fit";
const RUNTIME_PREFIXES = [".worktrees/", ".codegraph/", ".atl/"];
export const LOCAL_ONLY_FILES = new Set([
  "docs/agents/workflow-precedence.md",
  "docs/reviews/2026-11-30-reviewloop-overlap.md",
  "odd/reload-preparation-and-deoverlap-20261130/tasks",
  "odd/tasks/reload-preparation-and-deoverlap-20261130.md",
]);

function normalizePath(value) {
  return String(value).split(sep).join("/");
}

export function listTrackedFiles(root = ROOT) {
  // A file the operator created but has not staged yet is still part of the repo skill tree:
  // skipping it deployed a SKILL.md that referenced scripts the copy did not have.
  const files = [];
  for (const args of [["ls-files", "-z"], ["ls-files", "-z", "--others", "--exclude-standard"]]) {
    const proc = spawnSync("git", ["-C", root, ...args], { encoding: "utf8", maxBuffer: 16 * 1024 * 1024 });
    if (proc.status !== 0) throw new Error(proc.stderr?.trim() || `git ${args[0]} failed with ${proc.status}`);
    files.push(...proc.stdout.split("\0"));
  }
  return [...new Set(files.filter(Boolean).map(normalizePath).filter((path) => !LOCAL_ONLY_FILES.has(path)))].sort();
}

function listDeployedFiles(root) {
  const files = [];
  const walk = (directory) => {
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      const rel = normalizePath(relative(root, join(directory, entry.name)));
      if (RUNTIME_PREFIXES.some((prefix) => rel.startsWith(prefix))) continue;
      if (entry.isDirectory()) walk(join(directory, entry.name));
      else if (entry.isFile() || entry.isSymbolicLink()) files.push(rel);
    }
  };
  walk(root);
  return files.sort();
}

function bytes(path) {
  return existsSync(path) && lstatSync(path).isFile() ? readFileSync(path) : null;
}

export function compareSkillTrees({ sourceRoot = ROOT, deployedRoot = DEFAULT_DEPLOYED, trackedFiles, now = new Date().toISOString() } = {}) {
  const tracked = (trackedFiles ?? listTrackedFiles(sourceRoot)).map(normalizePath).sort();
  const deployedFiles = existsSync(deployedRoot) ? listDeployedFiles(deployedRoot) : [];
  const deployedSet = new Set(deployedFiles);
  const differences = [];
  for (const rel of tracked) {
    const source = join(sourceRoot, rel);
    const target = join(deployedRoot, rel);
    if (!existsSync(source)) {
      differences.push({ kind: "source-missing", path: rel });
    } else if (!existsSync(target)) {
      differences.push({ kind: "missing", path: rel });
    } else {
      const a = bytes(source);
      const b = bytes(target);
      if (a === null || b === null || !a.equals(b)) differences.push({ kind: "modified", path: rel });
    }
  }
  const trackedSet = new Set(tracked);
  for (const rel of deployedFiles) {
    if (!trackedSet.has(rel)) differences.push({ kind: "extra", path: rel });
  }
  return {
    schemaVersion: 1,
    generatedAt: now,
    sourceRoot,
    deployedRoot,
    trackedFileCount: tracked.length,
    state: differences.length === 0 ? "identical" : "divergent",
    differences,
  };
}

export function renderSkillParity(result) {
  const lines = [
    `Skill parity ${result.state} at ${result.generatedAt}`,
    `source=${result.sourceRoot}`,
    `deployed=${result.deployedRoot}`,
    `tracked=${result.trackedFileCount}`,
  ];
  if (result.differences.length === 0) return lines.join("\n");
  for (const item of result.differences) lines.push(`${item.kind} ${item.path}`);
  return lines.join("\n");
}

function backupFile(backupDir, path) {
  const target = join(backupDir, path);
  mkdirSync(dirname(target), { recursive: true });
  copyFileSync(path, target);
}

export function refreshSkillCopy({ sourceRoot = ROOT, deployedRoot = DEFAULT_DEPLOYED, trackedFiles, backupDir } = {}) {
  const before = compareSkillTrees({ sourceRoot, deployedRoot, trackedFiles });
  if (before.state === "identical") return { state: "identical", copied: [], backedUp: [], backupDir: backupDir ?? null, before, after: before };

  const stamp = new Date().toISOString().replace(/[-:.]/g, "").replace("T", "T");
  const targetBackup = backupDir ?? join("/tmp", `pi-model-fit-skill-parity-backup-${stamp}`);
  mkdirSync(targetBackup, { recursive: true });

  const copied = [];
  const backedUp = [];
  for (const diff of before.differences) {
    const target = join(deployedRoot, diff.path);
    if (diff.kind === "extra") {
      if (existsSync(target)) {
        backupFile(targetBackup, target);
        unlinkSync(target);
        backedUp.push(diff.path);
      }
      continue;
    }
    if (diff.kind === "source-missing") continue;
    const source = join(sourceRoot, diff.path);
    if (existsSync(target)) {
      backupFile(targetBackup, target);
      backedUp.push(diff.path);
    }
    mkdirSync(dirname(target), { recursive: true });
    copyFileSync(source, target);
    copied.push(diff.path);
  }
  return { state: "refreshed", copied, backedUp, backupDir: targetBackup, before, after: compareSkillTrees({ sourceRoot, deployedRoot, trackedFiles }) };
}

function parseArgs(argv) {
  const value = (flag) => {
    const index = argv.indexOf(flag);
    return index >= 0 ? argv[index + 1] : undefined;
  };
  return {
    root: value("--root") ?? ROOT,
    deployed: value("--deployed") ?? DEFAULT_DEPLOYED,
    backupDir: value("--backup-dir"),
    refresh: argv.includes("--refresh"),
    json: argv.includes("--json"),
    help: argv.includes("--help") || argv.includes("-h"),
  };
}

function help() {
  return [
    "Usage: node scripts/skill-parity.mjs [--deployed PATH] [--root PATH] [--refresh]",
    "       [--backup-dir PATH] [--json]",
    "",
    "Compares repository tracked files with the deployed Pi skill copy.",
    "Exit 1 means divergent. --refresh copies repo files to the deployed tree",
    "and moves backed-up changed or extra deployed files into a dated backup.",
  ].join("\n");
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const options = parseArgs(process.argv.slice(2));
  if (options.help) {
    console.log(help());
  } else {
    try {
      if (options.refresh) {
        const result = refreshSkillCopy({ sourceRoot: options.root, deployedRoot: options.deployed, backupDir: options.backupDir });
        console.log(options.json ? JSON.stringify(result, null, 2) : `${renderSkillParity(result.after)}\nbackup=${result.backupDir}`);
        process.exitCode = result.after.state === "identical" ? 0 : 1;
      } else {
        const result = compareSkillTrees({ sourceRoot: options.root, deployedRoot: options.deployed });
        console.log(options.json ? JSON.stringify(result, null, 2) : renderSkillParity(result));
        process.exitCode = result.state === "identical" ? 0 : 1;
      }
    } catch (error) {
      console.error(`skill parity failed: ${error instanceof Error ? error.message : String(error)}`);
      process.exitCode = 2;
    }
  }
}
