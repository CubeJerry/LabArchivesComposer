import { useEffect, useRef, type RefObject, type PointerEvent } from "react";
import type { Block } from "../core/model";
import { displaySize, resizedWidth } from "../core/sizing";
import { Field, Numeric } from "./UI";

export function BlockResizeHandles({
  b,
  element,
  update,
}: {
  b: Block;
  element: RefObject<HTMLDivElement | null>;
  update: (p: Partial<Block>, key?: string) => void;
}) {
  const cleanup = useRef<() => void>(() => {});
  useEffect(() => () => cleanup.current(), []);
  function start(e: PointerEvent, left = false) {
    e.preventDefault();
    e.stopPropagation();
    cleanup.current();
    const el = element.current;
    if (!el) return;
    const rect = el.getBoundingClientRect(),
      base = el.offsetWidth || rect.width,
      scale = rect.width / base || 1,
      parent =
        el.parentElement?.clientWidth ||
        (el.parentElement?.getBoundingClientRect().width || 0) / scale ||
        base,
      x = e.clientX;
    const move = (ev: globalThis.PointerEvent) =>
      update(
        resizedWidth(b, base, parent, (ev.clientX - x) / scale, left),
        "block-size:" + b.id,
      );
    const end = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", end);
      window.removeEventListener("pointercancel", end);
    };
    cleanup.current = end;
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", end);
    window.addEventListener("pointercancel", end);
  }
  const size = displaySize(b),
    sides =
      b.style?.align === "right"
        ? ["left", "sw"]
        : b.style?.align === "center"
          ? ["left", "right", "se", "sw"]
          : ["right", "se"];
  return (
    <>
      <span className="block-size-readout">
        {size.width}
        {size.unit} · drag to resize
      </span>
      {sides.map((side) => (
        <button
          key={side}
          className={"block-resize-handle " + side}
          aria-label={"Resize block " + side}
          title="Drag to resize width; arrow keys adjust it"
          onClick={(e) => e.stopPropagation()}
          onPointerDown={(e) => start(e, side === "sw" || side === "left")}
          onKeyDown={(e) => {
            if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key))
              return;
            e.preventDefault();
            e.stopPropagation();
            const step =
              size.unit === "%" ? (e.shiftKey ? 10 : 1) : e.shiftKey ? 50 : 10;
            update(
              e.key === "End"
                ? { width: 100, widthUnit: "%" }
                : e.key === "Home"
                  ? { width: 560, widthUnit: "px" }
                  : {
                      width: Math.max(
                        size.unit === "%" ? 10 : 160,
                        Math.min(
                          size.unit === "%" ? 100 : 4000,
                          size.width + (e.key === "ArrowLeft" ? -step : step),
                        ),
                      ),
                      widthUnit: size.unit,
                    },
              "block-size:" + b.id,
            );
          }}
        />
      ))}
    </>
  );
}

export function BlockSizeInspector({
  block: b,
  update,
}: {
  block: Block;
  update: (p: Partial<Block>, key?: string) => void;
}) {
  const size = displaySize(b);
  return (
    <div className="inspector-section">
      <span className="section-label">Display size</span>
      <div className="field-pair">
        <Numeric
          label="Block width"
          value={size.width}
          min={size.unit === "%" ? 10 : 160}
          max={size.unit === "%" ? 100 : 4000}
          unit={size.unit}
          onChange={(width) =>
            update({ width, widthUnit: size.unit }, "block-size:" + b.id)
          }
        />
        <Field label="Width unit">
          <select
            value={size.unit}
            onChange={(e) =>
              update({
                widthUnit: e.target.value as "%" | "px",
                width: e.target.value === "%" ? 100 : 560,
              })
            }
          >
            <option value="px">Pixels</option>
            <option value="%">Percent</option>
          </select>
        </Field>
      </div>
      <div className="button-grid">
        <button onClick={() => update({ width: 560, widthUnit: "px" })}>
          Compact
        </button>
        <button onClick={() => update({ width: 100, widthUnit: "%" })}>
          Full width
        </button>
      </div>
      <Field label="Block alignment">
        <select
          value={b.style?.align || "left"}
          onChange={(e) =>
            update({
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
      <p className="helper">
        Drag an edge or a bottom corner. Content reflows; plate maps keep their
        proportions. The chosen width is preserved in HTML export.
      </p>
    </div>
  );
}
