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
  const value = String(text ?? "");
  if (value.length <= width) return value;
  if (width <= 1) return value.slice(0, width);
  return `${value.slice(0, width - 1)}…`;
}

export function wrapWords(text, width = terminalWidth()) {
  const lines = [];
  let current = "";
  for (const word of String(text).split(/\s+/).filter(Boolean)) {
    // A single word wider than the pane is cut, not allowed to overflow the line.
    for (const piece of word.length > width ? word.match(new RegExp(`.{1,${width}}`, "g")) ?? [word] : [word]) {
      if (!current) current = piece;
      else if (current.length + 1 + piece.length <= width) current += ` ${piece}`;
      else {
        lines.push(current);
        current = piece;
      }
    }
  }
  if (current) lines.push(current);
  return lines;
}

// Wrap the prose of a rendered document while leaving table rows intact.
export function wrapBlock(text, width = terminalWidth()) {
  return text.split("\n").flatMap((line) => (line.startsWith("|") || !line.trim() ? [line] : wrapWords(line, width))).join("\n");
}

function measure(columns, rows) {
  // Columns keep their original row index after a drop, so measure by that index, not by position.
  return columns.map((column, position) => {
    const index = column.index ?? position;
    const natural = Math.max(column.header.length, ...rows.map((row) => String(row[index] ?? "").length), MIN_COLUMN);
    return column.max ? Math.min(natural, Math.max(column.max, MIN_COLUMN)) : natural;
  });
}

function totalWidth(widths) {
  // leading "| " and trailing " |" add 4; separators add 3 each.
  return widths.reduce((sum, width) => sum + width, 0) + 3 * (widths.length - 1) + 4;
}

function pad(text, width, align) {
  const value = truncate(text, width);
  return align === "right" ? value.padStart(width) : value.padEnd(width);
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
    if (widths[widest] <= MIN_COLUMN) break;
    widths[widest] -= 1;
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
