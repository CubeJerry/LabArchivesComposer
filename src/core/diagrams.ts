import type { Block, Theme } from "./model";
import { esc } from "./security";
export function diagramSVG(b: Block, t: Theme): string {
  const ns = b.nodes || [],
    es = b.edges || [];
  const w = Math.max(820, ...ns.map((n) => n.x + n.width + 30)),
    h = Math.max(b.diagramHeight || 280, ...ns.map((n) => n.y + n.height + 35));
  const minX = Math.min(0, ...ns.map((n) => n.x - 20)),
    minY = Math.min(0, ...ns.map((n) => n.y - 20));
  const marker = "arrow-" + b.id;
  let s =
    '<svg xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Experimental workflow" viewBox="' +
    minX +
    " " +
    minY +
    " " +
    (w - minX) +
    " " +
    (h - minY) +
    '" style="display:block;width:100%;height:auto;font-family:' +
    esc(t.font) +
    ';"><title>Experimental workflow</title><defs><marker id="' +
    marker +
    '" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto-start-reverse"><path d="M0,0 L8,4 L0,8 Z" fill="' +
    t.accent +
    '"/></marker></defs>';
  for (const e of es) {
    const a = ns.find((n) => n.id === e.source),
      z = ns.find((n) => n.id === e.target);
    if (!a || !z) continue;
    const x = a.x + a.width,
      y = a.y + a.height / 2,
      xx = z.x,
      yy = z.y + z.height / 2;
    const mid = (x + xx) / 2;
    s +=
      '<path d="' +
      (e.elbow
        ? "M" + x + " " + y + " H" + mid + " V" + yy + " H" + xx
        : "M" + x + " " + y + " L" + xx + " " + yy) +
      '" stroke="' +
      (e.color || t.accent) +
      '" stroke-width="' +
      (e.thickness || 2) +
      '" fill="none" marker-end="url(#' +
      marker +
      ')"/><text x="' +
      mid +
      '" y="' +
      ((y + yy) / 2 - 12) +
      '" text-anchor="middle" fill="' +
      t.secondary +
      '" font-size="12">' +
      esc(e.label) +
      "</text>";
  }
  for (const n of ns) {
    const fill = n.color || t.surface;
    s +=
      n.shape === "diamond"
        ? '<polygon points="' +
          (n.x + n.width / 2) +
          "," +
          n.y +
          " " +
          (n.x + n.width) +
          "," +
          (n.y + n.height / 2) +
          " " +
          (n.x + n.width / 2) +
          "," +
          (n.y + n.height) +
          " " +
          n.x +
          "," +
          (n.y + n.height / 2) +
          '" fill="' +
          fill +
          '" stroke="' +
          t.accent +
          '"/>'
        : '<rect x="' +
          n.x +
          '" y="' +
          n.y +
          '" width="' +
          n.width +
          '" height="' +
          n.height +
          '" rx="' +
          (n.shape === "rounded" ? 8 : 0) +
          '" fill="' +
          fill +
          '" stroke="' +
          t.accent +
          '"/>';
    const words = n.label.split(/\s+/),
      lines: string[] = [];
    let line = "";
    const chars = Math.max(10, Math.floor(n.width / 8));
    for (const word of words) {
      if ((line + " " + word).length > chars) {
        lines.push(line);
        line = word;
      } else line += (line ? " " : "") + word;
    }
    if (line) lines.push(line);
    s +=
      '<text x="' +
      (n.x + n.width / 2) +
      '" y="' +
      (n.y + n.height / 2 - (lines.length - 1) * 9) +
      '" fill="' +
      t.text +
      '" text-anchor="middle" font-size="14">' +
      lines
        .map(
          (l, i) =>
            '<tspan x="' +
            (n.x + n.width / 2) +
            '" dy="' +
            (i ? 18 : 0) +
            '">' +
            esc(l) +
            "</tspan>",
        )
        .join("") +
      "</text>";
  }
  return s + "</svg>";
}
export function pcrSVG(b: Block, t: Theme): string {
  const stages = (b.stages || [])
    .map((s, i) => ({ ...s, i }))
    .filter((s) => s.enabled);
  const w = 950,
    h = 360,
    color = b.traceColor || t.accent,
    step = 830 / Math.max(1, stages.length),
    y = (temp: number) => 260 - (Math.max(0, Math.min(110, temp)) / 110) * 180;
  let s =
    '<svg xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Schematic PCR temperature program, one representative cycle" viewBox="0 0 ' +
    w +
    " " +
    h +
    '" style="display:block;width:100%;height:auto;font-family:' +
    esc(t.font) +
    ';"><title>PCR program: one representative cycle; ' +
    (b.cycles || 35) +
    " cycles total. Schematic; time and ramp rates are not to scale.</title>";
  for (const temp of [20, 40, 60, 80, 100])
    s +=
      '<line x1="55" y1="' +
      y(temp) +
      '" x2="920" y2="' +
      y(temp) +
      '" stroke="' +
      t.border +
      '" stroke-width="1"/><text x="43" y="' +
      (y(temp) + 4) +
      '" text-anchor="end" fill="' +
      t.secondary +
      '" font-size="11">' +
      temp +
      "°</text>";
  const c = stages.map((a, j) => ({
    ...a,
    x: 70 + j * step,
    start: 70 + j * step,
    end: 70 + j * step + step * 0.62,
    y: y(a.temp),
  }));
  const cycle = c.filter((a) => a.i >= 1 && a.i <= 3);
  if (cycle.length) {
    const a = cycle[0],
      z = cycle[cycle.length - 1];
    s +=
      '<rect x="' +
      (a.start - 10) +
      '" y="46" width="' +
      (z.end - a.start + 20) +
      '" height="237" fill="' +
      t.surface +
      '" stroke="' +
      t.border +
      '" rx="4"/><path d="M' +
      a.start +
      " 34 V26 H" +
      z.end +
      ' V34" stroke="' +
      color +
      '" fill="none"/><text x="' +
      (a.start + z.end) / 2 +
      '" y="17" text-anchor="middle" fill="' +
      color +
      '" font-size="14">One representative cycle ×' +
      (b.cycles || 35) +
      "</text>";
  }
  let path = "";
  for (let i = 0; i < c.length; i++) {
    const a = c[i];
    path += (i ? " L" : "M") + a.start + " " + a.y + " L" + a.end + " " + a.y;
  }
  s +=
    '<path d="' +
    path +
    '" fill="none" stroke="' +
    color +
    '" stroke-width="3" stroke-linejoin="round"/>';
  for (const a of c) {
    s +=
      '<text x="' +
      (a.start + a.end) / 2 +
      '" y="' +
      (a.y - 10) +
      '" text-anchor="middle" fill="' +
      t.text +
      '" font-size="14">' +
      a.temp +
      ' °C</text><text x="' +
      (a.start + a.end) / 2 +
      '" y="' +
      (a.y + 20) +
      '" text-anchor="middle" fill="' +
      t.secondary +
      '" font-size="12">' +
      esc(a.duration) +
      '</text><text x="' +
      (a.start + a.end) / 2 +
      '" y="309" text-anchor="middle" fill="' +
      t.text +
      '" font-size="11">' +
      esc(a.label) +
      "</text>";
  }
  return (
    s +
    '<text x="55" y="346" fill="' +
    t.secondary +
    '" font-size="11">Schematic trace · plateau widths and sloped transitions are not time-scaled · no ramp rate assumed</text></svg>'
  );
}
