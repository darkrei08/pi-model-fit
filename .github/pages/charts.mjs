// Inline SVG charts, generated at build time. No library, no script, no CDN: the page must
// render from a fresh clone with the network off.
//
// Two rules from the craft floor apply here: a chart may only carry values that exist, and a
// mark that hides data behind hover must still have a text equivalent in the surrounding page.
import { escapeHtml } from "./render.mjs";

const log10 = (value) => Math.log10(Math.max(value, 1e-9));
const round = (value) => Math.round(value * 10) / 10;

function scaleLinear(domainMin, domainMax, rangeMin, rangeMax) {
  const span = domainMax - domainMin || 1;
  return (value) => rangeMin + ((value - domainMin) / span) * (rangeMax - rangeMin);
}

// Context against published input price. Both axes are logarithmic because both span three
// orders of magnitude; a linear axis would pile every route against one edge.
export function contextPriceScatter(routes, { width = 760, height = 380 } = {}) {
  const points = routes.filter((row) => row.cost && row.cost.input > 0 && row.context);
  if (points.length === 0) return "";
  const padding = { top: 18, right: 18, bottom: 44, left: 56 };
  const xValues = points.map((row) => log10(row.cost.input));
  const yValues = points.map((row) => log10(row.context));
  const xDomain = [Math.min(...xValues), Math.max(...xValues)];
  const yDomain = [Math.min(...yValues), Math.max(...yValues)];
  const x = scaleLinear(xDomain[0], xDomain[1], padding.left, width - padding.right);
  const y = scaleLinear(yDomain[0], yDomain[1], height - padding.bottom, padding.top);

  const xTicks = [0.01, 0.1, 1, 10].filter((value) => log10(value) >= xDomain[0] - 0.2 && log10(value) <= xDomain[1] + 0.2);
  const yTicks = [64_000, 128_000, 256_000, 512_000, 1_000_000].filter(
    (value) => log10(value) >= yDomain[0] - 0.2 && log10(value) <= yDomain[1] + 0.2,
  );
  const label = (value) => (value >= 1_000_000 ? `${round(value / 1_000_000)}M` : `${Math.round(value / 1_000)}K`);
  const priceLabel = (value) => (value < 0.1 ? `$${value}` : `$${value}`);

  const grid = [
    ...xTicks.map((value) => `<line x1="${x(log10(value))}" y1="${padding.top}" x2="${x(log10(value))}" y2="${height - padding.bottom}" class="grid"/>`),
    ...yTicks.map((value) => `<line x1="${padding.left}" y1="${y(log10(value))}" x2="${width - padding.right}" y2="${y(log10(value))}" class="grid"/>`),
  ].join("");

  const xAxis = xTicks.map((value) => `<text x="${x(log10(value))}" y="${height - padding.bottom + 18}" class="tick" text-anchor="middle">${priceLabel(value)}</text>`).join("");
  const yAxis = yTicks.map((value) => `<text x="${padding.left - 10}" y="${y(log10(value)) + 4}" class="tick" text-anchor="end">${label(value)}</text>`).join("");

  const dots = points.map((row) => {
    const cx = x(log10(row.cost.input));
    const cy = y(log10(row.context));
    const provider = row.provider === "opencode-go" ? "go" : "gw";
    return `<circle cx="${round(cx)}" cy="${round(cy)}" r="5" class="dot ${provider}"><title>${escapeHtml(row.id)} - ${escapeHtml(priceLabel(row.cost.input))} per 1M in, ${escapeHtml(label(row.context))} context</title></circle>`;
  }).join("");

  return `<figure class="chart">
<svg viewBox="0 0 ${width} ${height}" role="img" aria-labelledby="scatter-title scatter-desc" preserveAspectRatio="xMidYMid meet">
  <title id="scatter-title">Context window against published input price for ${points.length} routes</title>
  <desc id="scatter-desc">Logarithmic scatter: horizontal axis is US dollars per million input tokens, vertical axis is context window. Routes toward the lower left offer more context for less money.</desc>
  <g class="grid-lines">${grid}</g>
  ${xAxis}${yAxis}
  <text x="${(padding.left + width - padding.right) / 2}" y="${height - 6}" class="axis-label" text-anchor="middle">Published input price, USD per 1M tokens (log)</text>
  <text x="14" y="${(padding.top + height - padding.bottom) / 2}" class="axis-label" text-anchor="middle" transform="rotate(-90 14 ${(padding.top + height - padding.bottom) / 2})">Context window (log)</text>
  <g class="dots">${dots}</g>
</svg>
<figcaption><span class="badge catalog">catalog</span> ${points.length} routes with a published input price and a known context window. Free routes cannot appear on a logarithmic price axis; the table lists them. ${legend()}</figcaption>
</figure>`;
}

function legend() {
  return `<span class="legend"><i class="swatch gw"></i>gateway<i class="swatch go"></i>opencode-go</span>`;
}

// How much of the catalog is actually backed by something stronger than a listing.
export function coverageBars(counts, { width = 760 } = {}) {
  const total = counts.routes;
  const segments = [
    { key: "measured", label: "measured here", value: counts.measured },
    { key: "priced", label: "catalog + price", value: Math.max(counts.priced - counts.measured, 0) },
    { key: "listed", label: "listing only", value: Math.max(total - counts.priced, 0) },
  ];
  const height = 34;
  let offset = 0;
  const bars = segments.map((segment) => {
    const size = (segment.value / total) * width;
    const rect = `<rect x="${round(offset)}" y="0" width="${round(size)}" height="${height}" class="seg ${segment.key}"><title>${segment.value} routes: ${escapeHtml(segment.label)}</title></rect>`;
    offset += size;
    return rect;
  }).join("");
  const legendItems = segments
    .map((segment) => `<li><i class="swatch ${segment.key}"></i>${escapeHtml(segment.label)} <b>${segment.value}</b></li>`)
    .join("");
  return `<figure class="chart coverage">
<svg viewBox="0 0 ${width} ${height}" role="img" aria-labelledby="cov-title cov-desc" preserveAspectRatio="none">
  <title id="cov-title">Evidence coverage across ${total} routes</title>
  <desc id="cov-desc">${segments.map((segment) => `${segment.value} ${segment.label}`).join(", ")}.</desc>
  ${bars}
</svg>
<ul class="legend-list">${legendItems}</ul>
</figure>`;
}
