import { beforeEach, afterEach, describe, it, expect, vi } from "vitest";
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
import { newBlock } from "../src/core/model";
import { flowSizing, resizedWidth } from "../src/core/sizing";
import { exportHTML, validateHTML } from "../src/core/export";
import { validateReport } from "../src/core/import";
import { rethemeReport, themes } from "../src/core/themes";
import { saveReport, loadLibrary } from "../src/core/storage";
import { placeElement } from "../src/core/freeform";
const rect = (width: number, height = 500) =>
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
describe("Document block sizing", () => {
  it("makes existing unsized plates compact and keeps explicit size, text, well assignments and export compatibility", () => {
    const b = newBlock("plate");
    b.rows![0][0] = "250";
    b.plate!.assignments["0:0"] = "analyte";
    expect(flowSizing(b)?.width).toBe("560px");
    let d = createReport("blank");
    d.blocks = [b];
    let dom = new DOMParser().parseFromString(exportHTML(d), "text/html");
    expect(
      (dom.querySelector("figure")!.parentElement as HTMLElement).style.width,
    ).toBe("560px");
    b.width = 45;
    b.widthUnit = "%";
    b.style = { align: "center" };
    d = rethemeReport(d, themes[2]);
    d = validateReport(JSON.parse(JSON.stringify(d)));
    const html = exportHTML(d);
    dom = new DOMParser().parseFromString(html, "text/html");
    const wrapper = dom.querySelector("figure")!.parentElement as HTMLElement;
    expect(wrapper.style.width).toBe("45%");
    expect(wrapper.style.marginLeft).toBe("auto");
    expect(wrapper.style.marginRight).toBe("auto");
    expect(dom.querySelectorAll("svg g")).toHaveLength(96);
    expect(d.blocks[0].rows?.[0][0]).toBe("250");
    expect(d.blocks[0].plate?.assignments["0:0"]).toBe("analyte");
    expect(html).not.toMatch(/[\r\n]|block-resize|drag-handle|var\(--/);
    expect(validateHTML(html, d)).toEqual([]);
  });
  it("clamps pointer resizing inside columns, respects units and leaves explicit artboard geometry in charge", () => {
    const b = newBlock("plate");
    expect(resizedWidth(b, 560, 900, -160)).toEqual({
      width: 400,
      widthUnit: "px",
    });
    expect(resizedWidth(b, 560, 400, 200).width).toBe(400);
    expect(resizedWidth(b, 560, 900, -1000).width).toBe(160);
    b.width = 50;
    b.widthUnit = "%";
    expect(resizedWidth(b, 400, 800, -80).width).toBe(40);
    b.style = { align: "center" };
    expect(resizedWidth(b, 400, 800, -80).width).toBe(30);
    const d = createReport("canvas"),
      node = placeElement(d, b);
    expect(node.frame?.width).toBe(600);
    expect(flowSizing(node)).toBeUndefined();
    d.blocks = [node];
    expect(exportHTML(d)).not.toContain("width:50%");
  });
  it("resizes a selected plate by pointer at zoom, supports keyboard sizing, undo and persistence", async () => {
    const d = createReport("blank");
    d.blocks = [newBlock("plate")];
    const b = d.blocks[0];
    await saveReport(d);
    const view = render(<App />);
    await screen.findByRole("button", { name: "Edit wells" });
    const el = document.getElementById("block-" + b.id)!;
    fireEvent.click(el);
    expect(el.style.width).toBe("560px");
    expect(
      screen.getByRole("button", { name: "Move 96-well plate" }).textContent,
    ).toContain("Move");
    vi.spyOn(el, "getBoundingClientRect").mockReturnValue(rect(280));
    Object.defineProperty(el, "offsetWidth", {
      configurable: true,
      value: 560,
    });
    Object.defineProperty(el.parentElement!, "clientWidth", {
      configurable: true,
      value: 900,
    });
    fireEvent.pointerDown(
      screen.getByRole("button", { name: "Resize block se" }),
      { button: 0, clientX: 280 },
    );
    fireEvent.pointerMove(window, { clientX: 200 });
    fireEvent.pointerUp(window);
    expect(el.style.width).toBe("400px");
    expect(
      (
        screen.getByRole("spinbutton", {
          name: "Block width",
        }) as HTMLInputElement
      ).value,
    ).toBe("400");
    fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    expect(el.style.width).toBe("560px");
    fireEvent.click(screen.getByRole("button", { name: "Redo" }));
    expect(el.style.width).toBe("400px");
    fireEvent.keyDown(
      screen.getByRole("button", { name: "Resize block right" }),
      { key: "ArrowLeft" },
    );
    expect(el.style.width).toBe("390px");
    fireEvent.click(screen.getByText("Save", { exact: true }));
    await waitFor(async () =>
      expect((await loadLibrary()).documents[0].blocks[0].width).toBe(390),
    );
    view.unmount();
    render(<App />);
    await screen.findByRole("button", { name: "Edit wells" });
    expect(document.getElementById("block-" + b.id)?.style.width).toBe("390px");
  });
  it("resizes text and tables with compact/full-width presets without changing their content", async () => {
    const d = createReport("blank"),
      p = newBlock("paragraph"),
      table = newBlock("table");
    d.blocks = [p, table];
    await saveReport(d);
    render(<App />);
    await screen.findByRole("table");
    fireEvent.click(document.getElementById("block-" + table.id)!);
    fireEvent.click(screen.getByRole("button", { name: "Compact" }));
    expect(document.getElementById("block-" + table.id)?.style.width).toBe(
      "560px",
    );
    fireEvent.change(screen.getByRole("spinbutton", { name: "Block width" }), {
      target: { value: "480" },
    });
    fireEvent.blur(screen.getByLabelText("Block width"));
    expect(document.getElementById("block-" + table.id)?.style.width).toBe(
      "480px",
    );
    fireEvent.click(screen.getByRole("button", { name: "Full width" }));
    expect(document.getElementById("block-" + table.id)?.style.width).toBe(
      "100%",
    );
    fireEvent.click(document.getElementById("block-" + p.id)!);
    fireEvent.click(screen.getByRole("button", { name: "Compact" }));
    fireEvent.click(screen.getByText("Save", { exact: true }));
    await waitFor(async () => {
      const saved = (await loadLibrary()).documents[0];
      expect(saved.blocks[0].width).toBe(560);
      expect(saved.blocks[1].rows).toEqual(table.rows);
      expect(
        new DOMParser().parseFromString(exportHTML(saved), "text/html").body
          .textContent,
      ).toContain("Write your notes here.");
    });
  });
  it("reorders a report by dropping on the lower half of another block rather than a narrow insertion gap", async () => {
    const d = createReport("blank"),
      plate = newBlock("plate"),
      note = { ...newBlock("note"), label: "Destination note" };
    d.blocks = [plate, note];
    await saveReport(d);
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(
      function (this: HTMLElement) {
        const unit = this.closest(".block-unit"),
          id = unit
            ?.querySelector("[data-block-id]")
            ?.getAttribute("data-block-id"),
          top = id === note.id ? 500 : 0,
          height = id === note.id ? 100 : 400;
        if (this.classList.contains("block-reorder-target")) {
          const y = top + (this.classList.contains("after") ? height / 2 : 0);
          return {
            ...rect(800, height / 2),
            y,
            top: y,
            bottom: y + height / 2,
          };
        }
        if (
          this.classList.contains("report-block") ||
          this.classList.contains("drag-handle")
        )
          return { ...rect(560, height), y: top, top, bottom: top + height };
        return rect(0, 0);
      },
    );
    render(<App />);
    await screen.findByRole("button", { name: "Edit wells" });
    const pointer = (
      target: Element | Document,
      type: string,
      x: number,
      y: number,
    ) => {
      const e = new MouseEvent(type, {
        bubbles: true,
        button: 0,
        buttons: type === "pointerup" ? 0 : 1,
        clientX: x,
        clientY: y,
      });
      Object.defineProperties(e, {
        isPrimary: { value: true },
        pointerId: { value: 1 },
      });
      fireEvent(target, e);
    };
    pointer(
      screen.getByRole("button", { name: "Move 96-well plate" }),
      "pointerdown",
      100,
      20,
    );
    pointer(document, "pointermove", 110, 30);
    await waitFor(() =>
      expect(document.querySelector(".report-block.dragging")).toBeTruthy(),
    );
    pointer(document, "pointermove", 300, 580);
    await waitFor(() =>
      expect(
        document.querySelector(".block-reorder-target.after.over"),
      ).toBeTruthy(),
    );
    pointer(document, "pointerup", 300, 580);
    fireEvent.click(screen.getByText("Save", { exact: true }));
    await waitFor(async () =>
      expect(
        (await loadLibrary()).documents[0].blocks.map((b) => b.id),
      ).toEqual([note.id, plate.id]),
    );
  });
  it("keeps the free-canvas move handle and resize handles available while editing a plate", async () => {
    const d = createReport("canvas"),
      b = placeElement(d, newBlock("plate"));
    d.blocks = [b];
    await saveReport(d);
    render(<App />);
    await screen.findByRole("region", { name: "Free layout canvas" });
    fireEvent.click(document.getElementById("block-" + b.id)!);
    const node = document
      .getElementById("block-" + b.id)!
      .closest(".free-node")!;
    expect(node.querySelector(".free-move-handle")).toBeTruthy();
    expect(
      node.querySelector(".react-flow__resize-control.handle"),
    ).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Edit content" }));
    expect(
      node.querySelector(".free-move-handle")?.classList.contains("nodrag"),
    ).toBe(false);
    expect(
      node.querySelector(".react-flow__resize-control.handle"),
    ).toBeTruthy();
    expect(screen.getByRole("button", { name: "Finish editing" })).toBeTruthy();
    const canvas = screen.getByRole("region", { name: "Free layout canvas" });
    canvas.getBoundingClientRect = () => rect(1200, 1600);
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
    mouse(node.querySelector(".free-move-handle")!, "mousedown", 60, 30);
    mouse(window, "mousemove", 62, 32);
    mouse(window, "mousemove", 100, 60);
    mouse(window, "mouseup", 100, 60);
    await waitFor(() =>
      expect(screen.getByLabelText("X position")).toHaveProperty("value", "80"),
    );
  });
});
