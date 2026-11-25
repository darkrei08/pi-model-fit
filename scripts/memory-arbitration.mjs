#!/usr/bin/env node
// Check that .ai/ directives and conventions do not contradict its decisions.
// Usage: memory-arbitration.mjs [root]   Exit 1 on any contradiction, 0 when the memory agrees.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";

const SOURCES = [".ai/CONTEXT.md", ".ai/conventions.md", ".ai/directives.md"];
const COMPARATOR = /\b(?:wins over|outranks|beats|overrides|takes precedence over)\b/i;
const AUTHORITATIVE = /(\.ai\/|\.engram\/|\bengram\b)[^.;]{0,80}?\bis\s+(?:the\s+)?authoritative/gi;
const DECISION_REF = /\.ai\/decisions\/([\w.-]+\.md)/g;

const tier = (text) => {
  const found = [];
  if (/\bgit\b/i.test(text)) found.push("git");
  if (/\.ai\//.test(text)) found.push("ai");
  if (/engram/i.test(text)) found.push("engram");
  if (/\boperator\b/i.test(text)) found.push("operator");
  return found;
};

// A clause is one comparable statement: "X wins over Y" with one known tier per side.
// A pronoun or a multi-tier side is ambiguous, so it yields no claim instead of a false one.
function pairFrom(clause) {
  const parts = clause.split(COMPARATOR);
  if (parts.length !== 2) return null;
  const over = tier(parts[0]);
  const under = tier(parts[1]);
  if (over.length !== 1 || under.length !== 1 || over[0] === under[0]) return null;
  return { over: over[0], under: under[0] };
}

function numberedTiers(text) {
  const items = [];
  let inArbitration = false;
  for (const line of text.split("\n")) {
    if (/^#{1,3}\s+/.test(line)) {
      inArbitration = /^#{1,3}\s+Arbitration\b/i.test(line);
      continue;
    }
    const item = inArbitration && line.match(/^\s*\d+\.\s+(.+)$/);
    if (!item) continue;
    const found = tier(item[1]);
    if (found.length === 1) items.push(found[0]);
  }
  return items;
}

function precedenceClaims(text) {
  const claims = text.split(/(?<=[.;])\s+|;\s+/).map(pairFrom).filter(Boolean);
  const order = numberedTiers(text);
  for (let index = 0; index + 1 < order.length; index++) claims.push({ over: order[index], under: order[index + 1] });
  return claims;
}

function analyzeMemory(root) {
  const memory = join(root, ".ai");
  if (!existsSync(memory)) throw new Error(`no .ai/ memory at ${root}`);
  const decisions = join(memory, "decisions");
  const files = [
    ...SOURCES.filter((path) => existsSync(join(root, path))),
    ...(existsSync(decisions) ? readdirSync(decisions).filter((name) => name.endsWith(".md")).sort().map((name) => `.ai/decisions/${name}`) : []),
  ];

  const findings = [];
  const claims = [];
  const authorities = [];

  for (const path of files) {
    const text = readFileSync(join(root, path), "utf8");
    for (const claim of precedenceClaims(text)) claims.push({ ...claim, source: path });
    for (const [, subject] of text.matchAll(AUTHORITATIVE)) {
      authorities.push({ root: /\.ai\//.test(subject) ? "ai" : "engram", source: path });
    }
    for (const [, name] of text.matchAll(DECISION_REF)) {
      if (!existsSync(join(decisions, name))) findings.push(`CONTRADICTION decision: ${path} cites .ai/decisions/${name}, which does not exist`);
    }
  }

  const reported = new Set();
  for (const left of claims) {
    const right = claims.find((claim) => claim.over === left.under && claim.under === left.over);
    if (!right) continue;
    const key = [left.over, left.under].sort().join(">");
    if (reported.has(key)) continue;
    reported.add(key);
    findings.push(`CONTRADICTION precedence: ${left.source} orders ${left.over} over ${left.under}, ${right.source} orders ${right.under} over ${right.over}`);
  }

  const first = authorities[0];
  for (const entry of authorities) {
    if (first && entry.root !== first.root) {
      findings.push(`CONTRADICTION authority: ${first.source} makes ${first.root} authoritative, ${entry.source} makes ${entry.root} authoritative`);
    }
  }

  return { files: files.length, findings };
}

const root = resolve(process.argv[2] ?? ".");
let result;
try {
  result = analyzeMemory(root);
} catch (error) {
  console.error(`memory-arbitration: ${error.message}`);
  process.exit(2);
}
if (result.findings.length) {
  for (const finding of result.findings) console.log(finding);
  console.log(`${result.findings.length} contradiction(s) in ${result.files} memory files`);
  process.exit(1);
}
console.log(`no contradiction in ${result.files} memory files`);
