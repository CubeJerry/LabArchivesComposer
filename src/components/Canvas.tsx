import {
  createElement,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent,
} from "react";
import { useDraggable, useDroppable, useDndContext } from "@dnd-kit/core";
import type { Editor } from "@tiptap/react";
import {
  DotsSixVertical,
  Plus,
  ImageSquare,
  FileText,
  UploadSimple,
  Link as LinkIcon,
  ArrowsOutSimple,
  Copy,
  Trash,
  Check,
  WarningCircle,
} from "@phosphor-icons/react";
import {
  type Block,
  type Report,
  type Asset,
  type Theme,
  type Target,
  newBlock,
  blockLabel,
  uid,
} from "../core/model";
import { mediaSource, effectiveMediaKind, blockHTML } from "../core/export";
import { sanitize, safeUrl } from "../core/security";
import { RichText, RichDisplay } from "./RichText";
import { DiagramEditor } from "./DiagramEditor";
import { shapeSVG } from "../core/freeform";
import { TableEditor } from "./TableEditor";
import { PlateEditor } from "./PlateEditor";
import { BlockResizeHandles } from "./BlockSizing";
import { resizableBlock, flowSizing } from "../core/sizing";
import type { CellRange } from "../core/tables";
import { pcrSVG, diagramSVG } from "../core/diagrams";
export interface CanvasProps {
  doc: Report;
  assets: Asset[];
  selected: string | null;
  select: (id: string) => void;
  update: (id: string, patch: Partial<Block>, key?: string) => void;
  onEditor: (e: Editor | null) => void;
  insert: (b: Block, target?: Target) => void;
  duplicate: (id: string) => void;
  remove: (id: string) => void;
  chooseFile: (id: string) => void;
  openMedia: (id?: string) => void;
  cellSelection?: { id: string; range: CellRange };
  onCell: (
    blockId: string,
    row: number,
    col: number,
    range?: CellRange,
  ) => void;
  draw: "image" | "document" | null;
  finishDraw: (b: Block, target: Target) => void;
}
export function DropZone({ parent, index }: { parent: string; index: number }) {
  const { isOver, setNodeRef } = useDroppable({
    id: "drop:" + parent + ":" + index,
    data: { target: { parent, index } },
  });
  return (
    <div ref={setNodeRef} className={"drop-zone " + (isOver ? "over" : "")} />
  );
}
function ReorderTarget({
  b,
  parent,
  index,
  after = false,
}: {
  b: Block;
  parent: string;
  index: number;
  after?: boolean;
}) {
  const { active } = useDndContext();
  const { setNodeRef, isOver } = useDroppable({
    id: "reorder:" + b.id + ":" + after,
    disabled:
      !active ||
      active.data.current?.blockId === b.id ||
      ["section", "layout", "container"].includes(b.type),
    data: { target: { parent, index: index + (after ? 1 : 0) } },
  });
  return (
    <div
      ref={setNodeRef}
      className={
        "block-reorder-target " +
        (after ? "after" : "before") +
        (isOver ? " over" : "")
      }
      aria-hidden="true"
    />
  );
}
export function BlockList({
  blocks,
  parent,
  ctx,
}: {
  blocks: Block[];
  parent: string;
  ctx: CanvasProps;
}) {
  return (
    <div className="block-list" data-parent={parent}>
      {blocks.map((b, i) => (
        <div key={b.id} className="block-unit">
          <DropZone parent={parent} index={i} />
          <BlockView b={b} ctx={ctx} />
          {!ctx.doc.canvas && (
            <>
              <ReorderTarget b={b} parent={parent} index={i} />
              <ReorderTarget b={b} parent={parent} index={i} after />
            </>
          )}
        </div>
      ))}
      <DropZone parent={parent} index={blocks.length} />
      {!blocks.length && (
        <button
          className="empty-column"
          onClick={() =>
            ctx.insert(newBlock("paragraph"), { parent, index: 0 })
          }
        >
          <Plus size={17} />
          Add content
        </button>
      )}
    </div>
  );
}
function importedStyle(style = ""): CSSProperties {
  const div = document.createElement("div");
  div.setAttribute("style", style);
  return Object.fromEntries(
    Array.from({ length: div.style.length }, (_, i) => div.style[i])
      .filter((p) => !["position", "z-index"].includes(p))
      .map((p) => [
        p.replace(/-([a-z])/g, (_, c) => c.toUpperCase()),
        div.style.getPropertyValue(p),
      ]),
  );
}
export function BlockView({ b, ctx }: { b: Block; ctx: CanvasProps }) {
  const active = ctx.selected === b.id,
    t = ctx.doc.theme,
    element = useRef<HTMLDivElement>(null);
  const sizable = !ctx.doc.canvas && resizableBlock(b);
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: "canvas:" + b.id,
    data: { blockId: b.id },
  });
  const update = (p: Partial<Block>, key?: string) => ctx.update(b.id, p, key);
  const st: CSSProperties = {
    fontSize:
      b.style?.fontSize ||
      (b.type === "title"
        ? t.titleSize
        : b.type === "heading"
          ? t.headingSize
          : b.type === "subtitle"
            ? 16
            : 15),
    fontFamily:
      b.style?.fontFamily ||
      (b.type === "title" || b.type === "heading" ? t.headingFont : t.font),
    fontWeight:
      b.style?.weight ||
      (b.type === "title" || b.type === "heading" ? 600 : 400),
    lineHeight: b.style?.lineHeight || 1.6,
    textAlign: b.style?.align,
    color:
      b.style?.color ||
      (b.type === "caption" || b.type === "subtitle" ? t.secondary : t.text),
    background: b.style?.background,
    padding: b.style?.padding,
    marginBottom: b.style?.spacing ?? t.spacing,
  };
  let content;
  if (
    [
      "title",
      "subtitle",
      "heading",
      "paragraph",
      "list",
      "steps",
      "note",
      "caption",
      "measurement",
    ].includes(b.type)
  ) {
    content = (
      <div
        className={"text-block " + b.type}
        style={{
          ...st,
          ...(b.type === "heading" && t.headingRule
            ? {
                borderBottom: "1px " + t.borderStyle + " " + t.border,
                paddingBottom: 10,
              }
            : {}),
          ...(b.type === "note" || b.type === "measurement"
            ? {
                background: b.style?.background || t.surface,
                borderLeft:
                  "3px solid " + (b.tone === "warning" ? t.emphasis : t.accent),
                padding: b.style?.padding ?? 16,
                borderRadius: t.radius,
              }
            : {}),
        }}
      >
        {active ? (
          <RichText
            autoFocus
            html={b.html || ""}
            label={blockLabel(b)}
            onChange={(html) => update({ html }, b.id)}
            onEditor={ctx.onEditor}
          />
        ) : (
          <RichDisplay html={b.html || ""} />
        )}
      </div>
    );
  } else if (b.type === "shape")
    content = (
      <div
        style={{ width: "100%", height: b.frame?.height || 160 }}
        dangerouslySetInnerHTML={{ __html: shapeSVG(b, t) }}
      />
    );
  else if (b.type === "divider")
    content = (
      <hr
        style={{
          border: 0,
          borderTop: "1px " + t.borderStyle + " " + t.border,
          margin: "16px 0 " + t.spacing + "px",
        }}
      />
    );
  else if (b.type === "section")
    content = (
      <div
        style={{
          background: b.style?.background,
          padding: b.style?.padding,
          marginBottom: t.spacing,
        }}
      >
        <BlockList blocks={b.children || []} parent={b.id} ctx={ctx} />
      </div>
    );
  else if (b.type === "layout")
    content = (
      <div
        className="columns-block"
        style={{
          display: "grid",
          gridTemplateColumns: b.columns
            ?.map((c) => "minmax(0," + c.width + "fr)")
            .join(" "),
          gap: 24,
          marginBottom: t.spacing,
        }}
      >
        {b.columns?.map((c, i) => (
          <div key={c.id} className="column-region">
            <BlockList blocks={c.blocks} parent={c.id} ctx={ctx} />
            {i < b.columns!.length - 1 && active && (
              <button
                aria-label="Resize column"
                className="column-resizer"
                onPointerDown={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  const start = e.clientX,
                    cols = structuredClone(b.columns!),
                    width =
                      e.currentTarget.parentElement!.parentElement!.getBoundingClientRect()
                        .width;
                  const move = (ev: globalThis.PointerEvent) => {
                    const delta = ((ev.clientX - start) / width) * 100;
                    const a = Math.max(
                      10,
                      Math.min(
                        cols[i].width + cols[i + 1].width - 10,
                        cols[i].width + delta,
                      ),
                    );
                    update(
                      {
                        columns: cols.map((cc, j) => ({
                          ...cc,
                          width:
                            j === i
                              ? a
                              : j === i + 1
                                ? cols[i].width + cols[i + 1].width - a
                                : cc.width,
                        })),
                      },
                      "cols:" + b.id,
                    );
                  };
                  const end = () => {
                    window.removeEventListener("pointermove", move);
                    window.removeEventListener("pointerup", end);
                  };
                  window.addEventListener("pointermove", move);
                  window.addEventListener("pointerup", end);
                }}
              />
            )}
          </div>
        ))}
      </div>
    );
  else if (b.type === "media")
    content = <MediaBlock b={b} ctx={ctx} active={active} />;
  else if (b.type === "plate")
    content = <PlateEditor b={b} ctx={ctx} active={active} />;
  else if (b.type === "table")
    content = <TableEditor b={b} ctx={ctx} active={active} />;
  else if (b.type === "pcr")
    content = (
      <div
        className="pcr-block"
        style={{ marginBottom: t.spacing }}
        dangerouslySetInnerHTML={{ __html: pcrSVG(b, t) }}
      />
    );
  else if (b.type === "diagram")
    content = active ? (
      <DiagramEditor block={b} theme={t} update={update} />
    ) : (
      <div
        style={{ marginBottom: t.spacing }}
        dangerouslySetInnerHTML={{ __html: diagramSVG(b, t) }}
      />
    );
  else if (b.type === "raw")
    content = (
      <div className="raw-block">
        <div className="raw-label">
          Preserved component · Advanced inspector
        </div>
        <div dangerouslySetInnerHTML={{ __html: sanitize(b.raw || "") }} />
      </div>
    );
  else if (
    b.type === "container" &&
    ["table", "tbody", "thead", "tfoot", "tr", "td", "th"].includes(b.tag || "")
  ) {
    const native = createElement(
      b.tag!,
      {
        style: importedStyle(b.attrs?.style),
        colSpan: b.attrs?.colspan ? Number(b.attrs.colspan) : undefined,
        rowSpan: b.attrs?.rowspan ? Number(b.attrs.rowspan) : undefined,
        scope: b.attrs?.scope,
        id: "block-" + b.id,
        "data-block-id": b.id,
        className: "imported-structure " + (active ? "selected-structure" : ""),
        onClick: (e: React.MouseEvent) => {
          e.stopPropagation();
          ctx.select(b.id);
        },
      },
      (b.children || []).map((c) => <BlockView key={c.id} b={c} ctx={ctx} />),
    );
    if (b.tag !== "table") return native;
    content = native;
  } else if (b.type === "container") {
    const display: Record<string, string> = {
      table: "table",
      tbody: "table-row-group",
      thead: "table-header-group",
      tr: "table-row",
      td: "table-cell",
      th: "table-cell",
    };
    content = (
      <div
        className={"imported-container imported-" + b.tag}
        style={{
          ...importedStyle(b.attrs?.style),
          display: display[b.tag || ""],
          background:
            b.style?.background || importedStyle(b.attrs?.style).background,
          padding: b.style?.padding ?? importedStyle(b.attrs?.style).padding,
        }}
      >
        {(b.children || []).map((c) => (
          <BlockView key={c.id} b={c} ctx={ctx} />
        ))}
      </div>
    );
  }
  return (
    <div
      ref={(el) => {
        setNodeRef(el);
        element.current = el;
      }}
      id={"block-" + b.id}
      className={
        "report-block " +
        (active ? "selected " : "") +
        (isDragging ? "dragging " : "") +
        "type-" +
        b.type
      }
      data-block-id={b.id}
      tabIndex={0}
      onFocus={(e) => {
        if (e.target === e.currentTarget) ctx.select(b.id);
      }}
      onClick={(e) => {
        e.stopPropagation();
        ctx.select(b.id);
      }}
      onKeyDown={(e) => {
        if (e.target === e.currentTarget && e.key === "Enter") ctx.select(b.id);
      }}
      style={{
        ...(!ctx.doc.canvas ? flowSizing(b) : {}),
        opacity: isDragging ? 0.35 : 1,
      }}
    >
      <div className="block-grip">
        <button
          {...attributes}
          {...listeners}
          className="drag-handle"
          aria-label={"Move " + blockLabel(b)}
          title="Drag to move · Space to pick up with keyboard"
        >
          <DotsSixVertical size={18} />
          <span>Move</span>
        </button>
        {active && <span className="block-control-name">{blockLabel(b)}</span>}
      </div>
      {content}
      {sizable && active && (
        <BlockResizeHandles b={b} element={element} update={update} />
      )}
    </div>
  );
}
function MediaBlock({
  b,
  ctx,
  active,
}: {
  b: Block;
  ctx: CanvasProps;
  active: boolean;
}) {
  const kind = effectiveMediaKind(b, ctx.assets),
    t = ctx.doc.theme,
    asset = ctx.assets.find((a) => a.id === b.assetId),
    url = mediaSource(b, ctx.assets),
    preview = url || asset?.data,
    ref = useRef<HTMLDivElement>(null),
    [view, setView] = useState(false);
  const update = (p: Partial<Block>, key?: string) => ctx.update(b.id, p, key);
  function resize(e: PointerEvent, corner: string) {
    e.preventDefault();
    e.stopPropagation();
    const startX = e.clientX,
      startY = e.clientY,
      rect = ref.current!.getBoundingClientRect(),
      scale = rect.width / ref.current!.offsetWidth,
      baseW = ref.current!.offsetWidth,
      baseH = b.height || 280,
      parentW = ref.current!.parentElement!.clientWidth,
      ratio = baseW / baseH;
    const move = (ev: globalThis.PointerEvent) => {
      const dx =
          ((ev.clientX - startX) / scale) * (corner.includes("w") ? -1 : 1),
        dy = ((ev.clientY - startY) / scale) * (corner.includes("n") ? -1 : 1);
      let w = Math.max(60, Math.min(parentW, baseW + dx)),
        h = Math.max(60, baseH + dy);
      if (b.lockRatio !== false) h = Math.round(w / ratio);
      update(
        {
          width:
            b.widthUnit === "%"
              ? Math.round((w / parentW) * 100)
              : Math.round(w),
          height: Math.round(h),
        },
        "resize:" + b.id,
      );
    };
    const end = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", end);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", end);
  }
  return (
    <div
      className={"media-block " + (active ? "active" : "")}
      ref={ref}
      style={{
        width: (b.width ?? 100) + (b.widthUnit || "%"),
        maxWidth: 100 - (b.offset || 0) + "%",
        marginLeft:
          b.style?.align === "center" || b.style?.align === "right"
            ? "auto"
            : (b.offset || 0) + "%",
        marginRight: b.style?.align === "center" ? "auto" : undefined,
        marginBottom: t.spacing,
        border: b.style?.border ? "1px solid " + t.border : undefined,
        borderRadius: t.radius,
        background: t.surface,
      }}
    >
      {b.title && b.showTitle !== false && (
        <div
          className="media-title"
          style={{ borderBottom: "1px solid " + t.border, color: t.accent }}
        >
          {kind === "document" ? (
            <FileText size={16} />
          ) : (
            <ImageSquare size={16} />
          )}
          <span>{b.title}</span>
          <span className="media-status">
            {url ? "Linked" : b.assetId ? "Local image" : "Awaiting source"}
          </span>
        </div>
      )}
      <div className="media-content" style={{ height: b.height || 280 }}>
        {preview && kind === "image" && safeUrl(preview, true) ? (
          <img
            src={preview}
            alt={b.alt || ""}
            draggable={false}
            style={{
              width: "100%",
              height: "100%",
              objectFit: b.fit || "contain",
            }}
          />
        ) : preview && kind === "document" && safeUrl(preview) ? (
          <>
            <iframe
              key={preview}
              src={preview}
              title={b.title || "Document viewer"}
              loading="lazy"
              sandbox="allow-scripts allow-same-origin allow-popups allow-forms"
              style={{
                width: "100%",
                height: "100%",
                border: 0,
                pointerEvents: view ? "auto" : "none",
              }}
            />
            {!view && (
              <button
                className="embed-interact"
                onClick={(e) => {
                  e.stopPropagation();
                  setView(true);
                }}
              >
                Interact with viewer
              </button>
            )}
            {view && (
              <button
                className="embed-interact"
                onClick={(e) => {
                  e.stopPropagation();
                  setView(false);
                }}
              >
                Return to editing
              </button>
            )}
          </>
        ) : preview && kind === "link" && safeUrl(preview) ? (
          <a
            href={preview}
            target="_blank"
            rel="noreferrer"
            style={{ color: t.accent }}
          >
            <LinkIcon size={20} /> {b.title || "Open linked file"}
          </a>
        ) : (
          <div
            className="media-placeholder"
            style={{ color: t.secondary, borderColor: t.border }}
          >
            {kind === "document" ? (
              <FileText size={32} weight="thin" />
            ) : (
              <ImageSquare size={32} weight="thin" />
            )}
            <strong style={{ color: t.text }}>
              {kind === "document"
                ? "Place a document here"
                : "Place a figure here"}
            </strong>
            <span>
              {kind === "document"
                ? "Paste a LabArchives viewer URL in Properties"
                : "Paste a screenshot or choose an image"}
            </span>
            <div className="placeholder-actions">
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  ctx.select(b.id);
                  ctx.chooseFile(b.id);
                }}
              >
                <UploadSimple size={15} />
                Choose file
              </button>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  ctx.select(b.id);
                  ctx.openMedia(b.id);
                }}
              >
                Media library
              </button>
            </div>
          </div>
        )}
        {active && (
          <>
            <span className="dimension-label">
              {b.width}
              {b.widthUnit || "%"} × {b.height || 280} px
            </span>
            {["nw", "ne", "sw", "se"].map((c) => (
              <button
                key={c}
                className={"resize-handle " + c}
                aria-label={"Resize media " + c}
                onPointerDown={(e) => resize(e, c)}
              />
            ))}
          </>
        )}
      </div>
      {b.caption && (
        <div className="media-caption" style={{ color: t.secondary }}>
          {b.caption}
        </div>
      )}
      {active && b.assetId && !url && (
        <div className="local-indicator">
          <WarningCircle size={14} />
          Stored locally · assign a hosted URL before export
        </div>
      )}
    </div>
  );
}
export function Canvas(ctx: CanvasProps) {
  const ref = useRef<HTMLElement>(null),
    [box, setBox] = useState<{
      x: number;
      y: number;
      w: number;
      h: number;
    } | null>(null),
    t = ctx.doc.theme;
  const drawStart = (e: PointerEvent) => {
    if (!ctx.draw) return;
    e.preventDefault();
    e.stopPropagation();
    const canvas = ref.current!,
      rect = canvas.getBoundingClientRect(),
      scale = rect.width / canvas.offsetWidth,
      startX = (e.clientX - rect.left) / scale,
      startY = (e.clientY - rect.top) / scale;
    const region = (e.target as HTMLElement).closest(
      "[data-parent]",
    ) as HTMLElement | null;
    const parent = region?.dataset.parent || "root";
    const regionRect = (region || canvas).getBoundingClientRect();
    const blocks = parent === "root" ? ctx.doc.blocks : [];
    let index = blocks.length;
    const nearest = (e.target as HTMLElement).closest(
      "[data-block-id]",
    ) as HTMLElement | null;
    if (nearest) {
      const direct = [
        ...(region?.querySelectorAll(":scope > .block-unit > .report-block") ||
          []),
      ];
      const i = direct.findIndex(
        (el) => el === nearest || el.contains(nearest),
      );
      if (i >= 0) index = i + 1;
    }
    const move = (ev: globalThis.PointerEvent) =>
      setBox({
        x: Math.min(startX, (ev.clientX - rect.left) / scale),
        y: Math.min(startY, (ev.clientY - rect.top) / scale),
        w: Math.abs(ev.clientX - e.clientX) / scale,
        h: Math.abs(ev.clientY - e.clientY) / scale,
      });
    const end = (ev: globalThis.PointerEvent) => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", end);
      const w = Math.max(80, Math.abs(ev.clientX - e.clientX) / scale),
        h = Math.max(80, Math.abs(ev.clientY - e.clientY) / scale);
      const width = regionRect.width / scale;
      ctx.finishDraw(
        {
          ...newBlock("media"),
          mediaKind: ctx.draw || "image",
          width: Math.round(Math.min(width, w)),
          widthUnit: "px",
          height: Math.round(h),
          offset: Math.max(
            0,
            Math.min(
              80,
              ((Math.min(ev.clientX, e.clientX) - regionRect.left) /
                regionRect.width) *
                100,
            ),
          ),
        },
        { parent, index },
      );
      setBox(null);
    };
    setBox({ x: startX, y: startY, w: 0, h: 0 });
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", end);
  };
  return (
    <article
      ref={ref}
      className={"report-canvas " + (ctx.draw ? "drawing" : "")}
      aria-label="Report canvas"
      tabIndex={0}
      style={{
        background: t.background,
        color: t.text,
        fontFamily: t.font,
        padding: t.padding,
        borderRadius: t.radius,
      }}
      onPointerDownCapture={drawStart}
    >
      <BlockList blocks={ctx.doc.blocks} parent="root" ctx={ctx} />
      <button
        className="canvas-add"
        style={{ color: t.secondary, borderColor: t.border }}
        onClick={() =>
          ctx.insert(newBlock("paragraph"), {
            parent: "root",
            index: ctx.doc.blocks.length,
          })
        }
      >
        <Plus size={17} />
        Continue writing
      </button>
      {box && (
        <div
          className="draw-box"
          style={{ left: box.x, top: box.y, width: box.w, height: box.h }}
        />
      )}
    </article>
  );
}
