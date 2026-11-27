import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { createReport } from "../src/core/templates";
import {
  newBlock,
  uid,
  walk,
  moveBlock,
  insertBlock,
  updateBlock,
  type Asset,
} from "../src/core/model";
import { exportHTML, validateHTML, blockHTML } from "../src/core/export";
import {
  importHTML,
  validateReport,
  clipboardHTML,
  parseBackup,
} from "../src/core/import";
import { pcrSVG, diagramSVG } from "../src/core/diagrams";
import { themes } from "../src/core/themes";
import { sanitize, flatten } from "../src/core/security";
const parse = (s: string) => new DOMParser().parseFromString(s, "text/html");
const longURL =
  "https://example.labarchives.com/doc/view/synthetic%2Bpath==?nb_id=notebook%2Fexample&display=full&label=a%2Bb%3D";
describe("Scientific document and LabArchives export", () => {
  it("creates construct layout, preserves exact URLs, dimensions, and content across themes", () => {
    const d = createReport("construct");
    const media = walk(d.blocks).filter((b) => b.type === "media");
    expect(media).toHaveLength(5);
    for (const b of media)
      d.blocks = updateBlock(d.blocks, b.id, (x) => ({
        ...x,
        url: longURL,
        height: 812,
      }));
    d.blocks = moveBlock(d.blocks, d.blocks[4].id, {
      parent: "root",
      index: 3,
    });
    const before = JSON.stringify(d.blocks);
    for (const theme of themes) {
      d.theme = theme;
      const html = exportHTML(d);
      expect(html).not.toMatch(/[\r\n]/);
      expect(html).not.toMatch(/<style|<script|var\(--|class=/);
      expect(html).toContain("max-width:none");
      const dom = parse(html);
      expect(
        [...dom.querySelectorAll("iframe")].map((x) => x.getAttribute("src")),
      ).toEqual(Array(5).fill(longURL));
      expect(dom.querySelector("iframe")!.style.height).toBe("812px");
      expect(
        validateHTML(html, d).filter((i) => i.severity === "error"),
      ).toEqual([]);
    }
    expect(JSON.stringify(d.blocks)).toBe(before);
  });
  it("does not export local image data and distinguishes editor preview from export", () => {
    const d = createReport("blank"),
      b = { ...newBlock("media"), assetId: "local", alt: "Test figure" },
      assets: Asset[] = [
        {
          id: "local",
          name: "shot.png",
          type: "image",
          data: "data:image/png;base64,AAAA",
          width: 100,
          height: 280,
          caption: "",
          group: "test",
          createdAt: "",
        },
      ];
    d.blocks = [b];
    expect(exportHTML(d, assets)).not.toMatch(/src="(?:blob:|data:|file:)/);
    expect(
      validateHTML(exportHTML(d, assets), d, assets).some(
        (i) => i.code === "local-image",
      ),
    ).toBe(true);
    expect(blockHTML(b, d.theme, assets, "svg", "preview")).toContain(
      "data:image/png",
    );
    const dimensions = [b.width, b.height];
    d.blocks = updateBlock(d.blocks, b.id, (x) => ({
      ...x,
      url: longURL,
      mediaKind: "document",
    }));
    expect([d.blocks[0].width, d.blocks[0].height]).toEqual(dimensions);
    expect(
      parse(exportHTML(d, assets)).querySelector("iframe")?.getAttribute("src"),
    ).toBe(longURL);
  });
  it("supports media inside table cells and arbitrary columns without losing assets", () => {
    const table = newBlock("table"),
      media = {
        ...newBlock("media"),
        url: "https://example.org/x.png",
        alt: "Gel",
      },
      layout = newBlock("layout");
    let bs = insertBlock(
      [table, layout],
      { parent: table.id + ":1:0", index: 0 },
      media,
    );
    expect(walk(bs).find((b) => b.id === media.id)).toBeDefined();
    bs = moveBlock(bs, media.id, { parent: layout.columns![1].id, index: 0 });
    expect(walk(bs).filter((b) => b.id === media.id)).toHaveLength(1);
    expect(bs[1].columns![1].blocks[0].id).toBe(media.id);
    expect(
      moveBlock(bs, layout.id, { parent: layout.columns![0].id, index: 0 }),
    ).toEqual(bs);
  });
  it("PCR has one three-stage cycle, sloped transitions and separate final extension", () => {
    const b = newBlock("pcr"),
      svg = pcrSVG(b, themes[0]),
      dom = parse(svg);
    expect(svg).toContain("×35");
    expect(svg).toContain("Final extension");
    expect(svg).toContain("Schematic trace");
    expect(
      [...dom.querySelectorAll("text")].filter(
        (e) => e.textContent === "Denaturation",
      ),
    ).toHaveLength(1);
    const path = dom
      .querySelector('path[stroke-width="3"]')!
      .getAttribute("d")!;
    const points = [...path.matchAll(/[ML]([\d.]+) ([\d.]+)/g)].map((m) => [
      Number(m[1]),
      Number(m[2]),
    ]);
    for (let i = 1; i < points.length; i++)
      if (points[i][1] !== points[i - 1][1])
        expect(points[i][0]).not.toBe(points[i - 1][0]);
    const d = createReport("blank");
    d.blocks = [b];
    d.svgMode = "table";
    expect(exportHTML(d)).not.toContain("<svg");
    expect(exportHTML(d)).toContain("Final extension");
  });
  it("preserves arrows, editable diagram JSON, and a static export", () => {
    const b = newBlock("diagram");
    b.nodes![0].label = "Source α <material>";
    const svg = diagramSVG(b, themes[0]);
    expect(svg).toContain("marker-end=");
    expect(svg).toContain("&lt;material&gt;");
    const d = createReport("blank");
    d.blocks = [b];
    expect(
      validateReport(JSON.parse(JSON.stringify(d))).blocks[0].nodes,
    ).toEqual(b.nodes);
  });
  it("safely escapes text and attributes while retaining scientific inline spaces", () => {
    const d = createReport("blank");
    d.blocks = [
      {
        ...newBlock("paragraph"),
        html: "<p>α <strong>β</strong> <em>γ</em> H<sub>2</sub>O 10<sup>3</sup></p>",
      },
      {
        ...newBlock("media"),
        url: 'https://e.org/a.png?a=1&b="quote"',
        alt: 'A "quoted" figure',
        caption: "x < y & z",
      },
    ];
    const html = exportHTML(d);
    expect(parse(html).body.textContent).toContain("α β γ H2O 103");
    expect(parse(html).querySelector("img")?.alt).toBe('A "quoted" figure');
    expect(html).toContain("x &lt; y &amp; z");
  });
  it("preserves unknown HTML and disables active dependencies explicitly", () => {
    const original =
      '<section><p>Keep this</p><custom-figure data-x="1">Unknown evidence</custom-figure><script>alert(1)</script><img src="javascript:alert(1)" onerror="bad()"></section>';
    const d = importHTML(original);
    expect(d.originalHtml).toBe(original);
    expect(
      walk(d.blocks).some(
        (b) => b.type === "raw" && b.originalRaw?.includes("Unknown evidence"),
      ),
    ).toBe(true);
    expect(d.importNotes?.length).toBeGreaterThan(0);
    expect(exportHTML(d)).not.toMatch(/<script|onerror=|javascript:/);
    expect(exportHTML(d)).toContain("Unknown evidence");
  });
  it("rejects malformed diagram and theme attributes in JSON before rendering", () => {
    const d = createReport("blank");
    d.blocks = [newBlock("diagram")];
    d.blocks[0].nodes![0].color = 'red" onload="alert(1)';
    expect(() => validateReport(d)).toThrow("Invalid diagram node");
    d.blocks = [newBlock("pcr")];
    d.blocks[0].stages![0].temp = '98" onload="alert(1)' as unknown as number;
    expect(() => validateReport(d)).toThrow("Invalid thermocycler stage");
  });
  it("checker detects unresolved references, missing alt, CSS vars, malformed HTML and script", () => {
    const d = createReport("blank");
    d.blocks = [newBlock("media")];
    expect(
      validateHTML(exportHTML(d), d).some((i) => i.code === "placeholder"),
    ).toBe(true);
    const issues = validateHTML(
      '<div style="color:var(--x)">\n<img src="blob:test"><script>bad()</script><a href="',
    );
    expect(issues.some((i) => i.code === "newlines")).toBe(true);
    expect(issues.some((i) => i.code === "css-variable")).toBe(true);
    expect(issues.some((i) => i.code === "dependency")).toBe(true);
    expect(issues.some((i) => i.code === "malformed")).toBe(true);
    expect(issues.some((i) => i.code === "media-url")).toBe(true);
    expect(issues.some((i) => i.code === "alt")).toBe(true);
  });
  it("imports HTML clipboard images into persistent asset references", async () => {
    const assets: Asset[] = [];
    const blocks = await clipboardHTML(
      '<p>Before</p><img src="data:image/png;base64,AAAA"><p>After</p>',
      async (data, name) => {
        const a: Asset = {
          id: uid(),
          data,
          name,
          type: "image",
          width: 100,
          height: 280,
          caption: "",
          group: "",
          createdAt: "",
        };
        assets.push(a);
        return a;
      },
    );
    expect(assets).toHaveLength(1);
    expect(walk(blocks).find((b) => b.type === "media")?.assetId).toBe(
      assets[0].id,
    );
    expect(
      walk(blocks)
        .filter((b) => b.html)
        .map((b) => b.html)
        .join(""),
    ).toContain("Before");
  });
  for (const f of fs
    .readdirSync(path.join(__dirname, "fixtures"))
    .filter((f) => f.endsWith(".html"))) {
    it("round-trips HTML fixture: " + f, () => {
      const source = fs.readFileSync(
          path.join(__dirname, "fixtures", f),
          "utf8",
        ),
        d = importHTML(source, f),
        out = exportHTML(d),
        dom = parse(out),
        original = parse(source);
      const sourceURLs = [...original.querySelectorAll("img,iframe")].map((e) =>
        e.getAttribute("src"),
      );
      expect(
        [...dom.querySelectorAll("img,iframe")].map((e) =>
          e.getAttribute("src"),
        ),
      ).toEqual(sourceURLs);
      const norm = (s: string) => (s || "").replace(/\s/g, "");
      expect(norm(dom.body.textContent || "")).toContain(
        norm(original.body.textContent || ""),
      );
      expect(out).not.toMatch(/[\r\n]/);
      expect(out).not.toMatch(/<script|<style/);
      expect(
        walk(d.blocks).some((b) =>
          ["paragraph", "title", "heading", "table"].includes(b.type),
        ),
      ).toBe(true);
      const p = walk(d.blocks).find(
        (b) => b.type === "paragraph" || b.type === "title",
      )!;
      d.blocks = updateBlock(d.blocks, p.id, (b) => ({
        ...b,
        html: "Edited scientific note α",
      }));
      expect(exportHTML(d)).toContain("Edited scientific note α");
      expect(d.originalHtml).toBe(source);
    });
  }
});
