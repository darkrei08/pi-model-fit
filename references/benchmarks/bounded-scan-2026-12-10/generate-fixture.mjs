// Deterministic minified-bundle-like fixture generator for the bounded-scan
// benchmark (ticket #53 research). Seeded LCG, same pattern as
// references/benchmarks/native-2026-12-10/generate-fixtures.mjs.
// Output (gitignored, never committed): fixtures/bundle.min.js
// Exactly TARGET_BYTES bytes incl. one trailing newline, single line otherwise.
import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export const NEEDLE = "NEEDLE_TOKEN_9f27";
export const TARGET_BYTES = 20 * 1024 * 1024; // 20 MiB

const here = dirname(fileURLToPath(import.meta.url));
const outDir = join(here, "fixtures");
const outFile = join(outDir, "bundle.min.js");

let seed = 0x2545f491;
const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed; };
const ri = (n) => Math.floor((rnd() / 2147483648) * n);

const words = ["alpha", "beta", "gamma", "delta", "omega", "kappa", "sigma", "theta"];

// Content excluding the trailing newline must be TARGET_BYTES - 1 bytes.
const contentBudget = TARGET_BYTES - 1;
const parts = ['!function(){"use strict";'];
// Plant the needle as a string value every 512 chunks (deterministic count).
let chunk = 0;
let needleCount = 0;
let length = parts[0].length;
while (true) {
  let piece;
  if (chunk % 512 === 511) {
    piece = `var n${chunk}="${NEEDLE}";`;
    needleCount += 1;
  } else {
    piece = `var v${chunk}=${ri(1000000)},s${chunk}="${words[ri(words.length)]}${ri(100000)}";`;
  }
  // Reserve room for the closing pad chunk and the suffix.
  if (length + piece.length > contentBudget - 4096) break;
  parts.push(piece);
  length += piece.length;
  chunk += 1;
}
// Pad with an "x" string literal chunk so the total is exact.
const suffix = "}();";
const padPrefix = `var pad="`;
const padSuffix = `";${suffix}`;
const padLen = contentBudget - length - padPrefix.length - padSuffix.length;
if (padLen < 0) throw new Error(`padLen negative: ${padLen}`);
parts.push(`${padPrefix}${"x".repeat(padLen)}${padSuffix}`);

const content = parts.join("");
if (content.length !== contentBudget) {
  throw new Error(`content length ${content.length} != budget ${contentBudget}`);
}
const fileBytes = `${content}\n`;
mkdirSync(outDir, { recursive: true });
writeFileSync(outFile, fileBytes);
const sha256 = createHash("sha256").update(fileBytes).digest("hex");
console.log(JSON.stringify({
  file: "fixtures/bundle.min.js",
  bytes: Buffer.byteLength(fileBytes),
  lines: 1,
  chunksBeforePad: chunk,
  needle: NEEDLE,
  needleCountPlanted: needleCount,
  needleCountInContent: content.split(NEEDLE).length - 1,
  sha256,
}));
