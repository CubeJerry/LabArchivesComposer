import { openDB } from "idb";
import type { Report, Asset, Theme, LibraryState } from "./model";
const db = () =>
  openDB("labarchives-composer", 1, {
    upgrade(d) {
      d.createObjectStore("documents", { keyPath: "id" });
      d.createObjectStore("assets", { keyPath: "id" });
      d.createObjectStore("settings");
      d.createObjectStore("templates", { keyPath: "id" });
    },
  });
export async function loadLibrary(): Promise<LibraryState> {
  const d = await db();
  return {
    documents: await d.getAll("documents"),
    assets: await d.getAll("assets"),
    themes: (await d.get("settings", "themes")) || [],
    templates: await d.getAll("templates"),
    activeId: await d.get("settings", "activeId"),
  };
}
export async function saveReport(doc: Report, activate = true) {
  const d = await db();
  await d.put("documents", doc);
  if (activate) await d.put("settings", doc.id, "activeId");
}
export async function deleteReport(id: string) {
  return (await db()).delete("documents", id);
}
export async function saveAsset(asset: Asset) {
  return (await db()).put("assets", asset);
}
export async function deleteAsset(id: string) {
  return (await db()).delete("assets", id);
}
export async function saveThemes(themes: Theme[]) {
  return (await db()).put("settings", themes, "themes");
}
export async function saveTemplate(doc: Report) {
  return (await db()).put("templates", doc);
}
export async function importBackup(state: LibraryState) {
  const d = await db();
  const tx = d.transaction(
    ["documents", "assets", "templates", "settings"],
    "readwrite",
  );
  for (const doc of state.documents) await tx.objectStore("documents").put(doc);
  for (const a of state.assets) await tx.objectStore("assets").put(a);
  for (const t of state.templates) await tx.objectStore("templates").put(t);
  await tx.objectStore("settings").put(state.themes, "themes");
  await tx.done;
}
export function fileData(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(r.error);
    r.readAsDataURL(file);
  });
}
export function download(
  name: string,
  content: string,
  mime = "application/json",
) {
  const url = URL.createObjectURL(
    new Blob([mime.startsWith("text/html") ? "\uFEFF" + content : content], {
      type: mime,
    }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
