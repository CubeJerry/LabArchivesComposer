import { type Block, type CanvasSettings, type Report } from "../core/model";
import { frameOf } from "../core/freeform";
import { Field, Numeric, Warning } from "./UI";
export function CanvasSettingsInspector({
  doc,
  change,
}: {
  doc: Report;
  change: (p: Partial<CanvasSettings>) => void;
}) {
  const c = doc.canvas!;
  const minWidth = Math.max(
      320,
      ...doc.blocks
        .filter((b) => b.frame)
        .map((b) => b.frame!.x + b.frame!.width),
    ),
    minHeight = Math.max(
      320,
      ...doc.blocks
        .filter((b) => b.frame)
        .map((b) => b.frame!.y + b.frame!.height),
    );
  return (
    <div className="inspector-section">
      <span className="section-label">Canvas settings</span>
      <p className="helper">
        A blank artboard. Add only the elements you need.
      </p>
      <Numeric
        label="Canvas width"
        value={c.width}
        min={minWidth}
        max={6000}
        unit="px"
        onChange={(width) => change({ width })}
      />
      <Numeric
        label="Canvas height"
        value={c.height}
        min={minHeight}
        max={20000}
        unit="px"
        onChange={(height) => change({ height })}
      />
      <label className="check-field">
        <input
          type="checkbox"
          checked={c.grid}
          onChange={(e) => change({ grid: e.target.checked })}
        />
        Show drawing grid
      </label>
      <label className="check-field">
        <input
          type="checkbox"
          checked={c.snap}
          onChange={(e) => change({ snap: e.target.checked })}
        />
        Snap to 10 px grid
      </label>
      <Field label="Canvas export layout">
        <select
          value={c.exportMode}
          onChange={(e) =>
            change({
              exportMode: e.target.value as CanvasSettings["exportMode"],
            })
          }
        >
          <option value="positioned">Preserve canvas arrangement</option>
          <option value="flow">Reading order (reflow content)</option>
        </select>
      </Field>
      <Warning>
        Free placement uses positioned HTML and a fixed artboard width. Test it
        in LabArchives. Reading order reflows elements and describes connections
        in text.
      </Warning>
    </div>
  );
}
export function CanvasGeometry({
  b,
  doc,
  update,
  layer,
}: {
  b: Block;
  doc: Report;
  update: (p: Partial<Block>, key?: string) => void;
  layer?: (front: boolean) => void;
}) {
  const f = frameOf(b),
    c = doc.canvas!;
  const set = (patch: Partial<typeof f>) =>
    update({ frame: { ...f, ...patch } }, "canvas-properties:" + b.id);
  return (
    <div className="inspector-section">
      <span className="section-label">Position & size</span>
      <div className="field-pair">
        <Numeric
          label="X position"
          value={Math.round(f.x)}
          min={0}
          max={Math.max(0, c.width - f.width)}
          unit="px"
          onChange={(x) => set({ x })}
        />
        <Numeric
          label="Y position"
          value={Math.round(f.y)}
          min={0}
          max={Math.max(0, c.height - f.height)}
          unit="px"
          onChange={(y) => set({ y })}
        />
      </div>
      <div className="field-pair">
        <Numeric
          label="Element width"
          value={Math.round(f.width)}
          min={20}
          max={c.width - f.x}
          onChange={(width) => set({ width })}
        />
        <Numeric
          label="Element height"
          value={Math.round(f.height)}
          min={16}
          max={c.height - f.y}
          onChange={(height) => set({ height })}
        />
      </div>
      <p className="helper">
        Enter or Tab to apply. Escape cancels the current number.
      </p>
      <div className="button-grid">
        <button onClick={() => set({ x: Math.round((c.width - f.width) / 2) })}>
          Centre horizontally
        </button>
        <button
          onClick={() => set({ y: Math.round((c.height - f.height) / 2) })}
        >
          Centre vertically
        </button>
        <button onClick={() => layer?.(false)}>Send to back</button>
        <button onClick={() => layer?.(true)}>Bring to front</button>
      </div>
      <label className="check-field">
        <input
          type="checkbox"
          checked={!!f.locked}
          onChange={(e) => set({ locked: e.target.checked })}
        />
        Lock dragging and resizing
      </label>
    </div>
  );
}
export function DrawingInspector({
  b,
  doc,
  update,
}: {
  b: Block;
  doc: Report;
  update: (p: Partial<Block>, key?: string) => void;
}) {
  if (b.connection) {
    const c = b.connection,
      set = (p: Partial<typeof c>) =>
        update({ connection: { ...c, ...p } }, "connector:" + b.id);
    return (
      <div className="inspector-section">
        <span className="section-label">Connector</span>
        <Field label="Connector label">
          <input
            value={c.label}
            onChange={(e) => set({ label: e.target.value })}
          />
        </Field>
        <Field label="Line routing">
          <select
            value={c.elbow ? "elbow" : "straight"}
            onChange={(e) => set({ elbow: e.target.value === "elbow" })}
          >
            <option value="straight">Straight</option>
            <option value="elbow">Elbow</option>
          </select>
        </Field>
        <label className="check-field">
          <input
            type="checkbox"
            checked={c.arrow}
            onChange={(e) => set({ arrow: e.target.checked })}
          />
          Arrowhead
        </label>
        <Numeric
          label="Line thickness"
          value={c.thickness}
          min={1}
          max={16}
          onChange={(thickness) => set({ thickness })}
        />
        <Field label="Line colour">
          <input
            type="color"
            value={c.color || doc.theme.accent}
            onChange={(e) => set({ color: e.target.value })}
          />
        </Field>
        <p className="helper">
          This line follows its connected objects when you move or resize them.
          Delete the line and reconnect the handles to change its endpoints.
        </p>
      </div>
    );
  }
  const s = b.shape!,
    set = (p: Partial<typeof s>) =>
      update({ shape: { ...s, ...p } }, "shape:" + b.id);
  return (
    <div className="inspector-section">
      <span className="section-label">Drawing</span>
      <Field label="Shape label">
        <textarea
          value={b.label || ""}
          onChange={(e) =>
            update({ label: e.target.value }, "shape-label:" + b.id)
          }
          rows={3}
        />
      </Field>
      <Field label="Shape">
        <select
          value={s.kind}
          onChange={(e) => set({ kind: e.target.value as typeof s.kind })}
        >
          {[
            "rectangle",
            "rounded",
            "ellipse",
            "diamond",
            "line",
            "arrow",
            "elbow",
          ].map((kind) => (
            <option key={kind} value={kind}>
              {kind[0].toUpperCase() + kind.slice(1)}
            </option>
          ))}
        </select>
      </Field>
      <div className="field-pair">
        <Field label="Fill colour">
          <input
            type="color"
            value={s.fill || doc.theme.surface}
            onChange={(e) => set({ fill: e.target.value })}
          />
        </Field>
        <Field label="Line colour">
          <input
            type="color"
            value={s.stroke || doc.theme.accent}
            onChange={(e) => set({ stroke: e.target.value })}
          />
        </Field>
      </div>
      <Numeric
        label="Line thickness"
        value={s.thickness}
        min={1}
        max={16}
        onChange={(thickness) => set({ thickness })}
      />
      <Numeric
        label="Label size"
        value={b.style?.fontSize || 18}
        min={8}
        max={72}
        onChange={(fontSize) => update({ style: { ...b.style, fontSize } })}
      />
      <label className="check-field">
        <input
          type="checkbox"
          checked={!!s.dashed}
          onChange={(e) => set({ dashed: e.target.checked })}
        />
        Dashed line
      </label>
      <div className="button-grid">
        <button onClick={() => set({ flipX: !s.flipX })}>
          Flip horizontally
        </button>
        <button onClick={() => set({ flipY: !s.flipY })}>
          Flip vertically
        </button>
      </div>
    </div>
  );
}
