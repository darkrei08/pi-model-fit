// Rendering primitives for the static Pages site: layout, styles and a small Markdown reader.
// No dependencies, no external URLs: the artifact must render offline from a fresh clone.

export const escapeHtml = (value) => String(value)
  .replaceAll("&", "&amp;")
  .replaceAll("<", "&lt;")
  .replaceAll(">", "&gt;")
  .replaceAll('"', "&quot;")
  .replaceAll("'", "&#39;");

const CSS = `
:root {
  --bg: #fbfbfd; --panel: #ffffff; --ink: #14161a; --muted: #5b6472; --line: #e2e5ea;
  --accent: #2f5fd0; --measured: #1f7a4d; --official: #2f5fd0; --community: #a86400; --unknown: #6b7280;
  --radius: 8px; --mono: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
}
@media (prefers-color-scheme: dark) {
  :root {
    --bg: #0f1216; --panel: #161b22; --ink: #e8ebf0; --muted: #9aa4b2; --line: #262d38;
    --accent: #7aa2ff; --measured: #4ac48a; --official: #7aa2ff; --community: #e0a33a; --unknown: #9aa4b2;
  }
}
* { box-sizing: border-box; }
body { margin: 0; background: var(--bg); color: var(--ink); font: 15px/1.55 system-ui, -apple-system, Segoe UI, sans-serif; }
a { color: var(--accent); }
a:focus-visible, button:focus-visible, input:focus-visible, select:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
header.site { border-bottom: 1px solid var(--line); background: var(--panel); }
header.site .inner, main { max-width: 1180px; margin: 0 auto; padding: 0 1.25rem; }
header.site .inner { display: flex; flex-wrap: wrap; gap: .75rem 1.5rem; align-items: baseline; padding-block: .9rem; }
header.site .brand { font-weight: 650; letter-spacing: -.01em; }
nav.site { display: flex; flex-wrap: wrap; gap: 1rem; }
nav.site a { text-decoration: none; color: var(--muted); padding-block: .15rem; }
nav.site a[aria-current="page"] { color: var(--ink); border-bottom: 2px solid var(--accent); }
main { padding-block: 2rem 4rem; }
h1 { font-size: 1.7rem; letter-spacing: -.02em; margin: 0 0 .4rem; }
h2 { font-size: 1.15rem; margin: 2.2rem 0 .6rem; }
h3 { font-size: 1rem; margin: 1.6rem 0 .4rem; }
p.lede { color: var(--muted); max-width: 68ch; margin-top: 0; }
.grid { display: grid; gap: 1rem; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); }
.card { background: var(--panel); border: 1px solid var(--line); border-radius: var(--radius); padding: 1rem 1.1rem; }
.card h2, .card h3 { margin-top: 0; }
.stat { font-size: 1.6rem; font-weight: 650; letter-spacing: -.02em; }
.stat-label { color: var(--muted); font-size: .85rem; }
.badge { display: inline-block; font-size: .72rem; font-weight: 600; letter-spacing: .02em; padding: .1rem .45rem; border-radius: 999px; border: 1px solid currentColor; }
.badge.measured { color: var(--measured); }
.badge.official { color: var(--official); }
.badge.community { color: var(--community); }
.badge.unknown { color: var(--unknown); }
.controls { display: flex; flex-wrap: wrap; gap: .6rem; align-items: end; margin: 1rem 0; }
.controls label { display: flex; flex-direction: column; gap: .2rem; font-size: .8rem; color: var(--muted); }
.controls input[type="search"], .controls select { font: inherit; padding: .4rem .55rem; border: 1px solid var(--line); border-radius: 6px; background: var(--panel); color: var(--ink); min-width: 11rem; }
.controls button { font: inherit; padding: .42rem .8rem; border: 1px solid var(--line); border-radius: 6px; background: var(--panel); color: var(--ink); cursor: pointer; }
.controls .count { color: var(--muted); font-size: .85rem; margin-left: auto; }
.table-wrap { overflow-x: auto; border: 1px solid var(--line); border-radius: var(--radius); background: var(--panel); }
table { border-collapse: collapse; width: 100%; font-size: .88rem; }
th, td { text-align: left; padding: .45rem .6rem; border-bottom: 1px solid var(--line); white-space: nowrap; }
thead th { position: sticky; top: 0; background: var(--panel); font-size: .78rem; text-transform: uppercase; letter-spacing: .04em; color: var(--muted); z-index: 1; }
thead th button { all: unset; cursor: pointer; display: inline-flex; gap: .25rem; align-items: center; font: inherit; color: inherit; }
thead th button:hover { color: var(--ink); }
tbody tr:hover { background: color-mix(in srgb, var(--accent) 7%, transparent); }
tbody tr:last-child td { border-bottom: 0; }
td.num, th.num { text-align: right; font-variant-numeric: tabular-nums; }
code, .mono { font-family: var(--mono); font-size: .86em; }
.pass { color: var(--measured); font-weight: 600; }
.fail { color: #b3261e; font-weight: 600; }
@media (prefers-color-scheme: dark) { .fail { color: #ff8a80; } }
.skip { color: var(--muted); }
.empty { padding: 1.2rem; color: var(--muted); }
.note { border-left: 3px solid var(--community); padding: .1rem 0 .1rem .8rem; color: var(--muted); font-size: .88rem; }
details { border: 1px solid var(--line); border-radius: var(--radius); background: var(--panel); padding: .6rem .9rem; margin: .5rem 0; }
summary { cursor: pointer; font-weight: 600; }
.report { max-width: 88ch; }
.report table { display: block; overflow-x: auto; }
.report pre { background: color-mix(in srgb, var(--ink) 6%, transparent); padding: .8rem; border-radius: 6px; overflow-x: auto; }
.report blockquote { margin: .8rem 0; padding-left: .8rem; border-left: 3px solid var(--line); color: var(--muted); }
@media (prefers-reduced-motion: reduce) { * { transition: none !important; animation: none !important; } }
@media (max-width: 640px) {
  th, td { white-space: normal; }
  .controls .count { margin-left: 0; }
}
`;

const NAV = [
  { href: "index.html", label: "Overview" },
  { href: "models.html", label: "Models" },
  { href: "benchmarks.html", label: "Benchmarks" },
  { href: "reports.html", label: "Reports" },
];

export function page({ title, active, body, script = "", bodyAttrs = "" }) {
  const nav = NAV.map(({ href, label }) => {
    const current = href === active ? ' aria-current="page"' : "";
    return `<a href="${href}"${current}>${escapeHtml(label)}</a>`;
  }).join("");
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width">
<title>${escapeHtml(title)} - pi-model-fit</title>
<style>${CSS}</style></head>
<body${bodyAttrs}>
<header class="site"><div class="inner"><span class="brand">pi-model-fit</span><nav class="site">${nav}</nav></div></header>
<main>
${body}
</main>
${script}
</body></html>
`;
}

export function badge(kind, label) {
  return `<span class="badge ${kind}">${escapeHtml(label)}</span>`;
}

const inline = (text) => escapeHtml(text)
  .replace(/`([^`]+)`/g, "<code>$1</code>")
  .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
  .replace(/(^|[\s(])\[([^\]]+)\]\(([^)\s]+)\)/g, (_, lead, label, href) => {
    const safe = /^(https?:|\.\/|[\w.-]+\.html|#)/.test(href) ? href : "#";
    return `${lead}<a href="${safe}">${label}</a>`;
  });

function cells(line) {
  return line.replace(/^\||\|$/g, "").split("|").map((cell) => cell.trim());
}

// Deliberately small: headings, tables, fenced code, lists, quotes and paragraphs are all
// the reports use. Anything else degrades to a paragraph rather than disappearing.
export function markdownToHtml(markdown) {
  const lines = markdown.split("\n");
  const out = [];
  let paragraph = [];
  const flush = () => {
    if (paragraph.length === 0) return;
    out.push(`<p>${inline(paragraph.join(" "))}</p>`);
    paragraph = [];
  };
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    if (line.startsWith("```")) {
      flush();
      const code = [];
      for (i += 1; i < lines.length && !lines[i].startsWith("```"); i += 1) code.push(lines[i]);
      out.push(`<pre><code>${escapeHtml(code.join("\n"))}</code></pre>`);
      continue;
    }
    const heading = line.match(/^(#{1,6})\s+(.*)$/);
    if (heading) {
      flush();
      const level = Math.min(heading[1].length + 1, 6);
      out.push(`<h${level}>${inline(heading[2])}</h${level}>`);
      continue;
    }
    if (/^\s*\|/.test(line) && /^\s*\|?[\s:-]+\|/.test(lines[i + 1] ?? "")) {
      flush();
      const head = cells(line);
      const rows = [];
      for (i += 2; i < lines.length && /^\s*\|/.test(lines[i]); i += 1) rows.push(cells(lines[i]));
      const th = head.map((cell) => `<th>${inline(cell)}</th>`).join("");
      const tb = rows.map((row) => `<tr>${row.map((cell) => `<td>${inline(cell)}</td>`).join("")}</tr>`).join("");
      out.push(`<table><thead><tr>${th}</tr></thead><tbody>${tb}</tbody></table>`);
      i -= 1;
      continue;
    }
    const item = line.match(/^\s*([-*]|\d+\.)\s+(.*)$/);
    if (item) {
      flush();
      const ordered = /\d/.test(item[1]);
      const items = [];
      for (; i < lines.length; i += 1) {
        const next = lines[i].match(/^\s*([-*]|\d+\.)\s+(.*)$/);
        if (!next) break;
        items.push(`<li>${inline(next[2])}</li>`);
      }
      i -= 1;
      out.push(`<${ordered ? "ol" : "ul"}>${items.join("")}</${ordered ? "ol" : "ul"}>`);
      continue;
    }
    if (line.startsWith(">")) {
      flush();
      const quote = [];
      for (; i < lines.length && lines[i].startsWith(">"); i += 1) quote.push(lines[i].replace(/^>\s?/, ""));
      i -= 1;
      out.push(`<blockquote>${inline(quote.join(" "))}</blockquote>`);
      continue;
    }
    if (line.trim() === "") {
      flush();
      continue;
    }
    paragraph.push(line.trim());
  }
  flush();
  return out.join("\n");
}
