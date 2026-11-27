# Composer editor guide

## Use the editor

1. Select New and choose a starting template, or use Open / import for an existing HTML report or Composer JSON backup.
2. Click text to edit it. Use the formatting toolbar for emphasis, scientific symbols, subscripts, superscripts, alignment, and links.
3. Add content from Insert. Drag block handles in the canvas or outline, use move-up/down controls, or choose a destination under Properties → Organization.
4. Paste a screenshot directly into the canvas, drag a file onto it, or choose a local image. Local assets are stored in IndexedDB and included in JSON backups.
5. Select an image to reveal four resize handles. Properties includes dimensions, alignment, aspect lock, fit mode, border, title, alt text, and caption.
6. Draw frame lets you create an empty image or document region. Paste the complete LabArchives doc/view URL in Properties; query parameters are preserved. Document frames inserted from the library default to 760 px high.
7. Click a diagram to edit nodes and arrows. Connect the right handle of one node to the left handle of another. Select an arrow for its label, colour, thickness, and routing.
8. Select a PCR trace to edit its stages, temperatures, duration labels, and cycle count. It shows one representative cycle and a separate final extension. Ramps are schematic, not quantitative.
9. Export opens the rendered preview, HTML, compatibility results, and original/current comparison for imported reports. Copy for LabArchives always produces a single flattened fragment, without Markdown or application controls.

On a narrow screen, use the outline button to open the sidebar and the gear button beside zoom to open Properties. Desktop or tablet is recommended for complex diagram work.

## Blank canvas: compose your own layout

Choose **New blank canvas** in the sidebar, or **New → Blank canvas**. New browser workspaces also start with an empty canvas. Existing reports are preserved.

- Drag text, image frames, document viewers, tables, and other elements from Insert onto the canvas. Clicking an Insert item also works on touch devices.
- Select an object and drag it to position it. Corner and edge handles resize it. Double-click a text box or choose Edit content to type and use the rich-text toolbar.
- The drawing toolbar creates text boxes, media rectangles, rectangles, rounded rectangles, ellipses, diamonds, lines, arrows, and elbow arrows by click-dragging.
- Draw an arrow from one object to another, or connect the dots on their edges. These connectors follow their objects when moved or resized. Free lines remain independently positioned objects.
- Properties provides exact X/Y coordinates, width, height, alignment, layer ordering, and drag/resize locking. Shapes have editable labels, fill, stroke, dash treatment, and line thickness. Connected lines have labels, routing, and arrowhead controls.
- Select the empty canvas to edit artboard dimensions, grid visibility, snapping, and export layout. Fit shows the artboard at the available width; zoom allows closer editing.
- Paste local screenshots and assign hosted media URLs through the same publishing checklist. Their artboard placement stays intact.
- Save and reopen, undo/redo, themes, and JSON backups retain canvas coordinates and editable shapes/connections.

Free arrangement exports use positioned inline HTML, ordinary image/iframe elements, and static SVG. They have a fixed artboard width and may need horizontal scrolling. **Positioning has not been verified in the actual LabArchives renderer.** A compatibility notice is always shown. Canvas settings → Reading order offers a simpler export that reflows elements top-to-bottom and describes connections in text; it intentionally does not preserve overlapping placement. Traditional report mode continues to use table-based columns.

Use Composer JSON for a fully editable canvas backup. Importing spatial HTML reconstructs content in document flow and explicitly warns about the change; the original HTML remains available for comparison.

## Move and resize elements

- Hover over or select a report block to reveal its labelled **Move** grip. Drag it onto the upper or lower half of another block; the insertion line shows where it will land. The outline still supports reordering and moving between groups.
- Select a plate, table, text block, diagram or layout to reveal a right-edge resize grip and bottom corner handles. Drag to change its width. Text reflows and plate maps keep their proportions. Arrow keys on a focused grip adjust the width; Shift makes larger steps.
- **Properties → Display size** provides pixels/percent, alignment, and **Compact / Full width** presets. Report widths persist through autosave, JSON backup, theme changes and inline HTML export. Images retain their own width/height controls and now have larger corner handles.
- Plates without an explicitly chosen width now display at **560 px**, constrained to their available column. Existing explicit sizes are kept. The old 650 px minimum SVG width is removed, so plates can shrink inside narrow columns. Use **Edit wells** for a readable spreadsheet when the map is small.
- On a blank canvas, the selected object's labelled **Move** grip and larger resize handles remain available while editing. Locked objects remain protected. Newly inserted plate objects start at 600 × 660 px instead of 1040 × 900 px. Free-canvas geometry is still handled separately from report widths.

## Spreadsheet-style tables

- Click a cell to select it. Drag across cells or Shift-click to select a rectangle. Shift + arrow keys extend the selection; row numbers and column letters select entire rows or columns.
- Use **Rows above / below** and **Columns left / right** beside the table, in Properties, or through right-click. A multi-row or multi-column selection inserts the same number of rows or columns. The right-click menu and Properties can also delete selected rows or columns. Undo restores deleted content.
- Ctrl/Cmd+C, X and V copy, cut and paste cell ranges. Clipboard output includes TSV and an HTML table. Paste from Excel or Google Sheets fills existing cells from the selection's top-left corner and grows the table as needed. One pasted value fills the whole selected rectangle.
- Double-click or press F2 to edit inside a cell; typing in selection mode replaces its text. Ordinary text paste while editing inserts at the caret. Tab and Enter move between cells, and Tab at the final cell adds a row. Shift+Enter inside an edited cell inserts a line break.
- Embedded tabs, quoted text, line breaks, empty cells and scientific symbols are preserved. Merged clipboard cells are expanded to normal cells with a visible notice. Pasting more than 50,000 destination cells is rejected with an explanation, never silently truncated.
- Figure blocks inside cells move with inserted rows and columns. Cell copy, cut, clear and paste operate on text and inline formatting; embedded figures stay separate and are not included in the cell clipboard. A clipboard table containing images or nested tables is explicitly rejected rather than partially imported.

Selection outlines, letter/number gutters and controls are editor-only. LabArchives export remains a plain inline-styled HTML table. Formula strings are text; there is no spreadsheet calculation engine.

## BLI template and editable 96-well plates

Choose **New → BLI · Binding & kinetics**. The template follows the supplied BLI page's information structure: run and instrument details, analyte/ligand preparation, concentration series, three plate maps (primary, negative controls, replicate), sensorgram images, kinetic/affinity results and next steps. Historical sample identities and results are not copied into a new record. Suggested column roles are explicitly labelled and editable; all well values start empty.

- Choose **Edit wells** on a plate for an 8 × 12 spreadsheet with A–H row labels and 1–12 column labels. Paste rectangular Excel/Sheets data, select ranges, fill a selection with one value, copy, cut, clear, undo and redo. Unlike ordinary tables, a plate never expands: pastes beyond H12 are rejected without changing it. An empty value is distinct from `0`.
- On the map, drag or Shift-click a rectangular range. Apply a colour group from the toolbar, or set the selected value/group through Properties. Change each column label, units, caption, legend name and colour in Properties. Colour assignments remain with the wells when text values are pasted or cleared.
- Duplicate a plate for additional runs or insert a fresh one with **Insert → 96-well plate**, including on a blank canvas. Each plate is independently editable and persists in browser saves and Composer JSON.
- Plate maps export as self-contained inline SVG and need no image hosting. Long labels are abbreviated in the visible map, retain their complete SVG titles, and automatically add an exact assignment table to HTML export. Properties can include the table for every plate; **Export → Diagrams → Accessible HTML tables** replaces the SVG with the table.
- Curve images use the ordinary resizable media frames and media publishing checklist. Paste local figures immediately, then upload to LabArchives and assign hosted URLs before final HTML export. Pasting a screenshot while a well is selected inserts a separate figure block, not an image inside the plate.

The tables record preparation and fitted results; they do not calculate dilutions or fit sensorgrams. Use JSON to preserve the native editable plate model. Reimported HTML/SVG retains the diagram as preserved content rather than reconstructing well controls.

[Design preview](https://cubejerry.github.io/LabArchivesComposer/templates/bli.preview.html) · [Editable backup](https://cubejerry.github.io/LabArchivesComposer/templates/bli.composer.json) · [Standalone map](https://cubejerry.github.io/LabArchivesComposer/templates/bli-96-well-plate.svg). Regenerate with `node scripts/export-bli-template.mjs`.

## Nanobody Expression template

Choose **New → Nanobody Expression**. The editable record puts construct identity and expression conditions beside each other, keeps recovery and aliquots in short tables, pairs a large gel frame with its lane key, then follows with chronology, buffers, the full method and deviations. All content uses ordinary blocks and table-based export; this template does not depend on free-canvas positioning.

The blank template leaves experimental dates, measurements, identities and outcomes as bracketed fields. Its method is transcribed from the supplied expression page, so confirm it against the protocol used for a new run. The separate **Open WHT3162 reference redesign** button shows the supplied example values and preserves source discrepancies instead of silently correcting them. Neither version assigns a purity estimate or invents an interpretation.

The screenshot cuts off the gel and does not expose the FreezerPro link destination. Insert the original gel and assign its LabArchives URL before final export; add the original record hyperlink through the text editor. The reference example also flags the 1 mL / 5 mL column descriptions, 100 mM / 1 M cleaning-buffer NaCl, ambiguous thaw instruction, and aliquot/yield difference.

`public/templates/` contains editable JSON backups and labelled HTML design previews for both versions. These previews have a deliberate unresolved gel frame and are not completed LabArchives exports. Regenerate them with `node scripts/export-expression-templates.mjs` after changing template content.

## Images and LabArchives publishing

Images can be pasted and edited immediately. The Export → Publish media checklist handles the required publishing step when the report is ready:

1. Download pending originals together as a ZIP, or download an individual image. Extract the ZIP before uploading.
2. Open the correct regional LabArchives site and upload the images to the target notebook as attachments. If a screenshot is still on the clipboard, it can instead be pasted into a LabArchives Rich Text entry.
3. Open the uploaded media and copy its direct image address or complete `/doc/view/` URL, including all query parameters. Paste the URL into the matching checklist row and select Save URL.
4. Document-viewer URLs automatically select iframe mode. Other image endpoints can be explicitly set to Image.

The checklist groups shared library assets. Assigning one URL updates reused references across reports, while preserving local originals, captions, dimensions, and positions. Deliberate frame-specific overrides remain independent. Local files never leave Composer automatically.

Both final HTML copy and download are blocked until media references and other compatibility errors are resolved. Save editable draft downloads a complete JSON document including its local images, so unfinished reports remain portable. The advanced HTML inspection view is still available for debugging.

LabArchives HTTPS hosting is required by default for images and viewers. Export → Publish media → Publishing settings contains an explicit external-hosting exception for a report. It does not permit local, blob, or base64 references. Ordinary reference hyperlinks do not require LabArchives hosting. Imported reports keep their sources and can be reviewed rather than silently rewritten.

“URL assigned” is a local syntax/host check, not a guarantee of access or permanence. Notebook permissions, changed files, expiring external URLs, and embedding restrictions still matter. Confirm the final entry in the target notebook. No notebook credentials, automatic uploads, or backend connection are implemented.

Optional Copy image in the publishing checklist and Properties supports PNG where the browser permits it. Cross-application clipboard permissions and the actual LabArchives paste interaction have not been tested in this environment.

## Documents and backup

Autosave, named documents, duplicate, rename, delete, undo/redo, reusable templates, custom themes, and reusable media are implemented locally.

- Documents → Back up workspace includes all reports, images, themes, and templates.
- Help → Download document JSON includes the current report and its images.
- Open / import restores either JSON format.
- Save or wait for “Saved in this browser” before closing.
- There is no cloud synchronization or LabArchives account/API connection. Clearing browser site data removes local documents.

The public import tests use synthetic examples.

## Import fidelity

Headings, rich text, basic data tables, styled panels, images, iframes, nested layouts, and merged table cells become structured editable content. Scientific table styling is normalized to the report theme. Complex table layouts retain native table structure.

Unrecognized elements and imported SVG become identifiable preserved components with an Advanced inspector. The original document and original component sources remain in the JSON. Scripts, event handlers, and external stylesheet dependencies are disabled. Imported SVG is preserved as a vector, not automatically reverse-engineered into editable diagram nodes.

The comparison view renders a sanitized original alongside the current export. It does not establish pixel-perfect import fidelity.

## Compatibility contract

Default output:

- One uninterrupted HTML fragment.
- Literal inline CSS; no CSS variables, stylesheets, framework classes, scripts, head, or external frontend dependencies.
- Full-width outer container with max-width:none.
- Table-based multi-column layouts.
- Escaped scientific text and full media URLs.
- Static SVG diagrams, with an HTML table alternative.
- Explicit notices for missing or local-only media.

Standard download mode permits readable formatting and the configured content width. Copy for LabArchives still applies the compatibility contract.

HTML downloads include a UTF-8 signature so scientific characters render correctly when opened as local files.

## Architecture

- src/core/model.ts — typed blocks, document tree operations, immutable movement and duplication.
- src/core/themes.ts and templates.ts — theme tokens, imported-colour remapping, report templates.
- src/core/storage.ts and useWorkspace.ts — persistence, autosave, document registry, undo/redo.
- src/core/import.ts — structural HTML import, clipboard images, JSON validation.
- src/core/export.ts — framework-independent serializer and compatibility checker.
- src/core/freeform.ts — canvas geometry, shapes, connectors, drawing, and placement.
- src/components/FreeCanvas.tsx and CanvasInspector.tsx — the spatial editor and its controls.
- src/core/media.ts — media publishing policy, grouped references, source assignment, and original-image upload archives.
- src/core/security.ts — sanitization, URL handling, escaping, whitespace handling.
- src/core/diagrams.ts — static SVG rendering for workflow and PCR diagrams.
- src/components/ — canvas, rich text, diagram editor, outline, contextual inspector, media library, and dialogs.

The persistence module can be replaced by a cloud adapter without replacing the schema or exporter.

## Editing dimensions and matching media frames

Numeric properties keep what you type while editing, including an empty field or a value temporarily below its minimum. Press Enter, Tab, or click elsewhere to apply; Escape restores the previous value. Limits apply only when committing, and an empty field restores its saved value. Ctrl/Cmd+S also commits the focused number before saving. This behavior applies to report properties, canvas dimensions, diagram controls, theme settings, and media-library sizes.

Select an image or document frame, choose another frame under **Match size to**, then click **Match width & height**. On the blank canvas this copies the outer box dimensions while preserving position. In report mode it matches the image/viewer height and fixes both widths in pixels, so unequal column percentages do not produce unequal sizes. Titles and captions remain outside that image/viewer height. If the selected column or canvas position cannot fit the requested size, the inspector explains what needs more room instead of silently clipping the match. Matching is one undoable action and preserves URLs, captions, assets, and location. Normal report max-width behavior still keeps figures within their available column on smaller displays.

## Validation and limitations

The automated suite includes HTML import fixtures. Tests cover text and URL retention, dimensions, merged cells, schemas, media persistence, simulated clipboard file insertion, resize and draw gestures, movement into a column, focused rich-text undo, themes, static diagrams, PCR traces, flattened clipboard export, media publishing and persistence, shared-asset reuse, upload ZIP byte fidelity, URL policy exceptions, and final export blocking.

These are unit and DOM integration tests using jsdom and fake IndexedDB. The build also passes TypeScript and Vite production compilation.

Real OS clipboard permissions, cross-browser drag behaviour, and authenticated LabArchives iframe display depend on the browser and notebook permissions. No actual LabArchives notebook round-trip was performed. Test exports in the target notebook before relying on fidelity.

Report-mode drawing places media in the document flow or a chosen column. Blank canvas mode supports independent, overlapping elements and a separate positioned export. Diagram objects remain editable within diagram blocks as well. Zoom and column sizing are visual editor features; narrow screens use a simplified stacked view. Arbitrary unsupported HTML remains an Advanced component.
