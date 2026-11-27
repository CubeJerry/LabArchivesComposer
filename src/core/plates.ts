import type { Block, Theme } from "./model";
import { esc } from "./security";
import { bounds, cellText, clampRange, type CellRange } from "./tables";

export const wellName = (row: number, col: number) =>
  String.fromCharCode(65 + row) + (col + 1);
export function wellRangeName(range: CellRange) {
  const s = bounds(range),
    a = wellName(s.top, s.left),
    z = wellName(s.bottom, s.right);
  return a === z ? a : a + ":" + z;
}
export function assignWells(
  b: Block,
  range: CellRange,
  group: string,
): Partial<Block> {
  if (!b.plate) return {};
  const assignments = { ...b.plate.assignments },
    s = bounds(clampRange(range, b));
  for (let r = s.top; r <= s.bottom; r++)
    for (let c = s.left; c <= s.right; c++) {
      const key = r + ":" + c;
      if (group) assignments[key] = group;
      else delete assignments[key];
    }
  return { plate: { ...b.plate, assignments } };
}
function wrap(text: string, width: number) {
  const lines: string[] = [];
  let line = "";
  for (const word of text.replace(/\s+/g, " ").trim().split(" ")) {
    const chunks = Array.from(word);
    if (line && line.length + word.length + 1 > width) {
      lines.push(line);
      line = "";
    }
    while (chunks.length > width) {
      if (line) {
        lines.push(line);
        line = "";
      }
      lines.push(chunks.splice(0, width).join(""));
    }
    const rest = chunks.join("");
    if (rest) line += (line ? " " : "") + rest;
  }
  if (line) lines.push(line);
  return lines;
}
export function plateNeedsTable(b: Block) {
  return (
    !!b.plate?.showTable ||
    (b.rows || []).some((r) => r.some((v) => wrap(cellText(v), 9).length > 2))
  );
}
/** Static SVG shared by the visual editor and independent HTML serializer. */
export function plateSVG(
  b: Block,
  t: Theme,
  options?: { selection?: CellRange; interactive?: boolean },
): string {
  const p = b.plate,
    headings = Array.from({ length: 12 }, (_, c) =>
      wrap(p?.columns[c] || "", 14),
    ),
    header = 58 + Math.max(0, ...headings.map((h) => h.length)) * 15,
    step = 86,
    left = 60,
    width = 1120,
    height = header + 8 * step + 30;
  const selected = options?.selection ? bounds(options.selection) : undefined;
  const text = (
    x: number,
    y: number,
    value: string,
    size = 13,
    color = t.text,
    extra = "",
  ) =>
    `<text x="${x}" y="${y}" text-anchor="middle" fill="${esc(color)}" font-size="${size}" ${extra}>${esc(value)}</text>`;
  let inner = `<title>${esc(b.title || "96-well plate")}</title><desc>96 wells, rows A to H, columns 1 to 12. ${esc(p?.unit || "Units are recorded in the column labels or well values.")}</desc><rect x="1" y="1" width="${width - 2}" height="${height - 2}" rx="8" fill="${esc(t.surface)}" stroke="${esc(t.border)}"/>`;
  for (let c = 0; c < 12; c++) {
    const x = left + 43 + c * step;
    inner += text(x, 26, String(c + 1), 15, t.accent, 'font-weight="600"');
    headings[c].forEach(
      (l, i) => (inner += text(x, 46 + i * 15, l, 12, t.secondary)),
    );
  }
  for (let r = 0; r < 8; r++) {
    const y = header + 43 + r * step;
    inner += text(
      26,
      y + 5,
      String.fromCharCode(65 + r),
      15,
      t.accent,
      'font-weight="600"',
    );
    for (let c = 0; c < 12; c++) {
      const x = left + 43 + c * step,
        key = r + ":" + c,
        value = cellText(b.rows?.[r]?.[c] || ""),
        group = p?.groups.find((g) => g.id === p.assignments[key]),
        lines = wrap(value, 9),
        shown =
          lines.length > 2 ? [lines[0], lines[1].slice(0, 7) + "…"] : lines;
      const color = group?.color || t.border,
        isSelected =
          selected &&
          r >= selected.top &&
          r <= selected.bottom &&
          c >= selected.left &&
          c <= selected.right;
      const label =
        wellName(r, c) +
        ": " +
        (value || "Empty") +
        (group ? " · " + group.label : "");
      inner += `<g${options?.interactive ? ` data-well="${key}" role="button" tabindex="0" aria-label="${esc(label)}" aria-pressed="${!!isSelected}"` : ""}><title>${esc(label)}</title><rect x="${x - 41}" y="${y - 41}" width="82" height="82" rx="6" fill="${esc(t.surface)}" stroke="${esc(isSelected ? t.accent : t.surface)}" stroke-width="2"/><circle cx="${x}" cy="${y}" r="34" fill="${esc(t.background)}" stroke="${esc(color)}" stroke-width="${group ? 3 : 1.2}"/>`;
      if (group)
        inner += `<circle cx="${x}" cy="${y}" r="31" fill="${esc(color)}" fill-opacity="0.13"/>`;
      if (shown.length)
        shown.forEach(
          (line, i) =>
            (inner += text(
              x,
              y + 5 + (i - (shown.length - 1) / 2) * 16,
              line,
              13,
            )),
        );
      else inner += text(x, y + 4, "—", 12, t.secondary);
      inner += "</g>";
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" role="${options?.interactive ? "group" : "img"}" aria-label="${esc(b.title || "96-well plate")}" style="display:block;width:100%;height:auto;font-family:${esc(t.font)};">${inner}</svg>`;
}
export function plateLegendHTML(b: Block, t: Theme) {
  return (
    '<div style="margin:12px 0;color:' +
    t.secondary +
    ";font-family:" +
    esc(t.font) +
    ';font-size:13px;line-height:2;">' +
    (b.plate?.groups || [])
      .filter((g) => Object.values(b.plate?.assignments || {}).includes(g.id))
      .map(
        (g) =>
          '<span style="display:inline-block;margin-right:20px;"><span style="display:inline-block;width:10px;height:10px;margin-right:7px;border:2px solid ' +
          esc(g.color) +
          ';border-radius:50%;vertical-align:middle;"></span>' +
          esc(g.label) +
          "</span>",
      )
      .join("") +
    "</div>"
  );
}
export function plateTableHTML(b: Block, t: Theme) {
  const cell = (s: string, header = false) =>
    `<${header ? "th" : "td"} style="padding:8px;border:1px solid ${t.border};text-align:left;vertical-align:top;overflow-wrap:anywhere;color:${header ? t.accent : t.text};font-size:12px;"${header ? ' scope="col"' : ""}>${s}</${header ? "th" : "td"}>`;
  let html =
    '<table style="width:100%;border-collapse:collapse;table-layout:fixed;font-family:' +
    esc(t.font) +
    ';"><thead><tr>' +
    cell("Well", true) +
    Array.from({ length: 12 }, (_, c) =>
      cell(
        String(c + 1) +
          (b.plate?.columns[c] ? "<br>" + esc(b.plate.columns[c]) : ""),
        true,
      ),
    ).join("") +
    "</tr></thead><tbody>";
  for (let r = 0; r < 8; r++)
    html +=
      "<tr>" +
      cell(String.fromCharCode(65 + r)) +
      Array.from({ length: 12 }, (_, c) => {
        const group = b.plate?.groups.find(
          (g) => g.id === b.plate?.assignments[r + ":" + c],
        );
        return cell(
          esc(cellText(b.rows?.[r]?.[c] || "")).replace(/\n/g, "<br>") +
            (group
              ? '<br><span style="color:' +
                t.secondary +
                ';font-size:11px;">' +
                esc(group.label) +
                "</span>"
              : ""),
        );
      }).join("") +
      "</tr>";
  return html + "</tbody></table>";
}
