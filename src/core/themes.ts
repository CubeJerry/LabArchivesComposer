import type { Theme } from "./model";
const common = {
  radius: 4,
  spacing: 22,
  padding: 28,
  headingSize: 23,
  titleSize: 34,
  borderStyle: "solid" as const,
  contentWidth: 100,
  headingRule: true,
};
const sans = '"Helvetica Neue",Helvetica,Arial,sans-serif';
export const themes: Theme[] = [
  {
    ...common,
    id: "academia",
    name: "Academia Dark",
    description: "Warm mahogany, brass rules, scholarly restraint.",
    background: "#1C1714",
    surface: "#251E19",
    text: "#E8DFD4",
    secondary: "#BCA998",
    accent: "#C9A962",
    border: "#4A3F35",
    emphasis: "#8B2635",
    font: sans,
    headingFont: sans,
  },
  {
    ...common,
    id: "modern",
    name: "Modern Laboratory",
    description: "Open spacing, cool paper, fine teal accents.",
    background: "#FAFCFC",
    surface: "#EDF4F3",
    text: "#203536",
    secondary: "#536B6D",
    accent: "#1D726B",
    border: "#CCDCDA",
    emphasis: "#A34238",
    font: sans,
    headingFont: sans,
    radius: 8,
    spacing: 28,
    headingRule: false,
  },
  {
    ...common,
    id: "clinical",
    name: "Clinical Research",
    description: "Compact hierarchy and precise blue-grey rules.",
    background: "#FFFFFF",
    surface: "#EDF2F7",
    text: "#23364A",
    secondary: "#526578",
    accent: "#285D91",
    border: "#C8D3DF",
    emphasis: "#A13535",
    font: "Arial,Helvetica,sans-serif",
    headingFont: "Arial,Helvetica,sans-serif",
    radius: 0,
    spacing: 18,
    titleSize: 30,
    headingSize: 20,
    padding: 22,
  },
  {
    ...common,
    id: "journal",
    name: "Scientific Journal",
    description: "Serif manuscript typography and double rules.",
    background: "#FFFFFC",
    surface: "#F1F0EA",
    text: "#222721",
    secondary: "#5B6258",
    accent: "#486044",
    border: "#AEB5A9",
    emphasis: "#893C34",
    font: 'Georgia,"Times New Roman",serif',
    headingFont: 'Georgia,"Times New Roman",serif',
    radius: 0,
    spacing: 26,
    borderStyle: "double",
    titleSize: 38,
  },
  {
    ...common,
    id: "graphite",
    name: "Graphite",
    description: "Dense technical layouts with a mint signal.",
    background: "#1C2226",
    surface: "#262F34",
    text: "#E1E9E9",
    secondary: "#AFBDC1",
    accent: "#8BC6BB",
    border: "#445259",
    emphasis: "#B87869",
    font: sans,
    headingFont: '"Courier New",monospace',
    radius: 2,
    spacing: 18,
    titleSize: 32,
    headingSize: 21,
  },
];

/** Remap imported theme colours only in CSS/presentation attributes; scientific text and URLs are untouched. */
export function rethemeReport(
  doc: import("./model").Report,
  next: Theme,
): import("./model").Report {
  const old = doc.theme;
  const normal = (value: string) => {
    const e = document.createElement("span");
    e.style.color = value;
    return e.style.color.toLowerCase();
  };
  const colors = new Map<string, string>();
  for (const k of [
    "background",
    "surface",
    "text",
    "secondary",
    "accent",
    "border",
    "emphasis",
  ] as const)
    colors.set(normal(old[k]), next[k]);
  const css = (value: string) =>
    value.replace(
      /#[\da-f]{3,8}\b|rgba?\([^)]*\)/gi,
      (c) => colors.get(normal(c)) || c,
    );
  const rich = (value?: string) => {
    if (!value) return value;
    const d = new DOMParser().parseFromString(value, "text/html");
    for (const e of d.body.querySelectorAll("*")) {
      const s = e.getAttribute("style");
      if (s) e.setAttribute("style", css(s));
      for (const a of ["fill", "stroke"]) {
        const c = e.getAttribute(a);
        if (c) e.setAttribute(a, colors.get(normal(c)) || c);
      }
    }
    return d.body.innerHTML;
  };
  const apply = (bs: import("./model").Block[]): import("./model").Block[] =>
    bs.map((b) => ({
      ...b,
      style: b.style
        ? {
            ...b.style,
            color: b.style.color
              ? colors.get(normal(b.style.color)) || b.style.color
              : undefined,
            background: b.style.background
              ? colors.get(normal(b.style.background)) || b.style.background
              : undefined,
          }
        : undefined,
      html: rich(b.html),
      raw: rich(b.raw),
      attrs: b.attrs
        ? {
            ...b.attrs,
            ...(b.attrs.style ? { style: css(b.attrs.style) } : {}),
          }
        : undefined,
      children: b.children ? apply(b.children) : undefined,
      columns: b.columns?.map((c) => ({ ...c, blocks: apply(c.blocks) })),
      rows: b.rows?.map((r) => r.map((c) => rich(c) || "")),
      cellBlocks: b.cellBlocks
        ? Object.fromEntries(
            Object.entries(b.cellBlocks).map(([k, bs]) => [k, apply(bs)]),
          )
        : undefined,
    }));
  return { ...doc, theme: next, blocks: apply(doc.blocks) };
}
