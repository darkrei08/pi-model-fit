#!/usr/bin/env node
// Build a static GitHub Pages site from the existing reports/ directory.
// Source content is copied verbatim; Markdown files also get a readable HTML view.
import { copyFileSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const source = process.env.PAGES_SOURCE_DIR;
const output = process.env.PAGES_OUTPUT_DIR;
if (!source || !output) throw new Error("PAGES_SOURCE_DIR and PAGES_OUTPUT_DIR are required");

const escapeHtml = (value) => String(value)
  .replaceAll("&", "&amp;")
  .replaceAll("<", "&lt;")
  .replaceAll(">", "&gt;")
  .replaceAll('"', "&quot;")
  .replaceAll("'", "&#39;");

mkdirSync(output, { recursive: true });
const entries = readdirSync(source, { withFileTypes: true })
  .filter((entry) => entry.isFile() && !entry.name.startsWith("."))
  .sort((a, b) => a.name.localeCompare(b.name));

for (const entry of entries) copyFileSync(join(source, entry.name), join(output, entry.name));

const links = [];
for (const entry of entries) {
  if (!entry.name.endsWith(".md")) continue;
  const markdown = readFileSync(join(source, entry.name), "utf8");
  const htmlName = `${entry.name.slice(0, -3)}.html`;
  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width">
<title>${escapeHtml(entry.name)} - pi-model-fit reports</title>
<style>body{font:16px/1.5 system-ui,sans-serif;margin:2rem auto;max-width:72rem;padding:0 1rem}pre{white-space:pre-wrap;overflow-wrap:anywhere;background:#f6f8fa;padding:1rem;border-radius:6px}</style></head>
<body><p><a href="./index.html">All reports</a></p><h1>${escapeHtml(entry.name)}</h1><pre>${escapeHtml(markdown)}</pre></body></html>
`;
  writeFileSync(join(output, htmlName), html);
  links.push({ href: htmlName, label: `${entry.name} (HTML)` });
}

for (const entry of entries) {
  links.push({ href: encodeURIComponent(entry.name), label: entry.name });
}

const list = links.map(({ href, label }) => `<li><a href="${escapeHtml(href)}">${escapeHtml(label)}</a></li>`).join("\n");
const index = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width">
<title>pi-model-fit reports</title>
<style>body{font:16px/1.5 system-ui,sans-serif;margin:2rem auto;max-width:48rem;padding:0 1rem}li{margin:.25rem 0}</style></head>
<body><h1>pi-model-fit reports</h1><p>Static publication of the repository <code>reports/</code> directory.</p><ul>${list}</ul></body></html>
`;
writeFileSync(join(output, "index.html"), index);
writeFileSync(join(output, ".nojekyll"), "");
console.log(`pages build: ${entries.length} source files, ${links.length} links`);
