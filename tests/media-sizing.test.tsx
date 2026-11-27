import { beforeEach, afterEach, describe, it, expect, vi } from "vitest";
import {
  render,
  screen,
  fireEvent,
  waitFor,
  cleanup,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { openDB } from "idb";
import App from "../src/App";
import { MediaLibrary } from "../src/components/MediaLibrary";
import { newBlock, walk, type Asset } from "../src/core/model";
import { createReport } from "../src/core/templates";
import { placeElement } from "../src/core/freeform";
import { saveReport, loadLibrary } from "../src/core/storage";
import { exportHTML } from "../src/core/export";

beforeEach(async () => {
  const db = await openDB("labarchives-composer", 1, {
    upgrade(d) {
      d.createObjectStore("documents", { keyPath: "id" });
      d.createObjectStore("assets", { keyPath: "id" });
      d.createObjectStore("settings");
      d.createObjectStore("templates", { keyPath: "id" });
    },
  });
  for (const name of db.objectStoreNames) await db.clear(name);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});
const media = (label: string) => ({
  ...newBlock("media"),
  label,
  title: label,
  alt: label,
  url:
    "https://au-mynotebook.labarchives.com/doc/view/" +
    label +
    "%3D?nb_id=abc%2Fxyz&full=1",
  mediaKind: "document" as const,
});
const select = (id: string) =>
  fireEvent.click(document.getElementById("block-" + id)!);
const match = (id: string) => {
  fireEvent.change(screen.getByLabelText("Match size to"), {
    target: { value: id },
  });
  fireEvent.click(screen.getByRole("button", { name: "Match width & height" }));
};
const saved = async () => {
  fireEvent.click(screen.getByText("Save", { exact: true }));
  await screen.findByText("Saved in this browser");
  return (await loadLibrary()).documents[0];
};

describe("Exact media dimensions", () => {
  it("edits an actual image height with backspace, Escape, Enter, Ctrl+S, undo and reopening", async () => {
    const user = userEvent.setup(),
      d = createReport("blank"),
      a = media("First"),
      b = media("Second");
    d.blocks = [a, b];
    await saveReport(d);
    const view = render(<App />);
    await screen.findByText("My workspace");
    select(a.id);
    const input = screen.getByLabelText("Height");
    await user.click(input);
    await user.keyboard("{End}{Backspace}");
    expect(input).toHaveProperty("value", "28");
    expect(
      document
        .getElementById("block-" + a.id)
        ?.querySelector<HTMLElement>(".media-content")?.style.height,
    ).toBe("280px");
    await user.keyboard("{Escape}");
    expect(input).toHaveProperty("value", "280");
    expect(screen.getByLabelText("Hosted media URL")).toBeTruthy();
    await user.clear(input);
    await user.type(input, "420{Enter}");
    expect(input).toHaveProperty("value", "420");
    fireEvent.click(screen.getByLabelText("Undo"));
    expect(input).toHaveProperty("value", "280");
    fireEvent.click(screen.getByLabelText("Redo"));
    expect(input).toHaveProperty("value", "420");
    // Changing selection must not carry a draft into the other frame.
    fireEvent.change(input, { target: { value: "" } });
    select(b.id);
    expect(screen.getByLabelText("Height")).toHaveProperty("value", "280");
    select(a.id);
    await user.clear(screen.getByLabelText("Height"));
    await user.type(screen.getByLabelText("Height"), "360");
    await user.keyboard("{Control>}s{/Control}");
    await waitFor(async () =>
      expect(
        walk((await loadLibrary()).documents[0].blocks).find(
          (x) => x.id === a.id,
        )?.height,
      ).toBe(360),
    );
    view.unmount();
    render(<App />);
    await screen.findByText("My workspace");
    select(a.id);
    expect(screen.getByLabelText("Height")).toHaveProperty("value", "360");
  });
  it("matches frames in unequal columns in one undoable action and exports both exact widths", async () => {
    const d = createReport("blank"),
      a = { ...media("Reference"), height: 360 },
      b = { ...media("Target"), width: 70, caption: "Keep this caption" },
      layout = newBlock("layout");
    layout.columns![0] = { ...layout.columns![0], width: 40, blocks: [a] };
    layout.columns![1] = { ...layout.columns![1], width: 60, blocks: [b] };
    d.blocks = [layout];
    await saveReport(d);
    render(<App />);
    await screen.findByText("My workspace");
    select(b.id);
    const source = document
      .getElementById("block-" + a.id)!
      .querySelector<HTMLElement>(".media-block")!;
    Object.defineProperty(source, "offsetWidth", {
      configurable: true,
      value: 400,
    });
    source.getBoundingClientRect = () => ({ width: 200 }) as DOMRect;
    Object.defineProperty(
      document.getElementById("block-" + b.id)!,
      "clientWidth",
      { configurable: true, value: 600 },
    );
    match(a.id);
    expect(screen.getByLabelText("Width")).toHaveProperty("value", "400");
    expect(screen.getByLabelText("Height")).toHaveProperty("value", "360");
    expect(screen.getByLabelText("Unit")).toHaveProperty("value", "px");
    fireEvent.click(screen.getByLabelText("Undo"));
    expect(screen.getByLabelText("Width")).toHaveProperty("value", "70");
    expect(screen.getByLabelText("Height")).toHaveProperty("value", "280");
    expect(source.style.width).toBe("100%");
    fireEvent.click(screen.getByLabelText("Redo"));
    const doc = await saved(),
      blocks = walk(doc.blocks),
      aa = blocks.find((x) => x.id === a.id)!,
      bb = blocks.find((x) => x.id === b.id)!;
    expect(aa).toMatchObject({
      width: 400,
      widthUnit: "px",
      height: 360,
      url: a.url,
    });
    expect(bb).toMatchObject({
      width: 400,
      widthUnit: "px",
      height: 360,
      url: b.url,
      caption: b.caption,
    });
    expect(doc.blocks[0].columns!.map((c) => c.width)).toEqual([40, 60]);
    const html = exportHTML(doc),
      dom = new DOMParser().parseFromString(html, "text/html");
    expect(
      [...dom.querySelectorAll("figure")].map((el) => el.style.width),
    ).toEqual(["400px", "400px"]);
    expect(
      [...dom.querySelectorAll("iframe")].map((el) => el.style.height),
    ).toEqual(["360px", "360px"]);
    expect(
      [...dom.querySelectorAll("iframe")].map((el) => el.getAttribute("src")),
    ).toEqual([a.url, b.url]);
    expect(html).not.toMatch(/[\r\n]|Match width|number-field/);
  });
  it("explains a column constraint instead of claiming a clipped frame matches", async () => {
    const d = createReport("blank"),
      a = { ...media("Wide"), width: 500, widthUnit: "px" as const },
      b = media("Narrow");
    d.blocks = [a, b];
    await saveReport(d);
    render(<App />);
    await screen.findByText("My workspace");
    select(b.id);
    Object.defineProperty(
      document.getElementById("block-" + b.id)!,
      "clientWidth",
      { configurable: true, value: 300 },
    );
    match(a.id);
    expect(screen.getByText(/column has 300 px available/)).toBeTruthy();
    expect(screen.getByLabelText("Width")).toHaveProperty("value", "100");
    expect(screen.getByLabelText("Height")).toHaveProperty("value", "280");
  });
  it("matches canvas outer boxes without moving them or changing captions and can undo and restore", async () => {
    const d = createReport("canvas"),
      a = placeElement(d, media("Reference"), { x: 40, y: 40 }),
      b = placeElement(
        d,
        { ...media("Target"), caption: "Retain caption" },
        { x: 600, y: 400 },
      );
    a.frame = { x: 40, y: 40, width: 360, height: 240 };
    b.frame = { x: 600, y: 400, width: 440, height: 340 };
    d.blocks = [a, b];
    await saveReport(d);
    const view = render(<App />);
    await screen.findByText("My workspace");
    select(b.id);
    match(a.id);
    expect(screen.getByLabelText("Element width")).toHaveProperty(
      "value",
      "360",
    );
    expect(screen.getByLabelText("Element height")).toHaveProperty(
      "value",
      "240",
    );
    expect(screen.getByLabelText("X position")).toHaveProperty("value", "600");
    fireEvent.click(screen.getByLabelText("Undo"));
    expect(screen.getByLabelText("Element width")).toHaveProperty(
      "value",
      "440",
    );
    fireEvent.click(screen.getByLabelText("Redo"));
    const doc = await saved();
    expect(doc.blocks[1]).toMatchObject({
      frame: { x: 600, y: 400, width: 360, height: 240 },
      url: b.url,
      caption: b.caption,
    });
    view.unmount();
    render(<App />);
    await screen.findByText("My workspace");
    select(b.id);
    expect(screen.getByLabelText("Element height")).toHaveProperty(
      "value",
      "240",
    );
  });
  it("uses the same non-jumping number fields in the reusable media library", async () => {
    const user = userEvent.setup(),
      onUpdate = vi.fn().mockResolvedValue(undefined),
      a: Asset = {
        id: "asset",
        name: "Library figure",
        type: "image",
        width: 100,
        height: 280,
        caption: "",
        group: "Unsorted",
        createdAt: "",
      };
    render(
      <MediaLibrary
        assets={[a]}
        onUpdate={onUpdate}
        onClose={() => {}}
        onInsert={() => {}}
        onRemove={async () => {}}
        onAdd={async () => {}}
        onUpload={async () => {}}
      />,
    );
    await user.click(screen.getByText("Library figure"));
    const input = screen.getByLabelText("Height (px)");
    await user.clear(input);
    await user.type(input, "420");
    expect(onUpdate).not.toHaveBeenCalled();
    await user.tab();
    expect(onUpdate).toHaveBeenCalledWith({ ...a, height: 420 });
  });
});
