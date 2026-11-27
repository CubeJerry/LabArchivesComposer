import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { openDB } from "idb";
import App from "../src/App";
import { NewDialog } from "../src/components/DocumentDialogs";
import {
  newBlock,
  walk,
  updateBlock,
  type Block,
  type Report,
} from "../src/core/model";
import { createReport } from "../src/core/templates";
import { assignWells, plateSVG, wellRangeName } from "../src/core/plates";
import {
  copyTableCells,
  pasteTableCells,
  parseTSV,
  cellText,
  singleCell,
  insertTableAxis,
  type CellRange,
} from "../src/core/tables";
import { exportHTML, validateHTML } from "../src/core/export";
import { parseBackup, validateReport } from "../src/core/import";
import { themes, rethemeReport } from "../src/core/themes";
import { loadLibrary, saveReport } from "../src/core/storage";
const range: CellRange = {
  anchor: { row: 0, col: 1 },
  focus: { row: 1, col: 2 },
};
const transfer = (plain = "", html = "") => ({
  files: [],
  getData: (type: string) =>
    type === "text/html" ? html : type === "text/plain" ? plain : "",
  setData: vi.fn(),
});
afterEach(cleanup);

describe("BLI report and independent plate serializer", () => {
  it("creates a blank reusable BLI record with preparation/result tables, three editable plates and four curve frames", () => {
    const create = vi.fn();
    render(<NewDialog templates={[]} onCreate={create} onClose={() => {}} />);
    fireEvent.click(
      screen.getByRole("button", {
        name: /BLI · Binding & kinetics Working solutions/,
      }),
    );
    const d = create.mock.calls[0][0] as Report,
      all = walk(d.blocks);
    expect(d.name).toBe("BLI · Binding & kinetics");
    expect(d.canvas).toBeUndefined();
    expect(all.filter((b) => b.type === "plate")).toHaveLength(3);
    expect(all.filter((b) => b.type === "media")).toHaveLength(4);
    expect(all.filter((b) => b.type === "raw")).toHaveLength(0);
    expect(all.some((b) => b.label === "Kinetic and affinity results")).toBe(
      true,
    );
    for (const b of all.filter((b) => b.type === "plate")) {
      expect(b.rows).toHaveLength(8);
      expect(
        b.rows!.every((r) => r.length === 12 && r.every((v) => v === "")),
      ).toBe(true);
    }
    expect(JSON.stringify(d)).not.toMatch(
      /Pfs230|PFS230|46\.55|27\/10\/2023|Move forward/,
    );
    expect(new Set(all.map((b) => b.id)).size).toBe(all.length);
    expect(
      walk(createReport("bli").blocks).every(
        (b) => !all.some((a) => a.id === b.id),
      ),
    ).toBe(true);
  });
  it("supports exact 8 × 12 clipboard ranges, A1:H12 addressing and guarded bounds without changing colours", () => {
    let b = newBlock("plate");
    b = { ...b, ...assignWells(b, range, "analyte") };
    const grid = Array.from({ length: 8 }, (_, r) =>
      Array.from({ length: 12 }, (_, c) => r + ":" + c),
    );
    grid[7][11] = "0";
    grid[0][0] = "";
    const next = pasteTableCells(b, singleCell(), grid);
    b = { ...b, ...next.patch };
    expect(wellRangeName(next.selection)).toBe("A1:H12");
    expect(b.rows?.[7][11]).toBe("0");
    expect(b.rows?.[0][0]).toBe("");
    expect(parseTSV(copyTableCells(b, next.selection).text)).toEqual(grid);
    expect(b.plate?.assignments["1:2"]).toBe("analyte");
    expect(() => pasteTableCells(b, singleCell(7, 11), [["x", "y"]])).toThrow(
      "beyond H12",
    );
    expect(() => insertTableAxis(b, "row", 8)).toThrow("fixed dimensions");
    expect(b.rows).toEqual(grid);
  });
  it("exports a complete 96-well SVG, full long labels and table fallback with safe escaping across all themes", () => {
    const b = newBlock("plate");
    b.rows![0][0] = "α &amp; β<br>0";
    b.rows![7][11] =
      "Long sample identity &lt;control&gt; &amp; complete condition with units";
    b.title = 'Plate "A" & reference';
    b.plate!.columns[0] = "Sample <identity>";
    Object.assign(b, assignWells(b, range, "control"));
    let d = createReport("blank");
    d.blocks = [b];
    for (const theme of themes) {
      d = rethemeReport(d, theme);
      const html = exportHTML(d),
        parsed = new DOMParser().parseFromString(html, "text/html");
      expect(html).not.toMatch(
        /[\r\n]|<script|<style|var\(--|contenteditable|data-well|tabindex/,
      );
      expect(parsed.querySelector("svg")?.getAttribute("role")).toBe("img");
      expect(parsed.querySelectorAll("svg g")).toHaveLength(96);
      expect(parsed.querySelectorAll("table")).toHaveLength(1);
      expect(parsed.querySelector("table")?.textContent).toContain(
        "Long sample identity <control> & complete condition with units",
      );
      expect(validateHTML(html, d)).toEqual([]);
      const svg = plateSVG(d.blocks[0], theme),
        xml = new DOMParser().parseFromString(svg, "image/svg+xml");
      expect(xml.querySelector("parsererror")).toBeNull();
      expect(xml.documentElement.getAttribute("viewBox")).toMatch(/^0 0 1120 /);
      const fallback = new DOMParser().parseFromString(
        exportHTML({ ...d, svgMode: "table" }),
        "text/html",
      );
      expect(fallback.querySelector("svg")).toBeNull();
      expect(fallback.querySelectorAll("tbody tr")).toHaveLength(8);
      expect(fallback.querySelectorAll("tbody td")).toHaveLength(104);
    }
  });
  it("retains plates, group assignments and full figure URLs through JSON, theme changes and save/reopen; rejects malformed plate data", async () => {
    let d = createReport("bli"),
      b = walk(d.blocks).find((x) => x.type === "plate")!;
    const next = pasteTableCells(b, range, [
      ["25", "12.5"],
      ["0", ""],
    ]);
    d.blocks = updateBlock(d.blocks, b.id, (x) => ({
      ...x,
      ...next.patch,
      ...assignWells(x, range, "control"),
    }));
    const full =
      "https://au-mynotebook.labarchives.com/doc/view/long%2Fencoded?nb_id=notebook%2Bid&figure=curves";
    for (const media of walk(d.blocks).filter((x) => x.type === "media"))
      d.blocks = updateBlock(d.blocks, media.id, (x) => ({
        ...x,
        url: full,
        mediaKind: "document",
      }));
    d = rethemeReport(d, themes[1]);
    d = parseBackup(JSON.stringify({ document: d, assets: [] })).reports[0];
    await saveReport(d);
    const saved = (await loadLibrary()).documents.find((x) => x.id === d.id)!;
    b = walk(saved.blocks).find((x) => x.type === "plate")!;
    expect(b.rows?.[0][1]).toBe("25");
    expect(b.rows?.[1][1]).toBe("0");
    expect(b.plate?.assignments["1:2"]).toBe("control");
    const html = exportHTML(saved);
    expect(
      validateHTML(html, saved).filter((i) => i.severity === "error"),
    ).toEqual([]);
    expect(
      new DOMParser()
        .parseFromString(html, "text/html")
        .querySelector("iframe")
        ?.getAttribute("src"),
    ).toBe(full);
    const bad = structuredClone(saved);
    walk(bad.blocks)
      .find((x) => x.type === "plate")!
      .rows!.push(Array(12).fill(""));
    expect(() => validateReport(bad)).toThrow("96-well");
  });
  it("flags all unfinished curve images and never silently omits them", () => {
    const d = createReport("bli"),
      html = exportHTML(d),
      issues = validateHTML(html, d);
    expect(issues.filter((i) => i.severity === "error")).toHaveLength(4);
    expect(issues.filter((i) => i.code === "placeholder")).toHaveLength(4);
    expect(html.match(/Unresolved media frame:/g) || []).toHaveLength(4);
  });
});

describe("Plate editing in Composer", () => {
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
    const d = createReport("blank");
    d.blocks = [newBlock("plate")];
    await saveReport(d);
  });
  const ready = async () => {
    await screen.findByRole("button", { name: "Edit wells" });
  };
  const well = (name: string) =>
    screen.getByRole("textbox", { name: "Well " + name });
  const select = (name: string, shiftKey = false) => {
    fireEvent.pointerDown(well(name), { button: 0, shiftKey });
    fireEvent.pointerUp(window);
  };
  it("pastes multiple wells, keeps H12 bounds, supports copy/cut/undo, and recovers values after reopening", async () => {
    const view = render(<App />);
    await ready();
    fireEvent.click(screen.getByRole("button", { name: "Edit wells" }));
    select("A1");
    fireEvent.paste(well("A1"), { clipboardData: transfer("200\t100\n50\t0") });
    expect(well("A1").textContent).toBe("200");
    expect(well("B2").textContent).toBe("0");
    expect(document.querySelectorAll(".cell-selected")).toHaveLength(4);
    const data = transfer();
    fireEvent.copy(well("B2"), { clipboardData: data });
    expect(data.setData).toHaveBeenCalledWith(
      "text/plain",
      "200\t100\r\n50\t0",
    );
    fireEvent.cut(well("B2"), { clipboardData: data });
    expect(well("A1").textContent).toBe("");
    fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    expect(well("B2").textContent).toBe("0");
    select("H12");
    fireEvent.paste(well("H12"), { clipboardData: transfer("1\t2") });
    expect(screen.getByText(/This paste extends beyond H12/)).toBeTruthy();
    expect(well("H12").textContent).toBe("");
    fireEvent.keyDown(well("H12"), { key: "Tab" });
    expect(screen.queryByRole("textbox", { name: "Well I1" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Rows below" })).toBeNull();
    fireEvent.click(screen.getByText("Save", { exact: true }));
    await waitFor(async () =>
      expect((await loadLibrary()).documents[0].blocks[0].rows?.[1][0]).toBe(
        "50",
      ),
    );
    view.unmount();
    render(<App />);
    await ready();
    fireEvent.click(screen.getByRole("button", { name: "Edit wells" }));
    expect(well("B2").textContent).toBe("0");
  });
  it("selects a map rectangle, assigns colour groups, fills values through Properties and keeps them when groups are removed", async () => {
    render(<App />);
    await ready();
    const a = screen.getByRole("button", { name: "A1: Empty" });
    fireEvent.pointerDown(a, { button: 0 });
    fireEvent.pointerOver(screen.getByRole("button", { name: "B2: Empty" }));
    fireEvent.pointerUp(window);
    expect(
      document.querySelectorAll('[data-well][aria-pressed="true"]'),
    ).toHaveLength(4);
    fireEvent.change(
      screen.getByRole("combobox", { name: "Assign well group" }),
      { target: { value: "analyte" } },
    );
    expect(
      screen.getByRole("button", { name: "B2: Empty · Analyte" }),
    ).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Well value"), {
      target: { value: "25 nM" },
    });
    expect(
      screen.getByRole("button", { name: "A1: 25 nM · Analyte" }),
    ).toBeTruthy();
    expect(
      screen.getByRole("button", { name: "B2: 25 nM · Analyte" }),
    ).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Plate column 1"), {
      target: { value: "Target A" },
    });
    expect(
      document.querySelector('svg[aria-label="96-well plate"]')?.textContent,
    ).toContain("Target A");
    fireEvent.click(
      screen.getByRole("button", { name: "Remove group Analyte" }),
    );
    expect(screen.getByRole("button", { name: "B2: 25 nM" })).toBeTruthy();
    fireEvent.change(
      screen.getByRole("combobox", { name: "Assign well group" }),
      { target: { value: "none" } },
    );
    fireEvent.click(screen.getByText("Save", { exact: true }));
    await waitFor(async () =>
      expect(
        (await loadLibrary()).documents[0].blocks[0].plate?.assignments,
      ).toEqual({}),
    );
  });
  it("duplicates a plate independently and keeps pasted screenshots outside plate wells", async () => {
    render(<App />);
    await ready();
    fireEvent.click(screen.getByRole("button", { name: "Duplicate plate" }));
    expect(screen.getAllByRole("button", { name: "Edit wells" })).toHaveLength(
      2,
    );
    fireEvent.click(screen.getAllByRole("button", { name: "Edit wells" })[1]);
    select("A1");
    fireEvent.paste(well("A1"), { clipboardData: transfer("Sample A") });
    const file = new File([new Uint8Array([1, 2, 3])], "curves.png", {
      type: "image/png",
    });
    fireEvent.paste(well("A1"), {
      clipboardData: { ...transfer(), files: [file] },
    });
    await screen.findByText(
      "Pasted and saved locally. Export → Publish media will guide the LabArchives upload.",
    );
    fireEvent.click(screen.getByText("Save", { exact: true }));
    await waitFor(async () => {
      const d = (await loadLibrary()).documents[0];
      expect(d.blocks).toHaveLength(3);
      expect(d.blocks[0].rows?.[0][0]).toBe("");
      expect(d.blocks[1].rows?.[0][0]).toBe("Sample A");
      expect(d.blocks[2].type).toBe("media");
      expect(d.blocks[1].cellBlocks).toBeUndefined();
    });
  });
});
