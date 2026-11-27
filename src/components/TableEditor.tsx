import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ClipboardEvent,
  type KeyboardEvent,
  type HTMLAttributes,
  type CSSProperties,
} from "react";
import { createPortal } from "react-dom";
import { Copy, Scissors, Trash, GridFour } from "@phosphor-icons/react";
import { type Block } from "../core/model";
import { esc, sanitize } from "../core/security";
import {
  bounds,
  clampRange,
  clearTableCells,
  columnName,
  copyTableCells,
  deleteTableAxis,
  insertTableAxis,
  pasteTableCells,
  rangeName,
  readTableClipboard,
  singleCell,
  tableSize,
  type CellPoint,
  type CellRange,
} from "../core/tables";
import { BlockList, DropZone, type CanvasProps } from "./Canvas";
import { copyText } from "./UI";
import { wellName, wellRangeName } from "../core/plates";

export interface TableControlsProps {
  block: Block;
  selection: CellRange;
  update: (p: Partial<Block>) => void;
  select: (s: CellRange) => void;
  compact?: boolean;
}
export function TableStructureControls({
  block: b,
  selection,
  update,
  select,
  compact,
}: TableControlsProps) {
  if (b.type === "plate") return null;
  const s = bounds(clampRange(selection, b)),
    n = tableSize(b);
  const insert = (axis: "row" | "column", after: boolean) => {
    const at =
        axis === "row"
          ? after
            ? s.bottom + 1
            : s.top
          : after
            ? s.right + 1
            : s.left,
      count = axis === "row" ? s.bottom - s.top + 1 : s.right - s.left + 1;
    try {
      const p = insertTableAxis(b, axis, at, count);
      update(p);
      select(
        axis === "row"
          ? {
              anchor: { row: at, col: s.left },
              focus: { row: at + count - 1, col: s.right },
            }
          : {
              anchor: { row: s.top, col: at },
              focus: { row: s.bottom, col: at + count - 1 },
            },
      );
    } catch (e) {
      alert((e as Error).message);
    }
  };
  const remove = (axis: "row" | "column") => {
    const patch = deleteTableAxis(
      b,
      axis,
      axis === "row" ? s.top : s.left,
      axis === "row" ? s.bottom : s.right,
    );
    update(patch);
    select(clampRange(singleCell(s.top, s.left), { ...b, ...patch }));
  };
  return (
    <div
      className={
        compact ? "table-insert-actions" : "button-grid table-structure-actions"
      }
    >
      <button
        title="Insert rows before the selected rows"
        onClick={() => insert("row", false)}
      >
        Rows above
      </button>
      <button
        title="Insert rows after the selected rows"
        onClick={() => insert("row", true)}
      >
        Rows below
      </button>
      <button
        title="Insert columns before the selected columns"
        onClick={() => insert("column", false)}
      >
        Columns left
      </button>
      <button
        title="Insert columns after the selected columns"
        onClick={() => insert("column", true)}
      >
        Columns right
      </button>
      {!compact && (
        <>
          <button
            onClick={() => remove("row")}
            disabled={s.top === 0 && s.bottom === n.rows - 1}
          >
            Delete selected rows
          </button>
          <button
            onClick={() => remove("column")}
            disabled={s.left === 0 && s.right === n.cols - 1}
          >
            Delete selected columns
          </button>
        </>
      )}
    </div>
  );
}
// React must not replace the editable DOM on every keystroke and move the caret.
function CellText({
  value,
  ...props
}: { value: string } & HTMLAttributes<HTMLDivElement>) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const html = sanitize(value, true);
    if (ref.current && ref.current.innerHTML !== html)
      ref.current.innerHTML = html;
  }, [value]);
  return <div {...props} ref={ref} suppressContentEditableWarning />;
}

export function TableEditor({
  b,
  ctx,
  active,
}: {
  b: Block;
  ctx: CanvasProps;
  active: boolean;
}) {
  const t = ctx.doc.theme,
    n = tableSize(b),
    [local, setLocal] = useState<CellRange>(singleCell()),
    [editing, setEditing] = useState(false),
    [message, setMessage] = useState(""),
    [menu, setMenu] = useState<{ x: number; y: number } | null>(null);
  const root = useRef<HTMLDivElement>(null),
    dragging = useRef(false),
    focusing = useRef(false),
    live = useRef(b),
    current = useRef(local),
    menuRef = useRef<HTMLDivElement>(null);
  live.current = b;
  const range = clampRange(
      ctx.cellSelection?.id === b.id ? ctx.cellSelection.range : local,
      b,
    ),
    s = bounds(range);
  current.current = range;
  const interactive = !ctx.doc.canvas || active,
    plate = b.type === "plate";
  const selectionName = (r: CellRange) =>
      plate ? wellRangeName(r) : rangeName(r),
    rowName = (r: number) =>
      plate ? String.fromCharCode(65 + r) : String(r + 1),
    colName = (c: number) => (plate ? String(c + 1) : columnName(c));
  const select = (next: CellRange) => {
    setLocal(next);
    current.current = next;
    ctx.onCell(b.id, next.focus.row, next.focus.col, next);
  };
  const focus = (p: CellPoint) => {
    focusing.current = true;
    root.current
      ?.querySelector<HTMLElement>('[data-cell="' + p.row + ":" + p.col + '"]')
      ?.focus({ preventScroll: true });
    focusing.current = false;
  };
  const choose = (p: CellPoint, extend = false) => {
    setEditing(false);
    const next = extend
      ? { anchor: current.current.anchor, focus: p }
      : singleCell(p.row, p.col);
    select(next);
    focus(p);
  };
  const update = (patch: Partial<Block>) => {
    live.current = { ...live.current, ...patch };
    ctx.update(b.id, patch);
  };
  const selectionAfter = (next: CellRange) => {
    setEditing(false);
    select(next);
    requestAnimationFrame(() => focus(next.focus));
  };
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
  useEffect(() => {
    if (!active) {
      setEditing(false);
      setMenu(null);
    }
  }, [active]);
  useEffect(() => {
    if (!menu) return;
    const outside = (e: globalThis.PointerEvent) => {
      if (!menuRef.current?.contains(e.target as Node)) setMenu(null);
    };
    window.addEventListener("pointerdown", outside);
    menuRef.current?.querySelector<HTMLButtonElement>("button")?.focus();
    return () => window.removeEventListener("pointerdown", outside);
  }, [menu]);
  const storeText = (el: HTMLDivElement, r: number, c: number) => {
    const html = sanitize(el.innerHTML, true),
      source = live.current;
    if (html === (source.rows?.[r]?.[c] || "")) return;
    const rows = Array.from({ length: tableSize(source).rows }, (_, ri) =>
      Array.from(
        { length: tableSize(source).cols },
        (_, ci) => source.rows?.[ri]?.[ci] || "",
      ),
    );
    if (!rows[r] || c >= rows[r].length) return;
    rows[r][c] = html;
    live.current = { ...source, rows };
    ctx.update(b.id, { rows }, b.id + ":cell:" + r + ":" + c);
  };
  const noteForCopy = () => {
    const q = bounds(current.current);
    return Object.keys(live.current.cellBlocks || {}).some((k) => {
      const [r, c] = k.split(":").map(Number);
      return r >= q.top && r <= q.bottom && c >= q.left && c <= q.right;
    })
      ? " Text copied; embedded figures remain separate document blocks."
      : "";
  };
  const nativeCopy = (e: ClipboardEvent, cut = false) => {
    if ((e.target as HTMLElement).closest(".cell-document-content")) return;
    if (editing && s.top === s.bottom && s.left === s.right) return;
    e.preventDefault();
    e.stopPropagation();
    const data = copyTableCells(live.current, current.current);
    try {
      e.clipboardData.setData("text/plain", data.text);
      e.clipboardData.setData("text/html", data.html);
      if (cut) update(clearTableCells(live.current, current.current));
      setMessage(
        (cut ? "Cut " : "Copied ") +
          selectionName(current.current) +
          "." +
          noteForCopy(),
      );
    } catch {
      setMessage("Clipboard unavailable. Try the keyboard copy shortcut.");
    }
  };
  const copy = async (cut = false) => {
    const source = live.current,
      selection = structuredClone(current.current);
    try {
      const data = copyTableCells(source, selection);
      if (navigator.clipboard?.write && typeof ClipboardItem !== "undefined")
        await navigator.clipboard.write([
          new ClipboardItem({
            "text/plain": new Blob([data.text], { type: "text/plain" }),
            "text/html": new Blob([data.html], { type: "text/html" }),
          }),
        ]);
      else await copyText(data.text);
      if (cut && source !== live.current) {
        setMessage(
          "Copied. The table changed before the cut completed, so its contents were kept.",
        );
      } else {
        if (cut) update(clearTableCells(source, selection));
        setMessage(
          (cut ? "Cut " : "Copied ") +
            selectionName(selection) +
            "." +
            noteForCopy(),
        );
      }
    } catch {
      setMessage(
        "Clipboard access was denied. Select the range and press Ctrl/Cmd+C.",
      );
    }
    setMenu(null);
  };
  const pasteFromClipboard = async () => {
    const source = live.current,
      selection = structuredClone(current.current);
    try {
      let html = "",
        plain = "";
      if (navigator.clipboard?.read) {
        for (const item of await navigator.clipboard.read()) {
          if (item.types.includes("text/html"))
            html = await (await item.getType("text/html")).text();
          if (item.types.includes("text/plain"))
            plain = await (await item.getType("text/plain")).text();
        }
      } else if (navigator.clipboard?.readText)
        plain = await navigator.clipboard.readText();
      else throw new Error("Use Ctrl/⌘ V in the selected cell.");
      if (!html && !plain) throw new Error("The clipboard has no text cells.");
      if (source !== live.current)
        throw new Error(
          "The table changed. Select the destination and paste again.",
        );
      const data = readTableClipboard(html, plain),
        next = pasteTableCells(source, selection, data.cells);
      update(next.patch);
      selectionAfter(next.selection);
      setMessage(
        "Pasted " +
          data.cells.length +
          " × " +
          data.cells[0].length +
          " cells. " +
          (data.note || ""),
      );
    } catch (error) {
      setMessage(
        "Clipboard paste: " +
          (error as Error).message +
          " You can also press Ctrl/⌘ V in a cell.",
      );
    } finally {
      setMenu(null);
      requestAnimationFrame(() => focus(current.current.focus));
    }
  };
  const paste = (e: ClipboardEvent) => {
    if ((e.target as HTMLElement).closest(".cell-document-content")) return;
    const html = e.clipboardData.getData("text/html"),
      plain = e.clipboardData.getData("text/plain");
    if (
      !/<table\b/i.test(html) &&
      ([...e.clipboardData.files].some((f) => f.type.startsWith("image/")) ||
        /<img\b|<iframe\b/i.test(html))
    )
      return;
    e.preventDefault();
    e.stopPropagation();
    setMenu(null);
    try {
      if (editing && !/<table\b/i.test(html) && !plain.includes("\t")) {
        const el = (e.target as HTMLElement).closest<HTMLDivElement>(
          ".table-cell-editor",
        );
        if (!el) return;
        const content = sanitize(
            html || esc(plain).replace(/\r?\n/g, "<br>"),
            true,
          ),
          sel = window.getSelection(),
          r = sel?.rangeCount ? sel.getRangeAt(0) : undefined;
        if (r && el.contains(r.commonAncestorContainer)) {
          r.deleteContents();
          const fragment = r.createContextualFragment(content),
            last = fragment.lastChild;
          r.insertNode(fragment);
          if (last) {
            r.setStartAfter(last);
            r.collapse(true);
            sel?.removeAllRanges();
            sel?.addRange(r);
          }
        } else el.insertAdjacentHTML("beforeend", content);
        const [row, col] = el.dataset.cell!.split(":").map(Number);
        storeText(el, row, col);
        return;
      }
      const data = readTableClipboard(html, plain),
        next = pasteTableCells(live.current, current.current, data.cells);
      update(next.patch);
      selectionAfter(next.selection);
      setMessage(
        "Pasted " +
          data.cells.length +
          " × " +
          data.cells[0].length +
          " cells. " +
          (data.note || ""),
      );
    } catch (error) {
      setMessage((error as Error).message);
    }
  };
  const key = (e: KeyboardEvent<HTMLDivElement>, p: CellPoint) => {
    if (!interactive) return;
    const command = e.metaKey || e.ctrlKey;
    if (command && e.key.toLowerCase() === "a" && !editing) {
      e.preventDefault();
      e.stopPropagation();
      select({
        anchor: { row: 0, col: 0 },
        focus: { row: n.rows - 1, col: n.cols - 1 },
      });
      return;
    }
    if (command && ["c", "x", "v", "z", "y", "s"].includes(e.key.toLowerCase()))
      return;
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      setEditing(false);
      setMenu(null);
      select(singleCell(p.row, p.col));
      return;
    }
    if (e.key === "F10" && e.shiftKey) {
      e.preventDefault();
      const rect = e.currentTarget.getBoundingClientRect();
      setMenu({ x: rect.left, y: rect.bottom });
      return;
    }
    if (e.key === "F2") {
      e.preventDefault();
      setEditing(true);
      return;
    }
    if (editing && !["Tab", "Enter"].includes(e.key)) return;
    if (editing && e.key === "Enter" && (e.altKey || e.shiftKey)) return;
    if (
      plate &&
      e.key === "Tab" &&
      ((!e.shiftKey && p.row === 7 && p.col === 11) ||
        (e.shiftKey && p.row === 0 && p.col === 0))
    ) {
      storeText(e.currentTarget, p.row, p.col);
      setEditing(false);
      e.stopPropagation();
      return;
    }
    if (
      [
        "Tab",
        "Enter",
        "ArrowLeft",
        "ArrowRight",
        "ArrowUp",
        "ArrowDown",
      ].includes(e.key)
    ) {
      e.preventDefault();
      e.stopPropagation();
      storeText(e.currentTarget, p.row, p.col);
      let row = p.row,
        col = p.col;
      if (e.key === "Tab") {
        col += e.shiftKey ? -1 : 1;
        if (col >= n.cols) {
          col = 0;
          row++;
        } else if (col < 0) {
          col = n.cols - 1;
          row--;
        }
      } else if (e.key === "Enter") row += e.shiftKey ? -1 : 1;
      else if (e.key === "ArrowLeft") col--;
      else if (e.key === "ArrowRight") col++;
      else row += e.key === "ArrowDown" ? 1 : -1;
      if (e.key === "Tab" && row >= n.rows && !plate) {
        update(insertTableAxis(live.current, "row", n.rows));
        selectionAfter(singleCell(n.rows, 0));
        return;
      }
      const target = {
        row: Math.max(0, Math.min(n.rows - 1, row)),
        col: Math.max(0, Math.min(n.cols - 1, col)),
      };
      choose(target, e.shiftKey && e.key.startsWith("Arrow"));
      return;
    }
    if (!editing && (e.key === "Delete" || e.key === "Backspace")) {
      e.preventDefault();
      e.stopPropagation();
      update(clearTableCells(live.current, current.current));
      setMessage("Cleared cell text. Undo restores it.");
      return;
    }
    if (!editing && e.key.length === 1 && !command && !e.altKey) {
      setEditing(true);
      const sel = window.getSelection(),
        r = document.createRange();
      r.selectNodeContents(e.currentTarget);
      sel?.removeAllRanges();
      sel?.addRange(r);
    }
  };
  const inRange = (r: number, c: number) =>
    r >= s.top && r <= s.bottom && c >= s.left && c <= s.right;
  return (
    <div
      ref={root}
      className={
        "table-wrap spreadsheet-table " +
        (interactive ? "nodrag " : "") +
        (active ? "table-active" : "")
      }
      style={
        {
          marginBottom: t.spacing,
          "--table-selection": t.accent,
        } as CSSProperties
      }
      onClick={(e) => e.stopPropagation()}
      onCopy={nativeCopy}
      onCut={(e) => nativeCopy(e, true)}
      onPaste={paste}
    >
      {active && (
        <div
          className="table-edit-bar"
          role="toolbar"
          aria-label="Table editing"
        >
          <strong className="table-range-label">{selectionName(range)}</strong>
          <TableStructureControls
            block={b}
            selection={range}
            update={update}
            select={selectionAfter}
            compact
          />
          <button
            aria-label="Copy selected cells"
            title="Copy selected cells"
            onClick={() => void copy()}
          >
            <Copy size={15} />
          </button>
          <button
            aria-label="Clear selected cells"
            title="Clear selected cell text"
            onClick={() =>
              update(clearTableCells(live.current, current.current))
            }
          >
            <Trash size={15} />
          </button>
        </div>
      )}
      <div className="table-grid-scroll">
        <table
          className="scientific-table"
          style={{ minWidth: Math.max(240, n.cols * 80 + 32) }}
          aria-label={b.label || "Scientific table"}
        >
          <thead className="table-coordinates">
            <tr>
              <th className="table-row-number">
                <button
                  disabled={!interactive}
                  aria-label="Select all table cells"
                  onClick={() => {
                    select({
                      anchor: { row: 0, col: 0 },
                      focus: { row: n.rows - 1, col: n.cols - 1 },
                    });
                    focus({ row: n.rows - 1, col: n.cols - 1 });
                  }}
                >
                  <GridFour size={13} />
                </button>
              </th>
              {Array.from({ length: n.cols }, (_, col) => (
                <th key={col} style={{ width: b.columnWidths?.[col] + "%" }}>
                  <button
                    disabled={!interactive}
                    aria-label={"Select column " + colName(col)}
                    onClick={(e) => {
                      select({
                        anchor: {
                          row: 0,
                          col: e.shiftKey ? range.anchor.col : col,
                        },
                        focus: { row: n.rows - 1, col },
                      });
                      focus({ row: n.rows - 1, col });
                    }}
                  >
                    {colName(col)}
                  </button>
                  {plate && b.plate?.columns[col] && (
                    <small className="plate-column-heading">
                      {b.plate.columns[col]}
                    </small>
                  )}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {Array.from({ length: n.rows }, (_, row) => (
              <tr key={row}>
                <th className="table-row-number">
                  <button
                    disabled={!interactive}
                    aria-label={"Select row " + rowName(row)}
                    onClick={(e) => {
                      select({
                        anchor: {
                          row: e.shiftKey ? range.anchor.row : row,
                          col: 0,
                        },
                        focus: { row, col: n.cols - 1 },
                      });
                      focus({ row, col: n.cols - 1 });
                    }}
                  >
                    {rowName(row)}
                  </button>
                </th>
                {Array.from({ length: n.cols }, (_, col) => {
                  const C = row === 0 && b.header ? "th" : "td",
                    selected = active && inRange(row, col),
                    focused =
                      selected &&
                      range.focus.row === row &&
                      range.focus.col === col;
                  return (
                    <C
                      key={col}
                      data-table-row={row}
                      data-table-col={col}
                      aria-selected={selected}
                      className={
                        (selected ? "cell-selected " : "") +
                        (focused ? "cell-current " : "")
                      }
                      style={{
                        padding: b.cellPadding ?? 12,
                        border:
                          b.borderMode === "all"
                            ? "1px solid " + t.border
                            : undefined,
                        borderBottom:
                          b.borderMode === "rows"
                            ? "1px solid " + t.border
                            : undefined,
                        background:
                          row === 0 && b.header ? t.surface : undefined,
                        color: row === 0 && b.header ? t.accent : t.text,
                      }}
                      onPointerDown={(e) => {
                        if (
                          !interactive ||
                          (e.target as HTMLElement).closest(
                            ".cell-document-content",
                          )
                        )
                          return;
                        if (e.button === 2) {
                          e.preventDefault();
                          e.stopPropagation();
                          if (!inRange(row, col) || !active)
                            choose({ row, col });
                          return;
                        }
                        if (e.button !== 0) return;
                        if (
                          editing &&
                          range.focus.row === row &&
                          range.focus.col === col &&
                          !e.shiftKey
                        )
                          return;
                        e.preventDefault();
                        e.stopPropagation();
                        dragging.current = true;
                        choose({ row, col }, e.shiftKey);
                      }}
                      onPointerEnter={() => {
                        if (dragging.current && interactive) {
                          const next = {
                            anchor: current.current.anchor,
                            focus: { row, col },
                          };
                          select(next);
                          focus(next.focus);
                        }
                      }}
                      onContextMenu={(e) => {
                        if (!interactive) return;
                        e.preventDefault();
                        e.stopPropagation();
                        if (!inRange(row, col) || !active) choose({ row, col });
                        setMenu({ x: e.clientX, y: e.clientY });
                      }}
                    >
                      <CellText
                        value={b.rows?.[row]?.[col] || ""}
                        className="table-cell-editor"
                        data-cell={row + ":" + col}
                        contentEditable={interactive}
                        role="textbox"
                        aria-label={
                          plate
                            ? "Well " + wellName(row, col)
                            : "Row " + (row + 1) + " column " + (col + 1)
                        }
                        aria-multiline="true"
                        tabIndex={
                          row === range.focus.row && col === range.focus.col
                            ? 0
                            : -1
                        }
                        onFocus={() => {
                          if (!focusing.current) select(singleCell(row, col));
                        }}
                        onDoubleClick={() => {
                          choose({ row, col });
                          setEditing(true);
                        }}
                        onInput={(e) => storeText(e.currentTarget, row, col)}
                        onBlur={(e) => {
                          storeText(e.currentTarget, row, col);
                          if (!root.current?.contains(e.relatedTarget as Node))
                            setEditing(false);
                        }}
                        onKeyDown={(e) => key(e, { row, col })}
                      />
                      {b.cellBlocks?.[row + ":" + col]?.length ? (
                        <div className="cell-document-content">
                          <BlockList
                            blocks={b.cellBlocks[row + ":" + col]}
                            parent={b.id + ":" + row + ":" + col}
                            ctx={ctx}
                          />
                        </div>
                      ) : active && !plate ? (
                        <DropZone
                          parent={b.id + ":" + row + ":" + col}
                          index={0}
                        />
                      ) : null}
                    </C>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {active && (
        <div className="table-edit-help">
          <span role="status">
            {message ||
              "Drag or Shift-click to select a range. Double-click to edit. Tab / arrows move between cells."}
          </span>
          <span>Ctrl/⌘ C · X · V</span>
        </div>
      )}
      {menu &&
        createPortal(
          <div
            ref={menuRef}
            className="table-context-menu"
            role="dialog"
            aria-label="Cell range actions"
            style={{
              left: Math.max(8, Math.min(menu.x, window.innerWidth - 290)),
              top: Math.max(8, Math.min(menu.y, window.innerHeight - 330)),
            }}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                e.stopPropagation();
                setMenu(null);
                focus(range.focus);
              }
            }}
          >
            <strong>{selectionName(range)}</strong>
            <TableStructureControls
              block={b}
              selection={range}
              update={(p) => {
                update(p);
                setMenu(null);
              }}
              select={selectionAfter}
            />
            <div className="button-grid">
              <button onClick={() => void copy()}>
                <Copy size={15} />
                Copy cells
              </button>
              <button onClick={() => void copy(true)}>
                <Scissors size={15} />
                Cut cells
              </button>
              <button onClick={() => void pasteFromClipboard()}>
                Paste cells
              </button>
              <button
                onClick={() => {
                  update(clearTableCells(live.current, current.current));
                  setMenu(null);
                }}
              >
                Clear cell text
              </button>
              <button onClick={() => setMenu(null)}>Close</button>
            </div>
            <p>
              {plate
                ? "Fixed 96-well plate. Paste values only; colour groups stay with their wells."
                : "Paste with Ctrl/⌘ V. Figures inside cells are moved with rows and columns; cell copy/cut handles text."}
            </p>
          </div>,
          document.body,
        )}
    </div>
  );
}
