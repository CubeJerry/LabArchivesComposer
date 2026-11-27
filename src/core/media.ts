import {
  blockLabel,
  walk,
  updateBlock,
  type Asset,
  type Block,
  type Report,
} from "./model";
import { isLabArchives, safeUrl } from "./security";

export type MediaPolicy = "labarchives" | "hosted";
export type MediaKind = "image" | "document" | "link";
export function mediaSource(b: Block, assets: Asset[]) {
  const a = assets.find((a) => a.id === b.assetId);
  return b.url || a?.documentUrl || a?.url || "";
}
export function effectiveMediaKind(b: Block, assets: Asset[]): MediaKind {
  const a = assets.find((a) => a.id === b.assetId);
  return (
    (b.url
      ? b.mediaKind
      : a?.documentUrl
        ? "document"
        : a?.url
          ? a.type
          : b.mediaKind) || "image"
  );
}
export function isLabArchivesHost(value: string) {
  try {
    const u = new URL(value);
    return (
      u.protocol === "https:" &&
      !u.username &&
      !u.password &&
      /(^|\.)labarchives\.com$/i.test(u.hostname)
    );
  } catch {
    return false;
  }
}
export function mediaProblem(
  url: string,
  kind: MediaKind,
  policy: MediaPolicy = "labarchives",
): string | undefined {
  if (!url) return "Assign a hosted URL before exporting.";
  if (!safeUrl(url) || !/^https?:\/\//i.test(url))
    return "Use a complete https:// URL. Local, blob, and base64 references cannot travel with this report.";
  const u = new URL(url);
  if (u.username || u.password)
    return "Use a media URL without a username or password embedded in it.";
  if (kind === "link") return;
  if (policy === "labarchives" && !isLabArchivesHost(url))
    return "Upload this media to LabArchives and paste its HTTPS URL. External hosting requires the explicit exception under Publishing settings.";
  if (
    isLabArchivesHost(url) &&
    /\/(?:login|signin|share)(?:\/|$)/i.test(u.pathname)
  )
    return "This is a sign-in or sharing page. Use the image address or the document’s /doc/view/ URL.";
  if (kind === "document" && isLabArchivesHost(url) && !isLabArchives(url))
    return "For a LabArchives viewer, copy the complete /doc/view/ URL from the opened document.";
  if (kind === "image" && isLabArchives(url))
    return "This is a document viewer URL. Choose Document viewer so it exports as an iframe.";
}
export function detectPublishKind(url: string, previous: MediaKind): MediaKind {
  if (isLabArchives(url)) return "document";
  try {
    if (/\.(png|jpe?g|gif|webp|avif|bmp|svg)$/i.test(new URL(url).pathname))
      return "image";
  } catch {}
  return previous;
}
export interface MediaGroup {
  key: string;
  name: string;
  blocks: Block[];
  asset?: Asset;
  shared: boolean;
  url: string;
  kind: MediaKind;
  problem?: string;
}
export function collectMedia(doc: Report, assets: Asset[]): MediaGroup[] {
  const groups = new Map<string, MediaGroup>();
  for (const b of walk(doc.blocks).filter((b) => b.type === "media")) {
    const a = assets.find((a) => a.id === b.assetId),
      url = mediaSource(b, assets),
      kind = effectiveMediaKind(b, assets);
    const shared = !!a && (!b.url || b.url === (a.documentUrl || a.url));
    const key = shared ? "asset:" + a!.id : "block:" + b.id;
    const existing = groups.get(key);
    if (existing) {
      existing.blocks.push(b);
      continue;
    }
    groups.set(key, {
      key,
      name: a?.name || blockLabel(b),
      blocks: [b],
      asset: a,
      shared,
      url,
      kind,
      problem: mediaProblem(url, kind, doc.mediaPolicy),
    });
  }
  return [...groups.values()];
}
/** Changes source only; geometry, caption, local original, and document position stay intact. */
export function assignMedia(
  doc: Report,
  group: MediaGroup,
  url: string,
  kind: MediaKind,
): { doc: Report; asset?: Asset } {
  const clean = url.trim(),
    problem = mediaProblem(clean, kind, doc.mediaPolicy);
  if (problem) throw new Error(problem);
  let blocks = doc.blocks;
  for (const b of group.blocks)
    blocks = updateBlock(blocks, b.id, (x) => ({
      ...x,
      url: group.shared ? "" : clean,
      mediaKind: kind,
    }));
  const asset =
    group.shared && group.asset
      ? {
          ...group.asset,
          type: kind,
          url: kind === "document" ? "" : clean,
          documentUrl: kind === "document" ? clean : "",
        }
      : undefined;
  return { doc: { ...doc, blocks }, asset };
}
export function mediaFileName(a: Asset) {
  const mime = a.data?.match(/^data:image\/([^;,]+)/i)?.[1]?.toLowerCase();
  const ext =
    (
      {
        jpeg: "jpg",
        png: "png",
        gif: "gif",
        webp: "webp",
        avif: "avif",
        bmp: "bmp",
      } as Record<string, string>
    )[mime || ""] || "png";
  const stem =
    a.name
      .replace(/\.[^.]+$/, "")
      .replace(/[^a-zA-Z0-9_-]+/g, "_")
      .slice(0, 64) || "figure";
  return (
    stem + "-" + a.id.replace(/[^a-zA-Z0-9]/g, "").slice(0, 100) + "." + ext
  );
}
export function imageBytes(a: Asset) {
  if (
    !a.data ||
    !/^data:image\/(png|jpeg|gif|webp|avif|bmp);base64,/i.test(a.data)
  )
    throw new Error(
      "The local original for " + a.name + " is unavailable or unsupported.",
    );
  return Uint8Array.from(atob(a.data.slice(a.data.indexOf(",") + 1)), (c) =>
    c.charCodeAt(0),
  );
}
export function canCopyImage(a?: Asset) {
  return (
    !!a?.data?.startsWith("data:image/png;base64,") &&
    typeof ClipboardItem !== "undefined" &&
    !!navigator.clipboard?.write
  );
}
export function copyImage(a: Asset) {
  if (!canCopyImage(a))
    throw new Error(
      "This browser cannot copy this image. Download the original for upload instead.",
    );
  return navigator.clipboard.write([
    new ClipboardItem({
      "image/png": new Blob([imageBytes(a).buffer as ArrayBuffer], {
        type: "image/png",
      }),
    }),
  ]);
}
export async function buildMediaArchive(groups: MediaGroup[]) {
  const { zipSync, strToU8 } = await import("fflate");
  const assets = [
    ...new Map(
      groups
        .filter((g) => g.problem && g.asset?.data)
        .map((g) => [g.asset!.id, g.asset!]),
    ).values(),
  ];
  if (!assets.length) throw new Error("No local images need uploading.");
  const files: Record<string, Uint8Array> = {};
  for (const a of assets) files[mediaFileName(a)] = imageBytes(a);
  files["UPLOAD-INSTRUCTIONS.txt"] = strToU8(
    "Extract this ZIP. Upload the image files to your target LabArchives notebook.\nOpen each uploaded image or document, copy its image address or complete /doc/view/ URL, and paste it into Composer → Export → Publish media.\nKeep every query parameter. The ZIP itself is not an embeddable image.\n\n" +
      assets.map((a) => mediaFileName(a) + " — " + a.name).join("\n"),
  );
  // Raster images are already compressed. Storing them avoids recompression and preserves the original bytes.
  return zipSync(files, { level: 0 });
}
