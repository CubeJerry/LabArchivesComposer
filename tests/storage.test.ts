import { describe, it, expect } from "vitest";
import {
  saveReport,
  saveAsset,
  loadLibrary,
  saveTemplate,
  saveThemes,
  importBackup,
} from "../src/core/storage";
import { createReport } from "../src/core/templates";
import { type Asset, newBlock } from "../src/core/model";
import { parseBackup } from "../src/core/import";
describe("Persistent documents and assets", () => {
  it("restores local screenshots, dimensions, themes and templates from IndexedDB and JSON", async () => {
    const d = createReport("blank"),
      a: Asset = {
        id: "persistent-image",
        name: "screenshot.png",
        type: "image",
        data: "data:image/png;base64,AAAA",
        width: 100,
        height: 220,
        caption: "Observed image",
        group: "Evidence",
        createdAt: new Date().toISOString(),
      };
    d.blocks.push({
      ...newBlock("media"),
      assetId: a.id,
      height: 444,
      caption: "Retained caption",
    });
    await saveAsset(a);
    await saveReport(d);
    await saveTemplate({ ...d, id: "template" });
    await saveThemes([{ ...d.theme, id: "my-theme" }]);
    const state = await loadLibrary();
    expect(
      state.documents.find((x) => x.id === d.id)?.blocks.at(-1)?.height,
    ).toBe(444);
    expect(state.assets.find((x) => x.id === a.id)?.data).toBe(a.data);
    expect(state.templates[0].id).toBe("template");
    expect(state.themes[0].id).toBe("my-theme");
    const restored = parseBackup(
      JSON.stringify({ format: "labarchives-composer-workspace", state }),
    );
    await importBackup(restored.library!);
    expect(
      (await loadLibrary()).assets.find((x) => x.id === a.id)?.caption,
    ).toBe(a.caption);
  });
});
