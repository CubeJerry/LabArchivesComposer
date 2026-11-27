import {
  newBlock,
  uid,
  type Block,
  type Report,
  type Asset,
  type LibraryState,
} from "./model";
import { createReport } from "./templates";
import { sanitize, inferKind } from "./security";
const inlineTags = new Set([
  "SPAN",
  "STRONG",
  "B",
  "EM",
  "I",
  "U",
  "SUB",
  "SUP",
  "A",
  "BR",
  "CODE",
  "SMALL",
  "MARK",
  "S",
  "DEL",
]);
const containerTags = new Set([
  "DIV",
  "SECTION",
  "ARTICLE",
  "HEADER",
  "FOOTER",
  "MAIN",
  "ASIDE",
  "FIGURE",
  "TABLE",
  "TBODY",
  "THEAD",
  "TFOOT",
  "TR",
  "TD",
  "TH",
  "BLOCKQUOTE",
]);
function textStyle(el: HTMLElement) {
  return {
    fontSize: parseFloat(el.style.fontSize) || undefined,
    fontFamily: el.style.fontFamily || undefined,
    color: el.style.color || undefined,
    background: el.style.backgroundColor || undefined,
    align: (el.style.textAlign || undefined) as
      | "left"
      | "center"
      | "right"
      | undefined,
    weight: parseInt(el.style.fontWeight) || undefined,
    lineHeight: parseFloat(el.style.lineHeight) || undefined,
  };
}
function rawBlock(el: Element, note?: string): Block {
  return {
    ...newBlock("raw"),
    label: "Preserved " + el.tagName.toLowerCase(),
    raw: sanitize(el.outerHTML),
    originalRaw: el.outerHTML,
    importNotes: note ? [note] : [],
  };
}
function convertNodes(nodes: Node[]): Block[] {
  const result: Block[] = [];
  let buf = "";
  const flush = () => {
    if (buf.trim())
      result.push({ ...newBlock("paragraph"), html: sanitize(buf, true) });
    buf = "";
  };
  for (const n of nodes) {
    if (n.nodeType === 3) {
      buf += (n.textContent || "").replace(/&/g, "&amp;").replace(/</g, "&lt;");
      continue;
    }
    if (!(n instanceof Element)) continue;
    if (inlineTags.has(n.tagName)) {
      buf += n.outerHTML;
      continue;
    }
    flush();
    result.push(convert(n as HTMLElement));
  }
  flush();
  return result;
}
function convert(el: HTMLElement): Block {
  const tag = el.tagName.toUpperCase(),
    style = textStyle(el);
  if (tag === "IMG" || tag === "IFRAME") {
    const b = newBlock("media"),
      width = el.style.width || el.getAttribute("width") || "100%",
      url = el.getAttribute("src") || "";
    return {
      ...b,
      mediaKind: tag === "IFRAME" ? "document" : "image",
      url,
      width: parseFloat(width) || 100,
      widthUnit: width.includes("%") ? "%" : "px",
      height:
        parseFloat(el.style.height || el.getAttribute("height") || "") ||
        (tag === "IFRAME" ? 760 : 280),
      title: el.getAttribute("title") || "",
      showTitle: false,
      fallback: false,
      alt: el.getAttribute("alt") || "",
      style: { ...style, border: el.style.border !== "0px" },
    };
  }
  if (/^H[1-6]$/.test(tag))
    return {
      ...newBlock(tag === "H1" ? "title" : "heading"),
      html: sanitize(el.innerHTML, true),
      level: Number(tag[1]),
      style,
    };
  if (
    ["P", "UL", "OL", "FIGCAPTION"].includes(tag) &&
    !el.querySelector("img,iframe,svg,table")
  )
    return {
      ...newBlock(
        tag === "P" ? "paragraph" : tag === "FIGCAPTION" ? "caption" : "list",
      ),
      html:
        tag === "UL" || tag === "OL"
          ? sanitize(el.outerHTML, true)
          : sanitize(el.innerHTML, true),
      ordered: tag === "OL",
      style,
    };
  if (tag === "HR") return { ...newBlock("divider"), style };
  if (tag === "SVG")
    return rawBlock(
      el,
      "Imported SVG is preserved as a vector component; rebuild with the diagram tools for node editing.",
    );
  if (tag === "TABLE") {
    const rows = [
      ...el.querySelectorAll(
        ":scope > tbody > tr,:scope > thead > tr,:scope > tr,:scope > tfoot > tr",
      ),
    ] as HTMLTableRowElement[];
    if (
      rows.length &&
      !el.querySelector("table,iframe,img,svg,div,section,[rowspan],[colspan]")
    ) {
      return {
        ...newBlock("table"),
        rows: rows.map((r) =>
          [...r.cells].map((c) => sanitize(c.innerHTML, true)),
        ),
        header: !!rows[0].querySelector("th"),
        columnWidths: [...rows[0].cells].map(
          (c) => parseFloat(c.style.width) || 100 / rows[0].cells.length,
        ),
        style,
        cellPadding: parseFloat(rows[0].cells[0]?.style.padding) || 12,
      };
    }
  }
  if (containerTags.has(tag)) {
    if (
      !el.querySelector(
        "div,section,article,h1,h2,h3,h4,h5,h6,p,ul,ol,table,img,iframe,svg,hr,figure",
      ) &&
      ["DIV", "SECTION"].includes(tag)
    ) {
      return {
        ...newBlock(
          parseFloat(el.style.fontSize) >= 25 ? "heading" : "paragraph",
        ),
        html: sanitize(el.innerHTML, true),
        style,
      };
    }
    const sanitized = new DOMParser().parseFromString(
      sanitize((el.cloneNode(false) as Element).outerHTML),
      "text/html",
    ).body.firstElementChild;
    const attrs = Object.fromEntries(
      [...el.attributes]
        .filter(
          (a) =>
            !a.name.startsWith("on") &&
            !["srcdoc", "class", "id"].includes(a.name),
        )
        .map((a) => [a.name, a.value]),
    );
    if (sanitized?.getAttribute("style"))
      attrs.style = sanitized.getAttribute("style")!;
    return {
      id: uid(),
      type: "container",
      tag: tag.toLowerCase(),
      attrs,
      children: convertNodes([...el.childNodes]),
      label:
        tag === "TD"
          ? "Layout cell"
          : tag === "TABLE"
            ? "Imported table layout"
            : "Imported " + tag.toLowerCase(),
    };
  }
  return rawBlock(
    el,
    "This element is preserved in Advanced; active content is disabled in previews and export.",
  );
}
export function importHTML(html: string, name = "Imported report"): Report {
  const parsed = new DOMParser().parseFromString(html, "text/html");
  const doc = createReport("blank");
  doc.name = name;
  doc.originalHtml = html;
  doc.blocks = convertNodes([...parsed.body.childNodes]);
  doc.importNotes = [];
  if (/position\s*:\s*(absolute|fixed)/i.test(html))
    doc.importNotes.push(
      "Positioned HTML is imported into document flow. Use a Composer JSON backup to retain a free canvas and editable coordinates; the original HTML remains available for comparison.",
    );
  if (parsed.head.children.length)
    doc.importNotes.push(
      "Head content is retained in the original source; stylesheets and scripts are not used by the export.",
    );
  if (parsed.querySelector("[class]"))
    doc.importNotes.push(
      "Imported class-based formatting is not portable; the report uses inline styling. The original is retained for comparison.",
    );
  if (parsed.querySelector("script,[onclick],style,link,object,embed"))
    doc.importNotes.push(
      "Active or external dependencies were disabled. Original source is retained for comparison and backup.",
    );
  if (!doc.blocks.length) doc.blocks = [newBlock("paragraph")];
  return doc;
}
export async function clipboardHTML(
  html: string,
  addAsset: (data: string, name: string) => Promise<Asset>,
): Promise<Block[]> {
  const doc = importHTML(html);
  async function convert(bs: Block[]): Promise<void> {
    for (const b of bs) {
      if (
        b.type === "media" &&
        b.mediaKind === "image" &&
        b.url?.startsWith("data:image/")
      ) {
        const a = await addAsset(b.url, "Pasted image");
        b.assetId = a.id;
        b.url = "";
      }
      if (b.children) await convert(b.children);
      if (b.columns) for (const c of b.columns) await convert(c.blocks);
    }
  }
  await convert(doc.blocks);
  return doc.blocks;
}
export function validateReport(value: unknown): Report {
  if (!value || typeof value !== "object")
    throw new Error("This file does not contain a Composer document.");
  const d = value as Report;
  if (
    d.version !== 1 ||
    typeof d.id !== "string" ||
    typeof d.name !== "string" ||
    !Array.isArray(d.blocks) ||
    !d.theme
  )
    throw new Error("Unsupported document format or version.");
  const color = (value: unknown) =>
    typeof value === "string" && /^#[0-9a-f]{3,8}$/i.test(value);
  for (const key of [
    "background",
    "surface",
    "text",
    "secondary",
    "accent",
    "border",
    "emphasis",
  ] as const)
    if (!color(d.theme[key]))
      throw new Error("The theme contains an invalid colour.");
  for (const key of ["font", "headingFont", "name", "id"] as const)
    if (typeof d.theme[key] !== "string")
      throw new Error("The theme is incomplete.");
  for (const key of [
    "headingSize",
    "titleSize",
    "radius",
    "spacing",
    "padding",
    "contentWidth",
  ] as const)
    if (!Number.isFinite(d.theme[key]))
      throw new Error("The theme contains an invalid dimension.");
  const numeric = (v: unknown) => typeof v === "number" && Number.isFinite(v);
  const types = new Set([
    "title",
    "subtitle",
    "heading",
    "paragraph",
    "list",
    "steps",
    "note",
    "caption",
    "measurement",
    "divider",
    "section",
    "layout",
    "table",
    "plate",
    "media",
    "diagram",
    "pcr",
    "raw",
    "container",
    "shape",
    "connector",
  ]);
  let count = 0;
  const visit = (bs: Block[], depth = 0) => {
    if (depth > 50) throw new Error("Document nesting exceeds 50 levels.");
    for (const b of bs) {
      if (++count > 15000) throw new Error("Document exceeds 15,000 blocks.");
      if (!b || typeof b.id !== "string" || !types.has(b.type))
        throw new Error(
          "Document contains an unrecognized block. Your original file has not been changed.",
        );
      if (!/^[a-z0-9_-]{1,100}$/i.test(b.id))
        throw new Error("Invalid block identifier.");
      if (
        b.width !== undefined &&
        (!numeric(b.width) || b.width <= 0 || b.width > 4000)
      )
        throw new Error("Invalid block width.");
      if (b.widthUnit !== undefined && !["px", "%"].includes(b.widthUnit))
        throw new Error("Invalid block width unit.");
      if (
        b.frame &&
        (![b.frame.x, b.frame.y, b.frame.width, b.frame.height].every(
          numeric,
        ) ||
          b.frame.width <= 0 ||
          b.frame.height <= 0)
      )
        throw new Error("Invalid canvas element geometry.");
      if (
        b.shape &&
        (![
          "rectangle",
          "rounded",
          "ellipse",
          "diamond",
          "line",
          "arrow",
          "elbow",
        ].includes(b.shape.kind) ||
          !numeric(b.shape.thickness) ||
          (b.shape.fill && !color(b.shape.fill)) ||
          (b.shape.stroke && !color(b.shape.stroke)))
      )
        throw new Error("Invalid canvas shape.");
      if (
        b.connection &&
        (!numeric(b.connection.thickness) ||
          typeof b.connection.source !== "string" ||
          typeof b.connection.target !== "string" ||
          (b.connection.color && !color(b.connection.color)))
      )
        throw new Error("Invalid canvas connector.");
      if (b.type === "plate") {
        const p = b.plate;
        if (
          !p ||
          !Array.isArray(b.rows) ||
          b.rows.length !== 8 ||
          !b.rows.every(
            (r) =>
              Array.isArray(r) &&
              r.length === 12 &&
              r.every((v) => typeof v === "string"),
          ) ||
          !Array.isArray(p.columns) ||
          p.columns.length !== 12 ||
          !p.columns.every((c) => typeof c === "string") ||
          typeof p.unit !== "string" ||
          typeof p.showTable !== "boolean" ||
          !Array.isArray(p.groups) ||
          !p.groups.every(
            (g) =>
              typeof g.id === "string" &&
              /^[a-z0-9_-]{1,100}$/i.test(g.id) &&
              typeof g.label === "string" &&
              color(g.color),
          ) ||
          new Set(p.groups.map((g) => g.id)).size !== p.groups.length ||
          !p.assignments ||
          typeof p.assignments !== "object" ||
          Array.isArray(p.assignments) ||
          !Object.entries(p.assignments).every(
            ([k, v]) =>
              /^[0-7]:(?:[0-9]|1[01])$/.test(k) &&
              p.groups.some((g) => g.id === v),
          )
        )
          throw new Error(
            "Invalid 96-well plate. Expected 8 rows × 12 columns and valid well groups.",
          );
      }
      if (b.traceColor && !color(b.traceColor))
        throw new Error("Invalid PCR trace colour.");
      if (b.nodes)
        for (const n of b.nodes) {
          if (
            ![n.x, n.y, n.width, n.height].every(numeric) ||
            typeof n.label !== "string" ||
            (n.color && !color(n.color))
          )
            throw new Error("Invalid diagram node.");
        }
      if (b.edges)
        for (const e of b.edges) {
          if (!numeric(e.thickness) || (e.color && !color(e.color)))
            throw new Error("Invalid diagram connector.");
        }
      if (b.stages)
        for (const s of b.stages)
          if (
            !numeric(s.temp) ||
            typeof s.label !== "string" ||
            typeof s.duration !== "string"
          )
            throw new Error("Invalid thermocycler stage.");
      if (b.children) visit(b.children, depth + 1);
      if (b.columns) for (const c of b.columns) visit(c.blocks, depth + 1);
      if (b.cellBlocks)
        Object.values(b.cellBlocks).forEach((bs) => visit(bs, depth + 1));
    }
  };
  if (
    d.canvas &&
    (![d.canvas.width, d.canvas.height].every(numeric) ||
      d.canvas.width < 320 ||
      d.canvas.width > 6000 ||
      d.canvas.height < 320 ||
      d.canvas.height > 20000 ||
      !["positioned", "flow"].includes(d.canvas.exportMode))
  )
    throw new Error("Invalid canvas settings.");
  if (
    d.mediaPolicy !== undefined &&
    !["labarchives", "hosted"].includes(d.mediaPolicy)
  )
    throw new Error("Unknown media publishing policy.");
  visit(d.blocks);
  d.compatibility = d.compatibility !== false;
  d.svgMode = d.svgMode || "svg";
  return d;
}
export function parseBackup(text: string): {
  reports: Report[];
  assets: Asset[];
  library?: LibraryState;
} {
  const data = JSON.parse(text);
  if (data.format === "labarchives-composer-workspace") {
    const s = data.state as LibraryState;
    s.documents = s.documents.map(validateReport);
    s.templates = (s.templates || []).map(validateReport);
    return { reports: s.documents, assets: s.assets || [], library: s };
  }
  const doc = validateReport(data.document || data);
  return { reports: [doc], assets: data.assets || [] };
}
