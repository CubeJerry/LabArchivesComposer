import { describe, it, expect, vi } from "vitest";
import {
  render,
  waitFor,
  act,
  fireEvent,
  screen,
} from "@testing-library/react";
import { useState } from "react";
import type { Editor } from "@tiptap/react";
import { RichText } from "../src/components/RichText";
import { createReport } from "../src/core/templates";
import { importHTML } from "../src/core/import";
import { rethemeReport, themes } from "../src/core/themes";
import { exportHTML, validateHTML } from "../src/core/export";
import { newBlock, type Asset } from "../src/core/model";
import { ExportDialog } from "../src/components/ExportDialog";
import { Canvas } from "../src/components/Canvas";
import { DndContext } from "@dnd-kit/core";
describe("Editing and portability regressions", () => {
  it("updates a focused rich-text editor on undo and preserves scientific formatting", async () => {
    let editor: Editor | null = null;
    const onEditor = (e: Editor | null) => {
      editor = e;
    };
    let change: (s: string) => void = () => {};
    function Harness() {
      const [html, setHtml] = useState("<p>Original text</p>");
      change = setHtml;
      return <RichText html={html} onChange={setHtml} onEditor={onEditor} />;
    }
    const view = render(<Harness />);
    await waitFor(() => expect(editor).toBeTruthy());
    act(() => {
      editor!
        .chain()
        .focus()
        .selectAll()
        .insertContent("<p>α H<sub>2</sub>O 10<sup>3</sup></p>")
        .run();
    });
    expect(editor!.getHTML()).toContain("<sub>2</sub>");
    expect(editor!.getHTML()).toContain("<sup>3</sup>");
    act(() => change("<p>Original text</p>"));
    await waitFor(() => expect(editor!.getHTML()).toBe("<p>Original text</p>"));
    view.unmount();
  });
  it("theme switching remaps imported styles but leaves text, media URLs and dimensions untouched", () => {
    const source =
      '<div style="background:#1C1714;color:#E8DFD4"><p style="color:#C9A962">Measured #C9A962 in text</p><iframe title="Map" style="height:812px;width:100%" src="https://au-mynotebook.labarchives.com/doc/view/test?nb_id=x&amp;a=1"></iframe></div>';
    const d = importHTML(source),
      next = rethemeReport(d, themes[2]),
      html = exportHTML(next),
      dom = new DOMParser().parseFromString(html, "text/html");
    expect(dom.body.textContent).toContain("Measured #C9A962 in text");
    expect(dom.querySelector("iframe")?.getAttribute("src")).toBe(
      "https://au-mynotebook.labarchives.com/doc/view/test?nb_id=x&a=1",
    );
    expect(dom.querySelector("iframe")?.style.height).toBe("812px");
    expect(html.toLowerCase()).toContain(themes[2].accent.toLowerCase());
    expect(next.originalHtml).toBe(source);
  });
  it("clipboard copy stays flattened even when standard download mode is selected", async () => {
    const d = createReport("blank");
    d.compatibility = false;
    d.theme.contentWidth = 80;
    const copy = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: copy },
    });
    const view = render(
      <ExportDialog
        doc={d}
        assets={[]}
        onClose={() => {}}
        onFix={() => {}}
        onOptions={() => {}}
      />,
    );
    expect(exportHTML(d)).toContain("\n");
    fireEvent.click(screen.getByText("Copy for LabArchives"));
    await waitFor(() => expect(copy).toHaveBeenCalled());
    const copied = copy.mock.calls[0][0];
    expect(copied).not.toMatch(/[\r\n]/);
    expect(copied).toContain("width:100%");
    expect(copied).not.toContain(String.fromCharCode(96).repeat(3));
    view.unmount();
  });
  it("reuses an asset updated from a local image to a hosted document", () => {
    const b = {
        ...newBlock("media"),
        assetId: "a",
        height: 444,
        caption: "Figure",
      },
      d = createReport("blank");
    d.blocks = [b];
    const a: Asset = {
      id: "a",
      name: "map",
      type: "image",
      data: "data:image/png;base64,AAAA",
      documentUrl: "https://au-mynotebook.labarchives.com/doc/view/abc?nb_id=1",
      width: 100,
      height: 280,
      caption: "",
      group: "",
      createdAt: "",
    };
    expect(exportHTML(d, [a])).toContain("<iframe");
    expect(exportHTML(d, [a])).toContain("height:444px");
    expect(
      validateHTML(exportHTML(d, [a]), d, [a]).some(
        (i) => i.code === "local-image",
      ),
    ).toBe(false);
  });
  it("renders imported merged cells as native table semantics", () => {
    const d = importHTML(
      '<table style="width:100%"><tr><td><p>Left</p></td><td><p>Right</p></td></tr><tr><td colspan="2"><iframe src="https://example.org/view" title="Full-width map"></iframe></td></tr></table>',
    );
    const noop = () => {};
    const view = render(
      <DndContext>
        <Canvas
          doc={d}
          assets={[]}
          selected={null}
          select={noop}
          update={noop}
          onEditor={noop}
          insert={noop}
          duplicate={noop}
          remove={noop}
          chooseFile={noop}
          openMedia={noop}
          onCell={noop}
          draw={null}
          finishDraw={noop}
        />
      </DndContext>,
    );
    expect(
      view.container
        .querySelector('td[colspan="2"] iframe')
        ?.getAttribute("src"),
    ).toBe("https://example.org/view");
    view.unmount();
  });
  it("keeps preformatted line breaks while producing single-line HTML", () => {
    const d = importHTML("<pre>sequence A\nsequence B</pre>");
    const html = exportHTML(d);
    expect(html).not.toContain("\n");
    expect(html).toContain("&#10;");
    expect(
      new DOMParser().parseFromString(html, "text/html").querySelector("pre")
        ?.textContent,
    ).toBe("sequence A\nsequence B");
  });
});
