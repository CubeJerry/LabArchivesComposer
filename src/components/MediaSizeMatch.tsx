import { useState } from "react";
import {
  type Block,
  type Report,
  blockLabel,
  walk,
  locationOf,
} from "../core/model";
import { Field, Warning } from "./UI";

/** Read layout pixels, not the zoomed screen rectangle. */
function mediaElement(id: string) {
  return document
    .getElementById("block-" + id)
    ?.querySelector<HTMLElement>(".media-block");
}

export function MediaSizeMatch({
  block: b,
  doc,
  update,
  updateMany,
}: {
  block: Block;
  doc: Report;
  update: (p: Partial<Block>) => void;
  updateMany: (changes: { id: string; patch: Partial<Block> }[]) => void;
}) {
  const [sourceId, setSourceId] = useState(""),
    [message, setMessage] = useState(""),
    [error, setError] = useState("");
  const candidates = walk(doc.blocks).filter(
    (x) => x.type === "media" && x.id !== b.id && (!doc.canvas || !!x.frame),
  );
  if (!candidates.length) return null;
  const source = candidates.find((x) => x.id === sourceId);
  const dimensions = (x: Block) =>
    doc.canvas && x.frame
      ? `${Math.round(x.frame.width)} × ${Math.round(x.frame.height)} px`
      : `${x.width ?? 100}${x.widthUnit || "%"} × ${x.height || 280} px`;
  const match = () => {
    if (!source) return;
    setError("");
    setMessage("");
    if (doc.canvas && b.frame && source.frame) {
      const { width, height } = source.frame;
      if (
        b.frame.x + width > doc.canvas.width ||
        b.frame.y + height > doc.canvas.height
      ) {
        setError(
          "This size would extend beyond the canvas. Move this frame inward or enlarge the canvas, then match again.",
        );
        return;
      }
      update({ frame: { ...b.frame, width, height } });
      setMessage(`Matched ${Math.round(width)} × ${Math.round(height)} px.`);
      return;
    }
    const el = mediaElement(source.id),
      target = mediaElement(b.id);
    // Prefer the actual rendered width, since 100% in unequal columns is not
    // the same physical size. Pixel widths then survive different containers.
    const width =
      el?.offsetWidth || (source.widthUnit === "px" ? source.width : undefined);
    if (!width) {
      if (
        locationOf(doc.blocks, b.id)?.parent ===
          locationOf(doc.blocks, source.id)?.parent &&
        (b.offset || 0) === (source.offset || 0)
      ) {
        update({
          width: source.width ?? 100,
          widthUnit: source.widthUnit || "%",
          height: source.height || 280,
        });
        setMessage(`Matched ${dimensions(source)}.`);
        return;
      }
      setError(
        "Expand the source section so its width can be measured, or set its width in pixels.",
      );
      return;
    }
    const available =
      (target?.parentElement?.clientWidth || 0) * (1 - (b.offset || 0) / 100);
    if (available > 0 && width > available + 0.5) {
      setError(
        `The source is ${width} px wide, but this column has ${Math.floor(available)} px available. Widen this column or make the source smaller, then match again.`,
      );
      return;
    }
    // Freeze both widths, so matching still holds in export or after a window
    // resize even when the source started as 100% inside a different column.
    updateMany([
      { id: source.id, patch: { width, widthUnit: "px" } },
      {
        id: b.id,
        patch: { width, widthUnit: "px", height: source.height || 280 },
      },
    ]);
    setMessage(`Matched ${width} × ${source.height || 280} px.`);
  };
  return (
    <div className="inspector-section">
      <span className="section-label">Match frame size</span>
      <Field label="Match size to">
        <select
          value={source?.id || ""}
          onChange={(e) => {
            setSourceId(e.target.value);
            setMessage("");
            setError("");
          }}
        >
          <option value="">Choose another frame…</option>
          {candidates.map((x, i) => (
            <option key={x.id} value={x.id}>
              {i + 1}. {blockLabel(x)} · {dimensions(x)}
            </option>
          ))}
        </select>
      </Field>
      <button className="full" disabled={!source} onClick={match}>
        Match width & height
      </button>
      <p className="helper">
        {doc.canvas
          ? "Matches outer box dimensions without moving this frame."
          : "Matches image/viewer height and sets both widths in pixels. Titles and captions add height."}
      </p>
      {message && (
        <p className="helper" role="status">
          {message}
        </p>
      )}
      {error && <Warning>{error}</Warning>}
    </div>
  );
}
