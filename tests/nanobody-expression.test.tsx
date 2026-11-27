import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { NewDialog } from "../src/components/DocumentDialogs";
import { createReport } from "../src/core/templates";
import { walk, updateBlock, type Report } from "../src/core/model";
import { exportHTML, validateHTML } from "../src/core/export";
import { validateReport } from "../src/core/import";
import { themes, rethemeReport } from "../src/core/themes";
import { loadLibrary, saveReport } from "../src/core/storage";

afterEach(cleanup);
describe("Nanobody Expression report template", () => {
  it("offers a reusable blank record and a separately identified source example", () => {
    const onCreate = vi.fn();
    render(<NewDialog templates={[]} onCreate={onCreate} onClose={() => {}} />);
    fireEvent.click(
      screen.getByRole("button", {
        name: /Nanobody Expression Expression conditions/,
      }),
    );
    const blank = onCreate.mock.calls[0][0] as Report;
    const content = JSON.stringify(blank.blocks);
    expect(blank.name).toBe("Nanobody Expression");
    expect(blank.canvas).toBeUndefined();
    for (const old of [
      "WHT3162",
      "LayV",
      "LangyaV",
      "2160",
      "13.694",
      "17 g",
      "July 2026",
    ])
      expect(content).not.toContain(old);
    expect(content).toContain("[Concentration]");
    expect(content).toContain("[Yield]");
    expect(walk(blank.blocks).some((b) => b.type === "raw")).toBe(false);
    fireEvent.click(
      screen.getByRole("button", { name: "Open WHT3162 reference redesign" }),
    );
    expect(onCreate.mock.calls[1][0].name).toContain("reference redesign");
  });
  it("retains all reported data, lane assignments and method details without resolving source conflicts", () => {
    const d = createReport("nanobody-expression-example");
    const html = exportHTML(d);
    const content = new DOMParser().parseFromString(html, "text/html").body
      .textContent!;
    for (const fact of [
      "WHT3162",
      "3162",
      "LayV-EphB2Nb4",
      "1.574",
      "13.694",
      "500 mL",
      "17 g",
      "2 mg/mL",
      "1080",
      "2160",
      "13 July 2026",
      "1 × DPBS",
      "4 × 0.5 mg; 1 × 0.14 mg",
      "WHT3162_LayV-EphB2Nb4_pMES4",
      "6 July 2026",
      "7 July 2026",
      "9 July 2026",
      "9–10 July 2026",
      "10 July 2026",
      "10–13 July 2026",
      "1 mM",
      "28 °C",
      "180 rpm",
      "250 mL",
      "100 µg/mL",
      "0.1%",
      "2%",
      "450 mL",
      "10 × TB salts",
      "20% w/v",
      "150 mM NaCl",
      "400 mM",
      "5,000 × g",
      "20 mL per 4 g",
      "5 mM",
      "20 mM",
      "30,000 × g",
      "10,000 × g",
      "45 min",
      "−20 °C",
      "37 °C",
      "0.22 µm",
      "17371205",
      "5–10 CV",
      "10–15 CV",
      "Bradford",
      "14–16 kDa",
      "3 kDa MWCO",
      "20% ethanol",
      "4 °C",
      "1 M NaCl",
      "100 mM NaCl",
      "5 mL His Excel",
      "1 mL HisTrap Excel",
      "10 µL PE + 10 µL loading dye (red)",
      "P. E #1",
      "P. E #2",
      "P. E #3",
      "Ni FT",
      "Ni Elution",
    ])
      expect(content, fact).toContain(fact);
    expect(content).toContain("not reconciled");
    expect(content).toContain("0.02 mg");
    expect(content).toContain("screenshot ends partway through the gel");
    const all = walk(d.blocks);
    expect(
      all
        .filter((b) => b.type === "steps")
        .map((b) => (b.html!.match(/<li>/g) || []).length),
    ).toEqual([3, 10, 6]);
    expect(
      all
        .filter((b) => b.type === "table")
        .every((b) => b.rows!.every((r) => r.length <= 4)),
    ).toBe(true);
  });
  it("uses portable inline table layouts and keeps the missing gel actionable until linked", () => {
    let d = createReport("nanobody-expression");
    const gel = walk(d.blocks).find((b) => b.type === "media")!;
    const preview = new DOMParser().parseFromString(exportHTML(d), "text/html");
    expect(
      (preview.querySelector("figure > div:nth-child(2)") as HTMLElement).style
        .height,
    ).toBe("400px");
    expect(
      validateHTML(exportHTML(d), d)
        .filter((i) => i.severity === "error")
        .map((i) => i.code),
    ).toEqual(["placeholder"]);
    const url =
      "https://au-mynotebook.labarchives.com/doc/view/long%2Bencoded==?nb_id=notebook%2Fid&figure=1";
    d.blocks = updateBlock(d.blocks, gel.id, (b) => ({
      ...b,
      url,
      mediaKind: "document",
    }));
    for (const theme of themes) {
      d = rethemeReport(d, theme);
      const html = exportHTML(d);
      expect(html).not.toMatch(
        /[\r\n]|var\(--|<script|<style|position:absolute/,
      );
      const parsed = new DOMParser().parseFromString(html, "text/html");
      expect(
        parsed.querySelectorAll('table[role="presentation"]'),
      ).toHaveLength(2);
      expect(parsed.querySelector("iframe")?.getAttribute("src")).toBe(url);
      expect(
        validateHTML(html, d).filter((i) => i.severity === "error"),
      ).toEqual([]);
    }
  });
  it("keeps editable table changes, nested blocks, captions and theme through JSON and save/reopen", async () => {
    let d = createReport("nanobody-expression");
    const yieldTable = walk(d.blocks).find((b) => b.label === "Yield summary")!;
    d.blocks = updateBlock(d.blocks, yieldTable.id, (b) => ({
      ...b,
      rows: [b.rows![0], ["14 October 2026", "1.8", "500", "900"]],
    }));
    d = rethemeReport(d, themes[1]);
    d = validateReport(JSON.parse(JSON.stringify(d)));
    await saveReport(d);
    const saved = (await loadLibrary()).documents.find((x) => x.id === d.id)!;
    expect(saved.theme.id).toBe("modern");
    expect(
      walk(saved.blocks).find((b) => b.id === yieldTable.id)?.rows?.[1],
    ).toEqual(["14 October 2026", "1.8", "500", "900"]);
    expect(
      walk(saved.blocks).find((b) => b.type === "media")?.caption,
    ).toContain("Match every lane");
    expect(new Set(walk(saved.blocks).map((b) => b.id)).size).toBe(
      walk(saved.blocks).length,
    );
  });
});
