import {
  type Block,
  type Report,
  type CanvasFrame,
  type ShapeKind,
  type Theme,
  blockLabel,
  newBlock,
} from "./model";
import { esc } from "./security";
export const CANVAS_DRAG_TYPE = "application/x-composer-element";
export type CanvasTool = "select" | "text" | "image" | "document" | ShapeKind;
export const frameOf = (b: Block): CanvasFrame =>
  b.frame || { x: 40, y: 40, width: 360, height: 160 };
export const snap = (n: number, enabled: boolean) =>
  enabled ? Math.round(n / 10) * 10 : Math.round(n);
export function placeElement(
  doc: Report,
  b: Block,
  point?: { x: number; y: number },
): Block {
  if (!doc.canvas || b.type === "connector" || b.frame) return b;
  const sizes: Partial<Record<Block["type"], [number, number]>> = {
    title: [600, 75],
    heading: [480, 70],
    paragraph: [360, 120],
    caption: [360, 80],
    media: [440, (b.height || 300) + 60],
    table: [720, 300],
    plate: [600, 660],
    diagram: [760, 400],
    pcr: [850, 360],
    shape: [240, 130],
    divider: [500, 20],
    layout: [900, 480],
    section: [760, 500],
  };
  const [w, h] = sizes[b.type] || [440, 160],
    x = point?.x ?? 40 + (doc.blocks.length % 7) * 30,
    y = point?.y ?? 40 + (doc.blocks.length % 7) * 30;
  return {
    ...b,
    ...(b.type === "paragraph" && !b.style?.fontSize
      ? { style: { ...b.style, fontSize: 20 } }
      : {}),
    frame: {
      x: snap(Math.max(0, Math.min(doc.canvas.width - w, x)), doc.canvas.snap),
      y: snap(Math.max(0, Math.min(doc.canvas.height - h, y)), doc.canvas.snap),
      width: Math.min(w, doc.canvas.width),
      height: Math.min(h, doc.canvas.height),
    },
    ...(b.type === "diagram"
      ? { nodes: [], edges: [], diagramHeight: 380 }
      : {}),
    ...(b.type === "media"
      ? { width: 100, widthUnit: "%" as const, offset: 0 }
      : {}),
  };
}
export function clampFrame(frame: CanvasFrame, doc: Report): CanvasFrame {
  const c = doc.canvas;
  if (!c) return frame;
  const width = Math.max(20, Math.min(c.width, frame.width)),
    height = Math.max(16, Math.min(c.height, frame.height));
  return {
    ...frame,
    width,
    height,
    x: Math.max(0, Math.min(c.width - width, frame.x)),
    y: Math.max(0, Math.min(c.height - height, frame.y)),
  };
}
export function drawnElement(
  tool: Exclude<CanvasTool, "select">,
  start: { x: number; y: number },
  end: { x: number; y: number },
  doc: Report,
): Block {
  const frame = clampFrame(
    {
      x: Math.min(start.x, end.x),
      y: Math.min(start.y, end.y),
      width: Math.max(
        tool === "line" || tool === "arrow" || tool === "elbow" ? 20 : 80,
        Math.abs(end.x - start.x),
      ),
      height: Math.max(
        tool === "line" || tool === "arrow" || tool === "elbow" ? 16 : 50,
        Math.abs(end.y - start.y),
      ),
    },
    doc,
  );
  if (tool === "text")
    return {
      ...newBlock("paragraph"),
      html: "<p>Type here…</p>",
      style: { fontSize: 20 },
      frame,
    };
  if (tool === "image" || tool === "document")
    return {
      ...newBlock("media"),
      frame,
      mediaKind: tool,
      width: 100,
      widthUnit: "%",
      height: frame.height,
      lockRatio: false,
    };
  return {
    ...newBlock("shape"),
    frame,
    shape: {
      kind: tool,
      thickness: 2,
      flipX: end.x < start.x,
      flipY: end.y < start.y,
    },
  };
}
export function hitElement(doc: Report, p: { x: number; y: number }) {
  return [...doc.blocks]
    .reverse()
    .find(
      (b) =>
        b.type !== "connector" &&
        b.frame &&
        p.x >= b.frame.x &&
        p.x <= b.frame.x + b.frame.width &&
        p.y >= b.frame.y &&
        p.y <= b.frame.y + b.frame.height,
    );
}
export function nearestSide(b: Block, p: { x: number; y: number }) {
  const f = frameOf(b);
  return (["left", "right", "top", "bottom"] as const)
    .map((side) => ({
      side,
      d:
        side === "left"
          ? Math.abs(p.x - f.x)
          : side === "right"
            ? Math.abs(p.x - f.x - f.width)
            : side === "top"
              ? Math.abs(p.y - f.y)
              : Math.abs(p.y - f.y - f.height),
    }))
    .sort((a, b) => a.d - b.d)[0].side;
}
export function connectElements(
  a: Block,
  z: Block,
  elbow = false,
  start?: { x: number; y: number },
  end?: { x: number; y: number },
): Block {
  return {
    ...newBlock("connector"),
    connection: {
      source: a.id,
      target: z.id,
      sourceHandle: start ? nearestSide(a, start) : "right",
      targetHandle: end ? nearestSide(z, end) : "left",
      elbow,
      arrow: true,
      thickness: 2,
      label: "",
    },
  };
}
function anchor(b: Block, side = "right") {
  const f = frameOf(b);
  return {
    x:
      side === "left"
        ? f.x
        : side === "right"
          ? f.x + f.width
          : f.x + f.width / 2,
    y:
      side === "top"
        ? f.y
        : side === "bottom"
          ? f.y + f.height
          : f.y + f.height / 2,
  };
}
export function connectionGeometry(b: Block, doc: Report) {
  const c = b.connection,
    a = doc.blocks.find((x) => x.id === c?.source),
    z = doc.blocks.find((x) => x.id === c?.target);
  if (!c || !a || !z) return;
  const p = anchor(a, c.sourceHandle),
    q = anchor(z, c.targetHandle),
    mid = { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 };
  const vertical = ["top", "bottom"].includes(c.sourceHandle || "");
  const path = c.elbow
    ? vertical
      ? `M${p.x} ${p.y} V${mid.y} H${q.x} V${q.y}`
      : `M${p.x} ${p.y} H${mid.x} V${q.y} H${q.x}`
    : `M${p.x} ${p.y} L${q.x} ${q.y}`;
  return { p, q, mid, path };
}
const marker = (id: string, color: string) =>
  `<defs><marker id="${id}" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto"><path d="M0,0 L8,4 L0,8 Z" fill="${esc(color)}"/></marker></defs>`;
export function shapeSVG(b: Block, t: Theme) {
  const f = frameOf(b),
    s = b.shape || { kind: "rectangle", thickness: 2 },
    w = f.width,
    h = f.height,
    color = s.stroke || t.accent,
    fill = s.fill || t.surface,
    id = "shape-" + b.id;
  const stroke = `stroke="${esc(color)}" stroke-width="${s.thickness}"${s.dashed ? ' stroke-dasharray="8 5"' : ""}`;
  let inner = "";
  if (["line", "arrow", "elbow"].includes(s.kind)) {
    const x = s.flipX ? w - 8 : 8,
      y = s.flipY ? h - 8 : 8,
      xx = s.flipX ? 8 : w - 8,
      yy = s.flipY ? 8 : h - 8;
    inner =
      marker(id, color) +
      `<path d="${s.kind === "elbow" ? `M${x} ${y} H${w / 2} V${yy} H${xx}` : `M${x} ${y} L${xx} ${yy}`}" fill="none" ${stroke}${s.kind !== "line" ? ` marker-end="url(#${id})"` : ""}/>`;
  } else if (s.kind === "ellipse")
    inner = `<ellipse cx="${w / 2}" cy="${h / 2}" rx="${Math.max(1, w / 2 - 3)}" ry="${Math.max(1, h / 2 - 3)}" fill="${esc(fill)}" ${stroke}/>`;
  else if (s.kind === "diamond")
    inner = `<polygon points="${w / 2},3 ${w - 3},${h / 2} ${w / 2},${h - 3} 3,${h / 2}" fill="${esc(fill)}" ${stroke}/>`;
  else
    inner = `<rect x="3" y="3" width="${w - 6}" height="${h - 6}" rx="${s.kind === "rounded" ? 12 : 0}" fill="${esc(fill)}" ${stroke}/>`;
  const lines = (b.label || "").split("\n");
  inner += `<text x="${w / 2}" y="${h / 2 - (lines.length - 1) * 10}" text-anchor="middle" dominant-baseline="middle" fill="${esc(b.style?.color || t.text)}" font-size="${b.style?.fontSize || 18}">${lines.map((l, i) => `<tspan x="${w / 2}" dy="${i ? 20 : 0}">${esc(l)}</tspan>`).join("")}</text>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(b.label || s.kind)}" style="display:block;width:100%;height:100%;font-family:${esc(t.font)};">${inner}</svg>`;
}
export function connectorsSVG(doc: Report) {
  const c = doc.canvas!;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${c.width} ${c.height}" role="img" aria-label="Canvas connectors" style="position:absolute;left:0;top:0;width:100%;height:100%;overflow:visible;">` +
    doc.blocks
      .filter((b) => b.connection)
      .map((b) => {
        const g = connectionGeometry(b, doc);
        if (!g) return "";
        const e = b.connection!,
          id = "connect-" + b.id,
          color = e.color || doc.theme.accent;
        return (
          marker(id, color) +
          `<path d="${g.path}" fill="none" stroke="${esc(color)}" stroke-width="${e.thickness}"${e.arrow ? ` marker-end="url(#${id})"` : ""}/><text x="${g.mid.x}" y="${g.mid.y - 10}" text-anchor="middle" fill="${esc(doc.theme.text)}" font-family="${esc(doc.theme.font)}" font-size="13">${esc(e.label)}</text>`
        );
      })
      .join("") +
    "</svg>"
  );
}
export function connectorText(b: Block, doc: Report) {
  const c = b.connection;
  return c
    ? `${blockLabel(doc.blocks.find((x) => x.id === c.source) || b)} → ${blockLabel(doc.blocks.find((x) => x.id === c.target) || b)}${c.label ? " — " + c.label : ""}`
    : "";
}
