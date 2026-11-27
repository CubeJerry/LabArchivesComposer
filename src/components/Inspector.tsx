import { useState } from "react";
import {
  X,
  Copy,
  Trash,
  ArrowUp,
  ArrowDown,
  ArrowsOut,
  Link,
  FolderSimple,
  DownloadSimple,
  UploadSimple,
  ImageSquare,
} from "@phosphor-icons/react";
import {
  type Block,
  type Report,
  type Asset,
  type Theme,
  type CanvasSettings,
  blockLabel,
  walk,
  uid,
} from "../core/model";
import {
  CanvasSettingsInspector,
  CanvasGeometry,
  DrawingInspector,
} from "./CanvasInspector";
import { Field, Numeric, Warning } from "./UI";
import { inferKind, sanitize } from "../core/security";
import { mediaSource, effectiveMediaKind } from "../core/export";
import { download, fileData } from "../core/storage";
import { TableStructureControls } from "./TableEditor";
import { PlateInspector } from "./PlateEditor";
import { BlockSizeInspector } from "./BlockSizing";
import { MediaSizeMatch } from "./MediaSizeMatch";
import { resizableBlock } from "../core/sizing";
import {
  singleCell,
  insertTableAxis,
  clampRange,
  type CellRange,
} from "../core/tables";
export interface InspectorProps {
  tableSelection?: CellRange;
  onTableSelection?: (s: CellRange) => void;
  onClose: () => void;
  onPublish?: () => void;
  canvasSettings?: (p: Partial<CanvasSettings>) => void;
  canvasLayer?: (front: boolean) => void;
  doc: Report;
  block?: Block;
  assets: Asset[];
  update: (p: Partial<Block>, key?: string) => void;
  updateMany: (changes: { id: string; patch: Partial<Block> }[]) => void;
  updateTheme: (t: Theme) => void;
  saveTheme: () => void;
  duplicate: () => void;
  remove: () => void;
  move: (dir: number) => void;
  moveTo: (parent: string) => void;
  group: () => void;
  chooseFile: () => void;
  openMedia: () => void;
}
export function Inspector(p: InspectorProps) {
  const { block: b, doc, update } = p;
  const [tab, setTab] = useState("block");
  return (
    <aside className="inspector panel">
      <div className="panel-tabs">
        <button
          className={tab === "block" ? "active" : ""}
          onClick={() => setTab("block")}
        >
          Properties
        </button>
        <button
          className={tab === "theme" ? "active" : ""}
          onClick={() => setTab("theme")}
        >
          Theme
        </button>
        <button
          className="icon-button inspector-close"
          aria-label="Close properties"
          onClick={p.onClose}
        >
          <X size={16} />
        </button>
      </div>
      <div
        className="inspector-scroll"
        key={
          doc.id + ":" + (tab === "theme" ? doc.theme.id : b?.id || "document")
        }
      >
        {tab === "theme" ? (
          <ThemeInspector
            theme={doc.theme}
            update={p.updateTheme}
            save={p.saveTheme}
          />
        ) : !b ? (
          <>
            <div className="inspector-heading">
              {doc.canvas ? "Blank canvas" : "Document settings"}
            </div>
            {doc.canvas && p.canvasSettings && (
              <CanvasSettingsInspector doc={doc} change={p.canvasSettings} />
            )}
            <p className="helper">
              Select text, a figure, or a section to adjust its properties.
            </p>
            <div className="inspector-section">
              <span className="section-label">Report theme</span>
              <strong>{doc.theme.name}</strong>
              <p className="helper">{doc.theme.description}</p>
              <button onClick={() => setTab("theme")}>Customize theme</button>
            </div>
            <div className="inspector-section">
              <span className="section-label">Quick start</span>
              <ol className="help-list">
                <li>Click text to edit it.</li>
                <li>Paste a screenshot onto the canvas.</li>
                <li>Use Insert to add a table or diagram.</li>
                <li>Review compatibility before exporting.</li>
              </ol>
            </div>
          </>
        ) : (
          <>
            <div className="inspector-heading">
              <span>
                {b.type === "pcr"
                  ? "Thermocycler"
                  : b.type === "media"
                    ? "Media frame"
                    : b.type[0].toUpperCase() + b.type.slice(1)}
              </span>
              <span className="inspector-actions">
                <button
                  aria-label="Move block up"
                  title="Move up"
                  className="icon-button"
                  onClick={() => p.move(-1)}
                >
                  <ArrowUp size={16} />
                </button>
                <button
                  aria-label="Move block down"
                  title="Move down"
                  className="icon-button"
                  onClick={() => p.move(1)}
                >
                  <ArrowDown size={16} />
                </button>
                <button
                  aria-label="Duplicate block"
                  title="Duplicate"
                  className="icon-button"
                  onClick={p.duplicate}
                >
                  <Copy size={16} />
                </button>
                <button
                  aria-label="Delete block"
                  title="Delete"
                  className="icon-button danger"
                  onClick={p.remove}
                >
                  <Trash size={16} />
                </button>
              </span>
            </div>
            <Field label="Outline name">
              <input
                value={b.label || ""}
                placeholder={blockLabel(b)}
                onChange={(e) =>
                  update({ label: e.target.value }, b.id + ":label")
                }
              />
            </Field>
            {!doc.canvas && resizableBlock(b) && (
              <BlockSizeInspector block={b} update={update} />
            )}
            {doc.canvas && b.frame && (
              <CanvasGeometry
                b={b}
                doc={doc}
                update={update}
                layer={p.canvasLayer}
              />
            )}
            {b.type === "shape" || b.type === "connector" ? (
              <DrawingInspector b={b} doc={doc} update={update} />
            ) : b.type === "media" ? (
              <MediaInspector {...p} block={b} />
            ) : b.type === "plate" ? (
              <PlateInspector
                block={b}
                theme={doc.theme}
                update={update}
                selection={p.tableSelection}
              />
            ) : b.type === "table" ? (
              <TableInspector
                block={b}
                update={update}
                selection={p.tableSelection}
                select={p.onTableSelection}
              />
            ) : b.type === "pcr" ? (
              <PCRInspector block={b} update={update} />
            ) : b.type === "layout" ? (
              <>
                <div className="inspector-section">
                  <span className="section-label">Column layout</span>
                  {b.columns?.map((c, i) => (
                    <Numeric
                      key={c.id}
                      label={"Column " + (i + 1) + " width"}
                      value={Math.round(c.width)}
                      min={10}
                      max={90}
                      unit="%"
                      onChange={(width) => {
                        const remaining = 100 - width,
                          others = b.columns!.filter((x) => x.id !== c.id),
                          sum = others.reduce((s, x) => s + x.width, 0);
                        update({
                          columns: b.columns!.map((x) => ({
                            ...x,
                            width:
                              x.id === c.id
                                ? width
                                : (x.width / sum) * remaining,
                          })),
                        });
                      }}
                    />
                  ))}
                  <button
                    onClick={() =>
                      update({
                        columns: [
                          ...(b.columns || []).map((c) => ({
                            ...c,
                            width: c.width * 0.75,
                          })),
                          { id: uid(), width: 25, blocks: [] },
                        ],
                      })
                    }
                  >
                    <ArrowsOut size={15} />
                    Add column
                  </button>
                  {(b.columns?.length || 0) > 2 && (
                    <button
                      onClick={() => {
                        const cs = structuredClone(b.columns!);
                        const last = cs.pop()!;
                        cs[cs.length - 1].blocks.push(...last.blocks);
                        const sum = cs.reduce((n, c) => n + c.width, 0);
                        update({
                          columns: cs.map((c) => ({
                            ...c,
                            width: (c.width / sum) * 100,
                          })),
                        });
                      }}
                    >
                      Merge last column
                    </button>
                  )}
                  <p className="helper">
                    Drag the divider on the canvas to resize. Export uses a
                    standard HTML table.
                  </p>
                </div>
              </>
            ) : b.type === "raw" ? (
              <div className="inspector-section">
                <Warning>
                  Preserved content. Visual editing is limited to supported
                  blocks.
                </Warning>
                <Field label="Advanced HTML">
                  <textarea
                    className="code-input"
                    rows={12}
                    value={b.raw || ""}
                    onChange={(e) =>
                      update({ raw: e.target.value }, b.id + ":raw")
                    }
                  />
                </Field>
                {b.originalRaw && (
                  <button
                    onClick={() =>
                      download(
                        "original-component.html",
                        b.originalRaw!,
                        "text/html",
                      )
                    }
                  >
                    Download original component
                  </button>
                )}
              </div>
            ) : b.type === "diagram" ? (
              <>
                <p className="helper">
                  Select a node or arrow on the canvas. Drag from a node’s right
                  handle to connect it to another.
                </p>
                <Numeric
                  label="Editor height"
                  value={b.diagramHeight || 340}
                  min={240}
                  max={900}
                  unit="px"
                  onChange={(diagramHeight) => update({ diagramHeight })}
                />
              </>
            ) : (
              <TextInspector block={b} update={update} theme={doc.theme} />
            )}
            {["section", "container"].includes(b.type) && (
              <div className="inspector-section">
                <span className="section-label">Container</span>
                <Numeric
                  label="Padding"
                  value={b.style?.padding || 0}
                  min={0}
                  max={100}
                  unit="px"
                  onChange={(padding) =>
                    update({ style: { ...b.style, padding } })
                  }
                />
                <Field label="Background">
                  <input
                    type="color"
                    value={b.style?.background || doc.theme.background}
                    onChange={(e) =>
                      update({
                        style: { ...b.style, background: e.target.value },
                      })
                    }
                  />
                </Field>
                {b.type === "container" && (
                  <button
                    onClick={() =>
                      update({
                        attrs: {
                          ...b.attrs,
                          style:
                            (b.attrs?.style || "")
                              .replace(/max-width:[^;]+;?/g, "")
                              .replace(/width:[^;]+;?/g, "") +
                            "width:100%;max-width:none;",
                        },
                      })
                    }
                  >
                    Make imported panel full width
                  </button>
                )}
              </div>
            )}
            {!doc.canvas && (
              <div className="inspector-section">
                <span className="section-label">Organization</span>
                <Field label="Move into">
                  <select
                    value=""
                    onChange={(e) => {
                      if (e.target.value) p.moveTo(e.target.value);
                    }}
                  >
                    <option value="">Choose a destination…</option>
                    <option value="root">Document root</option>
                    {walk(doc.blocks)
                      .filter((x) => !walk([b]).some((z) => z.id === x.id))
                      .flatMap((x) =>
                        x.type === "section"
                          ? [
                              <option key={x.id} value={x.id}>
                                {blockLabel(x)}
                              </option>,
                            ]
                          : (x.columns || []).map((c, i) => (
                              <option key={c.id} value={c.id}>
                                {blockLabel(x)} · column {i + 1}
                              </option>
                            )),
                      )}
                  </select>
                </Field>
                <button onClick={p.group}>
                  <FolderSimple size={16} />
                  Group in a section
                </button>
              </div>
            )}
          </>
        )}
      </div>
      <div className="panel-footer">
        <span className="status-dot" />
        LabArchives compatibility
      </div>
    </aside>
  );
}
function TextInspector({
  block: b,
  update,
  theme: t,
}: {
  block: Block;
  update: InspectorProps["update"];
  theme: Theme;
}) {
  const set = (k: string, v: string | number) =>
    update({ style: { ...b.style, [k]: v } }, b.id + ":style");
  return (
    <div className="inspector-section">
      <span className="section-label">Typography</span>
      <Field label="Font family">
        <select
          value={b.style?.fontFamily || ""}
          onChange={(e) => set("fontFamily", e.target.value)}
        >
          <option value="">Theme font</option>
          <option value="Arial,Helvetica,sans-serif">Arial</option>
          <option value="Helvetica,Arial,sans-serif">Helvetica</option>
          <option value="Georgia,serif">Georgia</option>
          <option value="'Courier New',monospace">Monospace</option>
        </select>
      </Field>
      <div className="field-pair">
        <Numeric
          label="Size"
          value={
            b.style?.fontSize ||
            (b.type === "title"
              ? t.titleSize
              : b.type === "heading"
                ? t.headingSize
                : 15)
          }
          min={8}
          max={80}
          unit="px"
          onChange={(v) => set("fontSize", v)}
        />
        <Field label="Weight">
          <select
            value={
              b.style?.weight ||
              (["title", "heading"].includes(b.type) ? 600 : 400)
            }
            onChange={(e) => set("weight", Number(e.target.value))}
          >
            <option value="400">Regular</option>
            <option value="500">Medium</option>
            <option value="600">Semibold</option>
            <option value="700">Bold</option>
          </select>
        </Field>
      </div>
      <Field label="Alignment">
        <select
          value={b.style?.align || "left"}
          onChange={(e) => set("align", e.target.value)}
        >
          <option>left</option>
          <option>center</option>
          <option>right</option>
        </select>
      </Field>
      <div className="field-pair">
        <Field label="Text colour">
          <input
            type="color"
            value={b.style?.color?.startsWith("#") ? b.style.color : t.text}
            onChange={(e) => set("color", e.target.value)}
          />
        </Field>
        <Numeric
          label="Line height"
          value={b.style?.lineHeight || 1.6}
          min={1}
          max={3}
          onChange={(v) => set("lineHeight", v)}
        />
      </div>
      <Numeric
        label="Space after"
        value={b.style?.spacing ?? t.spacing}
        min={0}
        max={120}
        unit="px"
        onChange={(v) => set("spacing", v)}
      />
      {b.type === "heading" && (
        <Field label="Heading level">
          <select
            value={b.level || 2}
            onChange={(e) => update({ level: Number(e.target.value) })}
          >
            {[2, 3, 4, 5, 6].map((i) => (
              <option key={i} value={i}>
                Heading {i}
              </option>
            ))}
          </select>
        </Field>
      )}
      {b.type === "note" && (
        <Field label="Note treatment">
          <select
            value={b.tone || "note"}
            onChange={(e) => update({ tone: e.target.value as Block["tone"] })}
          >
            <option value="note">Important note</option>
            <option value="warning">Warning</option>
            <option value="conclusion">Conclusion</option>
          </select>
        </Field>
      )}
    </div>
  );
}
function MediaInspector(p: InspectorProps & { block: Block }) {
  const { block: b, update, assets } = p;
  const url = mediaSource(b, assets),
    a = assets.find((a) => a.id === b.assetId);
  return (
    <>
      {!p.doc.canvas && (
        <div className="inspector-section">
          <span className="section-label">Dimensions</span>
          <div className="field-pair">
            <Numeric
              label="Width"
              value={b.width || 100}
              min={1}
              max={(b.widthUnit || "%") === "%" ? 100 : 4000}
              onChange={(width) => update({ width }, b.id + ":width")}
            />
            <Field label="Unit">
              <select
                value={b.widthUnit || "%"}
                onChange={(e) =>
                  update({
                    widthUnit: e.target.value as "%" | "px",
                    width: e.target.value === "%" ? 100 : 640,
                  })
                }
              >
                <option value="%">Percent (%)</option>
                <option value="px">Pixels (px)</option>
              </select>
            </Field>
          </div>
          <Numeric
            label="Height"
            value={b.height || 280}
            min={60}
            max={5000}
            unit="px"
            onChange={(height) => update({ height }, b.id + ":height")}
          />
          <p className="helper">
            Enter or Tab to apply. Escape cancels the current number.
          </p>
          <label className="check-field">
            <input
              type="checkbox"
              checked={b.lockRatio !== false}
              onChange={(e) => update({ lockRatio: e.target.checked })}
            />
            Lock aspect ratio when dragging
          </label>
          <button
            onClick={() => update({ width: 100, widthUnit: "%", offset: 0 })}
          >
            <ArrowsOut size={16} />
            Fit to full width
          </button>
          <Field label="Alignment">
            <select
              value={b.style?.align || "left"}
              onChange={(e) =>
                update({
                  offset: 0,
                  style: {
                    ...b.style,
                    align: e.target.value as "left" | "center" | "right",
                  },
                })
              }
            >
              <option value="left">Left</option>
              <option value="center">Centre</option>
              <option value="right">Right</option>
            </select>
          </Field>
          <Field label="Image fit">
            <select
              value={b.fit || "contain"}
              onChange={(e) =>
                update({ fit: e.target.value as "contain" | "cover" })
              }
            >
              <option value="contain">Fit entire image</option>
              <option value="cover">Fill frame (crop)</option>
            </select>
          </Field>
          <Numeric
            label="Left offset"
            value={Math.round(b.offset || 0)}
            min={0}
            max={80}
            unit="%"
            onChange={(offset) => update({ offset })}
          />
        </div>
      )}
      {p.doc.canvas && (
        <label className="check-field">
          <input
            type="checkbox"
            checked={b.lockRatio !== false}
            onChange={(e) => update({ lockRatio: e.target.checked })}
          />
          Lock aspect ratio when resizing
        </label>
      )}
      <MediaSizeMatch
        block={b}
        doc={p.doc}
        update={update}
        updateMany={p.updateMany}
      />
      <div className="inspector-section">
        <span className="section-label">Source</span>
        <Field
          label="Hosted image or document URL"
          hint="Keep the full URL, including ?nb_id=…"
        >
          <textarea
            aria-label="Hosted media URL"
            rows={3}
            value={b.url || ""}
            placeholder="https://au-mynotebook.labarchives.com/doc/view/…"
            onChange={(e) => {
              const url = e.target.value;
              update(
                { url, ...(url ? { mediaKind: inferKind(url) } : {}) },
                b.id + ":url",
              );
            }}
          />
        </Field>
        <Field label="Display as">
          <select
            value={effectiveMediaKind(b, assets)}
            onChange={(e) =>
              update({ url, mediaKind: e.target.value as Block["mediaKind"] })
            }
          >
            <option value="image">Image</option>
            <option value="document">Embedded document (iframe)</option>
            <option value="link">File hyperlink</option>
          </select>
        </Field>
        {!url && (
          <Warning>
            {a
              ? "This image is saved locally. Export → Publish media will guide you through hosting it in LabArchives."
              : "This frame needs a source before export."}
          </Warning>
        )}
        {url && !b.url && (
          <p className="helper">
            Using the shared library URL. Enter a URL above only to override
            this frame.
          </p>
        )}
        {p.onPublish && (
          <button className="full" onClick={p.onPublish}>
            Publish media checklist
          </button>
        )}
        <div className="button-stack">
          <button onClick={p.chooseFile}>
            <UploadSimple size={16} />
            {a ? "Replace local image" : "Choose local image"}
          </button>
          <button onClick={p.openMedia}>
            <ImageSquare size={16} />
            Choose from media library
          </button>
          {a?.data && (
            <>
              <button
                onClick={() => {
                  const link = document.createElement("a");
                  link.href = a.data!;
                  link.download = a.name;
                  link.click();
                }}
              >
                <DownloadSimple size={16} />
                Download image for upload
              </button>
              <button
                onClick={async () => {
                  try {
                    if (
                      !navigator.clipboard?.write ||
                      typeof ClipboardItem === "undefined"
                    )
                      throw new Error("Image clipboard unavailable");
                    const blob = await (await fetch(a.data!)).blob();
                    if (blob.type !== "image/png")
                      throw new Error(
                        "Native clipboard copy currently supports PNG screenshots. Download this image instead.",
                      );
                    await navigator.clipboard.write([
                      new ClipboardItem({ "image/png": blob }),
                    ]);
                  } catch (e) {
                    alert((e as Error).message);
                  }
                }}
              >
                <Copy size={16} />
                Copy image to clipboard
              </button>
            </>
          )}
        </div>
      </div>
      <div className="inspector-section">
        <span className="section-label">Figure details</span>
        <Field label="Frame title">
          <input
            value={b.title || ""}
            onChange={(e) => update({ title: e.target.value }, b.id + ":title")}
          />
        </Field>
        <label className="check-field">
          <input
            type="checkbox"
            checked={b.showTitle !== false}
            onChange={(e) => update({ showTitle: e.target.checked })}
          />
          Show title above frame
        </label>
        <Field label="Alt text">
          <textarea
            rows={2}
            value={b.alt || ""}
            onChange={(e) => update({ alt: e.target.value }, b.id + ":alt")}
          />
        </Field>
        <Field label="Caption">
          <textarea
            rows={3}
            value={b.caption || ""}
            onChange={(e) =>
              update({ caption: e.target.value }, b.id + ":caption")
            }
          />
        </Field>
        <label className="check-field">
          <input
            type="checkbox"
            checked={!!b.style?.border}
            onChange={(e) =>
              update({ style: { ...b.style, border: e.target.checked } })
            }
          />
          Show frame border
        </label>
        <label className="check-field">
          <input
            type="checkbox"
            checked={b.fallback !== false}
            onChange={(e) => update({ fallback: e.target.checked })}
          />
          Include fallback link
        </label>
      </div>
    </>
  );
}
function TableInspector({
  block: b,
  update,
  selection = singleCell(),
  select = () => {},
}: {
  block: Block;
  update: InspectorProps["update"];
  selection?: CellRange;
  select?: (s: CellRange) => void;
}) {
  const rows = b.rows || [],
    n = rows[0]?.length || 1;
  return (
    <div className="inspector-section">
      <span className="section-label">Table structure</span>
      <div className="table-stats">
        <strong>{rows.length}</strong> rows <span>×</span>
        <strong>{n}</strong> columns
      </div>
      <TableStructureControls
        block={b}
        selection={clampRange(selection, b)}
        update={update}
        select={select}
      />
      <div className="button-grid">
        <button onClick={() => update(insertTableAxis(b, "row", rows.length))}>
          Add row
        </button>
        <button onClick={() => update(insertTableAxis(b, "column", n))}>
          Add column
        </button>
      </div>
      <label className="check-field">
        <input
          type="checkbox"
          checked={b.header !== false}
          onChange={(e) => update({ header: e.target.checked })}
        />
        First row is a header
      </label>
      <Numeric
        label="Cell padding"
        value={b.cellPadding ?? 12}
        min={0}
        max={40}
        unit="px"
        onChange={(cellPadding) => update({ cellPadding })}
      />
      <Field label="Borders">
        <select
          value={b.borderMode}
          onChange={(e) =>
            update({ borderMode: e.target.value as Block["borderMode"] })
          }
        >
          <option value="rows">Horizontal rules</option>
          <option value="all">All borders</option>
          <option value="none">No borders</option>
        </select>
      </Field>
      {Array.from({ length: n }, (_, i) => (
        <Numeric
          key={i}
          label={"Column " + (i + 1) + " width"}
          value={Math.round(b.columnWidths?.[i] || 100 / n)}
          min={5}
          max={100}
          unit="%"
          onChange={(v) => {
            const old = b.columnWidths || Array(n).fill(100 / n),
              rest = old.reduce((s, x, j) => s + (j === i ? 0 : x), 0);
            update({
              columnWidths:
                n === 1
                  ? [100]
                  : old.map((x, j) => (j === i ? v : (x / rest) * (100 - v))),
            });
          }}
        />
      ))}
      <p className="helper">
        Drag or Shift-click cells to select a range. Double-click or press F2 to
        edit text. Paste a rectangular range from Excel or Sheets; the table
        expands as needed. Embedded figures stay with their cells when rows or
        columns move.
      </p>
    </div>
  );
}
function PCRInspector({
  block: b,
  update,
}: {
  block: Block;
  update: InspectorProps["update"];
}) {
  return (
    <div className="inspector-section">
      <span className="section-label">PCR program</span>
      <Numeric
        label="Number of cycles"
        value={b.cycles || 35}
        min={1}
        max={100}
        onChange={(cycles) => update({ cycles })}
      />
      {b.stages?.map((s, i) => (
        <div className="pcr-stage" key={i}>
          <Field label={"Stage " + (i + 1)}>
            <input
              value={s.label}
              onChange={(e) =>
                update(
                  {
                    stages: b.stages!.map((x, j) =>
                      j === i ? { ...x, label: e.target.value } : x,
                    ),
                  },
                  b.id + ":stage" + i,
                )
              }
            />
          </Field>
          {[0, 5].includes(i) && (
            <label className="check-field">
              <input
                type="checkbox"
                checked={s.enabled}
                onChange={(e) =>
                  update({
                    stages: b.stages!.map((x, j) =>
                      j === i ? { ...x, enabled: e.target.checked } : x,
                    ),
                  })
                }
              />
              Include stage
            </label>
          )}
          <div className="field-pair">
            <Numeric
              label="Temperature"
              value={s.temp}
              min={0}
              max={110}
              unit="°C"
              onChange={(temp) =>
                update(
                  {
                    stages: b.stages!.map((x, j) =>
                      j === i ? { ...x, temp } : x,
                    ),
                  },
                  b.id + ":temp" + i,
                )
              }
            />
            <Field label="Duration">
              <input
                value={s.duration}
                onChange={(e) =>
                  update(
                    {
                      stages: b.stages!.map((x, j) =>
                        j === i ? { ...x, duration: e.target.value } : x,
                      ),
                    },
                    b.id + ":duration" + i,
                  )
                }
              />
            </Field>
          </div>
        </div>
      ))}
      <Field label="Trace colour">
        <input
          type="color"
          value={b.traceColor || "#C9A962"}
          onChange={(e) => update({ traceColor: e.target.value })}
        />
      </Field>
      <Warning>
        Schematic only. The trace shows one cycle with sloped transitions.
        Plateau lengths and ramps are not time-scaled.
      </Warning>
    </div>
  );
}
function ThemeInspector({
  theme: t,
  update,
  save,
}: {
  theme: Theme;
  update: (t: Theme) => void;
  save: () => void;
}) {
  const set = (key: keyof Theme, value: unknown) =>
    update({ ...t, [key]: value });
  return (
    <>
      <div className="inspector-heading">Report appearance</div>
      <p className="helper">
        Changes affect the report. Content and figure dimensions stay intact.
      </p>
      {(
        [
          "accent",
          "background",
          "surface",
          "text",
          "secondary",
          "border",
          "emphasis",
        ] as const
      ).map((k) => (
        <Field key={k} label={k[0].toUpperCase() + k.slice(1)}>
          <div className="color-field">
            <input
              type="color"
              value={t[k]}
              onChange={(e) => set(k, e.target.value)}
            />
            <code>{t[k]}</code>
          </div>
        </Field>
      ))}
      <Field label="Body font">
        <select value={t.font} onChange={(e) => set("font", e.target.value)}>
          <option value={'"Helvetica Neue",Helvetica,Arial,sans-serif'}>
            Helvetica Neue
          </option>
          <option value="Arial,Helvetica,sans-serif">Arial</option>
          <option value={'Georgia,"Times New Roman",serif'}>Georgia</option>
          <option value={'"Courier New",monospace'}>Monospace</option>
        </select>
      </Field>
      <Field label="Heading font">
        <select
          value={t.headingFont}
          onChange={(e) => set("headingFont", e.target.value)}
        >
          <option value={'"Helvetica Neue",Helvetica,Arial,sans-serif'}>
            Helvetica Neue
          </option>
          <option value="Arial,Helvetica,sans-serif">Arial</option>
          <option value={'Georgia,"Times New Roman",serif'}>Georgia</option>
          <option value={'"Courier New",monospace'}>Monospace</option>
        </select>
      </Field>
      <div className="field-pair">
        <Numeric
          label="Title size"
          value={t.titleSize}
          min={20}
          max={72}
          onChange={(v) => set("titleSize", v)}
        />
        <Numeric
          label="Heading size"
          value={t.headingSize}
          min={14}
          max={48}
          onChange={(v) => set("headingSize", v)}
        />
      </div>
      <Numeric
        label="Section spacing"
        value={t.spacing}
        min={4}
        max={80}
        unit="px"
        onChange={(v) => set("spacing", v)}
      />
      <Numeric
        label="Page padding"
        value={t.padding}
        min={0}
        max={100}
        unit="px"
        onChange={(v) => set("padding", v)}
      />
      <Numeric
        label="Corner radius"
        value={t.radius}
        min={0}
        max={32}
        unit="px"
        onChange={(v) => set("radius", v)}
      />
      <Numeric
        label="Canvas width"
        value={t.contentWidth}
        min={50}
        max={100}
        unit="%"
        onChange={(v) => set("contentWidth", v)}
      />
      <p className="helper">
        LabArchives export always uses the full available width.
      </p>
      <Field label="Rule style">
        <select
          value={t.borderStyle}
          onChange={(e) => set("borderStyle", e.target.value)}
        >
          <option>solid</option>
          <option>double</option>
          <option>dashed</option>
        </select>
      </Field>
      <label className="check-field">
        <input
          type="checkbox"
          checked={t.headingRule}
          onChange={(e) => set("headingRule", e.target.checked)}
        />
        Rules below section headings
      </label>
      <button className="primary full" onClick={save}>
        Save as theme preset
      </button>
    </>
  );
}
