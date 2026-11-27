import { newBlock, uid, type Block } from "./model";

/**
 * Nanobody run record: identity → recovery → evidence → chronology → method.
 * Hallmark · pre-emit critique: P4 H4 E3 S5 R5 V4.
 * Uses the active report theme; no private scientific data in the blank template.
 * Reference example is transcribed from the user-supplied screenshot, not a new result.
 */
const text = (type: Block["type"], html: string, label?: string): Block => ({
  ...newBlock(type),
  html,
  label,
});
const section = (label: string, blocks: Block[]): Block => ({
  ...newBlock("section"),
  label,
  children: [text("heading", label), ...blocks],
});
const table = (label: string, rows: string[][], widths: number[]): Block => ({
  ...newBlock("table"),
  label,
  rows,
  columnWidths: widths,
  header: true,
  cellPadding: 11,
  borderMode: "rows",
  style: { fontSize: 14 },
});
const columns = (
  label: string,
  left: Block[],
  right: Block[],
  ratio = 56,
): Block => ({
  ...newBlock("layout"),
  label,
  columns: [
    { id: uid(), width: ratio, blocks: left },
    { id: uid(), width: 100 - ratio, blocks: right },
  ],
});
const steps = (label: string, items: string[]): Block =>
  text(
    "steps",
    "<ol>" + items.map((s) => "<li>" + s + "</li>").join("") + "</ol>",
    label,
  );
const subheading = (title: string): Block => ({
  ...text("heading", title),
  level: 3,
  style: { fontSize: 18 },
});

export function nanobodyExpressionBlocks(example = false): Block[] {
  const value = (recorded: string, placeholder = "[Record]") =>
    example ? recorded : placeholder;
  const sourceNote = example
    ? "<p><strong>Reference redesign.</strong> Values and method text are transcribed from the supplied WHT3162 page. This is an example, not a new experimental record. The original gel file and FreezerPro URL were not supplied; their locations remain explicit placeholders.</p>"
    : "<p><strong>Run record.</strong> Replace bracketed fields with your observations. The method below is carried over from your supplied expression page; confirm it against the protocol used for this run and record any changes.</p>";
  const laneRows = example
    ? [
        ["Lane", "Sample"],
        ["1", "M/Ladder"],
        ["2", "P. E #1"],
        ["3", "P. E #2"],
        ["4", "P. E #3"],
        ["5", "blank"],
        ["6", "Ni FT"],
        ["7", "Ni Elution"],
        ["8", "[Unassigned in source]"],
        ["9", "[Unassigned in source]"],
        ["10", "[Unassigned in source]"],
      ]
    : [
        ["Lane", "Sample / fraction"],
        ["1", "[Ladder]"],
        ["2", "[Periplasmic extract]"],
        ["3", "[Flow-through]"],
        ["4", "[Wash]"],
        ["5", "[Eluate]"],
      ];
  const gel: Block = {
    ...newBlock("media"),
    label: "Expression and purification gel",
    title: "SDS-PAGE · expression & purification",
    mediaKind: "image",
    height: 400,
    fit: "contain",
    lockRatio: true,
    alt: "SDS-PAGE gel showing nanobody expression and purification fractions",
    caption: example
      ? "Source figure: “Lynn WHT3162 (500mL Expression): Periplasmic Extract & 5mL HisExcel”. Date: 10/7/2026. The supplied screenshot ends partway through the gel; insert the original image before interpreting the result."
      : "Figure 1. [Construct / run ID], [date]. [Gel type, loading amounts, reducing conditions, fractions and observations]. Match every lane to the key.",
  };
  const blocks: Block[] = [
    text("title", "Nanobody expression & purification"),
    text(
      "subtitle",
      value(
        "LangyaV · LayV-EphB2Nb4 · WHT3162 · 6–13 July 2026",
        "[Construct name] · [WHT / construct ID] · [Run dates]",
      ),
    ),
    text("note", sourceNote, "About this record"),
    text(
      "measurement",
      example
        ? "<p><strong>Recovered protein: 2,160 µg</strong> &nbsp;·&nbsp; 2 mg/mL in 1,080 µL &nbsp;·&nbsp; 1 × DPBS</p>"
        : "<p><strong>Recovered protein: [Yield] µg</strong> &nbsp;·&nbsp; [Concentration] mg/mL in [Volume] µL &nbsp;·&nbsp; [Final buffer]</p>",
      "Recovery at a glance",
    ),
    section("Run overview", [
      columns(
        "Construct and expression conditions",
        [
          table(
            "Construct identity",
            [
              ["Construct", "Identity"],
              ["WHT / construct ID", value("3162")],
              ["Nanobody name", value("LayV-EphB2Nb4")],
              ["Project / target", value("LangyaV")],
              ["Host strain", value("WK6")],
              ["Molecular weight (kDa)", value("13.694")],
              [
                "Extinction coefficient",
                value("1.574; units not stated in source", "[Value and units]"),
              ],
              [
                "Plasmid / map record",
                value("WHT3162_LayV-EphB2Nb4_pMES4", "[Plasmid name / ID]"),
              ],
            ],
            [40, 60],
          ),
          text(
            "paragraph",
            example
              ? "<p><strong>FreezerPro plasmid map:</strong> WHT3162_LayV-EphB2Nb4_pMES4. [Add original FreezerPro hyperlink; the screenshot does not reveal its destination.]</p>"
              : "<p><strong>Plasmid map / FreezerPro:</strong> [Add record name and link.]</p>",
            "Plasmid map link",
          ),
        ],
        [
          table(
            "Expression conditions",
            [
              ["Parameter", "Recorded condition"],
              ["Culture volume", value("500 mL")],
              ["Medium", value("TB")],
              ["OD<sub>600</sub> at induction", value("0.7")],
              ["IPTG (final)", value("1 mM")],
              ["Expression temperature", value("28 °C")],
              ["Expression duration", value("Overnight, 9–10 July 2026")],
              ["Pellet mass", value("17 g")],
              [
                "Purification column",
                value(
                  "5 mL His Excel (run summary)",
                  "[Column type and bed volume]",
                ),
              ],
            ],
            [52, 48],
          ),
        ],
      ),
    ]),
    section("Recovery & sample inventory", [
      table(
        "Yield summary",
        [
          [
            "Purification date",
            "Concentration (mg/mL)",
            "Final volume (µL)",
            "Yield (µg)",
          ],
          [value("13 July 2026"), value("2"), value("1080"), value("2160")],
        ],
        [25, 25, 25, 25],
      ),
      table(
        "Aliquot inventory",
        [
          ["Buffer", "Aliquots", "Storage location / temperature"],
          [
            value("1 × DPBS"),
            value("4 × 0.5 mg; 1 × 0.14 mg", "[Number × amount / volume]"),
            "[Record storage details]",
          ],
        ],
        [23, 37, 40],
      ),
      ...(example
        ? [
            text(
              "caption",
              "<p>The stated aliquots total 2.14 mg; the stated yield is 2.16 mg. Both values are retained. Confirm whether the 0.02 mg difference reflects rounding or unaliquoted material.</p>",
              "Inventory reconciliation",
            ),
          ]
        : []),
    ]),
    section("Gel evidence & interpretation", [
      columns(
        "Gel and lane assignments",
        [gel],
        [
          table("SDS-PAGE lane key", laneRows, [22, 78]),
          text(
            "paragraph",
            example
              ? "<p><strong>Expected size:</strong> 13.694 kDa from the protein record.</p>"
              : "<p><strong>Expected size:</strong> [Theoretical molecular weight] kDa.</p>",
            "Expected protein size",
          ),
          text(
            "paragraph",
            "<p><strong>Observation:</strong> [Record band position, fractions, contaminants and any limitations.]</p>",
            "Gel observations",
          ),
        ],
        65,
      ),
      text(
        "caption",
        example
          ? "<p>Periplasmic-extract sample preparation recorded in the source: 10 µL PE + 10 µL loading dye (red).</p>"
          : "<p><strong>Sample preparation:</strong> [Record fraction volume, loading dye, dilution and treatment.] Reference page: 10 µL PE + 10 µL loading dye (red).</p>",
        "Gel sample preparation",
      ),
      {
        ...text(
          "note",
          "<p><strong>Interpretation / next step:</strong> [State what the evidence supports and any follow-up required. Record purity only if measured.]</p>",
          "Evidence-based interpretation",
        ),
        tone: "conclusion",
      },
    ]),
    section("Run chronology", [
      table(
        "Dated experimental record",
        [
          ["Stage", "Date / time", "Record"],
          [
            "Transformation",
            value("6 July 2026"),
            value(
              "LayV WHT3162 transformed into WK6 cells",
              "[Construct, host and transformation record]",
            ),
          ],
          [
            "Plates",
            value("7 July 2026"),
            value("Plates taken out", "[Colony / plate observations]"),
          ],
          [
            "Induction",
            value("9 July 2026"),
            value(
              "500 mL TB; 1 mM IPTG at OD600 = 0.7",
              "[Culture, OD600, inducer and final concentration]",
            ),
          ],
          [
            "Expression",
            value("9–10 July 2026"),
            value(
              "Overnight at 28 °C",
              "[Temperature, duration and shaking speed]",
            ),
          ],
          [
            "Periplasmic extraction",
            value("10 July 2026"),
            value(
              "Periplasmic extracts harvested",
              "[Harvest and extraction observations]",
            ),
          ],
          [
            "Nickel purification",
            value("10–13 July 2026"),
            value(
              "5 mL His Excel; final yield recorded 13 July",
              "[Column, fractions and recovery]",
            ),
          ],
        ],
        [24, 24, 52],
      ),
    ]),
    section("Buffers & media", [
      table(
        "Buffer compositions from the supplied method",
        [
          ["Solution", "Composition recorded in the source"],
          [
            "Periplasmic extraction buffer",
            "20% w/v sucrose; 5 mM imidazole, pH 7.5; 150 mM NaCl; DPBS",
          ],
          [
            "Nickel buffer A · equilibration / binding",
            "5 mM imidazole, pH 7.5; 100 mM NaCl; DPBS",
          ],
          [
            "Nickel buffer B · elution",
            "400 mM imidazole, pH 7.5; 100 mM NaCl; DPBS",
          ],
          [
            "Nickel column cleaning buffer",
            "600 mM imidazole, pH 7.5; 100 mM NaCl; DPBS (see source discrepancy below)",
          ],
          [
            "1 × TB · recipe for 1 L",
            "450 mL of 2 × Terrific Broth + 100 mL of 10 × TB salts + MQ water to 1 L",
          ],
        ],
        [33, 67],
      ),
      text(
        "paragraph",
        "<p><strong>Preparation record:</strong> [Buffer batch IDs, preparation dates and deviations.]</p>",
        "Buffer preparation record",
      ),
    ]),
    section("Method & deviations", [
      text(
        "caption",
        "<p>Reference method transcribed from the supplied page. The run overview records what was actually done. Keep changes and their rationale with the corresponding stage.</p>",
        "Method provenance",
      ),
      subheading("Induction of WK6 cells"),
      steps("WK6 induction method", [
        "Inoculate a single colony from the plate into 5 mL of 2YT supplemented with 100 µg/mL carbenicillin and 2% (w/v) glucose. Grow overnight at 37 °C, 180 rpm.",
        "Inoculate a 1/100 dilution of the overnight culture into 250 mL of 1 × Terrific Broth supplemented with 100 µg/mL carbenicillin and 0.1% (w/v) glucose.",
        "Grow to OD<sub>600</sub> = 0.7 (approximately 2–3 h), then induce with 1 mM IPTG final concentration. Incubate overnight at 28 °C, 180 rpm.",
      ]),
      text(
        "paragraph",
        "<p><strong>Induction deviations:</strong> " +
          (example
            ? "The run summary records 500 mL; the reference method describes a 250 mL culture. [Record vessel allocation and any other changes.]"
            : "[Record actual culture scale, vessels and any changes.]") +
          "</p>",
        "Induction deviations",
      ),
      subheading("Periplasmic extraction of nanobodies"),
      steps("Periplasmic extraction method", [
        "Harvest cells by centrifugation at 5,000 × g for 10 min.",
        "Weigh the cell pellet.",
        "Resuspend the pellet in 1 × DPBS, 20% w/v sucrose, 5 mM imidazole, pH 7.5, and 150 mM NaCl, at 20 mL per 4 g of cell wet weight.",
        "Incubate the cells on ice for 15 min.",
        "Add EDTA to a final concentration of 5 mM.",
        "Incubate on ice for 20 min.",
        "For nickel-affinity purification, add MgCl<sub>2</sub> to a final concentration of 20 mM to prevent EDTA chelation.",
        "Pellet the suspension at (1) 30,000 × g for 30 min in centrifuge tubes with screw caps, or (2) 10,000 × g for 45 min in blue-capped 50 mL Falcon tubes.",
        "Collect the supernatant containing the periplasmic extract. Filter the periplasmic supernatant for storage / post-spin. The extract may be frozen at −20 °C.",
        "Source thaw instruction: “When ready, thaw at 37 °C for 30 min and on ice until thawed.” [Confirm the intended sequence before using this instruction.]",
      ]),
      text(
        "paragraph",
        "<p><strong>Extraction deviations:</strong> [Actual resuspension volume, centrifugation option, storage and changes.]</p>",
        "Extraction deviations",
      ),
      subheading("Nickel purification"),
      steps("Nickel purification method", [
        "Using the peristaltic pump, equilibrate a prepacked 1 mL HisTrap Excel column (Cytiva Cat. #17371205) with 5–10 CV of nickel binding buffer. [Confirm column size for this run; the supplied run summary specifies 5 mL.]",
        "Load the 0.22 µm-filtered periplasmic extract onto the column.",
        "Wash with 10 CV of binding buffer.",
        "Remove the column from the peristaltic pump and elute by syringe with 10–15 CV of elution buffer. Check with a Bradford assay to ensure the elution volume is sufficient to elute all bound nanobody.",
        "Run SDS-PAGE of nickel input, nickel flow-through, nickel wash and nickel eluate. The source method gives a typical nanobody size of 14–16 kDa; use the construct-specific molecular weight for interpretation.",
        "Concentrate the nickel eluate using a 3 kDa MWCO concentrator and exchange into 1 × DPBS.",
      ]),
      text(
        "paragraph",
        "<p><strong>Column care recorded in the source:</strong> After use, wash with (a) 5–10 CV of 600 mM imidazole, 1 M NaCl, DPBS; (b) 5–10 CV MQ water; (c) 5–10 CV 20% ethanol. Store at 4 °C.</p>",
        "Column cleaning and storage",
      ),
      text(
        "paragraph",
        "<p><strong>Purification deviations:</strong> [Actual column / bed volume, fraction volumes, assay, concentration and buffer exchange details.]</p>",
        "Purification deviations",
      ),
    ]),
    section("Checks & linked records", [
      {
        ...text(
          "note",
          "<p><strong>Resolve source inconsistencies:</strong> The supplied run summary and gel label specify a 5 mL His Excel column; the reference method specifies a 1 mL HisTrap Excel column. The cleaning-buffer list gives 100 mM NaCl; the column-care note gives 1 M NaCl. The thaw wording is ambiguous. These have been retained, not reconciled. Confirm and record the conditions actually used.</p>",
          "Source details to confirm",
        ),
        tone: "warning",
      },
      table(
        "References and follow-up",
        [
          ["Record", "Link / note"],
          ["Approved protocol / version", "[Add protocol link and revision]"],
          ["Original gel / raw data", "[Add LabArchives record link]"],
          ["FreezerPro / sample storage", "[Add record link]"],
          ["Follow-up experiments", "[Add linked record or next action]"],
        ],
        [35, 65],
      ),
    ]),
  ];
  return blocks;
}
