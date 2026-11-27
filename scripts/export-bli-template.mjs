// Review artifacts generated from the same BLI template and plate serializer as Composer.
import { build } from "esbuild";
import { JSDOM } from "jsdom";
import { writeFile, mkdir, rm } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
const dom = new JSDOM("");
Object.assign(globalThis, {
  window: dom.window,
  document: dom.window.document,
  DOMParser: dom.window.DOMParser,
});
const temporary = resolve(".bli-export-" + process.pid + ".mjs");
try {
  const built = await build({
    stdin: {
      contents:
        "export {createReport} from './src/core/templates'; export {exportHTML} from './src/core/export'; export {walk} from './src/core/model'; export {plateSVG} from './src/core/plates';",
      resolveDir: process.cwd(),
      loader: "ts",
    },
    bundle: true,
    platform: "node",
    format: "esm",
    packages: "external",
    write: false,
  });
  await writeFile(temporary, built.outputFiles[0].text);
  const { createReport, exportHTML, walk, plateSVG } = await import(
      pathToFileURL(temporary).href
    ),
    doc = createReport("bli");
  await mkdir("public/templates", { recursive: true });
  await writeFile(
    "public/templates/bli.composer.json",
    JSON.stringify(
      { format: "labarchives-composer-document", document: doc, assets: [] },
      null,
      2,
    ),
  );
  const preview =
    '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>BLI · Binding &amp; kinetics template</title></head><body style="margin:0;background:' +
    doc.theme.background +
    ';font-family:Helvetica,Arial,sans-serif;"><header style="padding:16px 28px;background:#F5F4F0;color:#292C29;font-size:13px;line-height:1.6;border-bottom:1px solid #DBDDD5;"><strong>BLI template preview</strong> · Experimental values and curves are intentionally blank. Column roles are editable starting suggestions.<br><a href="../" style="color:#496856;">Open Composer</a> · <a href="bli.composer.json" download style="color:#496856;">Download editable JSON</a> · <a href="bli-96-well-plate.svg" download style="color:#496856;">Download plate SVG</a><span style="margin-left:12px;">In Composer: New → BLI · Binding &amp; kinetics.</span></header>' +
    exportHTML(doc) +
    "</body></html>";
  await writeFile("public/templates/bli.preview.html", preview);
  await writeFile(
    "public/templates/bli-96-well-plate.svg",
    plateSVG(
      walk(doc.blocks).find((b) => b.type === "plate"),
      doc.theme,
    ),
  );
  console.log("Generated BLI editable JSON, preview and 96-well SVG.");
} finally {
  await rm(temporary, { force: true });
  dom.window.close();
}
