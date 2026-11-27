import { HelpDialog } from "./components/HelpDialog";
import { WorkspaceHeader } from "./components/WorkspaceHeader";
import { CommandBar } from "./components/CommandBar";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ClipboardEvent,
  type DragEvent,
} from "react";
import {
  DndContext,
  DragOverlay,
  pointerWithin,
  closestCenter,
  PointerSensor,
  KeyboardSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import type { Editor } from "@tiptap/react";
import {
  Flask,
  Plus,
  FileText,
  Cursor,
  GearSix,
  Minus,
  ArrowsOut,
  X,
} from "@phosphor-icons/react";
import { useWorkspace } from "./core/useWorkspace";
import { createReport } from "./core/templates";
import { singleCell, type CellRange } from "./core/tables";
import { placeElement, clampFrame, type CanvasTool } from "./core/freeform";
import { FreeCanvas } from "./components/FreeCanvas";
import {
  newBlock,
  blockLabel,
  walk,
  uid,
  clone,
  updateBlock,
  insertBlock,
  removeBlock,
  moveBlock,
  locationOf,
  duplicateBlock,
  plain,
  type Block,
  type Target,
  type Asset,
  type Report,
} from "./core/model";
import { assignMedia } from "./core/media";
import { themes, rethemeReport } from "./core/themes";
import { clipboardHTML } from "./core/import";
import { inferKind, sanitize } from "./core/security";
import { exportHTML, validateHTML } from "./core/export";
import { download, fileData, saveReport } from "./core/storage";
import { Canvas } from "./components/Canvas";
import { Sidebar } from "./components/Sidebar";
import { Inspector } from "./components/Inspector";
import { RichToolbar } from "./components/RichText";
import { Warning, copyText } from "./components/UI";
import { MediaLibrary } from "./components/MediaLibrary";
import {
  NewDialog,
  ImportDialog,
  DocumentsDialog,
} from "./components/DocumentDialogs";
import { ExportDialog } from "./components/ExportDialog";
export default function App() {
  const w = useWorkspace();
  const [selected, setSelected] = useState<string | null>(null),
    [showProperties, setShowProperties] = useState(false),
    [dragging, setDragging] = useState<string | null>(null),
    [editor, setEditor] = useState<Editor | null>(null),
    [dialog, setDialog] = useState<string | null>(null),
    [sideTab, setSideTab] = useState("outline"),
    [draw, setDraw] = useState<"image" | "document" | null>(null),
    [zoom, setZoom] = useState(100),
    [full, setFull] = useState(false),
    [showSide, setShowSide] = useState(false),
    [status, setStatus] = useState(""),
    [assetTarget, setAssetTarget] = useState<string>(),
    [preview, setPreview] = useState(false),
    [cell, setCell] = useState<{
      id: string;
      row: number;
      col: number;
      range: CellRange;
    } | null>(null);
  const [canvasTool, setCanvasTool] = useState<CanvasTool>("select");
  const canvasPoint = useRef<{ x: number; y: number } | undefined>(undefined);
  const imageInput = useRef<HTMLInputElement>(null),
    imageTarget = useRef<string | undefined>(undefined),
    canvasScroll = useRef<HTMLDivElement>(null);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor),
  );
  const block = walk(w.doc.blocks).find((b) => b.id === selected);
  const onEditor = useCallback((e: Editor | null) => setEditor(e), []);
  const select = useCallback((id: string) => {
    setSelected(id);
    setCell((c) => (c?.id === id ? c : null));
  }, []);
  const navigate = (id: string) => {
    select(id);
    setShowSide(false);
    requestAnimationFrame(() =>
      document
        .getElementById("block-" + id)
        ?.scrollIntoView({ behavior: "smooth", block: "center" }),
    );
  };
  const update = (id: string, patch: Partial<Block>, key?: string) =>
    w.change(
      (d) => ({
        ...d,
        blocks: updateBlock(d.blocks, id, (b) => ({
          ...b,
          ...patch,
          ...(patch.frame && d.canvas
            ? { frame: clampFrame(patch.frame, d) }
            : {}),
        })),
      }),
      key,
    );
  const targetAfter = (): Target => {
    if (w.doc.canvas) return { parent: "root", index: w.doc.blocks.length };
    if (selected) {
      const loc = locationOf(w.doc.blocks, selected);
      if (loc) return { ...loc, index: loc.index + 1 };
    }
    return { parent: "root", index: w.doc.blocks.length };
  };
  const insert = (b: Block, target?: Target) => {
    const dest = target || targetAfter();
    if (w.doc.canvas && dest.parent === "root")
      b = placeElement(w.doc, b, canvasPoint.current);
    w.change((d) => ({ ...d, blocks: insertBlock(d.blocks, dest, b) }));
    setSelected(b.id);
    setCell(null);
    setSideTab(w.doc.canvas ? "insert" : "outline");
  };
  const duplicate = (id: string) => {
    const b = walk(w.doc.blocks).find((x) => x.id === id),
      loc = locationOf(w.doc.blocks, id);
    if (b && loc) insert(duplicateBlock(b), { ...loc, index: loc.index + 1 });
  };
  const remove = (id: string) => {
    w.change((d) => ({ ...d, blocks: removeBlock(d.blocks, id) }));
    setSelected(null);
  };
  const move = (dir: number) => {
    if (!selected) return;
    const loc = locationOf(w.doc.blocks, selected);
    if (loc)
      w.change((d) => ({
        ...d,
        blocks: moveBlock(d.blocks, selected, {
          ...loc,
          index: Math.max(0, loc.index + (dir < 0 ? -1 : 2)),
        }),
      }));
  };
  const moveTo = (parent: string) => {
    if (selected)
      w.change((d) => ({
        ...d,
        blocks: moveBlock(d.blocks, selected, { parent, index: 99999 }),
      }));
  };
  const group = () => {
    if (!block) return;
    const loc = locationOf(w.doc.blocks, block.id)!;
    const section = {
      ...newBlock("section"),
      label: "Section group",
      children: [block],
    };
    w.change((d) => ({
      ...d,
      blocks: insertBlock(removeBlock(d.blocks, block.id), loc, section),
    }));
    setSelected(section.id);
  };
  const onDragEnd = (e: DragEndEvent) => {
    setDragging(null);
    const id = e.active.data.current?.blockId,
      target = e.over?.data.current?.target;
    if (id && target) {
      w.change((d) => ({ ...d, blocks: moveBlock(d.blocks, id, target) }));
      setSelected(id);
    }
  };
  const open = async (d: Report) => {
    await w.open(d);
    setSelected(null);
    setCell(null);
    setDialog(null);
    setPreview(false);
    setStatus("");
    setSideTab(d.canvas ? "insert" : "outline");
    setCanvasTool("select");
    canvasPoint.current = undefined;
    canvasScroll.current?.scrollTo({ top: 0 });
  };
  function splitAtCursor() {
    if (
      w.doc.canvas ||
      !editor ||
      !editor.isFocused ||
      !block ||
      ![
        "paragraph",
        "heading",
        "title",
        "subtitle",
        "note",
        "list",
        "steps",
      ].includes(block.type)
    )
      return undefined;
    const sel = window.getSelection();
    if (!sel?.rangeCount) return undefined;
    const r = sel.getRangeAt(0),
      root = editor.view.dom;
    if (!root.contains(r.startContainer)) return undefined;
    const a = document.createRange(),
      z = document.createRange();
    a.selectNodeContents(root);
    a.setEnd(r.startContainer, r.startOffset);
    z.selectNodeContents(root);
    z.setStart(r.endContainer, r.endOffset);
    const x = document.createElement("div"),
      y = document.createElement("div");
    x.append(a.cloneContents());
    y.append(z.cloneContents());
    return { id: block.id, before: x.innerHTML, after: y.innerHTML };
  }
  const placeMany = (
    blocks: Block[],
    target?: Target,
    split?: ReturnType<typeof splitAtCursor>,
  ) => {
    if (!blocks.length) return;
    const dest =
      target ||
      (cell &&
      walk(w.doc.blocks).find((x) => x.id === cell.id)?.type === "table"
        ? { parent: cell.id + ":" + cell.row + ":" + cell.col, index: 9999 }
        : targetAfter());
    w.change((d) => {
      let bs = d.blocks,
        at = dest;
      if (split) {
        const loc = locationOf(bs, split.id);
        if (loc) {
          bs = updateBlock(bs, split.id, (b) => ({
            ...b,
            html: split.before || "<p></p>",
          }));
          at = { ...loc, index: loc.index + 1 };
        }
      }
      for (const b of blocks) {
        bs = insertBlock(
          bs,
          at,
          d.canvas && at.parent === "root"
            ? placeElement(
                { ...d, blocks: bs },
                b,
                canvasPoint.current
                  ? {
                      x: canvasPoint.current.x + blocks.indexOf(b) * 30,
                      y: canvasPoint.current.y + blocks.indexOf(b) * 30,
                    }
                  : undefined,
              )
            : b,
        );
        at = { ...at, index: at.index + 1 };
      }
      if (split && plain(split.after))
        bs = insertBlock(bs, at, {
          ...newBlock("paragraph"),
          html: split.after,
        });
      return { ...d, blocks: bs };
    });
    setSelected(blocks[0].id);
    setCell(null);
  };
  const fileToBlock = async (f: File) => {
    if (!/^image\/(png|jpeg|gif|webp|avif|bmp)$/i.test(f.type))
      throw new Error(
        "Choose a PNG, JPEG, WebP, GIF, AVIF, or bitmap image. Link other files as documents.",
      );
    const a = await w.addAsset(
      await fileData(f),
      f.name || "Pasted screenshot.png",
    );
    return {
      ...newBlock("media"),
      assetId: a.id,
      title: f.name || "Pasted screenshot",
      alt: "",
      width: 100,
      widthUnit: "%" as const,
      height: 320,
    };
  };
  const paste = async (e: ClipboardEvent) => {
    const data = e.clipboardData,
      html = data.getData("text/html"),
      files = [...data.files].filter((f) => f.type.startsWith("image/"));
    if (
      (e.target as HTMLElement).closest(
        ".table-cell-editor,.table-context-menu",
      ) &&
      (/<table\b/i.test(html) ||
        (!files.length && !/<img\b|<iframe\b/i.test(html)))
    )
      return;
    if (!files.length && !/<img\b|<table\b|<iframe\b/i.test(html)) return;
    e.preventDefault();
    e.stopPropagation();
    const split = splitAtCursor(),
      dest =
        cell &&
        walk(w.doc.blocks).find((x) => x.id === cell.id)?.type === "table"
          ? { parent: cell.id + ":" + cell.row + ":" + cell.col, index: 9999 }
          : undefined,
      frame = block?.type === "media" ? block : undefined;
    try {
      let bs: Block[];
      if (html && /<img\b|<table\b|<iframe\b/i.test(html)) {
        bs = await clipboardHTML(html, w.addAsset);
        const images = walk(bs).filter(
          (b) => b.type === "media" && b.mediaKind === "image",
        );
        for (let i = 0; i < files.length; i++) {
          const local = await fileToBlock(files[i]);
          if (images[i] && !images[i].assetId)
            images[i].assetId = local.assetId;
          else if (!images[i]) bs.push(local);
        }
      } else bs = await Promise.all(files.map(fileToBlock));
      if (frame && bs.length === 1 && bs[0].type === "media")
        update(frame.id, {
          assetId: bs[0].assetId,
          url: bs[0].url || "",
          mediaKind: bs[0].mediaKind,
        });
      else placeMany(bs, dest, split);
      setStatus(
        "Pasted and saved locally. Export → Publish media will guide the LabArchives upload.",
      );
    } catch (err) {
      w.setError((err as Error).message);
    }
  };
  const dropFiles = async (e: DragEvent) => {
    if (!e.dataTransfer.files.length) return;
    e.preventDefault();
    const region = (e.target as HTMLElement).closest(
      "[data-parent]",
    ) as HTMLElement | null;
    const dest = region
      ? { parent: region.dataset.parent || "root", index: 9999 }
      : undefined;
    try {
      const bs = [];
      for (const f of [...e.dataTransfer.files]) bs.push(await fileToBlock(f));
      placeMany(bs, dest);
    } catch (err) {
      w.setError((err as Error).message);
    }
  };
  const chooseFile = (id?: string) => {
    imageTarget.current = id;
    imageInput.current?.click();
  };
  const openMedia = (id?: string) => {
    setAssetTarget(id);
    setDialog("media");
  };
  const insertAsset = (a: Asset) => {
    const url = a.documentUrl || a.url || "";
    if (assetTarget && walk(w.doc.blocks).some((b) => b.id === assetTarget))
      update(assetTarget, {
        assetId: a.id,
        url: "",
        mediaKind: url ? inferKind(url) : "image",
      });
    else
      insert({
        ...newBlock("media"),
        assetId: a.id,
        url: "",
        mediaKind: url ? inferKind(url) : "image",
        title: a.name,
        width: a.width,
        height: a.height,
        caption: a.caption,
      });
    setDialog(null);
  };
  const copyHTML = async () => {
    const html = exportHTML({ ...w.doc, compatibility: true }, w.assets),
      issues = validateHTML(html, w.doc, w.assets);
    if (issues.some((i) => i.severity === "error")) {
      setDialog("checks");
      return;
    }
    try {
      await copyText(html);
      setStatus("Single-line LabArchives HTML copied.");
    } catch (e) {
      w.setError((e as Error).message);
    }
  };
  const backupDocument = () =>
    download(
      w.doc.name.replace(/[^\w-]+/g, "_") + ".composer.json",
      JSON.stringify(
        {
          format: "labarchives-composer-document",
          document: w.doc,
          assets: w.assets.filter((a) =>
            walk(w.doc.blocks).some((b) => b.assetId === a.id),
          ),
        },
        null,
        2,
      ),
    );
  useEffect(() => {
    const fn = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setCanvasTool("select");
        setDraw(null);
        setShowSide(false);
        setShowProperties(false);
        setSelected(null);
      }
      if ((e.ctrlKey || e.metaKey) && !dialog) {
        if (e.key.toLowerCase() === "s") {
          e.preventDefault();
          void w.save();
        }
        if (e.key.toLowerCase() === "z") {
          e.preventDefault();
          if (e.shiftKey) w.redo();
          else w.undo();
        }
        if (e.key.toLowerCase() === "y") {
          e.preventDefault();
          w.redo();
        }
        if (e.key.toLowerCase() === "d" && selected) {
          e.preventDefault();
          duplicate(selected);
        }
      }
      if (
        w.doc.canvas &&
        selected &&
        !dialog &&
        e.target instanceof HTMLElement &&
        e.target.closest(".free-artboard") &&
        !e.target.closest('input,textarea,select,[contenteditable="true"]') &&
        ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(e.key)
      ) {
        const b = w.doc.blocks.find((b) => b.id === selected);
        if (b?.frame && !b.frame.locked) {
          e.preventDefault();
          e.stopPropagation();
          const step = e.shiftKey ? 10 : 1;
          update(
            b.id,
            {
              frame: {
                ...b.frame,
                x:
                  b.frame.x +
                  (e.key === "ArrowLeft"
                    ? -step
                    : e.key === "ArrowRight"
                      ? step
                      : 0),
                y:
                  b.frame.y +
                  (e.key === "ArrowUp"
                    ? -step
                    : e.key === "ArrowDown"
                      ? step
                      : 0),
              },
            },
            "nudge:" + b.id,
          );
        }
      }
      if (
        (e.key === "Delete" || e.key === "Backspace") &&
        e.target instanceof HTMLElement &&
        (e.target.classList.contains("report-block") ||
          e.target.classList.contains("react-flow__node") ||
          e.target.classList.contains("react-flow__edge")) &&
        selected
      ) {
        e.preventDefault();
        remove(selected);
      }
    };
    window.addEventListener("keydown", fn);
    return () => window.removeEventListener("keydown", fn);
  });
  useEffect(() => {
    if (!status) return;
    const tm = setTimeout(() => setStatus(""), 5000);
    return () => clearTimeout(tm);
  }, [status]);
  useEffect(() => {
    if (w.loaded && w.doc.canvas) setSideTab("insert");
  }, [w.loaded, w.doc.id]);
  if (!w.loaded)
    return (
      <div className="loading-screen">
        <Flask size={32} weight="light" />
        <h1>LabArchives Composer</h1>
        <p>Opening your workspace…</p>
      </div>
    );
  const allThemes = [...themes, ...w.customThemes];
  return (
    <DndContext
      collisionDetection={(args) => {
        const hit = pointerWithin(args);
        return hit.length ? hit : closestCenter(args);
      }}
      sensors={sensors}
      onDragStart={(e) => setDragging(e.active.data.current?.blockId || null)}
      onDragCancel={() => setDragging(null)}
      onDragEnd={onDragEnd}
    >
      <div
        className={
          "app " +
          (full ? "full-view " : "") +
          (showSide ? "show-sidebar " : "") +
          (showProperties ? "show-properties" : "")
        }
      >
        <WorkspaceHeader
          name={w.doc.name}
          saveState={w.saveState}
          preview={preview}
          rename={(name) => w.change((d) => ({ ...d, name }), "document-name")}
          toggleOutline={() => setShowSide((v) => !v)}
          togglePreview={() => {
            setPreview((v) => !v);
            setSelected(null);
          }}
          help={() => setDialog("help")}
          onExport={() => setDialog("export")}
        />
        <CommandBar
          theme={w.doc.theme}
          allThemes={allThemes}
          selectTheme={(id) => {
            const t = allThemes.find((t) => t.id === id);
            if (t) w.change((d) => rethemeReport(d, clone(t)));
          }}
          onNew={() => setDialog("new")}
          onImport={() => setDialog("import")}
          save={() => void w.save()}
          canUndo={w.canUndo}
          canRedo={w.canRedo}
          undo={w.undo}
          redo={w.redo}
          insert={() => {
            setSideTab("insert");
            setShowSide(true);
          }}
          drawingImage={draw === "image" || canvasTool === "image"}
          drawImage={() => {
            if (w.doc.canvas)
              setCanvasTool((t) => (t === "image" ? "select" : "image"));
            else setDraw(draw ? null : "image");
          }}
          drawDocument={() =>
            w.doc.canvas
              ? setCanvasTool((t) => (t === "document" ? "select" : "document"))
              : setDraw(draw === "document" ? null : "document")
          }
          previewHTML={() => setDialog("preview")}
          copyHTML={() => void copyHTML()}
        />
        <div className="editor-layout">
          <Sidebar
            doc={w.doc}
            selected={selected}
            select={navigate}
            insert={insert}
            collapse={(id) => {
              const b = walk(w.doc.blocks).find((x) => x.id === id);
              update(id, { collapsed: !b?.collapsed });
            }}
            onDocuments={() => setDialog("documents")}
            onMedia={() => openMedia()}
            onNew={() => setDialog("new")}
            onCanvas={() => void open(createReport("canvas"))}
            tab={sideTab}
            setTab={setSideTab}
          />
          <main className="main-workspace">
            <RichToolbar editor={editor} />
            <div className="canvas-toolbar">
              <span className="canvas-breadcrumb">
                <FileText size={14} />
                {w.doc.name}
                <span>/</span>
                {preview ? "Preview" : "Editing"}
              </span>
              <div>
                <button
                  className="icon-button properties-toggle"
                  aria-label="Toggle properties"
                  onClick={() => setShowProperties((v) => !v)}
                >
                  <GearSix size={17} />
                </button>
                <button
                  className="icon-button"
                  aria-label="Zoom out"
                  onClick={() => setZoom((z) => Math.max(50, z - 10))}
                >
                  <Minus size={14} />
                </button>
                <select
                  aria-label="Canvas zoom"
                  value={zoom}
                  onChange={(e) => setZoom(Number(e.target.value))}
                >
                  {[50, 60, 70, 80, 90, 100, 110, 120, 130, 140, 150].map(
                    (z) => (
                      <option key={z} value={z}>
                        {z}%
                      </option>
                    ),
                  )}
                </select>
                <button
                  className="icon-button"
                  aria-label="Zoom in"
                  onClick={() => setZoom((z) => Math.min(150, z + 10))}
                >
                  <Plus size={14} />
                </button>
                <button onClick={() => setZoom(100)}>Fit</button>
                <button
                  className={"icon-button " + (full ? "active" : "")}
                  aria-label="Toggle full width workspace"
                  title="Full-width workspace"
                  onClick={() => setFull((v) => !v)}
                >
                  <ArrowsOut size={16} />
                </button>
              </div>
            </div>
            {draw && (
              <div className="drawing-banner">
                <Cursor size={16} />
                Click and drag on the report to draw{" "}
                {draw === "document" ? "a document" : "an image"} frame.
                <button onClick={() => setDraw(null)}>Cancel</button>
              </div>
            )}
            <div
              className="canvas-scroll"
              ref={canvasScroll}
              onPasteCapture={(e) => void paste(e)}
              onDragOver={(e) => {
                if (e.dataTransfer.types.includes("Files")) e.preventDefault();
              }}
              onDrop={(e) => void dropFiles(e)}
            >
              <div
                className="canvas-sheet"
                style={{
                  width: w.doc.canvas ? "100%" : w.doc.theme.contentWidth + "%",
                  zoom: w.doc.canvas ? 1 : zoom / 100,
                }}
              >
                {preview && w.doc.canvas ? (
                  <iframe
                    className="canvas-export-preview"
                    title="Canvas document preview"
                    srcDoc={exportHTML(w.doc, w.assets, "preview")}
                    sandbox="allow-scripts allow-popups allow-forms"
                    style={{
                      width: "100%",
                      height: Math.min(w.doc.canvas.height, 1800),
                    }}
                  />
                ) : preview ? (
                  <div
                    className="document-preview"
                    dangerouslySetInnerHTML={{
                      __html: sanitize(
                        w.doc.blocks
                          .map((b) => blockHTMLPreview(b, w.doc, w.assets))
                          .join(""),
                      ),
                    }}
                    style={{
                      background: w.doc.theme.background,
                      color: w.doc.theme.text,
                      padding: w.doc.theme.padding,
                    }}
                  />
                ) : w.doc.canvas ? (
                  <FreeCanvas
                    doc={w.doc}
                    assets={w.assets}
                    selected={selected}
                    select={select}
                    update={update}
                    onEditor={onEditor}
                    insert={insert}
                    duplicate={duplicate}
                    remove={remove}
                    chooseFile={chooseFile}
                    openMedia={openMedia}
                    cellSelection={cell || undefined}
                    onCell={(id, row, col, range) => {
                      setSelected(id);
                      setCell({
                        id,
                        row,
                        col,
                        range: range || singleCell(row, col),
                      });
                    }}
                    draw={null}
                    finishDraw={insert}
                    zoom={zoom}
                    tool={canvasTool}
                    setTool={setCanvasTool}
                    settings={(p) =>
                      w.change((d) => ({
                        ...d,
                        canvas: { ...d.canvas!, ...p },
                      }))
                    }
                    onPoint={(p) => {
                      canvasPoint.current = p;
                    }}
                  />
                ) : (
                  <Canvas
                    doc={w.doc}
                    assets={w.assets}
                    selected={selected}
                    select={select}
                    update={update}
                    onEditor={onEditor}
                    insert={insert}
                    duplicate={duplicate}
                    remove={remove}
                    chooseFile={chooseFile}
                    openMedia={openMedia}
                    cellSelection={cell || undefined}
                    onCell={(id, row, col, range) => {
                      setSelected(id);
                      setCell({
                        id,
                        row,
                        col,
                        range: range || singleCell(row, col),
                      });
                    }}
                    draw={draw}
                    finishDraw={(b, target) => {
                      insert(b, target);
                      setDraw(null);
                    }}
                  />
                )}
              </div>
              <div className="canvas-bottom">
                LabArchives Composer · Scientific report workspace
              </div>
            </div>
            <footer className="workspace-status">
              <span>
                {walk(w.doc.blocks).length} blocks ·{" "}
                {walk(w.doc.blocks).filter((b) => b.type === "media").length}{" "}
                media frames
              </span>
              <span>{status || "Local autosave · JSON backups available"}</span>
            </footer>
          </main>
          <Inspector
            updateMany={(changes) =>
              w.change((d) => ({
                ...d,
                blocks: changes.reduce(
                  (blocks, { id, patch }) =>
                    updateBlock(blocks, id, (b) => ({ ...b, ...patch })),
                  d.blocks,
                ),
              }))
            }
            tableSelection={cell?.id === selected ? cell.range : undefined}
            onTableSelection={(range) => {
              if (selected)
                setCell({
                  id: selected,
                  row: range.focus.row,
                  col: range.focus.col,
                  range,
                });
            }}
            canvasSettings={(p) =>
              w.change((d) => ({ ...d, canvas: { ...d.canvas!, ...p } }))
            }
            canvasLayer={(front) => {
              if (!selected) return;
              w.change((d) => {
                const b = d.blocks.find((b) => b.id === selected);
                if (!b) return d;
                const rest = d.blocks.filter((b) => b.id !== selected);
                return { ...d, blocks: front ? [...rest, b] : [b, ...rest] };
              });
            }}
            onPublish={() => setDialog("checks")}
            onClose={() => setShowProperties(false)}
            doc={w.doc}
            block={block}
            assets={w.assets}
            update={(p, key) => selected && update(selected, p, key)}
            updateTheme={(theme) =>
              w.change((d) => rethemeReport(d, theme), "theme")
            }
            saveTheme={() => {
              const name = prompt(
                "Name your theme preset",
                w.doc.theme.name + " custom",
              );
              if (name) {
                const t = { ...w.doc.theme, id: uid(), name };
                void w
                  .saveTheme(t)
                  .then(() => w.change((d) => ({ ...d, theme: t })))
                  .catch((e) => w.setError(e.message));
              }
            }}
            duplicate={() => selected && duplicate(selected)}
            remove={() => selected && remove(selected)}
            move={move}
            moveTo={moveTo}
            group={group}
            chooseFile={() => chooseFile(selected || undefined)}
            openMedia={() => openMedia(selected || undefined)}
          />
        </div>
        <input
          ref={imageInput}
          type="file"
          hidden
          accept="image/png,image/jpeg,image/webp,image/gif,image/avif,image/bmp"
          multiple
          onChange={async (e) => {
            const fs = [...(e.target.files || [])];
            try {
              const blocks = [];
              for (const f of fs) blocks.push(await fileToBlock(f));
              const id = imageTarget.current;
              if (id && blocks.length === 1)
                update(id, {
                  assetId: blocks[0].assetId,
                  url: "",
                  mediaKind: "image",
                });
              else placeMany(blocks);
            } catch (err) {
              w.setError((err as Error).message);
            }
            e.target.value = "";
          }}
        />
        {w.error && (
          <div className="error-banner" role="alert">
            <Warning>{w.error}</Warning>
            <button
              aria-label="Dismiss error"
              className="icon-button"
              onClick={() => w.setError("")}
            >
              <X size={17} />
            </button>
          </div>
        )}
        {dialog === "new" && (
          <NewDialog
            templates={w.templates}
            onClose={() => setDialog(null)}
            onCreate={(d) => void open(d)}
          />
        )}
        {dialog === "import" && (
          <ImportDialog
            onClose={() => setDialog(null)}
            onHTML={(d) => void open(d)}
            onJSON={async (v) => {
              if (v.library) await w.restore(v.library);
              else {
                for (const a of v.assets) await w.addHostedAsset(a);
                if (v.reports[0]) await w.open(v.reports[0]);
              }
              setSelected(null);
              setCell(null);
              setDialog(null);
            }}
          />
        )}
        {dialog === "documents" && (
          <DocumentsDialog
            docs={w.documents}
            current={w.doc}
            onClose={() => setDialog(null)}
            onNew={() => setDialog("new")}
            onOpen={(d) => void open(d)}
            onDuplicate={(d) =>
              void open({
                ...clone(d),
                id: uid(),
                name: d.name + " copy",
                updatedAt: new Date().toISOString(),
              })
            }
            onDelete={(id) => void w.removeDoc(id)}
            onRename={(d, name) => void w.renameReport(d.id, name)}
            onBackup={() =>
              download(
                "labarchives-composer-workspace.json",
                JSON.stringify(
                  {
                    format: "labarchives-composer-workspace",
                    state: w.backup(),
                  },
                  null,
                  2,
                ),
              )
            }
            onSaveTemplate={() =>
              void w
                .saveTemplate()
                .then(() => setStatus("Reusable template saved."))
            }
          />
        )}
        {dialog === "media" && (
          <MediaLibrary
            assets={w.assets}
            onClose={() => setDialog(null)}
            onInsert={insertAsset}
            onUpdate={w.updateAsset}
            onRemove={w.removeAsset}
            onAdd={w.addHostedAsset}
            onUpload={async (f) => {
              await w.addAsset(await fileData(f), f.name);
            }}
          />
        )}
        {["export", "checks", "preview"].includes(dialog || "") && (
          <ExportDialog
            doc={w.doc}
            assets={w.assets}
            onClose={() => setDialog(null)}
            onFix={(id) => {
              setDialog(null);
              navigate(id);
            }}
            onOptions={(p) => w.change((d) => ({ ...d, ...p }))}
            onAssign={async (group, url, kind) => {
              const result = assignMedia(w.doc, group, url, kind);
              if (result.asset) await w.updateAsset(result.asset);
              w.change((d) => ({
                ...d,
                blocks: assignMedia(d, group, url, kind).doc.blocks,
              }));
            }}
            initial={
              dialog === "checks"
                ? "checks"
                : dialog === "preview"
                  ? "preview"
                  : "auto"
            }
          />
        )}
        {dialog === "help" && (
          <HelpDialog
            onClose={() => setDialog(null)}
            backupDocument={backupDocument}
          />
        )}
      </div>
      <DragOverlay>
        {dragging && (
          <div className="drag-preview">
            <FileText size={17} />
            {blockLabel(walk(w.doc.blocks).find((b) => b.id === dragging)!)}
          </div>
        )}
      </DragOverlay>
    </DndContext>
  );
}
import { blockHTML } from "./core/export";
function blockHTMLPreview(b: Block, doc: Report, assets: Asset[]): string {
  return blockHTML(b, doc.theme, assets, doc.svgMode, "preview");
}
