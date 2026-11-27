// Generate reviewable previews and portable JSON from the same structured editor template.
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
const temporary = resolve(".expression-export-" + process.pid + ".mjs");
try {
  const built = await build({
    stdin: {
      contents:
        "export {createReport} from './src/core/templates'; export {exportHTML} from './src/core/export';",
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
  const { createReport, exportHTML } = await import(
    pathToFileURL(temporary).href
  );
  await mkdir("public/templates", { recursive: true });
  for (const example of [false, true]) {
    const name = example
      ? "nanobody-expression-reference"
      : "nanobody-expression";
    const doc = createReport(
      example ? "nanobody-expression-example" : "nanobody-expression",
    );
    await writeFile(
      "public/templates/" + name + ".composer.json",
      JSON.stringify(
        { format: "labarchives-composer-document", document: doc, assets: [] },
        null,
        2,
      ),
    );
    const title = example
      ? "WHT3162 · reference redesign"
      : "Nanobody Expression · editable template";
    const notice = example
      ? "Reference redesign of the supplied page. The original gel and FreezerPro link still need to be added."
      : "Reusable template. Bracketed fields are for your own observations; confirm the carried-over method for each run.";
    const preview =
      '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' +
      title +
      '</title></head><body style="margin:0;background:' +
      doc.theme.background +
      ';font-family:Helvetica,Arial,sans-serif;"><header style="padding:16px 28px;background:#F5F4F0;color:#292C29;font-size:13px;line-height:1.6;border-bottom:1px solid #DBDDD5;"><strong>Design preview</strong> · ' +
      notice +
      '<br><a href="../" style="color:#496856;">Open Composer</a> · <a href="' +
      name +
      '.composer.json" download style="color:#496856;">Download editable JSON</a><span style="margin-left:12px;">In Composer: New → Nanobody Expression. This preview is not a completed LabArchives export.</span></header>' +
      exportHTML(doc) +
      "</body></html>";
    await writeFile("public/templates/" + name + ".preview.html", preview);
  }
  console.log(
    "Generated two editable expression records and two labelled design previews.",
  );
} finally {
  await rm(temporary, { force: true });
  dom.window.close();
}
