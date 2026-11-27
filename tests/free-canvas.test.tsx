import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import {
  render,
  screen,
  fireEvent,
  waitFor,
  cleanup,
} from "@testing-library/react";
import { openDB } from "idb";
import App from "../src/App";
import { createReport } from "../src/core/templates";
import {
  newBlock,
  duplicateBlock,
  removeBlock,
  type Block,
} from "../src/core/model";
import {
  drawnElement,
  placeElement,
  connectElements,
  connectionGeometry,
  CANVAS_DRAG_TYPE,
} from "../src/core/freeform";
import { exportHTML, validateHTML } from "../src/core/export";
import { validateReport } from "../src/core/import";
import { loadLibrary, saveReport } from "../src/core/storage";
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
afterEach(cleanup);
const ready = async () => {
  await screen.findByText("My workspace");
};
const rect = (width = 1200, height = 1600) =>
  ({
    x: 0,
    y: 0,
    left: 0,
    top: 0,
    right: width,
    bottom: height,
    width,
    height,
    toJSON() {},
  }) as DOMRect;
describe("Blank canvas and spatial export", () => {
  it("starts completely empty, with no sections or sample diagram nodes", () => {
    const d = createReport("canvas");
    expect(d.blocks).toEqual([]);
    expect(d.canvas?.width).toBe(1200);
    const b = placeElement(d, newBlock("diagram"), { x: 70, y: 80 });
    expect(b.nodes).toEqual([]);
    expect(b.edges).toEqual([]);
    expect(b.frame?.x).toBe(70);
  });
  it("preserves positions, labels, and attached connectors through JSON and HTML export", () => {
    const d = createReport("canvas"),
      a = drawnElement("rectangle", { x: 40, y: 60 }, { x: 240, y: 160 }, d),
      b = drawnElement("diamond", { x: 440, y: 260 }, { x: 640, y: 400 }, d);
    a.label = "Source α";
    b.label = "Result?";
    const line = connectElements(a, b, true);
    line.connection!.label = "Assembly";
    d.blocks = [a, b, line];
    const before = connectionGeometry(line, d)!.path;
    d.blocks[1].frame!.x = 760;
    expect(connectionGeometry(line, d)!.path).not.toBe(before);
    const restored = validateReport(JSON.parse(JSON.stringify(d))),
      html = exportHTML(restored),
      dom = new DOMParser().parseFromString(html, "text/html");
    expect(restored.blocks[1].frame!.x).toBe(760);
    expect(html).toContain("left:760px");
    expect(dom.body.textContent).toContain("Source α");
    expect(html).toContain("marker-end=");
    expect(html).toContain("Assembly");
    expect(html).not.toMatch(/[\r\n]|<script|<style|foreignObject|class=/);
    expect(validateHTML(html, d).some((i) => i.code === "free-canvas")).toBe(
      true,
    );
    expect(validateHTML(html, d).filter((i) => i.severity === "error")).toEqual(
      [],
    );
  });
  it("offers a reflow export without silently losing connector meaning", () => {
    const d = createReport("canvas"),
      a = placeElement(
        d,
        { ...newBlock("paragraph"), html: "<p>First</p>" },
        { x: 400, y: 400 },
      ),
      b = placeElement(
        d,
        { ...newBlock("paragraph"), html: "<p>Second</p>" },
        { x: 20, y: 20 },
      );
    d.blocks = [a, b, connectElements(b, a)];
    d.canvas!.exportMode = "flow";
    const html = exportHTML(d);
    expect(html).not.toContain("position:absolute");
    expect(html.indexOf("Second")).toBeLessThan(html.indexOf("First"));
    expect(html).toContain("Second → First");
  });
  it("duplicates spatial objects with an offset and removes dangling attached lines", () => {
    const d = createReport("canvas"),
      a = placeElement(d, newBlock("shape")),
      b = placeElement(d, newBlock("shape"), { x: 500, y: 400 });
    d.blocks = [a, b, connectElements(a, b)];
    const duplicate = duplicateBlock(a);
    expect(duplicate.id).not.toBe(a.id);
    expect(duplicate.frame!.x).toBe(a.frame!.x + 24);
    expect(removeBlock(d.blocks, a.id)).toEqual([b]);
  });
  it("keeps the hosting gate and complete document URLs in positioned media", () => {
    const d = createReport("canvas"),
      b = drawnElement("image", { x: 90, y: 70 }, { x: 500, y: 400 }, d);
    d.blocks = [b];
    expect(
      validateHTML(exportHTML(d), d).some((i) => i.code === "placeholder"),
    ).toBe(true);
    b.url =
      "https://au-mynotebook.labarchives.com/doc/view/a%3D%3D?nb_id=abc%2Fdef&x=1";
    b.mediaKind = "document";
    b.caption = "Evidence";
    const dom = new DOMParser().parseFromString(exportHTML(d), "text/html");
    expect(dom.querySelector("iframe")!.getAttribute("src")).toBe(b.url);
    expect(dom.querySelector("iframe")!.style.height).toBe("250px");
    expect(dom.body.textContent).toContain("Evidence");
  });
  it("creates a fresh canvas from an existing template without overwriting it", async () => {
    const original = createReport("construct");
    await saveReport(original);
    render(<App />);
    await ready();
    fireEvent.click(screen.getByText("New blank canvas"));
    await screen.findByRole("region", { name: "Free layout canvas" });
    expect(screen.getByText("Your canvas, your layout")).toBeDefined();
    await waitFor(async () => {
      const s = await loadLibrary();
      expect(s.documents.find((d) => d.id === original.id)!.blocks.length).toBe(
        original.blocks.length,
      );
      expect(s.documents.find((d) => d.canvas)!.blocks).toEqual([]);
    });
  });
  it("draws, resizes numerically, labels, undoes, and reopens actual canvas objects", async () => {
    const view = render(<App />);
    await ready();
    const canvas = screen.getByRole("region", { name: "Free layout canvas" });
    canvas.getBoundingClientRect = () => rect();
    fireEvent.click(screen.getByLabelText("Rectangle"));
    fireEvent.pointerDown(canvas, { clientX: 80, clientY: 100 });
    fireEvent.pointerMove(window, { clientX: 320, clientY: 240 });
    fireEvent.pointerUp(window, { clientX: 320, clientY: 240 });
    expect(await screen.findByLabelText("Element width")).toHaveProperty(
      "value",
      "240",
    );
    fireEvent.change(screen.getByLabelText("Shape label"), {
      target: { value: "Assembly α" },
    });
    fireEvent.change(screen.getByLabelText("X position"), {
      target: { value: "350" },
    });
    fireEvent.blur(screen.getByLabelText("X position"));
    fireEvent.change(screen.getByLabelText("Element height"), {
      target: { value: "220" },
    });
    fireEvent.blur(screen.getByLabelText("Element height"));
    expect(screen.getByLabelText("Element height")).toHaveProperty(
      "value",
      "220",
    );
    fireEvent.click(screen.getByLabelText("Undo"));
    // The geometry fields share one editing transaction.
    expect(screen.getByLabelText("X position")).toHaveProperty("value", "80");
    fireEvent.click(screen.getByLabelText("Redo"));
    expect(screen.getByLabelText("Element height")).toHaveProperty(
      "value",
      "220",
    );
    fireEvent.click(screen.getByText("Save", { exact: true }));
    await waitFor(async () => {
      const s = await loadLibrary();
      const b = s.documents[0].blocks[0];
      expect(b.label).toBe("Assembly α");
      expect(b.frame).toMatchObject({
        x: 350,
        y: 100,
        width: 240,
        height: 220,
      });
    });
    view.unmount();
    render(<App />);
    await ready();
    expect(document.querySelector('[aria-label="Assembly α"]')).toBeTruthy();
  });
  it("drags an element from the palette to the requested canvas location", async () => {
    render(<App />);
    await ready();
    const canvas = screen.getByRole("region", { name: "Free layout canvas" });
    canvas.getBoundingClientRect = () => rect();
    const data: Record<string, string> = {},
      transfer = {
        files: [],
        types: [CANVAS_DRAG_TYPE],
        setData: (k: string, v: string) => {
          data[k] = v;
        },
        getData: (k: string) => data[k] || "",
        effectAllowed: "",
        dropEffect: "",
      };
    fireEvent.dragStart(
      await screen.findByRole("button", {
        name: "Text Rich text and scientific symbols",
      }),
      { dataTransfer: transfer },
    );
    expect(JSON.parse(data[CANVAS_DRAG_TYPE]).type).toBe("paragraph");
    const drop = new MouseEvent("drop", {
      bubbles: true,
      clientX: 280,
      clientY: 340,
    });
    Object.defineProperty(drop, "dataTransfer", { value: transfer });
    fireEvent(canvas, drop);
    expect(await screen.findByLabelText("X position")).toHaveProperty(
      "value",
      "280",
    );
    expect(screen.getByLabelText("Y position")).toHaveProperty("value", "340");
    expect(
      canvas.querySelector(".react-flow__resize-control.handle"),
    ).toBeTruthy();
    const dragTarget = canvas.querySelector(".free-node-move")!;
    const mouse = (
      target: Element | Window,
      type: string,
      x: number,
      y: number,
    ) => {
      const event = new MouseEvent(type, {
        bubbles: true,
        clientX: x,
        clientY: y,
        buttons: type === "mouseup" ? 0 : 1,
        button: 0,
      });
      Object.defineProperty(event, "view", { value: window });
      fireEvent(target, event);
    };
    mouse(dragTarget, "mousedown", 300, 360);
    mouse(window, "mousemove", 302, 362);
    mouse(window, "mousemove", 340, 380);
    mouse(window, "mouseup", 340, 380);
    await waitFor(() =>
      expect(screen.getByLabelText("X position")).toHaveProperty(
        "value",
        "320",
      ),
    );
    // Real resize geometry depends on browser layout and ResizeObserver; numeric resizing is covered above.
    expect(
      canvas.querySelector(".react-flow__resize-control.handle.bottom.right"),
    ).toBeTruthy();
    fireEvent.doubleClick(canvas.querySelector(".free-node-content")!);
    await waitFor(() =>
      expect(canvas.querySelector('[contenteditable="true"]')).toBeTruthy(),
    );
  });
  it("draws an attached arrow and updates its exported path after moving a shape", async () => {
    const d = createReport("canvas"),
      a = drawnElement("rectangle", { x: 50, y: 50 }, { x: 250, y: 160 }, d),
      b = drawnElement("rectangle", { x: 450, y: 250 }, { x: 650, y: 360 }, d);
    d.blocks = [a, b];
    await saveReport(d);
    render(<App />);
    await ready();
    const canvas = screen.getByRole("region", { name: "Free layout canvas" });
    canvas.getBoundingClientRect = () => rect();
    fireEvent.click(screen.getByLabelText("Elbow arrow"));
    fireEvent.pointerDown(canvas, { clientX: 240, clientY: 100 });
    fireEvent.pointerMove(window, { clientX: 460, clientY: 300 });
    fireEvent.pointerUp(window, { clientX: 460, clientY: 300 });
    fireEvent.change(await screen.findByLabelText("Connector label"), {
      target: { value: "Gibson assembly" },
    });
    await waitFor(async () => {
      const saved = (await loadLibrary()).documents.find((x) => x.id === d.id)!;
      expect(saved.blocks).toHaveLength(3);
      expect(saved.blocks[2].connection).toMatchObject({
        source: a.id,
        target: b.id,
        label: "Gibson assembly",
        elbow: true,
      });
    });
  });
});
