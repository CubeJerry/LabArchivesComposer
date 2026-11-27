import { describe, it, expect, vi, afterEach } from "vitest";
import {
  render,
  screen,
  fireEvent,
  waitFor,
  cleanup,
} from "@testing-library/react";
import { openDB } from "idb";
import { unzipSync, strFromU8 } from "fflate";
import App from "../src/App";
import { createReport } from "../src/core/templates";
import { newBlock, duplicateBlock, type Asset } from "../src/core/model";
import {
  assignMedia,
  buildMediaArchive,
  collectMedia,
  mediaProblem,
  mediaFileName,
  copyImage,
} from "../src/core/media";
import { exportHTML, validateHTML } from "../src/core/export";
import * as storage from "../src/core/storage";
import { ExportDialog } from "../src/components/ExportDialog";
const url =
  "https://au-mynotebook.labarchives.com/doc/view/LongEncodedPath%3D%3D?nb_id=abc%2Fdef&preview=1&label=%CE%B1";
const local: Asset = {
  id: "local-unique-figure",
  name: "Screenshot.png",
  type: "image",
  data: "data:image/png;base64,iVBORw==",
  width: 100,
  height: 280,
  caption: "Library caption",
  group: "Evidence",
  createdAt: "",
};
const makeReport = () => {
  const d = createReport("blank"),
    a = {
      ...newBlock("media"),
      assetId: local.id,
      width: 72,
      height: 432,
      caption: "First figure",
      alt: "Evidence",
    },
    b = {
      ...duplicateBlock(a),
      width: 100,
      height: 760,
      caption: "Second placement",
    };
  d.blocks = [a, b];
  return d;
};
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});
describe("Guided media publishing", () => {
  it("requires actual LabArchives hosts by default and distinguishes viewer pages from images", () => {
    expect(mediaProblem(url, "document")).toBeUndefined();
    expect(
      mediaProblem(
        "https://au-mynotebook.labarchives.com/images/figure.png?nb_id=42",
        "image",
      ),
    ).toBeUndefined();
    for (const value of [
      "blob:local",
      "data:image/png;base64,AAAA",
      "file:///photo.png",
      "https://labarchives.com.attacker.org/a.png",
      "https://labarchives.com@attacker.org/a.png",
      "http://au-mynotebook.labarchives.com/a.png",
    ])
      expect(mediaProblem(value, "image")).toBeTruthy();
    expect(mediaProblem(url, "image")).toMatch(/Document viewer/);
    expect(
      mediaProblem(
        "https://au-mynotebook.labarchives.com/share/abc",
        "document",
      ),
    ).toMatch(/sharing page/);
    expect(
      mediaProblem("https://institution.example/figure.png", "image", "hosted"),
    ).toBeUndefined();
    expect(mediaProblem("blob:local", "image", "hosted")).toBeTruthy();
    expect(
      mediaProblem("https://doi.org/10.0000/reference", "link"),
    ).toBeUndefined();
  });
  it("assigns a shared source once without changing placements or losing the original", () => {
    const d = makeReport(),
      groups = collectMedia(d, [local]);
    expect(groups).toHaveLength(1);
    expect(groups[0].blocks).toHaveLength(2);
    const result = assignMedia(d, groups[0], url, "document");
    expect(result.asset!.data).toBe(local.data);
    expect(
      result.doc.blocks.map((b) => [b.id, b.caption, b.width, b.height]),
    ).toEqual(d.blocks.map((b) => [b.id, b.caption, b.width, b.height]));
    const reused = makeReport(),
      assets = [result.asset!];
    expect(collectMedia(reused, assets)[0].problem).toBeUndefined();
    const html = exportHTML(result.doc, assets),
      dom = new DOMParser().parseFromString(html, "text/html");
    expect(
      [...dom.querySelectorAll("iframe")].map((e) => e.getAttribute("src")),
    ).toEqual([url, url]);
    expect(html).not.toMatch(/[\r\n]|blob:|data:image/);
    expect(
      validateHTML(html, result.doc, assets).filter(
        (i) => i.severity === "error",
      ),
    ).toEqual([]);
  });
  it("keeps deliberate per-frame overrides separate from shared references", () => {
    const d = makeReport();
    d.blocks[1].url = "https://institution.example/alternate.png";
    const groups = collectMedia(d, [local]);
    expect(groups).toHaveLength(2);
    const result = assignMedia(d, groups[0], url, "document");
    expect(result.doc.blocks[1].url).toBe(d.blocks[1].url);
  });
  it("packages originals once, with unaltered bytes and matching filenames", async () => {
    const groups = collectMedia(makeReport(), [local]),
      archive = unzipSync(await buildMediaArchive(groups));
    expect(Object.keys(archive)).toEqual([
      mediaFileName(local),
      "UPLOAD-INSTRUCTIONS.txt",
    ]);
    expect([...archive[mediaFileName(local)]]).toEqual([137, 80, 78, 71]);
    expect(strFromU8(archive["UPLOAD-INSTRUCTIONS.txt"])).toContain(
      mediaFileName(local),
    );
  });
  it("copies PNG bytes for the optional direct Rich Text paste route", async () => {
    const write = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { write },
    });
    const Original = globalThis.ClipboardItem;
    Object.defineProperty(globalThis, "ClipboardItem", {
      configurable: true,
      value: class {
        items: Record<string, Blob>;
        constructor(items: Record<string, Blob>) {
          this.items = items;
        }
      },
    });
    try {
      await copyImage(local);
      expect(write).toHaveBeenCalledOnce();
      expect(write.mock.calls[0][0][0].items["image/png"].type).toBe(
        "image/png",
      );
      expect(write.mock.calls[0][0][0].items["image/png"].size).toBe(4);
    } finally {
      Object.defineProperty(globalThis, "ClipboardItem", {
        configurable: true,
        value: Original,
      });
    }
  });
  it("checks external media and preserved components, with a deliberate hosted exception", () => {
    const d = createReport("blank");
    d.blocks = [
      {
        ...newBlock("media"),
        url: "https://institution.example/figure.png",
        alt: "Figure",
      },
    ];
    expect(
      validateHTML(exportHTML(d), d).some(
        (i) => i.code === "media-publishing" && i.severity === "error",
      ),
    ).toBe(true);
    d.mediaPolicy = "hosted";
    expect(
      validateHTML(exportHTML(d), d).filter((i) => i.severity === "error"),
    ).toEqual([]);
    expect(
      validateHTML(exportHTML(d), d).some((i) => i.code === "external-media"),
    ).toBe(true);
    d.mediaPolicy = "labarchives";
    d.blocks = [
      {
        ...newBlock("raw"),
        raw: '<div style="padding:2px"><img style="width:100%" alt="Figure" src="https://institution.example/figure.png"></div>',
      },
    ];
    expect(
      validateHTML(exportHTML(d), d).some(
        (i) => i.code === "preserved-media" && i.severity === "error",
      ),
    ).toBe(true);
  });
  it("blocks final copy and download while allowing a lossless editable draft", () => {
    const d = makeReport(),
      download = vi.spyOn(storage, "download").mockImplementation(() => {});
    render(
      <ExportDialog
        doc={d}
        assets={[local]}
        onClose={() => {}}
        onFix={() => {}}
        onOptions={() => {}}
      />,
    );
    expect(
      (screen.getByText("Copy for LabArchives") as HTMLButtonElement).disabled,
    ).toBe(true);
    expect(
      (screen.getByText("Download HTML") as HTMLButtonElement).disabled,
    ).toBe(true);
    fireEvent.click(screen.getByText("Save editable draft"));
    expect(download).toHaveBeenCalledOnce();
    const backup = JSON.parse(download.mock.calls[0][1]);
    expect(backup.document.id).toBe(d.id);
    expect(backup.assets[0].data).toBe(local.data);
  });
  it("publishes through the actual app, persists the URL, and reuses it after reopening", async () => {
    const db = await openDB("labarchives-composer", 1, {
      upgrade(d) {
        d.createObjectStore("documents", { keyPath: "id" });
        d.createObjectStore("assets", { keyPath: "id" });
        d.createObjectStore("settings");
        d.createObjectStore("templates", { keyPath: "id" });
      },
    });
    for (const name of db.objectStoreNames) await db.clear(name);
    const doc = makeReport(),
      other = makeReport();
    await storage.saveReport(other, false);
    await storage.saveReport(doc);
    await storage.saveAsset(local);
    const copy = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: copy },
    });
    const view = render(<App />);
    await screen.findByText("My workspace");
    fireEvent.click(screen.getByText("Copy HTML"));
    expect(
      await screen.findByRole("region", { name: "Media publishing checklist" }),
    ).toBeDefined();
    expect(
      screen.getAllByRole("article", { name: "Publish Screenshot.png" }),
    ).toHaveLength(1);
    fireEvent.change(screen.getByLabelText("URL for Screenshot.png"), {
      target: { value: url },
    });
    expect(screen.getByLabelText("Display Screenshot.png as")).toHaveProperty(
      "value",
      "document",
    );
    fireEvent.click(screen.getByText("Save URL"));
    await screen.findByText("Saved · layout preserved");
    await waitFor(() =>
      expect(
        (screen.getByText("Copy for LabArchives") as HTMLButtonElement)
          .disabled,
      ).toBe(false),
    );
    expect(
      (screen.getByText("Download HTML") as HTMLButtonElement).disabled,
    ).toBe(false);
    fireEvent.click(screen.getByText("Copy for LabArchives"));
    await waitFor(() => expect(copy).toHaveBeenCalledOnce());
    const copied = new DOMParser().parseFromString(
      copy.mock.calls[0][0],
      "text/html",
    );
    expect(
      [...copied.querySelectorAll("iframe")].map((e) => e.getAttribute("src")),
    ).toEqual([url, url]);
    await waitFor(async () => {
      const state = await storage.loadLibrary();
      expect(state.assets[0].documentUrl).toBe(url);
      expect(state.assets[0].data).toBe(local.data);
      expect(
        collectMedia(
          state.documents.find((d) => d.id === other.id)!,
          state.assets,
        )[0].problem,
      ).toBeUndefined();
    });
    view.unmount();
    render(<App />);
    await screen.findByText("My workspace");
    fireEvent.click(screen.getByRole("button", { name: "Export" }));
    fireEvent.click(await screen.findByText("Publish media", { exact: true }));
    expect(screen.getByLabelText("URL for Screenshot.png")).toHaveProperty(
      "value",
      url,
    );
  });
});
