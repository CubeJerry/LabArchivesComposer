import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import {
  render,
  screen,
  fireEvent,
  waitFor,
  cleanup,
  within,
} from "@testing-library/react";
import App from "../src/App";
import { openDB } from "idb";
import { walk } from "../src/core/model";
import { createReport } from "../src/core/templates";
import { saveReport } from "../src/core/storage";
import { loadLibrary } from "../src/core/storage";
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
  await saveReport(createReport());
});
afterEach(cleanup);
const ready = async () => {
  await screen.findByText("My workspace");
};
describe("Working editor interactions (DOM integration)", () => {
  it("edits viewer dimensions and source, changes themes, and presents compatibility fixes", async () => {
    render(<App />);
    await ready();
    fireEvent.click(screen.getAllByText("Source plasmid A")[0]);
    const url =
      "https://au-mynotebook.labarchives.com/doc/view/test==?nb_id=long%2Fquery&full=1";
    fireEvent.change(screen.getByLabelText("Hosted media URL"), {
      target: { value: url },
    });
    fireEvent.change(screen.getByLabelText("Height"), {
      target: { value: "812" },
    });
    fireEvent.blur(screen.getByLabelText("Height"));
    expect(screen.getByTitle("Source plasmid A").getAttribute("src")).toBe(url);
    expect(screen.getByTitle("Source plasmid A").style.height).toBe("100%");
    fireEvent.change(screen.getByLabelText("Report theme"), {
      target: { value: "clinical" },
    });
    expect(screen.getByLabelText("Height")).toHaveProperty("value", "812");
    fireEvent.click(screen.getByText("Copy HTML"));
    expect(await screen.findByRole("dialog")).toBeDefined();
    expect(
      screen.getByRole("region", { name: "Media publishing checklist" }),
    ).toBeDefined();
    const copy = screen.getByText("Copy for LabArchives") as HTMLButtonElement;
    expect(copy.disabled).toBe(true);
    fireEvent.click(screen.getByLabelText("Close dialog"));
    await waitFor(async () => {
      const s = await loadLibrary();
      const d = s.documents.find((d) => d.theme.id === "clinical");
      expect(d).toBeDefined();
      expect(walk(d!.blocks).find((b) => b.url === url)?.height).toBe(812);
    });
  });
  it("creates a blank report, inserts an editable table, saves, and recovers on reopen", async () => {
    const view = render(<App />);
    await ready();
    fireEvent.click(screen.getByText("New", { exact: true }));
    fireEvent.click(await screen.findByText("Blank report"));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    fireEvent.click(screen.getAllByText("Insert", { exact: true })[0]);
    fireEvent.click(screen.getByText("Scientific table"));
    const cell = screen.getByRole("textbox", { name: "Row 2 column 1" });
    fireEvent.focus(cell);
    cell.innerHTML = "Buffer α";
    fireEvent.blur(cell);
    fireEvent.click(screen.getByText("Add column"));
    expect(
      screen.getByRole("textbox", { name: "Row 1 column 5" }),
    ).toBeDefined();
    fireEvent.click(screen.getByText("Save", { exact: true }));
    await waitFor(() =>
      expect(screen.getByText("Saved in this browser")).toBeDefined(),
    );
    view.unmount();
    render(<App />);
    await ready();
    expect(
      screen.getByRole("textbox", { name: "Row 2 column 1" }).textContent,
    ).toBe("Buffer α");
  });
  it("pastes OS image data, shows resize handles, preserves local image data, and blocks missing hosting", async () => {
    render(<App />);
    await ready();
    const canvas = screen.getByLabelText("Report canvas");
    const file = new File([Uint8Array.of(137, 80, 78, 71)], "Screenshot.png", {
      type: "image/png",
    });
    fireEvent.paste(canvas, {
      clipboardData: { files: [file], getData: () => "" },
    });
    await screen.findAllByText("Screenshot.png");
    const handle = screen.getByLabelText("Resize media se");
    expect(handle).toBeDefined();
    const frame = handle.closest(".media-block") as HTMLElement;
    Object.defineProperty(frame, "offsetWidth", {
      configurable: true,
      value: 800,
    });
    Object.defineProperty(frame.parentElement!, "clientWidth", {
      configurable: true,
      value: 800,
    });
    frame.getBoundingClientRect = () =>
      ({
        width: 800,
        height: 320,
        left: 0,
        top: 0,
        right: 800,
        bottom: 320,
        x: 0,
        y: 0,
        toJSON() {},
      }) as DOMRect;
    fireEvent.pointerDown(handle, { clientX: 800, clientY: 320 });
    fireEvent.pointerMove(window, { clientX: 600, clientY: 260 });
    fireEvent.pointerUp(window, { clientX: 600, clientY: 260 });
    expect(screen.getByLabelText("Width")).toHaveProperty("value", "75");
    expect(screen.getByLabelText("Height")).toHaveProperty("value", "240");
    const destination = [
      ...screen.getByLabelText("Move into").querySelectorAll("option"),
    ].find((o) => o.textContent?.includes("column 2"))!;
    fireEvent.change(screen.getByLabelText("Move into"), {
      target: { value: destination.value },
    });
    expect(
      screen.getByLabelText("Resize media se").closest(".column-region"),
    ).toBeTruthy();
    expect(screen.getByText(/This image is saved locally/)).toBeDefined();
    fireEvent.change(screen.getByLabelText("Height"), {
      target: { value: "420" },
    });
    fireEvent.blur(screen.getByLabelText("Height"));
    fireEvent.change(screen.getByLabelText("Caption"), {
      target: { value: "Screenshot evidence" },
    });
    fireEvent.click(screen.getByText("Save", { exact: true }));
    await waitFor(async () => {
      const s = await loadLibrary();
      expect(
        s.assets.some((a) => a.data?.startsWith("data:image/png;base64,")),
      ).toBe(true);
      const image = s.documents
        .flatMap((d) => walk(d.blocks))
        .find((b) => b.caption === "Screenshot evidence");
      expect(image?.height).toBe(420);
    });
    fireEvent.change(screen.getByLabelText("Hosted media URL"), {
      target: {
        value: "https://au-mynotebook.labarchives.com/doc/view/test?nb_id=1",
      },
    });
    expect(screen.getByLabelText("Caption")).toHaveProperty(
      "value",
      "Screenshot evidence",
    );
    expect(screen.getByLabelText("Height")).toHaveProperty("value", "420");
  });
  it("draws a frame on the canvas, then edits caption and source without losing dimensions", async () => {
    render(<App />);
    await ready();
    fireEvent.click(screen.getByText("Draw frame"));
    const canvas = screen.getByLabelText("Report canvas");
    Object.defineProperty(canvas, "offsetWidth", {
      configurable: true,
      value: 800,
    });
    canvas.getBoundingClientRect = () =>
      ({
        x: 0,
        y: 0,
        left: 0,
        top: 0,
        right: 800,
        bottom: 1400,
        width: 800,
        height: 1400,
        toJSON() {},
      }) as DOMRect;
    fireEvent.pointerDown(canvas, { clientX: 30, clientY: 100 });
    fireEvent.pointerMove(window, { clientX: 430, clientY: 340 });
    fireEvent.pointerUp(window, { clientX: 430, clientY: 340 });
    expect(screen.getByLabelText("Height")).toHaveProperty("value", "240");
    expect(screen.getByLabelText("Width")).toHaveProperty("value", "400");
    fireEvent.change(screen.getByLabelText("Caption"), {
      target: { value: "Future map" },
    });
    fireEvent.change(screen.getByLabelText("Hosted media URL"), {
      target: {
        value:
          "https://au-mynotebook.labarchives.com/doc/view/figure?nb_id=abc",
      },
    });
    expect(screen.getByLabelText("Height")).toHaveProperty("value", "240");
    expect(screen.getByLabelText("Caption")).toHaveProperty(
      "value",
      "Future map",
    );
  });
});
