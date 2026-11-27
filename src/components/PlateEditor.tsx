import { useEffect, useRef, useState } from "react";
import { DownloadSimple, Table, GridFour, Copy } from "@phosphor-icons/react";
import type { Block, Theme } from "../core/model";
import { uid } from "../core/model";
import {
  assignWells,
  plateSVG,
  plateLegendHTML,
  wellRangeName,
} from "../core/plates";
import {
  bounds,
  cellText,
  clampRange,
  pasteTableCells,
  singleCell,
  type CellRange,
} from "../core/tables";
import { esc } from "../core/security";
import { download } from "../core/storage";
import type { CanvasProps } from "./Canvas";
import { TableEditor } from "./TableEditor";
import { Field } from "./UI";

export function PlateEditor({
  b,
  ctx,
  active,
}: {
  b: Block;
  ctx: CanvasProps;
  active: boolean;
}) {
  const [editing, setEditing] = useState(false),
    [local, setLocal] = useState(singleCell()),
    dragging = useRef(false),
    root = useRef<HTMLDivElement>(null),
    current = useRef(local);
  const selection = clampRange(
    ctx.cellSelection?.id === b.id ? ctx.cellSelection.range : local,
    b,
  );
  current.current = selection;
  const select = (s: CellRange) => {
    setLocal(s);
    current.current = s;
    ctx.onCell(b.id, s.focus.row, s.focus.col, s);
  };
  const interactive = !ctx.doc.canvas || active;
  useEffect(() => {
    const up = () => {
      dragging.current = false;
    };
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    return () => {
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
    };
  }, []);
  const fromTarget = (target: EventTarget) => {
    const el = (target as Element).closest?.("[data-well]");
    if (!el) return;
    const [row, col] = el.getAttribute("data-well")!.split(":").map(Number);
    return { row, col };
  };
  const edit = () => {
    setEditing(true);
    ctx.select(b.id);
    requestAnimationFrame(() =>
      root.current
        ?.querySelector<HTMLElement>(
          '[data-cell="' +
            current.current.focus.row +
            ":" +
            current.current.focus.col +
            '"]',
        )
        ?.focus(),
    );
  };
  const p = b.plate!,
    t = ctx.doc.theme;
  return (
    <div
      ref={root}
      className={
        "plate-editor " +
        (editing ? "editing-wells " : "") +
        (interactive ? "nodrag nowheel nopan" : "")
      }
      style={{ marginBottom: t.spacing }}
    >
      <div className="plate-heading" style={{ color: t.accent }}>
        <strong>{b.title || "96-well plate"}</strong>
        <span>96 wells · A–H × 1–12</span>
      </div>
      {p.unit && (
        <p className="plate-unit" style={{ color: t.secondary }}>
          {p.unit}
        </p>
      )}
      {interactive && (
        <div className="plate-tools" onClick={(e) => e.stopPropagation()}>
          <button
            className={editing ? "active" : ""}
            onClick={() => (editing ? setEditing(false) : edit())}
          >
            {editing ? <GridFour size={16} /> : <Table size={16} />}{" "}
            {editing ? "Show plate map" : "Edit wells"}
          </button>
          <button
            onClick={() =>
              download(
                (b.title || "plate").replace(/[^\w-]+/g, "_") + ".svg",
                plateSVG(b, t),
                "image/svg+xml",
              )
            }
          >
            <DownloadSimple size={16} />
            SVG
          </button>
          <button onClick={() => ctx.duplicate(b.id)}>
            <Copy size={16} />
            Duplicate plate
          </button>
          {active && (
            <>
              <strong>{wellRangeName(selection)}</strong>
              <label>
                Colour group{" "}
                <select
                  aria-label="Assign well group"
                  value=""
                  onChange={(e) => {
                    ctx.update(
                      b.id,
                      assignWells(
                        b,
                        current.current,
                        e.target.value === "none" ? "" : e.target.value,
                      ),
                    );
                  }}
                >
                  <option value="" disabled>
                    Apply to selection…
                  </option>
                  <option value="none">Unassigned</option>
                  {p.groups.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.label}
                    </option>
                  ))}
                </select>
              </label>
            </>
          )}
        </div>
      )}
      {editing && interactive ? (
        <TableEditor
          b={b}
          active={active}
          ctx={{
            ...ctx,
            cellSelection: { id: b.id, range: selection },
            onCell: (id, row, col, s) => {
              setLocal(s || singleCell(row, col));
              ctx.onCell(id, row, col, s);
            },
          }}
        />
      ) : (
        <div
          className="plate-map"
          onPointerDown={(e) => {
            if (!interactive || e.button !== 0) return;
            const point = fromTarget(e.target);
            if (!point) return;
            e.preventDefault();
            e.stopPropagation();
            dragging.current = true;
            select(
              e.shiftKey
                ? { anchor: current.current.anchor, focus: point }
                : singleCell(point.row, point.col),
            );
          }}
          onPointerOver={(e) => {
            if (!dragging.current) return;
            const point = fromTarget(e.target);
            if (point) select({ anchor: current.current.anchor, focus: point });
          }}
          onDoubleClick={(e) => {
            if (interactive && fromTarget(e.target)) {
              e.stopPropagation();
              edit();
            }
          }}
          onKeyDown={(e) => {
            const point = fromTarget(e.target);
            if (!point || !interactive) return;
            if (e.key === "Enter" || e.key === "F2") {
              e.preventDefault();
              e.stopPropagation();
              select(singleCell(point.row, point.col));
              edit();
              return;
            }
            if (e.key === " ") {
              e.preventDefault();
              e.stopPropagation();
              select(
                e.shiftKey
                  ? { anchor: current.current.anchor, focus: point }
                  : singleCell(point.row, point.col),
              );
              return;
            }
            if (e.key.startsWith("Arrow")) {
              e.preventDefault();
              e.stopPropagation();
              const row = Math.max(
                  0,
                  Math.min(
                    7,
                    point.row +
                      (e.key === "ArrowDown"
                        ? 1
                        : e.key === "ArrowUp"
                          ? -1
                          : 0),
                  ),
                ),
                col = Math.max(
                  0,
                  Math.min(
                    11,
                    point.col +
                      (e.key === "ArrowRight"
                        ? 1
                        : e.key === "ArrowLeft"
                          ? -1
                          : 0),
                  ),
                );
              select(
                e.shiftKey
                  ? { anchor: current.current.anchor, focus: { row, col } }
                  : singleCell(row, col),
              );
              requestAnimationFrame(() =>
                root.current
                  ?.querySelector<SVGElement>(
                    '[data-well="' + row + ":" + col + '"]',
                  )
                  ?.focus(),
              );
            }
          }}
          dangerouslySetInnerHTML={{
            __html: plateSVG(b, t, {
              interactive,
              selection: active ? selection : undefined,
            }),
          }}
        />
      )}
      <div dangerouslySetInnerHTML={{ __html: plateLegendHTML(b, t) }} />
      {b.caption && (
        <p className="plate-caption" style={{ color: t.secondary }}>
          {b.caption}
        </p>
      )}
      {active && (
        <p className="plate-help" style={{ color: t.secondary }}>
          {editing
            ? "Paste a range from Excel or Sheets. Values stay in an 8 × 12 grid; colours stay with their wells."
            : "Click a well to select it; drag or Shift-click for a range. Double-click to edit values. Full labels are retained in export."}
        </p>
      )}
    </div>
  );
}

export function PlateInspector({
  block: b,
  theme,
  update,
  selection = singleCell(),
}: {
  block: Block;
  theme: Theme;
  update: (p: Partial<Block>, key?: string) => void;
  selection?: CellRange;
}) {
  const p = b.plate!,
    range = clampRange(selection, b),
    s = bounds(range),
    values = new Set<string>();
  for (let r = s.top; r <= s.bottom; r++)
    for (let c = s.left; c <= s.right; c++)
      values.add(cellText(b.rows?.[r]?.[c] || ""));
  const selectedGroups = new Set<string>();
  for (let r = s.top; r <= s.bottom; r++)
    for (let c = s.left; c <= s.right; c++)
      selectedGroups.add(p.assignments[r + ":" + c] || "");
  const change = (patch: Partial<typeof p>, key?: string) =>
    update({ plate: { ...p, ...patch } }, key);
  return (
    <>
      <div className="inspector-section">
        <span className="section-label">96-well plate</span>
        <Field label="Plate title">
          <input
            value={b.title || ""}
            onChange={(e) => update({ title: e.target.value }, b.id + ":title")}
          />
        </Field>
        <Field label="Units / value description">
          <input
            placeholder="e.g. Concentration (nM); note exceptions per column"
            value={p.unit}
            onChange={(e) =>
              change({ unit: e.target.value }, b.id + ":plate-unit")
            }
          />
        </Field>
        <Field label="Plate caption">
          <textarea
            value={b.caption || ""}
            rows={3}
            onChange={(e) =>
              update({ caption: e.target.value }, b.id + ":caption")
            }
          />
        </Field>
        <label className="check-field">
          <input
            type="checkbox"
            checked={p.showTable}
            onChange={(e) => change({ showTable: e.target.checked })}
          />
          Include full well table in export
        </label>
        <p className="helper">
          The SVG is self-contained. Long well labels automatically include a
          full table so no information is lost. Export → Diagrams → Accessible
          HTML tables offers a table-only version.
        </p>
        <button
          onClick={() =>
            download(
              (b.title || "plate").replace(/[^\w-]+/g, "_") + ".svg",
              plateSVG(b, theme),
              "image/svg+xml",
            )
          }
        >
          Download plate SVG
        </button>
      </div>
      <div className="inspector-section">
        <span className="section-label">
          Selected wells · {wellRangeName(range)}
        </span>
        <Field
          label="Well value"
          hint={
            values.size > 1
              ? "Mixed values. Typing replaces all selected values."
              : "Applied to every selected well."
          }
        >
          <textarea
            aria-label="Well value"
            rows={2}
            value={values.size === 1 ? [...values][0] : ""}
            placeholder={values.size > 1 ? "Mixed values" : ""}
            onChange={(e) =>
              update(
                pasteTableCells(b, range, [
                  [esc(e.target.value).replace(/\n/g, "<br>")],
                ]).patch,
                b.id + ":well-value:" + wellRangeName(range),
              )
            }
          />
        </Field>
        <Field label="Well colour group">
          <select
            value={selectedGroups.size === 1 ? [...selectedGroups][0] : "mixed"}
            onChange={(e) => update(assignWells(b, range, e.target.value))}
          >
            {selectedGroups.size > 1 && (
              <option value="mixed" disabled>
                Mixed groups
              </option>
            )}
            <option value="">Unassigned</option>
            {p.groups.map((g) => (
              <option key={g.id} value={g.id}>
                {g.label}
              </option>
            ))}
          </select>
        </Field>
      </div>
      <div className="inspector-section">
        <span className="section-label">Column labels</span>
        {p.columns.map((v, c) => (
          <Field key={c} label={"Plate column " + (c + 1)}>
            <input
              value={v}
              placeholder="Sample / role / units"
              onChange={(e) =>
                change(
                  {
                    columns: p.columns.map((x, i) =>
                      i === c ? e.target.value : x,
                    ),
                  },
                  b.id + ":plate-column:" + c,
                )
              }
            />
          </Field>
        ))}
      </div>
      <div className="inspector-section">
        <span className="section-label">Colour legend</span>
        {p.groups.map((g, i) => (
          <div className="plate-group-editor" key={g.id}>
            <Field label={"Group " + (i + 1) + " name"}>
              <input
                value={g.label}
                onChange={(e) =>
                  change(
                    {
                      groups: p.groups.map((x) =>
                        x.id === g.id ? { ...x, label: e.target.value } : x,
                      ),
                    },
                    b.id + ":group:" + g.id,
                  )
                }
              />
            </Field>
            <input
              type="color"
              aria-label={"Group " + (i + 1) + " colour"}
              value={g.color}
              onChange={(e) =>
                change({
                  groups: p.groups.map((x) =>
                    x.id === g.id ? { ...x, color: e.target.value } : x,
                  ),
                })
              }
            />
            <button
              aria-label={"Remove group " + g.label}
              onClick={() =>
                change({
                  groups: p.groups.filter((x) => x.id !== g.id),
                  assignments: Object.fromEntries(
                    Object.entries(p.assignments).filter(([, v]) => v !== g.id),
                  ),
                })
              }
            >
              ×
            </button>
          </div>
        ))}
        <button
          onClick={() =>
            change({
              groups: [
                ...p.groups,
                { id: uid(), label: "New group", color: theme.accent },
              ],
            })
          }
        >
          Add colour group
        </button>
        <p className="helper">
          Removing a group clears its colours, preserving all well values.
          Duplicate the block to create another plate.
        </p>
      </div>
    </>
  );
}
