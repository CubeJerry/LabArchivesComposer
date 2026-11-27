import type { Report, Block, Theme, Asset } from "./model";
import { walk, blockLabel } from "./model";
import {
  esc,
  sanitize,
  flatten,
  readable,
  safeUrl,
  isLabArchives,
} from "./security";
import { shapeSVG, connectorsSVG, connectorText, frameOf } from "./freeform";
import { diagramSVG, pcrSVG } from "./diagrams";
import { flowSizing } from "./sizing";
import { parseFragment } from "parse5";
import {
  plateSVG,
  plateLegendHTML,
  plateTableHTML,
  plateNeedsTable,
} from "./plates";
import {
  mediaSource,
  effectiveMediaKind,
  mediaProblem,
  isLabArchivesHost,
} from "./media";
export { mediaSource, effectiveMediaKind } from "./media";
export interface Issue {
  severity: "error" | "warning" | "info";
  message: string;
  blockId?: string;
  code: string;
}
const style = (s: Record<string, unknown>) =>
  Object.entries(s)
    .filter(([, v]) => v !== undefined && v !== "")
    .map(([k, v]) => k + ":" + v)
    .join(";") + ";";
const tag = (
  name: string,
  s: Record<string, unknown>,
  inner: string,
  attrs = "",
) =>
  "<" +
  name +
  ' style="' +
  esc(style(s)) +
  '"' +
  attrs +
  ">" +
  inner +
  "</" +
  name +
  ">";
function inlineRich(html: string, t: Theme) {
  const d = new DOMParser().parseFromString(
    "<body>" + sanitize(html, true) + "</body>",
    "text/html",
  );
  for (const e of d.body.querySelectorAll("*")) {
    const h = e as HTMLElement;
    const defaults: Record<string, string> = {
      color: "inherit",
      "font-family": "inherit",
    };
    if (["P", "UL", "OL"].includes(e.tagName)) {
      defaults.margin = "0 0 8px";
      defaults["line-height"] = "inherit";
    }
    if (e.tagName === "A") {
      defaults.color = t.accent;
      defaults["text-decoration"] = "underline";
    }
    for (const [p, v] of Object.entries(defaults))
      if (!h.style.getPropertyValue(p)) h.style.setProperty(p, v);
  }
  return d.body.innerHTML;
}
export function blockHTML(
  b: Block,
  t: Theme,
  assets: Asset[],
  svgMode: "svg" | "table" = "svg",
  mode: "export" | "preview" = "export",
): string {
  const content = blockContentHTML(b, t, assets, svgMode, mode),
    sizing = flowSizing(b);
  if (!sizing) return content;
  return tag(
    "div",
    Object.fromEntries(
      Object.entries(sizing).map(([k, v]) => [
        k.replace(/[A-Z]/g, (c) => "-" + c.toLowerCase()),
        v,
      ]),
    ),
    content,
  );
}
function blockContentHTML(
  b: Block,
  t: Theme,
  assets: Asset[],
  svgMode: "svg" | "table",
  mode: "export" | "preview",
): string {
  const s = b.style || {};
  const common: Record<string, unknown> = {
    "box-sizing": "border-box",
    color: s.color || t.text,
    "font-family": s.fontFamily || t.font,
    "font-size": (s.fontSize || 15) + "px",
    "line-height": s.lineHeight || 1.6,
    "text-align": s.align || "left",
    "font-weight": s.weight || 400,
    background: s.background,
    padding: s.padding !== undefined ? s.padding + "px" : undefined,
    "margin-bottom": (s.spacing ?? t.spacing) + "px",
  };
  const child = (bb: Block[]) =>
    bb.map((x) => blockHTML(x, t, assets, svgMode, mode)).join("");
  const rich = () => inlineRich(b.html || "", t);
  if (
    [
      "title",
      "subtitle",
      "heading",
      "paragraph",
      "caption",
      "measurement",
      "list",
      "steps",
      "note",
    ].includes(b.type)
  ) {
    if (b.type === "title" || b.type === "heading") {
      const d = new DOMParser().parseFromString(rich(), "text/html");
      for (const p of [...d.body.querySelectorAll("p")])
        p.replaceWith(...p.childNodes);
      return tag(
        b.type === "title" ? "h1" : "h" + Math.min(6, b.level || 2),
        {
          ...common,
          "font-family": s.fontFamily || t.headingFont,
          "font-size":
            (s.fontSize || (b.type === "title" ? t.titleSize : t.headingSize)) +
            "px",
          "font-weight": s.weight || 600,
          "line-height": 1.25,
          margin: "0 0 " + t.spacing + "px",
          "padding-bottom":
            b.type === "heading" && t.headingRule ? "10px" : undefined,
          "border-bottom":
            b.type === "heading" && t.headingRule
              ? "1px " + t.borderStyle + " " + t.border
              : undefined,
        },
        d.body.innerHTML,
      );
    }
    if (b.type === "subtitle" || b.type === "caption") {
      common.color = s.color || t.secondary;
      common["font-size"] =
        (s.fontSize || (b.type === "caption" ? 13 : 16)) + "px";
    }
    if (b.type === "note" || b.type === "measurement") {
      common.background = s.background || t.surface;
      common.padding = (s.padding ?? 16) + "px";
      common["border-left"] =
        "3px solid " + (b.tone === "warning" ? t.emphasis : t.accent);
      common["border-radius"] = t.radius + "px";
    }
    return tag("div", common, rich());
  }
  if (b.type === "divider")
    return (
      '<hr style="' +
      esc(
        style({
          border: 0,
          "border-top": "1px " + t.borderStyle + " " + t.border,
          margin: t.spacing + "px 0",
        }),
      ) +
      '">'
    );
  if (b.type === "section")
    return tag(
      "div",
      {
        "box-sizing": "border-box",
        "margin-bottom": t.spacing + "px",
        background: s.background,
        padding: s.padding !== undefined ? s.padding + "px" : undefined,
      },
      child(b.children || []),
    );
  if (b.type === "container")
    return (
      "<" +
      (b.tag || "div") +
      " " +
      Object.entries(b.attrs || {})
        .filter(
          ([k]) =>
            !["class", "id", "style", "contenteditable"].includes(k) &&
            !k.startsWith("on"),
        )
        .map(([k, v]) => k + '="' + esc(v) + '"')
        .join(" ") +
      ' style="' +
      esc(
        (b.attrs?.style || "") +
          (s.background ? "background:" + s.background + ";" : "") +
          (s.padding !== undefined ? "padding:" + s.padding + "px;" : ""),
      ) +
      '">' +
      child(b.children || []) +
      "</" +
      (b.tag || "div") +
      ">"
    );
  if (b.type === "layout")
    return tag(
      "table",
      {
        width: "100%",
        "max-width": "none",
        "table-layout": "fixed",
        "border-collapse": "separate",
        "border-spacing": "0",
        "margin-bottom": t.spacing + "px",
      },
      "<tbody><tr>" +
        (b.columns || [])
          .map((c, i) =>
            tag(
              "td",
              {
                width: c.width + "%",
                "vertical-align": "top",
                padding:
                  "0 " +
                  (i < (b.columns || []).length - 1 ? "12px" : "0") +
                  " 0 " +
                  (i ? "12px" : "0"),
                "overflow-wrap": "anywhere",
              },
              child(c.blocks),
            ),
          )
          .join("") +
        "</tr></tbody>",
      ' role="presentation"',
    );
  if (b.type === "table") {
    return tag(
      "table",
      {
        ...common,
        width: "100%",
        "border-collapse": "collapse",
        "table-layout": "fixed",
      },
      "<tbody>" +
        (b.rows || [])
          .map(
            (r, ri) =>
              "<tr>" +
              r
                .map((v, ci) =>
                  tag(
                    ri === 0 && b.header ? "th" : "td",
                    {
                      padding: (b.cellPadding ?? 12) + "px",
                      "vertical-align": "top",
                      "text-align": "left",
                      width: b.columnWidths?.[ci]
                        ? b.columnWidths[ci] + "%"
                        : undefined,
                      border:
                        b.borderMode === "all"
                          ? "1px solid " + t.border
                          : undefined,
                      "border-bottom":
                        b.borderMode === "rows"
                          ? "1px solid " + t.border
                          : undefined,
                      background: ri === 0 && b.header ? t.surface : undefined,
                      color: ri === 0 && b.header ? t.accent : t.text,
                      "font-weight": ri === 0 && b.header ? 600 : 400,
                      "overflow-wrap": "anywhere",
                    },
                    inlineRich(v, t) +
                      child(b.cellBlocks?.[ri + ":" + ci] || []),
                    ri === 0 && b.header ? ' scope="col"' : "",
                  ),
                )
                .join("") +
              "</tr>",
          )
          .join("") +
        "</tbody>",
    );
  }
  if (b.type === "plate") {
    const exact = plateNeedsTable(b);
    return tag(
      "figure",
      { ...common, margin: "0 0 " + t.spacing + "px" },
      tag(
        "div",
        {
          color: t.accent,
          "font-weight": 600,
          "font-size": "16px",
          "margin-bottom": "12px",
        },
        esc(b.title || "96-well plate"),
      ) +
        (b.plate?.unit
          ? tag(
              "p",
              { color: t.secondary, "font-size": "13px" },
              esc(b.plate.unit),
            )
          : "") +
        (svgMode === "svg" ? plateSVG(b, t) : "") +
        plateLegendHTML(b, t) +
        (exact || svgMode === "table"
          ? (!b.plate?.showTable && exact && svgMode === "svg"
              ? tag(
                  "p",
                  { color: t.secondary, "font-size": "12px" },
                  "Long labels are abbreviated in the map; full well assignments are listed below.",
                )
              : "") + plateTableHTML(b, t)
          : "") +
        (b.caption
          ? tag(
              "figcaption",
              { color: t.secondary, "font-size": "13px", "margin-top": "12px" },
              esc(b.caption),
            )
          : ""),
    );
  }
  if (b.type === "media") {
    const kind = effectiveMediaKind(b, assets);
    const url =
        mediaSource(b, assets) ||
        (mode === "preview"
          ? assets.find((a) => a.id === b.assetId)?.data
          : "") ||
        "",
      valid =
        (/^https?:/i.test(url) && safeUrl(url)) ||
        (mode === "preview" && kind === "image" && safeUrl(url, true));
    let inner = "";
    const width = (b.width ?? 100) + (b.widthUnit || "%");
    const ms = {
      display: "block",
      width: "100%",
      height: (b.height || 280) + "px",
      border: "0",
      "object-fit": b.fit || "contain",
      background: t.surface,
    };
    if (b.title && b.showTitle !== false)
      inner += tag(
        "div",
        {
          padding: "10px 12px",
          color: t.accent,
          background: t.surface,
          "font-size": "13px",
          "font-weight": 600,
        },
        esc(b.title),
      );
    if (!valid)
      inner += tag(
        "div",
        {
          "box-sizing": "border-box",
          height: ms.height,
          padding: "24px",
          border: "1px dashed " + t.accent,
          color: t.secondary,
          "min-height": "100px",
        },
        esc(
          (b.assetId
            ? "Local image requires hosting: "
            : "Unresolved media frame: ") +
            (b.alt || b.title || "Untitled media"),
        ),
      );
    else if (kind === "document")
      inner +=
        '<iframe src="' +
        esc(url) +
        '" title="' +
        esc(b.title || b.alt || "Embedded document") +
        '" loading="lazy" style="' +
        esc(style(ms)) +
        '"></iframe>';
    else if (kind === "link")
      inner +=
        '<a href="' +
        esc(url) +
        '" target="_blank" rel="noopener noreferrer" style="color:' +
        t.accent +
        ';display:block;padding:16px;">' +
        esc(b.title || "Open file") +
        "</a>";
    else
      inner +=
        '<img src="' +
        esc(url) +
        '" alt="' +
        esc(b.alt || "") +
        '" style="' +
        esc(style(ms)) +
        '">';
    if (b.caption)
      inner += tag(
        "figcaption",
        {
          "font-size": "13px",
          color: t.secondary,
          padding: "12px",
          "line-height": 1.5,
        },
        esc(b.caption),
      );
    if (valid && b.fallback && kind === "document")
      inner +=
        '<a href="' +
        esc(url) +
        '" target="_blank" rel="noopener noreferrer" style="display:block;color:' +
        t.accent +
        ';font-size:12px;padding:8px 12px;">Open ' +
        esc(b.title || "document") +
        " in a new tab</a>";
    return tag(
      "figure",
      {
        "box-sizing": "border-box",
        width,
        "max-width": 100 - (b.offset || 0) + "%",
        margin:
          "0 " +
          (s.align === "left" ? "auto" : 0) +
          " " +
          t.spacing +
          "px " +
          (s.align === "right"
            ? "auto"
            : s.align === "center"
              ? "auto"
              : (b.offset || 0) + "%"),
        "margin-right": s.align === "center" ? "auto" : undefined,
        border: s.border ? "1px solid " + t.border : undefined,
        "border-radius": t.radius + "px",
        overflow: "hidden",
      },
      inner,
    );
  }
  if (b.type === "diagram" || b.type === "pcr") {
    if (svgMode === "svg")
      return tag(
        "div",
        common,
        b.type === "diagram" ? diagramSVG(b, t) : pcrSVG(b, t),
      );
    const rows =
      b.type === "pcr"
        ? "<tr><th>Stage</th><th>Temperature</th><th>Duration</th></tr>" +
          (b.stages || [])
            .filter((s) => s.enabled)
            .map(
              (s, i) =>
                "<tr><td>" +
                esc(s.label) +
                "</td><td>" +
                s.temp +
                " °C</td><td>" +
                esc(s.duration) +
                "</td></tr>",
            )
            .join("")
        : (b.nodes || [])
            .map(
              (n) =>
                "<tr><td>" +
                esc(n.label) +
                "</td><td>" +
                esc(
                  (b.edges || [])
                    .filter((e) => e.source === n.id)
                    .map(
                      (e) =>
                        "→ " +
                        (b.nodes?.find((n) => n.id === e.target)?.label || "") +
                        (e.label ? " (" + e.label + ")" : ""),
                    )
                    .join("; "),
                ) +
                "</td></tr>",
            )
            .join("");
    return tag(
      "div",
      common,
      (b.type === "pcr"
        ? tag(
            "p",
            { color: t.secondary },
            "Cycle stages repeated ×" +
              b.cycles +
              "; final extension is separate.",
          )
        : "") +
        inlineRich(
          '<table style="width:100%;border-collapse:collapse;"><tbody>' +
            rows +
            "</tbody></table>",
          t,
        ),
    );
  }
  if (b.type === "shape") return shapeSVG(b, t);
  if (b.type === "raw") return sanitize(b.raw || "");
  return "";
}
export function exportHTML(
  doc: Report,
  assets: Asset[] = [],
  mode: "export" | "preview" = "export",
): string {
  const t = doc.theme;
  if (doc.canvas) return canvasHTML(doc, assets, mode);
  const html = flatten(
    tag(
      "div",
      {
        width: doc.compatibility ? "100%" : t.contentWidth + "%",
        "max-width": "none",
        "box-sizing": "border-box",
        margin: doc.compatibility ? 0 : "0 auto",
        padding: t.padding + "px",
        background: t.background,
        color: t.text,
        "font-family": t.font,
        "font-size": "15px",
        "line-height": 1.6,
      },
      doc.blocks
        .map((b) => blockHTML(b, t, assets, doc.svgMode, mode))
        .join(""),
    ),
  );
  return doc.compatibility ? html : readable(html);
}
function canvasHTML(doc: Report, assets: Asset[], mode: "export" | "preview") {
  const c = doc.canvas!,
    t = doc.theme,
    blocks = doc.blocks.filter((b) => b.type !== "connector");
  let html = "";
  if (c.exportMode === "flow") {
    html = tag(
      "div",
      {
        width: "100%",
        "max-width": "none",
        background: t.background,
        color: t.text,
        padding: t.padding + "px",
        "font-family": t.font,
      },
      [...blocks]
        .sort(
          (a, b) => frameOf(a).y - frameOf(b).y || frameOf(a).x - frameOf(b).x,
        )
        .map((b) => blockHTML(b, t, assets, doc.svgMode, mode))
        .join("") +
        doc.blocks
          .filter((b) => b.connection)
          .map((b) =>
            tag(
              "p",
              {
                color: t.secondary,
                "font-family": t.font,
                "font-size": "14px",
              },
              esc(connectorText(b, doc)),
            ),
          )
          .join(""),
    );
  } else {
    const content = blocks
      .map((b, i) => {
        const f = frameOf(b),
          inner =
            b.type === "media"
              ? {
                  ...b,
                  width: 100,
                  widthUnit: "%" as const,
                  offset: 0,
                  height: Math.max(
                    60,
                    f.height -
                      (b.title && b.showTitle !== false ? 39 : 0) -
                      (b.caption ? 46 : 0) -
                      (b.fallback &&
                      effectiveMediaKind(b, assets) === "document"
                        ? 34
                        : 0),
                  ),
                  style: { ...b.style, spacing: 0 },
                }
              : { ...b, style: { ...b.style, spacing: 0 } };
        return tag(
          "div",
          {
            "box-sizing": "border-box",
            position: "absolute",
            left: f.x + "px",
            top: f.y + "px",
            width: f.width + "px",
            "min-height": f.height + "px",
            height: b.type === "shape" ? f.height + "px" : undefined,
            "z-index": i + 1,
            "overflow-wrap": "anywhere",
          },
          blockHTML(inner, t, assets, doc.svgMode, mode),
        );
      })
      .join("");
    html = tag(
      "div",
      {
        width: "100%",
        "max-width": "none",
        "overflow-x": "auto",
        background: t.background,
        color: t.text,
        "font-family": t.font,
      },
      tag(
        "div",
        {
          position: "relative",
          width: c.width + "px",
          height: c.height + "px",
          "max-width": "none",
          background: t.background,
          color: t.text,
          "font-family": t.font,
        },
        connectorsSVG(doc) + content,
      ),
    );
  }
  return doc.compatibility ? flatten(html) : readable(flatten(html));
}
export function validateHTML(
  html: string,
  doc?: Report,
  assets: Asset[] = [],
): Issue[] {
  const issues: Issue[] = [];
  const add = (
    code: string,
    message: string,
    severity: Issue["severity"] = "warning",
    blockId?: string,
  ) => issues.push({ code, message, severity, blockId });
  if (doc?.canvas)
    add(
      "free-canvas",
      doc.canvas.exportMode === "positioned"
        ? "Free canvas uses explicit positioning and a fixed artboard width to preserve your arrangement. Test it in LabArchives; choose Reading order in canvas settings if positioning is removed."
        : "Reading-order export reflows canvas elements from top to bottom. Connections are described in text; overlapping placement is not preserved.",
    );
  if (/[\r\n]/.test(html))
    add(
      "newlines",
      "Export contains line breaks. Copy for LabArchives always flattens these.",
      "error",
    );
  if (/var\s*\(--|--[\w-]+\s*:/.test(html))
    add(
      "css-variable",
      "CSS variables remain in preserved content. Replace that block or remove the variable in Advanced.",
      "error",
    );
  const errors: { code: string }[] = [];
  parseFragment(html, { onParseError: (e) => errors.push(e) });
  if (errors.length)
    add(
      "malformed",
      "HTML parser found " +
        errors.length +
        " syntax issue(s): " +
        errors
          .slice(0, 3)
          .map((x) => x.code)
          .join(", "),
      "error",
    );
  const d = new DOMParser().parseFromString(html, "text/html");
  if (
    d.querySelector("script,style,link,object,embed,form") ||
    /<\/?(?:head|html|body)\b/i.test(html)
  )
    add(
      "dependency",
      "Export contains a forbidden element or external dependency.",
      "error",
    );
  let unstyled = 0;
  for (const e of d.body.querySelectorAll("*")) {
    if (
      [...e.attributes].some((a) => /^on/i.test(a.name) || a.name === "srcdoc")
    )
      add("script", "Active script attributes are not permitted.", "error");
    if (
      e.hasAttribute("class") ||
      e.getAttribute("style")?.includes("url(http")
    )
      add(
        "dependency",
        "Imported styling depends on a class or an external CSS asset.",
      );
    if (
      !e.closest("svg") &&
      !["BR", "TBODY", "THEAD", "TR", "HR"].includes(e.tagName) &&
      !e.hasAttribute("style")
    )
      unstyled++;
    if (
      /display\s*:\s*(flex|grid)|position\s*:\s*(absolute|fixed)/.test(
        e.getAttribute("style") || "",
      ) ||
      (["DIV", "TABLE"].includes(e.tagName) &&
        /max-width\s*:\s*\d+(?:px|rem|em)/.test(e.getAttribute("style") || ""))
    )
      add(
        "layout",
        "A preserved layout uses constrained width or advanced positioning. Compare its rendering in LabArchives.",
      );
    if (["IMG", "IFRAME"].includes(e.tagName)) {
      const u = e.getAttribute("src") || "";
      if (
        !/^https?:/i.test(u) ||
        !safeUrl(u) ||
        /^(blob:|data:|file:)/i.test(u)
      )
        add(
          "media-url",
          "A media reference is local, missing, or malformed. Assign a hosted URL.",
          "error",
        );
      if (e.tagName === "IMG" && !e.getAttribute("alt"))
        add("alt", "An image is missing descriptive alt text.");
    }
  }
  if (doc) {
    const represented = new Set(
      walk(doc.blocks)
        .filter((b) => b.type === "media")
        .map((b) => mediaSource(b, assets)),
    );
    for (const e of d.body.querySelectorAll("img,iframe,svg image")) {
      const u =
        e.getAttribute("src") ||
        e.getAttribute("href") ||
        e.getAttribute("xlink:href") ||
        "";
      if (represented.has(u)) continue;
      const problem = mediaProblem(
        u,
        e.tagName === "IFRAME" ? "document" : "image",
        doc.mediaPolicy,
      );
      if (problem)
        add(
          "preserved-media",
          "A preserved component contains media that needs attention: " +
            problem,
          "error",
        );
    }
  }
  if (unstyled)
    add(
      "inline-style",
      unstyled +
        " preserved element(s) rely on inherited or default styling. Review the comparison preview.",
    );
  if (doc)
    for (const b of walk(doc.blocks)) {
      if (b.type === "media") {
        const u = mediaSource(b, assets),
          kind = effectiveMediaKind(b, assets);
        if (!u)
          add(
            b.assetId ? "local-image" : "placeholder",
            b.assetId
              ? "“" +
                  blockLabel(b) +
                  "” is stored locally. Upload it to LabArchives and assign its URL."
              : "“" + blockLabel(b) + "” needs an image or document URL.",
            "error",
            b.id,
          );
        else {
          const problem = mediaProblem(u, kind, doc.mediaPolicy);
          if (problem)
            add(
              "media-publishing",
              "“" + blockLabel(b) + "”: " + problem,
              "error",
              b.id,
            );
          else if (kind !== "link" && !isLabArchivesHost(u))
            add(
              "external-media",
              "“" +
                blockLabel(b) +
                "” uses external hosting by exception. Confirm access and that the URL will not expire.",
              "warning",
              b.id,
            );
        }
        if (kind === "document" && u)
          add(
            "embed",
            isLabArchives(u)
              ? "“" +
                  blockLabel(b) +
                  "” may require a LabArchives sign-in. Confirm in the target notebook."
              : "“" +
                  blockLabel(b) +
                  "” is an external embed; authentication or frame restrictions may prevent display.",
            "warning",
            b.id,
          );
        if (kind === "image" && !b.alt)
          add(
            "alt",
            "Add alt text to “" + blockLabel(b) + "”.",
            "warning",
            b.id,
          );
      }
      if (b.type === "raw")
        add(
          "raw",
          "“" +
            blockLabel(b) +
            "” is a preserved component. Inspect it in the comparison view.",
          "warning",
          b.id,
        );
      if (b.importNotes?.length)
        add("import", b.importNotes.join(" "), "warning", b.id);
    }
  const unique = new Map<string, Issue>();
  for (const i of issues)
    unique.set(i.code + ":" + i.blockId + ":" + i.message, i);
  return [...unique.values()];
}
