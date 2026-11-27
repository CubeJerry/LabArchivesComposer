import { newBlock, uid, type Block } from "./model";

// Structure follows the supplied BLI record. Historical sample identities,
// concentrations, fitted constants and binding calls are intentionally blank.
const text = (type: Block["type"], html: string, label?: string): Block => ({
  ...newBlock(type),
  html,
  label,
});
const table = (label: string, rows: string[][], widths?: number[]): Block => ({
  ...newBlock("table"),
  label,
  rows,
  columnWidths: widths || Array(rows[0].length).fill(100 / rows[0].length),
  cellPadding: 10,
  borderMode: "rows",
  style: { fontSize: 13 },
});
const section = (label: string, children: Block[]): Block => ({
  ...newBlock("section"),
  label,
  children: [text("heading", label), ...children],
});
const pair = (label: string, left: Block[], right: Block[]): Block => ({
  ...newBlock("layout"),
  label,
  columns: [
    { id: uid(), width: 50, blocks: left },
    { id: uid(), width: 50, blocks: right },
  ],
});
function plate(title: string, control = false): Block {
  const b = newBlock("plate"),
    roles = control
      ? [
          "buffer",
          "",
          "control",
          "control",
          "",
          "",
          "",
          "",
          "buffer",
          "analyte",
          "regeneration",
          "buffer",
        ]
      : [
          "buffer",
          "ligand",
          "ligand",
          "ligand",
          "ligand",
          "ligand",
          "ligand",
          "ligand",
          "buffer",
          "analyte",
          "regeneration",
          "buffer",
        ];
  b.title = title;
  b.label = title;
  b.plate!.columns = control
    ? [
        "Buffer",
        "",
        "Control 1",
        "Control 2",
        "",
        "",
        "",
        "",
        "Buffer",
        "Analyte",
        "Regen.",
        "Buffer",
      ]
    : [
        "Buffer",
        "Ligand 1",
        "Ligand 2",
        "Ligand 3",
        "Ligand 4",
        "Ligand 5",
        "Ligand 6",
        "Ligand 7",
        "Buffer",
        "Analyte",
        "Regen.",
        "Buffer",
      ];
  for (let r = 0; r < 8; r++)
    for (let c = 0; c < 12; c++)
      if (roles[c]) b.plate!.assignments[r + ":" + c] = roles[c];
  b.plate!.groups = b.plate!.groups.map((g) =>
    g.id === "control" ? { ...g, label: "Negative control" } : g,
  );
  b.plate!.unit =
    "[Record the value and unit used in each column: e.g. nM, µg/mL, buffer name.]";
  b.caption =
    "Suggested column roles follow the supplied record. Confirm the assignments and enter every well value for this run. Empty means unrecorded; enter 0 explicitly for a zero-concentration well.";
  return b;
}
const curve = (title: string, caption: string): Block => ({
  ...newBlock("media"),
  label: title,
  title,
  mediaKind: "image",
  height: 360,
  lockRatio: true,
  fit: "contain",
  alt: title + " showing BLI response versus time",
  caption,
});
export function bliBlocks(): Block[] {
  return [
    text("title", "Biolayer interferometry"),
    text("subtitle", "[Target / project] · [Run ID] · [Date]"),
    text(
      "paragraph",
      "<p><strong>Question:</strong> [State the binding comparison or affinity question for this experiment.]</p>",
      "Experimental question",
    ),
    section("01 · Run overview", [
      pair(
        "Run identity and assay settings",
        [
          table(
            "Run record",
            [
              ["Record", "Details"],
              ["Experiment / notebook ID", "[Record]"],
              ["Operator & date", "[Record]"],
              ["Target / analyte", "[Identity and batch]"],
              ["Ligands / sample set", "[Sample IDs and batches]"],
              [
                "Instrument & method file",
                "[Instrument, software and linked method]",
              ],
              ["Raw data location", "[Add the LabArchives record link]"],
            ],
            [38, 62],
          ),
        ],
        [
          table(
            "Assay settings",
            [
              ["Parameter", "Recorded setting"],
              ["Biosensor / lot", "[Type and lot]"],
              ["Loading target / achieved (nm)", "[Record]"],
              ["Assay buffer", "[Composition / batch]"],
              ["Temperature / shaking", "[Record with units]"],
              ["Well volume (µL)", "[Record]"],
              ["Reference / negative control", "[Identity and well locations]"],
              ["Replicate design", "[Technical / independent; number]"],
            ],
            [48, 52],
          ),
        ],
      ),
      table(
        "Acquisition sequence",
        [
          [
            "Step",
            "Source wells / column",
            "Duration (s)",
            "Recorded condition / note",
          ],
          ["Baseline", "[Wells]", "", ""],
          ["Loading", "[Wells]", "", ""],
          ["Second baseline", "[Wells]", "", ""],
          ["Association", "[Wells]", "", ""],
          ["Dissociation", "[Wells]", "", ""],
          ["Regeneration, if used", "[Wells]", "", ""],
        ],
        [24, 24, 18, 34],
      ),
    ]),
    section("02 · Working solutions", [
      table("Analyte preparation", [
        [
          "Protein / batch",
          "Stock (mg/mL)",
          "MW (kDa)",
          "Stock (nM)",
          "Working (nM)",
          "Dilution factor",
          "Final (µL)",
          "Stock (µL)",
          "Buffer (µL)",
        ],
        ["[Analyte ID]", "", "", "", "", "", "", "", ""],
      ]),
      table("Ligand and control preparation", [
        [
          "Sample / batch",
          "Stock (mg/mL)",
          "MW (kDa)",
          "Working (µg/mL)",
          "Dilution factor",
          "Final (µL)",
          "Stock (µL)",
          "Buffer (µL)",
        ],
        ["[Ligand 1]", "", "", "", "", "", "", ""],
        ["[Ligand 2]", "", "", "", "", "", "", ""],
        ["[Negative control]", "", "", "", "", "", "", ""],
      ]),
      table(
        "Analyte series and references",
        [
          [
            "Series / sample ID",
            "Concentration",
            "Unit",
            "Plate / wells",
            "Replicate / purpose",
          ],
          ["", "", "", "", ""],
          ["", "", "", "", ""],
          ["", "", "", "", ""],
          ["", "", "", "", ""],
        ],
        [25, 16, 12, 22, 25],
      ),
      text(
        "caption",
        "<p>Record the units explicitly. These are editable record tables; dilution values are not calculated automatically. Add rows or paste your preparation worksheet.</p>",
        "Preparation table guidance",
      ),
    ]),
    section("03 · Plate layouts", [
      text(
        "paragraph",
        "<p>Use the map to review the run; choose <strong>Edit wells</strong> to paste or edit an 8 × 12 range. Column roles below are starting suggestions from the supplied record, not measured values. Rename, recolour, duplicate or remove plates as needed.</p>",
        "Plate layout guidance",
      ),
      plate("Plate 1 · Primary samples"),
      plate("Plate 2 · Negative controls", true),
      plate("Plate 3 · Replicate"),
    ]),
    section("04 · Sensorgrams & fit evidence", [
      table(
        "Analysis record",
        [
          ["Analysis setting", "Recorded choice"],
          [
            "Reference subtraction",
            "[Reference wells / sensors; describe any double referencing]",
          ],
          ["Baseline alignment / correction", "[Record]"],
          ["Fit model and scope", "[Model; global / local; fitting intervals]"],
          ["Software / analysis version", "[Record and link analysis file]"],
          [
            "Exclusions / limitations",
            "[Excluded wells, sensors or curves, with reasons]",
          ],
        ],
        [33, 67],
      ),
      pair(
        "Primary sensorgram figures",
        [
          curve(
            "Sensorgrams · sample / set 1",
            "Figure 1. [Sample IDs, concentration series with units, plate/well mapping, legend, fit overlay and observations.]",
          ),
        ],
        [
          curve(
            "Sensorgrams · sample / set 2",
            "Figure 2. [Sample IDs, concentration series with units, plate/well mapping, legend, fit overlay and observations.]",
          ),
        ],
      ),
      pair(
        "Control and replicate figures",
        [
          curve(
            "Control sensorgrams",
            "Figure 3. [Negative control and reference traces; sample IDs, wells, processing and observations.]",
          ),
        ],
        [
          curve(
            "Replicate / fit residuals",
            "Figure 4. [Replicate comparison or residuals; matching samples, units and observations.]",
          ),
        ],
      ),
      text(
        "caption",
        "<p>Paste curve images into these frames, or assign their hosted LabArchives URLs. Duplicate a frame for more samples. Keep axis labels and concentration legends visible; local images need a hosted reference before export.</p>",
        "Curve figure guidance",
      ),
    ]),
    section("05 · Binding results", [
      table(
        "Kinetic and affinity results",
        [
          [
            "Sample / replicate",
            "K<sub>D</sub> (nM)",
            "k<sub>a</sub> (M<sup>−1</sup> s<sup>−1</sup>)",
            "k<sub>d</sub> (s<sup>−1</sup>)",
            "χ²",
            "R²",
            "Binding call / caveat",
          ],
          ["[Sample 1]", "", "", "", "", "", ""],
          ["[Sample 2]", "", "", "", "", "", ""],
          ["[Negative control]", "", "", "", "", "", ""],
        ],
        [22, 13, 16, 13, 9, 9, 18],
      ),
      text(
        "caption",
        "<p>State the uncertainty convention and any scale factors in the headings. Distinguish “not analysed”, “not determinable” and “no binding detected”; an empty cell is not a zero. Do not infer a binding call from a missing fit.</p>",
        "Result reporting notes",
      ),
      table(
        "Sample decisions",
        [
          ["Sample / set", "Observation / interpretation", "Next step"],
          ["[Sample ID]", "[Evidence and limitations]", "[Record]"],
        ],
        [24, 48, 28],
      ),
      {
        ...text(
          "note",
          "<p><strong>Conclusion:</strong> [Summarise what the traces, controls and replicate agreement support. Record candidates for follow-up and the reason for each decision.]</p>",
          "Run conclusion",
        ),
        tone: "conclusion",
      },
    ]),
    section("06 · Linked records & deviations", [
      table(
        "Data and provenance",
        [
          ["Record", "Link / note"],
          ["Raw acquisition files", "[LabArchives link]"],
          ["Analysis project / fitted data", "[LabArchives link]"],
          ["Original curve figures", "[LabArchives links]"],
          ["Approved method / version", "[Protocol link and version]"],
          [
            "Sample preparation / inventory",
            "[Linked expression or purification record]",
          ],
          ["Deviations / next experiment", "[Record and link]"],
        ],
        [34, 66],
      ),
    ]),
  ];
}
