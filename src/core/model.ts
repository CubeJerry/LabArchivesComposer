export type BlockType =
  | "title"
  | "subtitle"
  | "heading"
  | "paragraph"
  | "list"
  | "steps"
  | "note"
  | "caption"
  | "measurement"
  | "divider"
  | "section"
  | "layout"
  | "table"
  | "plate"
  | "media"
  | "diagram"
  | "pcr"
  | "raw"
  | "container"
  | "shape"
  | "connector";
export interface PlateGroup {
  id: string;
  label: string;
  color: string;
}
export interface PlateSettings {
  columns: string[];
  groups: PlateGroup[];
  assignments: Record<string, string>;
  unit: string;
  showTable: boolean;
}
export interface Theme {
  id: string;
  name: string;
  description: string;
  background: string;
  surface: string;
  text: string;
  secondary: string;
  accent: string;
  border: string;
  emphasis: string;
  font: string;
  headingFont: string;
  headingSize: number;
  titleSize: number;
  radius: number;
  spacing: number;
  padding: number;
  borderStyle: "solid" | "dashed" | "double";
  headingRule: boolean;
  contentWidth: number;
}
export interface BlockStyle {
  fontSize?: number;
  fontFamily?: string;
  color?: string;
  background?: string;
  align?: "left" | "center" | "right";
  weight?: number;
  lineHeight?: number;
  padding?: number;
  spacing?: number;
  border?: boolean;
}
export interface DiagramNode {
  id: string;
  label: string;
  x: number;
  y: number;
  width: number;
  height: number;
  color?: string;
  shape?: "rectangle" | "rounded" | "diamond";
}
export interface DiagramEdge {
  id: string;
  source: string;
  target: string;
  label: string;
  elbow: boolean;
  color?: string;
  thickness: number;
}
export interface PCRStage {
  label: string;
  temp: number;
  duration: string;
  enabled: boolean;
}
export interface CanvasFrame {
  x: number;
  y: number;
  width: number;
  height: number;
  locked?: boolean;
}
export type ShapeKind =
  | "rectangle"
  | "rounded"
  | "ellipse"
  | "diamond"
  | "line"
  | "arrow"
  | "elbow";
export interface CanvasSettings {
  width: number;
  height: number;
  grid: boolean;
  snap: boolean;
  exportMode: "positioned" | "flow";
}
export interface Block {
  id: string;
  type: BlockType;
  frame?: CanvasFrame;
  shape?: {
    kind: ShapeKind;
    fill?: string;
    stroke?: string;
    thickness: number;
    dashed?: boolean;
    flipX?: boolean;
    flipY?: boolean;
  };
  connection?: {
    source: string;
    target: string;
    sourceHandle?: string;
    targetHandle?: string;
    label: string;
    elbow: boolean;
    arrow: boolean;
    color?: string;
    thickness: number;
  };
  label?: string;
  html?: string;
  style?: BlockStyle;
  children?: Block[];
  columns?: { id: string; width: number; blocks: Block[] }[];
  level?: number;
  ordered?: boolean;
  tone?: "note" | "warning" | "conclusion";
  collapsed?: boolean;
  rows?: string[][];
  cellBlocks?: Record<string, Block[]>;
  columnWidths?: number[];
  header?: boolean;
  cellPadding?: number;
  borderMode?: "all" | "rows" | "none";
  plate?: PlateSettings;
  mediaKind?: "image" | "document" | "link";
  url?: string;
  assetId?: string;
  width?: number;
  widthUnit?: "%" | "px";
  height?: number;
  lockRatio?: boolean;
  fit?: "contain" | "cover";
  caption?: string;
  alt?: string;
  title?: string;
  showTitle?: boolean;
  fallback?: boolean;
  offset?: number;
  nodes?: DiagramNode[];
  edges?: DiagramEdge[];
  diagramHeight?: number;
  stages?: PCRStage[];
  cycles?: number;
  traceColor?: string;
  raw?: string;
  originalRaw?: string;
  importNotes?: string[];
  tag?: string;
  attrs?: Record<string, string>;
}
export interface Report {
  version: 1;
  canvas?: CanvasSettings;
  id: string;
  name: string;
  theme: Theme;
  blocks: Block[];
  updatedAt: string;
  originalHtml?: string;
  importNotes?: string[];
  compatibility: boolean;
  mediaPolicy?: "labarchives" | "hosted";
  svgMode: "svg" | "table";
}
export interface Asset {
  id: string;
  name: string;
  type: "image" | "document" | "link";
  data?: string;
  url?: string;
  documentUrl?: string;
  width: number;
  height: number;
  caption: string;
  group: string;
  mime?: string;
  createdAt: string;
}
export interface LibraryState {
  documents: Report[];
  assets: Asset[];
  themes: Theme[];
  templates: Report[];
  activeId?: string;
}
export const uid = () => crypto.randomUUID();
export const clone = <T>(v: T): T => structuredClone(v);
export const walk = (blocks: Block[]): Block[] =>
  blocks.flatMap((b) => [
    b,
    ...walk(b.children || []),
    ...(b.columns || []).flatMap((c) => walk(c.blocks)),
    ...Object.values(b.cellBlocks || {}).flatMap(walk),
  ]);
export function updateBlock(
  blocks: Block[],
  id: string,
  fn: (b: Block) => Block,
): Block[] {
  return blocks.map((b) =>
    b.id === id
      ? fn(b)
      : {
          ...b,
          ...(b.children ? { children: updateBlock(b.children, id, fn) } : {}),
          ...(b.columns
            ? {
                columns: b.columns.map((c) => ({
                  ...c,
                  blocks: updateBlock(c.blocks, id, fn),
                })),
              }
            : {}),
          ...(b.cellBlocks
            ? {
                cellBlocks: Object.fromEntries(
                  Object.entries(b.cellBlocks).map(([k, bs]) => [
                    k,
                    updateBlock(bs, id, fn),
                  ]),
                ),
              }
            : {}),
        },
  );
}
export function removeBlock(blocks: Block[], id: string): Block[] {
  return blocks
    .filter(
      (b) =>
        b.id !== id &&
        b.connection?.source !== id &&
        b.connection?.target !== id,
    )
    .map((b) => ({
      ...b,
      ...(b.children ? { children: removeBlock(b.children, id) } : {}),
      ...(b.columns
        ? {
            columns: b.columns.map((c) => ({
              ...c,
              blocks: removeBlock(c.blocks, id),
            })),
          }
        : {}),
      ...(b.cellBlocks
        ? {
            cellBlocks: Object.fromEntries(
              Object.entries(b.cellBlocks).map(([k, bs]) => [
                k,
                removeBlock(bs, id),
              ]),
            ),
          }
        : {}),
    }));
}
export interface Target {
  parent: string;
  index: number;
}
export function insertBlock(
  blocks: Block[],
  target: Target,
  b: Block,
): Block[] {
  if (target.parent === "root") {
    const a = [...blocks];
    a.splice(Math.min(target.index, a.length), 0, b);
    return a;
  }
  return blocks.map((x) => {
    if (target.parent.startsWith(x.id + ":")) {
      const cellKey = target.parent.slice(x.id.length + 1);
      return {
        ...x,
        cellBlocks: {
          ...x.cellBlocks,
          [cellKey]: insertBlock(
            x.cellBlocks?.[cellKey] || [],
            { parent: "root", index: target.index },
            b,
          ),
        },
      };
    }
    if (x.id === target.parent)
      return {
        ...x,
        children: insertBlock(
          x.children || [],
          { parent: "root", index: target.index },
          b,
        ),
      };
    return {
      ...x,
      children: x.children ? insertBlock(x.children, target, b) : undefined,
      columns: x.columns?.map((c) => ({
        ...c,
        blocks: insertBlock(
          c.blocks,
          {
            ...target,
            parent: c.id === target.parent ? "root" : target.parent,
          },
          b,
        ),
      })),
      cellBlocks: x.cellBlocks
        ? Object.fromEntries(
            Object.entries(x.cellBlocks).map(([k, bs]) => [
              k,
              insertBlock(
                bs,
                {
                  ...target,
                  parent:
                    x.id + ":" + k === target.parent ? "root" : target.parent,
                },
                b,
              ),
            ]),
          )
        : undefined,
    };
  });
}
export function locationOf(
  blocks: Block[],
  id: string,
  parent = "root",
): Target | undefined {
  for (let i = 0; i < blocks.length; i++) {
    const b = blocks[i];
    if (b.id === id) return { parent, index: i };
    const loc =
      locationOf(b.children || [], id, b.id) ||
      (b.columns || [])
        .map((c) => locationOf(c.blocks, id, c.id))
        .find(Boolean) ||
      Object.entries(b.cellBlocks || {})
        .map(([k, bs]) => locationOf(bs, id, b.id + ":" + k))
        .find(Boolean);
    if (loc) return loc;
  }
}
export function moveBlock(
  blocks: Block[],
  id: string,
  target: Target,
): Block[] {
  const b = walk(blocks).find((x) => x.id === id),
    from = locationOf(blocks, id);
  if (!b || !from) return blocks;
  if (
    walk([b]).some(
      (x) =>
        x.id === target.parent ||
        x.columns?.some((c) => c.id === target.parent) ||
        target.parent.startsWith(x.id + ":"),
    )
  )
    return blocks;
  const index =
    from.parent === target.parent && from.index < target.index
      ? target.index - 1
      : target.index;
  return insertBlock(removeBlock(blocks, id), { ...target, index }, b);
}
export function duplicateBlock(b: Block): Block {
  const n = clone(b);
  n.id = uid();
  if (n.frame) n.frame = { ...n.frame, x: n.frame.x + 24, y: n.frame.y + 24 };
  n.children = n.children?.map(duplicateBlock);
  n.columns = n.columns?.map((c) => ({
    ...c,
    id: uid(),
    blocks: c.blocks.map(duplicateBlock),
  }));
  if (n.cellBlocks)
    n.cellBlocks = Object.fromEntries(
      Object.entries(n.cellBlocks).map(([k, bs]) => [
        k,
        bs.map(duplicateBlock),
      ]),
    );
  return n;
}
export function plain(html = "") {
  return html
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .trim();
}
export const blockLabel = (b: Block) =>
  b.label ||
  b.title ||
  plain(b.html).slice(0, 44) ||
  {
    layout: "Columns",
    media: b.mediaKind === "document" ? "Document frame" : "Image frame",
    table: "Scientific table",
    plate: "96-well plate",
    pcr: "Thermocycler program",
    diagram: "Workflow diagram",
    raw: "Preserved HTML",
    section: "Section",
    container: "Imported panel",
    shape: "Shape",
    connector: "Connector",
  }[b.type as string] ||
  b.type;
export function newBlock(type: BlockType): Block {
  const b: Block = { id: uid(), type };
  switch (type) {
    case "title":
      return { ...b, html: "Untitled report" };
    case "subtitle":
      return { ...b, html: "Add a short description of this report." };
    case "heading":
      return { ...b, html: "Section heading", level: 2 };
    case "paragraph":
      return { ...b, html: "<p>Write your notes here.</p>" };
    case "caption":
      return { ...b, html: "<p>Figure caption</p>" };
    case "measurement":
      return {
        ...b,
        html: "<p><strong>Measurement</strong> · Add value and unit</p>",
      };
    case "list":
    case "steps":
      return {
        ...b,
        html:
          type === "steps"
            ? "<ol><li>Describe the first step.</li><li>Describe the next step.</li></ol>"
            : "<ul><li>Add an item.</li></ul>",
      };
    case "note":
      return { ...b, html: "<p>Add an important note.</p>", tone: "note" };
    case "section":
      return {
        ...b,
        label: "New section",
        children: [newBlock("heading"), newBlock("paragraph")],
      };
    case "layout":
      return {
        ...b,
        columns: [
          { id: uid(), width: 50, blocks: [newBlock("paragraph")] },
          { id: uid(), width: 50, blocks: [newBlock("paragraph")] },
        ],
      };
    case "table":
      return {
        ...b,
        rows: [
          ["Reagent", "Stock", "Amount", "Final"],
          ["", "", "", ""],
          ["", "", "", ""],
        ],
        header: true,
        cellPadding: 12,
        borderMode: "rows",
        columnWidths: [35, 20, 20, 25],
      };
    case "plate":
      return {
        ...b,
        label: "96-well plate",
        title: "96-well plate",
        rows: Array.from({ length: 8 }, () => Array(12).fill("")),
        header: false,
        cellPadding: 8,
        borderMode: "all",
        caption: "",
        plate: {
          columns: Array(12).fill(""),
          unit: "",
          showTable: false,
          assignments: {},
          groups: [
            { id: "buffer", label: "Buffer", color: "#567D91" },
            { id: "ligand", label: "Ligand", color: "#C9A962" },
            { id: "analyte", label: "Analyte", color: "#679683" },
            { id: "control", label: "Control", color: "#AB7C9D" },
            { id: "regeneration", label: "Regeneration", color: "#BE8263" },
          ],
        },
      };
    case "media":
      return {
        ...b,
        mediaKind: "image",
        width: 100,
        widthUnit: "%",
        height: 280,
        lockRatio: true,
        fit: "contain",
        alt: "",
        caption: "",
        fallback: true,
        style: { border: true },
      };
    case "diagram": {
      const a = uid(),
        c = uid(),
        d = uid();
      return {
        ...b,
        nodes: [
          {
            id: a,
            label: "Source material",
            x: 30,
            y: 85,
            width: 180,
            height: 70,
            shape: "rounded",
          },
          {
            id: c,
            label: "Assembly",
            x: 310,
            y: 85,
            width: 180,
            height: 70,
            shape: "rounded",
          },
          {
            id: d,
            label: "Verification",
            x: 590,
            y: 85,
            width: 180,
            height: 70,
            shape: "rounded",
          },
        ],
        edges: [
          {
            id: uid(),
            source: a,
            target: c,
            label: "",
            elbow: false,
            thickness: 2,
          },
          {
            id: uid(),
            source: c,
            target: d,
            label: "",
            elbow: false,
            thickness: 2,
          },
        ],
        diagramHeight: 280,
      };
    }
    case "pcr":
      return {
        ...b,
        cycles: 35,
        stages: [
          {
            label: "Initial denaturation",
            temp: 98,
            duration: "30 s",
            enabled: true,
          },
          { label: "Denaturation", temp: 98, duration: "10 s", enabled: true },
          { label: "Annealing", temp: 60, duration: "20 s", enabled: true },
          { label: "Extension", temp: 72, duration: "30 s", enabled: true },
          {
            label: "Final extension",
            temp: 72,
            duration: "5 min",
            enabled: true,
          },
          { label: "Hold", temp: 4, duration: "∞", enabled: true },
        ],
      };
    case "shape":
      return { ...b, label: "", shape: { kind: "rectangle", thickness: 2 } };
    case "connector":
      return {
        ...b,
        connection: {
          source: "",
          target: "",
          label: "",
          elbow: false,
          arrow: true,
          thickness: 2,
        },
      };
    case "raw":
      return {
        ...b,
        raw: '<div style="padding:12px;">Preserved component</div>',
      };
    default:
      return b;
  }
}
