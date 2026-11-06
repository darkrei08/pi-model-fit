// Width-aware table rendering. A table that does not fit is shrunk, never wrapped:
// wrapped cells are what makes a narrow terminal pane look corrupted.
const MIN_COLUMN = 6;

export function terminalWidth(args = [], fallback = 100) {
  const flag = args.indexOf("--width");
  if (flag >= 0) {
    const parsed = Number(args[flag + 1]);
    if (Number.isFinite(parsed) && parsed >= 20) return Math.floor(parsed);
  }
  const columns = Number(process.stdout?.columns);
  return Number.isFinite(columns) && columns >= 20 ? Math.floor(columns) : fallback;
}

export function truncate(text, width) {
  // Count code points, not UTF-16 units: slicing by unit can split a surrogate pair.
  const chars = Array.from(String(text ?? ""));
  if (chars.length <= width) return chars.join("");
  if (width <= 1) return chars.slice(0, Math.max(width, 0)).join("");
  return `${chars.slice(0, width - 1).join("")}…`;
}

const widthOf = (text) => Array.from(String(text)).length;

export function wrapWords(text, width = terminalWidth()) {
  const lines = [];
  let current = "";
  for (const word of String(text).split(/\s+/).filter(Boolean)) {
    // A single word wider than the pane is cut by code point, not allowed to overflow the line.
    const chars = Array.from(word);
    const pieces = chars.length > width
      ? Array.from({ length: Math.ceil(chars.length / Math.max(width, 1)) }, (_, index) => chars.slice(index * width, (index + 1) * width).join(""))
      : [word];
    for (const piece of pieces) {
      if (!current) current = piece;
      else if (widthOf(current) + 1 + widthOf(piece) <= width) current += ` ${piece}`;
      else {
        lines.push(current);
        current = piece;
      }
    }
  }
  if (current) lines.push(current);
  return lines;
}

// Layout one block of text as a boxed panel: same width on every line, table rows clipped to
// the panel interior, prose wrapped on word boundaries.
export function layoutText(text, width = terminalWidth()) {
  return String(text).split("\n").flatMap((line) => (line.startsWith("|") || widthOf(line) <= width ? [truncate(line, width)] : wrapWords(line, width)));
}

export function frame(title, body, footer, width) {
  // Below 16 columns a border would cost more room than it frames: stay plain and stay in width.
  const total = Math.max(Math.floor(width ?? 0), 0);
  const plain = (text) => truncate(text, total);
  if (total < 16) return [plain(title), ...body.map(plain), plain(footer)];
  const inner = total - 4;
  const heading = ` ${truncate(title, Math.max(inner - 4, 1))} `;
  const fill = (length) => "─".repeat(Math.max(length, 0));
  const row = (text) => `│ ${truncate(text, inner)}${" ".repeat(Math.max(inner - widthOf(truncate(text, inner)), 0))} │`;
  return [
    `╭─${heading}${fill(total - 3 - widthOf(heading))}╮`,
    ...body.map(row),
    `├${fill(total - 2)}┤`,
    row(footer),
    `╰${fill(total - 2)}╯`,
  ];
}

// Wrap the prose of a rendered document while leaving table rows intact.
export function wrapBlock(text, width = terminalWidth()) {
  return text.split("\n").flatMap((line) => (line.startsWith("|") || !line.trim() || widthOf(line) <= width ? [line] : wrapWords(line, width))).join("\n");
}

function measure(columns, rows) {
  // Columns keep their original row index after a drop, so measure by that index, not by position.
  return columns.map((column, position) => {
    const index = column.index ?? position;
    const natural = Math.max(Array.from(column.header).length, ...rows.map((row) => Array.from(String(row[index] ?? "")).length), MIN_COLUMN);
    return column.max ? Math.min(natural, Math.max(column.max, MIN_COLUMN)) : natural;
  });
}

function totalWidth(widths) {
  // leading "| " and trailing " |" add 4; separators add 3 each.
  return widths.reduce((sum, width) => sum + width, 0) + 3 * (widths.length - 1) + 4;
}

function pad(text, width, align) {
  const value = truncate(text, width);
  const room = width - Array.from(value).length;
  const fill = " ".repeat(Math.max(room, 0));
  return align === "right" ? `${fill}${value}` : `${value}${fill}`;
}

// Exposed for the geometry test: a dropped column must not influence the widths of the columns
// that stay, which is what a positional measure after a drop silently does.
export function columnGeometry(columns, rows, width = terminalWidth()) {
  let kept = columns.map((column, index) => ({ ...column, index }));
  let widths = measure(kept, rows);

  while (totalWidth(widths) > width && kept.length > 1) {
    const droppable = kept
      .map((column, position) => ({ column, position }))
      .filter(({ column }) => (column.priority ?? 0) > 0)
      .sort((a, b) => (b.column.priority ?? 0) - (a.column.priority ?? 0) || b.position - a.position);
    if (!droppable.length) break;
    const { position } = droppable[0];
    kept = kept.filter((_, index) => index !== position);
    widths = measure(kept, rows);
  }

  while (totalWidth(widths) > width) {
    const widest = widths.reduce((best, value, index) => (value > widths[best] ? index : best), 0);
    // Correctness first: narrowing may go below a readable column, but a line wider than the
    // terminal is never acceptable.
    if (widths[widest] <= 1) break;
    widths[widest] -= 1;
  }

  // A set of undroppable columns can still be too wide at one character each: give up the
  // rightmost ones rather than print past the terminal.
  while (totalWidth(widths) > width && kept.length > 1) {
    kept = kept.slice(0, -1);
    widths = widths.slice(0, -1);
  }

  return { headers: kept.map((column) => column.header), widths, kept };
}

// columns: [{ header, align?, priority? }]. priority 0 is never dropped; higher numbers
// are dropped first when the table does not fit.
export function fitTable(columns, rows, width = terminalWidth()) {
  const { widths, kept } = columnGeometry(columns, rows, width);

  const line = (cells, aligner) =>
    `| ${cells.map((cell, index) => aligner(cell, widths[index], kept[index]?.align)).join(" | ")} |`;

  return [
    line(kept.map((column) => column.header), (cell, cellWidth) => pad(cell, cellWidth, "left")),
    `| ${widths.map((cellWidth) => "-".repeat(cellWidth)).join(" | ")} |`,
    ...rows.map((row) => line(kept.map((column) => row[column.index]), pad)),
  ];
}
