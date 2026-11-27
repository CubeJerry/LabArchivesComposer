import type { Block } from "./model";

// Width in document flow; artboard objects use their explicit frame instead.
export const resizableBlock = (b: Block) =>
  !["media", "shape", "connector", "container", "raw"].includes(b.type);
export function displaySize(b: Block) {
  const unit = b.widthUnit || (b.type === "plate" ? "px" : "%");
  const value = b.width ?? (b.type === "plate" ? 560 : 100);
  return {
    width: Math.max(
      unit === "%" ? 10 : 120,
      Math.min(unit === "%" ? 100 : 4000, value),
    ),
    unit,
  };
}
export function flowSizing(b: Block): Record<string, string> | undefined {
  if (
    !resizableBlock(b) ||
    b.frame ||
    (b.width === undefined && b.type !== "plate")
  )
    return;
  const size = displaySize(b),
    align = b.style?.align || "left";
  return {
    width: size.width + size.unit,
    maxWidth: "100%",
    boxSizing: "border-box",
    marginLeft: align === "center" || align === "right" ? "auto" : "0",
    marginRight: align === "center" ? "auto" : "0",
  };
}
export function resizedWidth(
  b: Block,
  base: number,
  parent: number,
  delta: number,
  left = false,
): Partial<Block> {
  const size = displaySize(b),
    multiplier = b.style?.align === "center" ? 2 : 1;
  const px = Math.max(
    Math.min(160, parent),
    Math.min(parent, base + delta * (left ? -1 : 1) * multiplier),
  );
  return {
    width: size.unit === "%" ? Math.round((px / parent) * 100) : Math.round(px),
    widthUnit: size.unit,
  };
}
