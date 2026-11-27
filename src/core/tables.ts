import type { Block } from "./model";
import { esc, sanitize } from "./security";

export interface CellPoint {
  row: number;
  col: number;
}
export interface CellRange {
  anchor: CellPoint;
  focus: CellPoint;
}
export const singleCell = (row = 0, col = 0): CellRange => ({
  anchor: { row, col },
  focus: { row, col },
});
export function tableSize(b: Block) {
  return b.type === "plate"
    ? { rows: 8, cols: 12 }
    : {
        rows: Math.max(1, b.rows?.length || 0),
        cols: Math.max(1, ...(b.rows || []).map((r) => r.length)),
      };
}
export function bounds(s: CellRange) {
  return {
    top: Math.min(s.anchor.row, s.focus.row),
    bottom: Math.max(s.anchor.row, s.focus.row),
    left: Math.min(s.anchor.col, s.focus.col),
    right: Math.max(s.anchor.col, s.focus.col),
  };
}
export function clampRange(s: CellRange, b: Block): CellRange {
  const n = tableSize(b),
    point = (p: CellPoint) => ({
      row: Math.max(0, Math.min(n.rows - 1, p.row)),
      col: Math.max(0, Math.min(n.cols - 1, p.col)),
    });
  return { anchor: point(s.anchor), focus: point(s.focus) };
}
export function columnName(index: number) {
  let s = "";
  for (let n = index + 1; n > 0; n = Math.floor((n - 1) / 26))
    s = String.fromCharCode(65 + ((n - 1) % 26)) + s;
  return s;
}
export function rangeName(s: CellRange) {
  const r = bounds(s),
    a = columnName(r.left) + (r.top + 1),
    b = columnName(r.right) + (r.bottom + 1);
  return a === b ? a : a + ":" + b;
}
const normalizedRows = (b: Block) => {
  const { rows, cols } = tableSize(b);
  return Array.from({ length: rows }, (_, r) =>
    Array.from({ length: cols }, (_, c) => b.rows?.[r]?.[c] || ""),
  );
};
const widths = (b: Block, n = tableSize(b).cols) =>
  Array.from({ length: n }, (_, i) => b.columnWidths?.[i] || 100 / n);
const normalizeWidths = (w: number[]) => {
  const sum = w.reduce((a, b) => a + b, 0);
  return w.map((x) => (100 * x) / sum);
};
function remap(b: Block, fn: (p: CellPoint) => CellPoint | null) {
  return Object.fromEntries(
    Object.entries(b.cellBlocks || {}).flatMap(([key, blocks]) => {
      const [row, col] = key.split(":").map(Number),
        p = fn({ row, col });
      return p ? [[p.row + ":" + p.col, blocks]] : [];
    }),
  );
}
function guardSize(rows: number, cols: number) {
  if (rows * cols > 50000)
    throw new Error(
      "This paste would exceed 50,000 cells. Paste a smaller range or split it into tables.",
    );
}
export function insertTableAxis(
  b: Block,
  axis: "row" | "column",
  at: number,
  count = 1,
): Partial<Block> {
  if (b.type === "plate")
    throw new Error(
      "A 96-well plate has fixed dimensions: 8 rows × 12 columns.",
    );
  const n = tableSize(b);
  count = Math.max(1, Math.floor(count));
  at = Math.max(0, Math.min(axis === "row" ? n.rows : n.cols, at));
  guardSize(
    n.rows + (axis === "row" ? count : 0),
    n.cols + (axis === "column" ? count : 0),
  );
  const rows = normalizedRows(b),
    w = widths(b);
  if (axis === "row")
    rows.splice(
      at,
      0,
      ...Array.from({ length: count }, () => Array(n.cols).fill("")),
    );
  else {
    for (const r of rows) r.splice(at, 0, ...Array(count).fill(""));
    w.splice(at, 0, ...Array(count).fill(100 / n.cols));
  }
  return {
    rows,
    ...(axis === "column" ? { columnWidths: normalizeWidths(w) } : {}),
    cellBlocks: remap(b, (p) => ({
      ...p,
      row: p.row + (axis === "row" && p.row >= at ? count : 0),
      col: p.col + (axis === "column" && p.col >= at ? count : 0),
    })),
  };
}
export function deleteTableAxis(
  b: Block,
  axis: "row" | "column",
  start: number,
  end = start,
): Partial<Block> {
  if (b.type === "plate")
    throw new Error(
      "A 96-well plate has fixed dimensions: 8 rows × 12 columns.",
    );
  const n = tableSize(b),
    max = (axis === "row" ? n.rows : n.cols) - 1;
  start = Math.max(0, Math.min(max, start));
  end = Math.max(start, Math.min(max, end));
  const count = end - start + 1;
  const rows = normalizedRows(b);
  if (axis === "row") rows.splice(start, count);
  else for (const r of rows) r.splice(start, count);
  if (!rows.length) rows.push(Array(n.cols).fill(""));
  if (!rows[0].length) for (const row of rows) row.push("");
  const w = widths(b);
  if (axis === "column") w.splice(start, count);
  return {
    rows,
    ...(axis === "column"
      ? { columnWidths: normalizeWidths(w.length ? w : [100]) }
      : {}),
    cellBlocks: remap(b, (p) => {
      const x = axis === "row" ? p.row : p.col;
      return x >= start && x <= end
        ? null
        : { ...p, [axis === "row" ? "row" : "col"]: x > end ? x - count : x };
    }),
  };
}
// Clear/cut affects text and inline formatting only. Nested media remain document objects.
export function clearTableCells(
  b: Block,
  selection: CellRange,
): Partial<Block> {
  const s = bounds(clampRange(selection, b)),
    rows = normalizedRows(b);
  for (let r = s.top; r <= s.bottom; r++)
    for (let c = s.left; c <= s.right; c++) rows[r][c] = "";
  return { rows };
}
export function pasteTableCells(
  b: Block,
  selection: CellRange,
  cells: string[][],
): { patch: Partial<Block>; selection: CellRange } {
  if (!cells.length || !cells[0]?.length)
    throw new Error("The clipboard did not contain table cells.");
  const s = bounds(clampRange(selection, b)),
    n = tableSize(b),
    h = cells.length,
    w = Math.max(...cells.map((r) => r.length));
  const fill = h === 1 && w === 1,
    height = fill ? s.bottom - s.top + 1 : h,
    width = fill ? s.right - s.left + 1 : w;
  const nr = Math.max(n.rows, s.top + height),
    nc = Math.max(n.cols, s.left + width);
  guardSize(nr, nc);
  if (b.type === "plate" && (nr > 8 || nc > 12))
    throw new Error(
      "This paste extends beyond H12. Select an earlier well or paste a smaller range; no wells were changed.",
    );
  const rows = Array.from({ length: nr }, (_, r) =>
    Array.from({ length: nc }, (_, c) => b.rows?.[r]?.[c] || ""),
  );
  for (let r = 0; r < height; r++)
    for (let c = 0; c < width; c++)
      rows[s.top + r][s.left + c] = sanitize(
        cells[fill ? 0 : r]?.[fill ? 0 : c] || "",
        true,
      );
  const ws = widths(b);
  while (ws.length < nc) ws.push(100 / n.cols);
  return {
    patch: {
      rows,
      ...(nc !== n.cols ? { columnWidths: normalizeWidths(ws) } : {}),
    },
    selection: {
      anchor: { row: s.top, col: s.left },
      focus: { row: s.top + height - 1, col: s.left + width - 1 },
    },
  };
}
export function cellText(html: string) {
  const d = new DOMParser().parseFromString(
    "<body>" + html + "</body>",
    "text/html",
  );
  for (const br of d.querySelectorAll("br")) br.replaceWith("\n");
  for (const el of d.querySelectorAll("p,div,li")) el.append("\n");
  return (d.body.textContent || "").replace(/\n$/, "").replace(/\u00a0/g, " ");
}
export function copyTableCells(b: Block, selection: CellRange) {
  const s = bounds(clampRange(selection, b)),
    rows = normalizedRows(b)
      .slice(s.top, s.bottom + 1)
      .map((r) => r.slice(s.left, s.right + 1)),
    quote = (s: string) =>
      /[\t\r\n"]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  return {
    text: rows
      .map((r) => r.map((c) => quote(cellText(c))).join("\t"))
      .join("\r\n"),
    html:
      "<table><tbody>" +
      rows
        .map(
          (r) =>
            "<tr>" +
            r.map((c) => "<td>" + sanitize(c, true) + "</td>").join("") +
            "</tr>",
        )
        .join("") +
      "</tbody></table>",
  };
}
/** Excel-style quoted TSV: tabs/newlines inside quoted values and doubled quotes. */
export function parseTSV(text: string): string[][] {
  const rows: string[][] = [[]];
  let cell = "",
    quoted = false;
  const endCell = () => {
    rows[rows.length - 1].push(esc(cell).replace(/\r?\n/g, "<br>"));
    cell = "";
  };
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '"' && (quoted || cell === "")) {
      if (quoted && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else quoted = !quoted;
    } else if (!quoted && (ch === "\t" || ch === "\r" || ch === "\n")) {
      endCell();
      if (ch !== "\t") {
        if (ch === "\r" && text[i + 1] === "\n") i++;
        rows.push([]);
      }
    } else cell += ch;
  }
  endCell();
  if (
    rows.length > 1 &&
    rows.at(-1)!.length === 1 &&
    rows.at(-1)![0] === "" &&
    /[\r\n]$/.test(text)
  )
    rows.pop();
  const w = Math.max(...rows.map((r) => r.length));
  guardSize(rows.length, w);
  return rows.map((r) => Array.from({ length: w }, (_, c) => r[c] || ""));
}
export function readTableClipboard(
  html: string,
  text: string,
): { cells: string[][]; note?: string } {
  const d = new DOMParser().parseFromString(html, "text/html"),
    table = d.querySelector("table");
  if (table) {
    const source = [...table.querySelectorAll("tr")].filter(
        (r) => r.closest("table") === table,
      ),
      rows: string[][] = [];
    let merged = false;
    source.forEach((row, r) => {
      rows[r] ??= [];
      let c = 0;
      for (const cell of [...row.children].filter((e) =>
        ["TD", "TH"].includes(e.tagName),
      )) {
        while (rows[r][c] !== undefined) c++;
        const rs = Math.max(
            1,
            Math.floor(Number(cell.getAttribute("rowspan"))) || 1,
          ),
          cs = Math.max(
            1,
            Math.floor(Number(cell.getAttribute("colspan"))) || 1,
          );
        guardSize(r + rs, c + cs);
        if (rs > 1 || cs > 1) merged = true;
        const clean = new DOMParser().parseFromString(
          "<body>" + sanitize(cell.innerHTML, true) + "</body>",
          "text/html",
        );
        if (clean.querySelector("img,iframe,table"))
          throw new Error(
            "Paste a text-only cell range. Add figures with the image tools; nested tables cannot be pasted into cells.",
          );
        for (const el of clean.querySelectorAll("*")) {
          el.removeAttribute("style");
          el.removeAttribute("class");
          el.removeAttribute("color");
          el.removeAttribute("face");
        }
        let content = clean.body.innerHTML;
        const weight = (cell as HTMLElement).style.fontWeight;
        if (weight === "bold" || Number(weight) >= 600)
          content = "<strong>" + content + "</strong>";
        for (let rr = r; rr < r + rs; rr++) {
          rows[rr] ??= [];
          for (let cc = c; cc < c + cs; cc++)
            rows[rr][cc] = rr === r && cc === c ? content : "";
        }
        c += cs;
      }
    });
    if (rows.length) {
      const w = Math.max(...rows.map((r) => r.length));
      guardSize(rows.length, w);
      return {
        cells: Array.from({ length: rows.length }, (_, r) =>
          Array.from({ length: w }, (_, c) => rows[r]?.[c] || ""),
        ),
        note: merged
          ? "Merged source cells were expanded into ordinary cells; their content is in the first cell."
          : undefined,
      };
    }
  }
  return { cells: parseTSV(text) };
}
