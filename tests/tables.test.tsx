import { beforeEach, afterEach, describe, it, expect, vi } from "vitest";
import {
  render,
  screen,
  fireEvent,
  waitFor,
  cleanup,
  within,
} from "@testing-library/react";
import { openDB } from "idb";
import App from "../src/App";
import { newBlock, walk, type Block } from "../src/core/model";
import { createReport } from "../src/core/templates";
import { saveReport, loadLibrary } from "../src/core/storage";
import { exportHTML, validateHTML } from "../src/core/export";
import {
  copyTableCells,
  readTableClipboard,
  parseTSV,
  insertTableAxis,
  deleteTableAxis,
  pasteTableCells,
  clearTableCells,
  singleCell,
  columnName,
  cellText,
  type CellRange,
} from "../src/core/tables";
const rectangle: CellRange = {
  anchor: { row: 0, col: 0 },
  focus: { row: 1, col: 1 },
};
const makeTable = (): Block => ({
  ...newBlock("table"),
  label: "Reagents",
  rows: [
    ["Reagent", "Amount"],
    ["Buffer", "10"],
    ["DNA", "20"],
  ],
  columnWidths: [65, 35],
});
const transfer = (text = "", html = "") => ({
  files: [],
  getData: (type: string) =>
    type === "text/html" ? html : type === "text/plain" ? text : "",
  setData: vi.fn(),
});
describe("Spreadsheet data operations", () => {
  it("inserts and deletes axes while relocating embedded figures and retaining column proportions", () => {
    let b = makeTable();
    const image = {
      ...newBlock("media"),
      url: "https://au-mynotebook.labarchives.com/figure.png",
      alt: "Gel",
    };
    b.cellBlocks = { "1:1": [image] };
    b = { ...b, ...insertTableAxis(b, "row", 1, 2) };
    expect(b.rows?.[3]).toEqual(["Buffer", "10"]);
    expect(b.cellBlocks?.["3:1"][0].id).toBe(image.id);
    b = { ...b, ...insertTableAxis(b, "column", 1, 2) };
    expect(b.rows?.[3]).toEqual(["Buffer", "", "", "10"]);
    expect(b.cellBlocks?.["3:3"][0].url).toBe(image.url);
    expect(b.columnWidths![0] / b.columnWidths![3]).toBeCloseTo(65 / 35);
    b = { ...b, ...deleteTableAxis(b, "row", 1, 2) };
    b = { ...b, ...deleteTableAxis(b, "column", 1, 2) };
    expect(b.rows).toEqual(makeTable().rows);
    expect(b.cellBlocks?.["1:1"][0].id).toBe(image.id);
    expect(b.columnWidths).toEqual([65, 35]);
  });
  it("round-trips empty cells, quotes, embedded tabs, newlines and scientific symbols as TSV", () => {
    const b = {
      ...makeTable(),
      rows: [
        ["α &amp; β", "0012", ""],
        ["x<br>y", "tab\there", 'say "yes"'],
      ],
    };
    const data = copyTableCells(b, {
      anchor: { row: 0, col: 0 },
      focus: { row: 1, col: 2 },
    });
    expect(parseTSV(data.text + "\r\n").map((r) => r.map(cellText))).toEqual(
      b.rows.map((r) => r.map(cellText)),
    );
    expect(columnName(27)).toBe("AB");
  });
  it("pastes HTML ranges with links and superscripts, expands merged cells, and strips active content", () => {
    const input =
      '<table><tr><td rowspan="2"><b>α</b></td><td><a href="https://example.org/?x=1&amp;y=2">Reference</a></td></tr><tr><td style="color:black;background:white">10<sup>3</sup><script>bad()</script></td></tr></table>';
    const data = readTableClipboard(input, "fallback");
    expect(data.note).toContain("Merged");
    expect(data.cells[1][0]).toBe("");
    expect(data.cells[1][1]).toBe("10<sup>3</sup>");
    expect(data.cells[0][1]).toContain("x=1&amp;y=2");
    expect(() =>
      readTableClipboard(
        '<table><tr><td><img src="https://example.org/a.png"></td></tr></table>',
        "",
      ),
    ).toThrow("text-only");
  });
  it("expands at the selected origin without overwriting neighbours; single-value paste fills a range", () => {
    const b = makeTable(),
      a = pasteTableCells(b, singleCell(2, 1), [
        ["30", "40"],
        ["50", "60"],
      ]);
    expect(a.patch.rows).toEqual([
      ["Reagent", "Amount", ""],
      ["Buffer", "10", ""],
      ["DNA", "30", "40"],
      ["", "50", "60"],
    ]);
    expect(a.selection).toEqual({
      anchor: { row: 2, col: 1 },
      focus: { row: 3, col: 2 },
    });
    expect(pasteTableCells(b, rectangle, [["new"]]).patch.rows).toEqual([
      ["new", "new"],
      ["new", "new"],
      ["DNA", "20"],
    ]);
    expect(clearTableCells(b, rectangle).rows).toEqual([
      ["", ""],
      ["", ""],
      ["DNA", "20"],
    ]);
  });
  it("rejects oversized pastes rather than silently truncating the clipboard", () => {
    expect(() =>
      pasteTableCells(
        makeTable(),
        singleCell(),
        Array.from({ length: 251 }, () => Array(200).fill("x")),
      ),
    ).toThrow("50,000");
  });
});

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
  const doc = createReport("blank");
  doc.blocks = [makeTable()];
  await saveReport(doc);
});
afterEach(cleanup);
const cell = (r: number, c: number) =>
  screen.getByRole("textbox", { name: "Row " + r + " column " + c });
const press = (r: number, c: number, shiftKey = false) => {
  fireEvent.pointerDown(cell(r, c), { button: 0, shiftKey });
  fireEvent.pointerUp(window);
};
const ready = async () => {
  await screen.findByRole("table", { name: "Reagents" });
};
describe("Spreadsheet editor interactions", () => {
  it("selects a rectangle, copies it as HTML and TSV, cuts text, and restores it with undo", async () => {
    render(<App />);
    await ready();
    press(1, 1);
    press(2, 2, true);
    expect(document.querySelectorAll(".cell-selected")).toHaveLength(4);
    const data = transfer();
    fireEvent.copy(cell(2, 2), { clipboardData: data });
    expect(data.setData).toHaveBeenCalledWith(
      "text/plain",
      "Reagent\tAmount\r\nBuffer\t10",
    );
    expect(data.setData).toHaveBeenCalledWith(
      "text/html",
      expect.stringContaining("<td>Buffer</td>"),
    );
    fireEvent.cut(cell(2, 2), { clipboardData: data });
    expect(cell(1, 1).textContent).toBe("");
    expect(cell(3, 1).textContent).toBe("DNA");
    fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    expect(cell(2, 2).textContent).toBe("10");
  });
  it("pastes an Excel HTML range into existing cells instead of inserting a nested report table, then saves and reopens", async () => {
    const view = render(<App />);
    await ready();
    press(3, 2);
    const html =
      "<table><tr><td><b>α</b></td><td>40</td></tr><tr><td>50</td><td>60</td></tr></table>";
    fireEvent.paste(cell(3, 2), {
      clipboardData: transfer("α\t40\n50\t60", html),
    });
    expect(cell(4, 3).textContent).toBe("60");
    expect(cell(3, 2).innerHTML).toContain("<b>α</b>");
    expect(screen.getAllByRole("table")).toHaveLength(1);
    fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    expect(
      screen.queryByRole("textbox", { name: "Row 4 column 3" }),
    ).toBeNull();
    expect(cell(3, 2).textContent).toBe("20");
    fireEvent.click(screen.getByRole("button", { name: "Redo" }));
    expect(cell(4, 3).textContent).toBe("60");
    fireEvent.click(screen.getByText("Save", { exact: true }));
    await waitFor(async () => {
      const doc = (await loadLibrary()).documents[0],
        tables = walk(doc.blocks).filter((b) => b.type === "table");
      expect(tables).toHaveLength(1);
      expect(tables[0].rows?.[3][2]).toBe("60");
      const out = exportHTML(doc);
      expect(out).not.toContain("table-edit");
      expect(out).not.toContain("Select column");
      expect(out).not.toMatch(/[\r\n]/);
      expect(
        validateHTML(out, doc).filter((i) => i.severity === "error"),
      ).toEqual([]);
    });
    view.unmount();
    render(<App />);
    await ready();
    expect(cell(4, 3).textContent).toBe("60");
  });
  it("inserts relative to the range in the toolbar and deletes via the right-click menu", async () => {
    render(<App />);
    await ready();
    press(2, 2);
    const toolbar = screen.getByRole("toolbar", { name: "Table editing" });
    fireEvent.click(within(toolbar).getByText("Rows above"));
    expect(cell(3, 1).textContent).toBe("Buffer");
    expect(cell(2, 2).textContent).toBe("");
    fireEvent.click(within(toolbar).getByText("Columns left"));
    expect(cell(3, 3).textContent).toBe("10");
    fireEvent.contextMenu(cell(2, 2), { clientX: 100, clientY: 100 });
    const menu = screen.getByRole("dialog", { name: "Cell range actions" });
    fireEvent.click(within(menu).getByText("Delete selected columns"));
    expect(cell(3, 2).textContent).toBe("10");
    fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    expect(cell(3, 3).textContent).toBe("10");
  });
  it("supports drag selection, keyboard expansion, fill, and Tab at the last cell", async () => {
    render(<App />);
    await ready();
    fireEvent.pointerDown(cell(1, 1), { button: 0 });
    fireEvent.pointerEnter(cell(2, 2).closest("td")!);
    fireEvent.pointerUp(window);
    expect(document.querySelectorAll(".cell-selected")).toHaveLength(4);
    fireEvent.paste(cell(2, 2), { clipboardData: transfer("filled") });
    expect(cell(1, 1).textContent).toBe("filled");
    expect(cell(2, 2).textContent).toBe("filled");
    press(2, 1);
    fireEvent.keyDown(cell(2, 1), { key: "ArrowRight", shiftKey: true });
    expect(document.querySelectorAll(".cell-selected")).toHaveLength(2);
    fireEvent.keyDown(cell(2, 2), { key: "Delete" });
    expect(cell(2, 1).textContent).toBe("");
    expect(cell(2, 2).textContent).toBe("");
    press(3, 2);
    fireEvent.keyDown(cell(3, 2), { key: "Tab" });
    expect(cell(4, 1)).toBeDefined();
  });
  it("commits inline editing as it is typed and leaves selection handles out of exports", async () => {
    render(<App />);
    await ready();
    press(2, 1);
    fireEvent.doubleClick(cell(2, 1));
    const input = cell(2, 1);
    input.innerHTML = "Na<sub>2</sub>HPO<sub>4</sub>";
    fireEvent.input(input);
    fireEvent.keyDown(input, { key: "Tab" });
    expect(document.activeElement).toBe(cell(2, 2));
    fireEvent.click(screen.getByText("Save", { exact: true }));
    await waitFor(async () => {
      const out = exportHTML((await loadLibrary()).documents[0]);
      expect(out).toContain("Na<sub");
      expect(out).not.toContain("data-cell");
    });
  });
  it("selects entire rows and columns and inserts after the full selection", async () => {
    render(<App />);
    await ready();
    fireEvent.click(screen.getByRole("button", { name: "Select column B" }));
    expect(document.querySelectorAll(".cell-selected")).toHaveLength(3);
    expect(document.activeElement).toBe(cell(3, 2));
    const toolbar = screen.getByRole("toolbar", { name: "Table editing" });
    fireEvent.click(within(toolbar).getByText("Columns right"));
    expect(cell(3, 3).textContent).toBe("");
    expect(cell(3, 2).textContent).toBe("20");
    fireEvent.click(screen.getByRole("button", { name: "Select row 2" }));
    fireEvent.click(screen.getByRole("button", { name: "Select row 3" }), {
      shiftKey: true,
    });
    expect(document.querySelectorAll(".cell-selected")).toHaveLength(6);
    fireEvent.click(within(toolbar).getByText("Rows below"));
    expect(cell(5, 3).textContent).toBe("");
    expect(cell(3, 1).textContent).toBe("DNA");
  });
  it("pastes ordinary text at the caret while editing a cell", async () => {
    render(<App />);
    await ready();
    press(2, 1);
    fireEvent.doubleClick(cell(2, 1));
    const el = cell(2, 1),
      r = document.createRange();
    r.setStart(el.firstChild!, 6);
    r.collapse(true);
    window.getSelection()!.removeAllRanges();
    window.getSelection()!.addRange(r);
    fireEvent.paste(el, { clipboardData: transfer(" α") });
    expect(el.textContent).toBe("Buffer α");
    expect(screen.getAllByRole("textbox", { name: /^Row/ })).toHaveLength(6);
  });
  it("keeps a range when right-clicking inside it and pastes from the clipboard menu", async () => {
    const previous = Object.getOwnPropertyDescriptor(navigator, "clipboard");
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { readText: vi.fn().mockResolvedValue("A\tB\nC\tD") },
    });
    try {
      render(<App />);
      await ready();
      press(1, 1);
      press(2, 2, true);
      fireEvent.pointerDown(cell(1, 1), { button: 2 });
      fireEvent.contextMenu(cell(1, 1), { clientX: 150, clientY: 120 });
      expect(document.querySelectorAll(".cell-selected")).toHaveLength(4);
      fireEvent.click(
        within(
          screen.getByRole("dialog", { name: "Cell range actions" }),
        ).getByText("Paste cells"),
      );
      await waitFor(() => expect(cell(2, 2).textContent).toBe("D"));
      expect(cell(1, 1).textContent).toBe("A");
      expect(cell(3, 1).textContent).toBe("DNA");
    } finally {
      if (previous) Object.defineProperty(navigator, "clipboard", previous);
      else delete (navigator as unknown as Record<string, unknown>).clipboard;
    }
  });
});
