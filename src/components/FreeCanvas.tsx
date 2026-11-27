import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from "react";
import {
  ReactFlow,
  Handle,
  Position,
  NodeResizer,
  ConnectionMode,
  MarkerType,
  applyNodeChanges,
  type Node,
  type NodeProps,
  type NodeChange,
  type Edge,
  type Connection,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import {
  Cursor,
  TextT,
  ImageSquare,
  FileText,
  Rectangle,
  Square,
  Circle,
  Diamond,
  LineSegment,
  ArrowRight,
  FlowArrow,
  GridFour,
  Magnet,
  ArrowsOutSimple,
  DotsSixVertical,
} from "@phosphor-icons/react";
import {
  type Block,
  type CanvasFrame,
  blockLabel,
  newBlock,
} from "../core/model";
import {
  CANVAS_DRAG_TYPE,
  clampFrame,
  connectElements,
  drawnElement,
  frameOf,
  hitElement,
  placeElement,
  snap,
  type CanvasTool,
} from "../core/freeform";
import { BlockView, type CanvasProps } from "./Canvas";

interface FreeProps extends CanvasProps {
  zoom: number;
  tool: CanvasTool;
  setTool: (t: CanvasTool) => void;
  settings: (p: Partial<NonNullable<CanvasProps["doc"]["canvas"]>>) => void;
  onPoint: (p: { x: number; y: number }) => void;
}
type CanvasNode = Node<
  { block: Block; ctx: FreeProps; editing: boolean; edit: () => void },
  "element"
>;
function ElementNode({ data, selected }: NodeProps<CanvasNode>) {
  const { block: b, ctx, editing } = data,
    f = frameOf(b),
    ref = useRef<HTMLDivElement>(null);
  // Grow text boxes as text is entered; scientific content must never be silently clipped.
  useEffect(() => {
    if (!editing || !ref.current || !b.html) return;
    const el = ref.current;
    const observer = new ResizeObserver(() => {
      const content = el.querySelector(".text-block");
      if (content && content.scrollHeight > f.height + 2)
        ctx.update(
          b.id,
          {
            frame: {
              ...f,
              height: Math.min(
                ctx.doc.canvas!.height - f.y,
                content.scrollHeight + 4,
              ),
            },
          },
          "text-fit:" + b.id,
        );
    });
    observer.observe(el.querySelector(".text-block") || el);
    return () => observer.disconnect();
  }, [b.html, editing, f.height]);
  const text = !!b.html;
  return (
    <div
      className={
        "free-node " +
        (selected ? "is-selected " : "") +
        (editing ? "is-editing " : "") +
        (b.frame?.locked ? "is-locked" : "")
      }
      style={{ width: "100%", height: "100%" }}
    >
      <NodeResizer
        isVisible={!!selected && !f.locked}
        minWidth={b.type === "plate" ? 240 : 40}
        minHeight={b.type === "plate" ? 240 : 24}
        keepAspectRatio={
          (b.type === "media" || b.type === "plate") && b.lockRatio !== false
        }
      />
      <div
        className={
          "free-node-content " +
          (editing ? "nodrag nowheel nopan" : "free-node-move")
        }
        ref={ref}
        onDoubleClick={(e) => {
          e.stopPropagation();
          if (
            text ||
            b.type === "diagram" ||
            b.type === "table" ||
            b.type === "plate"
          )
            data.edit();
        }}
      >
        <BlockView
          b={b}
          ctx={{
            ...ctx,
            selected: editing ? b.id : null,
            select: ctx.select,
            update: ctx.update,
          }}
        />
      </div>
      {selected && (
        <div className="free-node-label">
          <button
            className="free-node-move free-move-handle"
            disabled={!!f.locked}
            aria-label={"Move " + blockLabel(b)}
            title="Drag to move; arrow keys nudge the selected object"
            onClick={() => ctx.select(b.id)}
          >
            <DotsSixVertical size={18} />
            Move
          </button>
          <span>{blockLabel(b)}</span>
          {text ||
          b.type === "diagram" ||
          b.type === "table" ||
          b.type === "plate" ? (
            <button className="nodrag" onClick={data.edit}>
              {editing ? "Finish editing" : "Edit content"}
            </button>
          ) : null}
          <span>
            {Math.round(f.width)} × {Math.round(f.height)}
          </span>
        </div>
      )}
      {(["top", "right", "bottom", "left"] as const).map((side) => (
        <Handle
          key={side}
          type="source"
          position={
            {
              top: Position.Top,
              right: Position.Right,
              bottom: Position.Bottom,
              left: Position.Left,
            }[side]
          }
          id={side}
          isConnectable={!f.locked}
          className="free-connect-handle"
        />
      ))}
    </div>
  );
}
const nodeTypes = { element: ElementNode };
const tools: { id: CanvasTool; name: string; Icon: typeof Cursor }[] = [
  { id: "select", name: "Select / move", Icon: Cursor },
  { id: "text", name: "Draw text box", Icon: TextT },
  { id: "image", name: "Draw image frame", Icon: ImageSquare },
  { id: "document", name: "Draw document frame", Icon: FileText },
  { id: "rectangle", name: "Rectangle", Icon: Rectangle },
  { id: "rounded", name: "Rounded rectangle", Icon: Square },
  { id: "ellipse", name: "Ellipse", Icon: Circle },
  { id: "diamond", name: "Decision diamond", Icon: Diamond },
  { id: "line", name: "Line", Icon: LineSegment },
  { id: "arrow", name: "Arrow", Icon: ArrowRight },
  { id: "elbow", name: "Elbow arrow", Icon: FlowArrow },
];
export function FreeCanvas(ctx: FreeProps) {
  const c = ctx.doc.canvas!,
    host = useRef<HTMLDivElement>(null),
    board = useRef<HTMLDivElement>(null),
    [available, setAvailable] = useState(c.width),
    [editing, setEditing] = useState<string>(),
    [draft, setDraft] = useState<Block>();
  const ctxRef = useRef(ctx);
  ctxRef.current = ctx;
  const scale = (Math.min(1, available / c.width) * ctx.zoom) / 100;
  useEffect(() => {
    const el = host.current!;
    const resize = () => setAvailable(el.clientWidth || c.width);
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(el);
    return () => observer.disconnect();
  }, [c.width]);
  useEffect(() => {
    if (editing !== ctx.selected) setEditing(undefined);
  }, [ctx.selected]);
  useEffect(() => {
    const fn = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setEditing(undefined);
        ctx.setTool("select");
      }
    };
    window.addEventListener("keydown", fn);
    return () => window.removeEventListener("keydown", fn);
  }, [ctx.setTool]);
  const nodes = useMemo<CanvasNode[]>(
    () =>
      ctx.doc.blocks
        .filter((b) => b.type !== "connector")
        .map((b, index) => {
          const f = frameOf(b);
          return {
            id: b.id,
            type: "element",
            position: { x: f.x, y: f.y },
            width: f.width,
            height: f.height,
            style: { width: f.width, height: f.height },
            selected: b.id === ctx.selected,
            draggable: !f.locked,
            connectable: !f.locked,
            dragHandle: ".free-node-move",
            zIndex: index + 1,
            data: {
              block: b,
              ctx,
              editing: editing === b.id,
              edit: () => {
                ctx.select(b.id);
                setEditing((e) => (e === b.id ? undefined : b.id));
              },
            },
          };
        }),
    [ctx, editing],
  );
  const edges = useMemo<Edge[]>(
    () =>
      ctx.doc.blocks
        .filter((b) => b.connection)
        .map((b) => {
          const e = b.connection!;
          return {
            id: b.id,
            source: e.source,
            target: e.target,
            sourceHandle: e.sourceHandle,
            targetHandle: e.targetHandle,
            type: e.elbow ? "step" : "straight",
            label: e.label,
            selected: ctx.selected === b.id,
            markerEnd: e.arrow
              ? {
                  type: MarkerType.ArrowClosed,
                  color: e.color || ctx.doc.theme.accent,
                }
              : undefined,
            style: {
              stroke: e.color || ctx.doc.theme.accent,
              strokeWidth: e.thickness,
            },
            labelStyle: { fill: ctx.doc.theme.text },
            labelBgStyle: { fill: ctx.doc.theme.surface },
            interactionWidth: 18,
          };
        }),
    [ctx.doc, ctx.selected],
  );
  const changes = (changes: NodeChange<CanvasNode>[]) => {
    const next = applyNodeChanges(changes, nodes);
    for (const change of changes) {
      if (change.type !== "position" && change.type !== "dimensions") continue;
      const n = next.find((x) => x.id === change.id),
        b = ctx.doc.blocks.find((x) => x.id === change.id);
      if (!n || !b) continue;
      const f = frameOf(b),
        frame = clampFrame(
          {
            ...f,
            x: n.position.x,
            y: n.position.y,
            width: n.measured?.width || n.width || f.width,
            height: n.measured?.height || n.height || f.height,
          },
          ctx.doc,
        );
      if (JSON.stringify(frame) !== JSON.stringify(f))
        ctx.update(b.id, { frame }, "canvas-transform:" + b.id);
    }
  };
  const connect = (con: Connection) => {
    const a = ctx.doc.blocks.find((b) => b.id === con.source),
      z = ctx.doc.blocks.find((b) => b.id === con.target);
    if (!a || !z || a.id === z.id) return;
    const b = connectElements(a, z, ctx.tool === "elbow");
    b.connection = {
      ...b.connection!,
      sourceHandle: con.sourceHandle || "right",
      targetHandle: con.targetHandle || "left",
    };
    ctx.insert(b, { parent: "root", index: ctx.doc.blocks.length });
  };
  const point = (x: number, y: number) => {
    const r = board.current!.getBoundingClientRect();
    return {
      x: snap(Math.max(0, Math.min(c.width, (x - r.left) / scale)), c.snap),
      y: snap(Math.max(0, Math.min(c.height, (y - r.top) / scale)), c.snap),
    };
  };
  const pointerStart = (e: ReactPointerEvent) => {
    const start = point(e.clientX, e.clientY);
    ctx.onPoint(start);
    if (ctx.tool === "select") return;
    e.preventDefault();
    e.stopPropagation();
    setEditing(undefined);
    const tool = ctx.tool,
      from = hitElement(ctx.doc, start);
    const move = (ev: globalThis.PointerEvent) =>
      setDraft(
        drawnElement(tool, start, point(ev.clientX, ev.clientY), ctx.doc),
      );
    const finish = (ev: globalThis.PointerEvent) => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", finish);
      window.removeEventListener("pointercancel", cancel);
      const end = point(ev.clientX, ev.clientY),
        to = hitElement(ctx.doc, end);
      const b =
        (tool === "arrow" || tool === "elbow") &&
        from &&
        to &&
        from.id !== to.id
          ? connectElements(from, to, tool === "elbow", start, end)
          : drawnElement(tool, start, end, ctx.doc);
      ctx.insert(b, { parent: "root", index: ctx.doc.blocks.length });
      ctx.setTool("select");
      setDraft(undefined);
      if (tool === "text") setEditing(b.id);
    };
    const cancel = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", finish);
      window.removeEventListener("pointercancel", cancel);
      setDraft(undefined);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", finish);
    window.addEventListener("pointercancel", cancel);
    move(e.nativeEvent);
  };
  const drop = (e: React.DragEvent) => {
    const raw = e.dataTransfer.getData(CANVAS_DRAG_TYPE);
    if (!raw) {
      if (e.dataTransfer.files.length) ctx.onPoint(point(e.clientX, e.clientY));
      return;
    }
    e.preventDefault();
    e.stopPropagation();
    try {
      const item = JSON.parse(raw),
        allowed = [
          "title",
          "heading",
          "paragraph",
          "note",
          "steps",
          "caption",
          "measurement",
          "table",
          "plate",
          "media",
          "diagram",
          "pcr",
          "shape",
          "layout",
          "section",
          "divider",
        ];
      if (!allowed.includes(item.type)) return;
      let b = newBlock(item.type);
      if (item.kind) b.mediaKind = item.kind;
      if (item.kind === "document") b.height = 760;
      if (item.shape) b.shape = { kind: item.shape, thickness: 2 };
      b = placeElement(ctx.doc, b, point(e.clientX, e.clientY));
      ctx.insert(b, { parent: "root", index: ctx.doc.blocks.length });
    } catch {}
  };
  return (
    <div className="free-canvas-workspace" ref={host}>
      <div
        className="free-tools"
        role="toolbar"
        aria-label="Canvas drawing tools"
      >
        {tools.map(({ id, name, Icon }) => (
          <button
            key={id}
            className={"icon-button " + (ctx.tool === id ? "active" : "")}
            aria-label={name}
            title={name}
            aria-pressed={ctx.tool === id}
            onClick={() => {
              ctx.setTool(id);
              setEditing(undefined);
            }}
          >
            <Icon size={19} />
          </button>
        ))}
        <span className="free-tool-separator" />
        <button
          className={"icon-button " + (c.grid ? "active" : "")}
          aria-label="Toggle canvas grid"
          aria-pressed={c.grid}
          title="Show grid"
          onClick={() => ctx.settings({ grid: !c.grid })}
        >
          <GridFour size={18} />
        </button>
        <button
          className={"icon-button " + (c.snap ? "active" : "")}
          aria-label="Toggle snap to grid"
          aria-pressed={c.snap}
          title="Snap to grid"
          onClick={() => ctx.settings({ snap: !c.snap })}
        >
          <Magnet size={18} />
        </button>
        <span className="free-canvas-size">
          {c.width} × {c.height} px
        </span>
      </div>
      <div className="free-canvas-hint">
        {ctx.tool === "select"
          ? "Drag objects to move them. Double-click to edit text. Connect the dots to link objects."
          : "Click and drag to draw. Arrows drawn between two objects stay connected when they move."}
      </div>
      <div
        ref={board}
        className={"free-artboard " + (ctx.tool === "select" ? "" : "drawing")}
        role="region"
        aria-label="Free layout canvas"
        tabIndex={0}
        style={{
          width: c.width * scale,
          height: c.height * scale,
          backgroundColor: ctx.doc.theme.background,
          backgroundImage: c.grid
            ? `radial-gradient(${ctx.doc.theme.border} 1px, transparent 1px)`
            : "none",
          backgroundSize: 20 * scale + "px " + 20 * scale + "px",
        }}
        onPointerDownCapture={pointerStart}
        onDragOver={(e) => {
          if (e.dataTransfer.types.includes(CANVAS_DRAG_TYPE)) {
            e.preventDefault();
            e.dataTransfer.dropEffect = "copy";
          }
        }}
        onDrop={drop}
      >
        <ReactFlow<CanvasNode>
          nodes={nodes}
          edges={edges}
          nodeTypes={nodeTypes}
          onNodesChange={changes}
          onConnect={connect}
          connectionMode={ConnectionMode.Loose}
          onNodeClick={(_, n) => {
            if (ctx.tool === "select") ctx.select(n.id);
          }}
          onNodeDoubleClick={(_, n) => {
            ctx.select(n.id);
            if (
              n.data.block.html ||
              ["diagram", "table", "plate"].includes(n.data.block.type)
            )
              setEditing(n.id);
          }}
          onEdgeClick={(_, e) => {
            ctx.select(e.id);
            setEditing(undefined);
          }}
          onPaneClick={() => {
            ctx.select("");
            setEditing(undefined);
          }}
          viewport={{ x: 0, y: 0, zoom: scale }}
          minZoom={0.05}
          maxZoom={3}
          panOnDrag={false}
          zoomOnScroll={false}
          zoomOnPinch={false}
          zoomOnDoubleClick={false}
          preventScrolling={false}
          selectionOnDrag={false}
          nodesFocusable
          edgesFocusable
          disableKeyboardA11y
          deleteKeyCode={null}
          autoPanOnNodeDrag={false}
          autoPanOnConnect={false}
          snapToGrid={c.snap}
          snapGrid={[10, 10]}
          nodeExtent={[
            [0, 0],
            [c.width, c.height],
          ]}
          proOptions={{ hideAttribution: true }}
        />
        {!ctx.doc.blocks.length && (
          <div
            className="free-empty"
            style={{ color: ctx.doc.theme.secondary }}
          >
            <ArrowsOutSimple size={28} weight="thin" />
            <strong>Your canvas, your layout</strong>
            <p>
              Drag an element from the left, or choose a drawing tool above.
              <br />
              There are no preset sections.
            </p>
            <button
              onClick={() =>
                ctx.insert(
                  placeElement(ctx.doc, newBlock("paragraph"), {
                    x: 80,
                    y: 80,
                  }),
                )
              }
            >
              Add a text box
            </button>
          </div>
        )}
        {draft?.frame && (
          <div
            className="draw-box free-draft"
            style={{
              left: draft.frame.x * scale,
              top: draft.frame.y * scale,
              width: draft.frame.width * scale,
              height: draft.frame.height * scale,
            }}
          />
        )}
      </div>
    </div>
  );
}
