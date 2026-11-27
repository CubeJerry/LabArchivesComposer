import { newBlock, uid, type Block, type Report } from "./model";
import { themes } from "./themes";
import { nanobodyExpressionBlocks } from "./nanobodyExpression";
import { bliBlocks } from "./bliTemplate";
const text = (type: Block["type"], html: string): Block => ({
  ...newBlock(type),
  html,
});
const frame = (
  title: string,
  mediaKind: "document" | "image" = "document",
): Block => ({
  ...newBlock("media"),
  title,
  mediaKind,
  height: mediaKind === "document" ? 760 : 280,
});
const section = (label: string, children: Block[]): Block => ({
  ...newBlock("section"),
  label,
  children: [text("heading", label), ...children],
});
const pair = (a: Block, b: Block): Block => ({
  ...newBlock("layout"),
  columns: [
    { id: uid(), width: 50, blocks: [a] },
    { id: uid(), width: 50, blocks: [b] },
  ],
});
export const templateInfo = [
  {
    id: "bli",
    name: "BLI · Binding & kinetics",
    description:
      "Working solutions, editable 96-well plates, sensorgrams, and binding results.",
    icon: "results",
  },
  {
    id: "nanobody-expression",
    name: "Nanobody Expression",
    description:
      "Expression conditions, recovery, gel evidence, buffers, and a dated run record.",
    icon: "expression",
  },
  {
    id: "construct",
    name: "Construct overview",
    description:
      "Source plasmids, a shared backbone, assembly, and final products.",
    icon: "construct",
  },
  {
    id: "protocol",
    name: "Experimental protocol",
    description: "Objective, parameters, reagents, method, and references.",
    icon: "protocol",
  },
  {
    id: "pcr",
    name: "PCR & molecular cloning",
    description:
      "Reaction table, editable thermocycler trace, and verification.",
    icon: "pcr",
  },
  {
    id: "results",
    name: "Experimental results",
    description: "Observations, figures, results, and interpretation.",
    icon: "results",
  },
  {
    id: "troubleshoot",
    name: "Troubleshooting record",
    description: "Problem, working hypotheses, evidence, and resolution.",
    icon: "troubleshoot",
  },
  {
    id: "milestone",
    name: "Project milestone",
    description: "Chronological experiments, validation, and final output.",
    icon: "milestone",
  },
  {
    id: "blank",
    name: "Blank report",
    description: "A clean page for a new scientific record.",
    icon: "blank",
  },
];
export function createReport(kind = "construct"): Report {
  let blocks: Block[] = [];
  const intro = (title: string, sub: string) => [
    text("title", title),
    text("subtitle", sub),
    newBlock("divider"),
  ];
  if (kind === "construct")
    blocks = [
      ...intro(
        "Construct overview",
        "Source constructs, assembly strategy, and verification.",
      ),
      section("Source constructs", [
        pair(frame("Source plasmid A"), frame("Source plasmid B")),
      ]),
      section("Shared backbone", [frame("Shared backbone")]),
      section("Assembly workflow", [newBlock("diagram")]),
      section("Final products", [
        pair(frame("Product A"), frame("Product B")),
        text(
          "note",
          "<p>Add verification evidence before recording a construct as complete.</p>",
        ),
      ]),
    ];
  if (kind === "protocol")
    blocks = [
      ...intro(
        "Experimental protocol",
        "Record the method, rationale, and deviations.",
      ),
      section("Objective", [
        text("paragraph", "<p>Describe the purpose of this experiment.</p>"),
      ]),
      section("Key parameters", [
        text(
          "measurement",
          "<p>Add the conditions and units for this experiment.</p>",
        ),
      ]),
      section("Reagents", [newBlock("table")]),
      section("Method", [newBlock("steps")]),
      section("Notes and references", [
        newBlock("note"),
        text("paragraph", "<p>Add the source protocol and relevant links.</p>"),
      ]),
    ];
  if (kind === "pcr")
    blocks = [
      ...intro(
        "PCR & molecular cloning",
        "Plan the reaction and document each verification step.",
      ),
      section("Objective", [newBlock("paragraph")]),
      section("Reaction setup", [newBlock("table")]),
      section("Thermocycler program", [
        text(
          "note",
          "<p>Editable example program. Confirm all temperatures and durations against your enzyme protocol.</p>",
        ),
        newBlock("pcr"),
      ]),
      section("Gel documentation", [frame("Gel image", "image")]),
      section("Purification and verification", [
        newBlock("steps"),
        newBlock("paragraph"),
      ]),
    ];
  if (kind === "results")
    blocks = [
      ...intro(
        "Experimental results",
        "Observations, evidence, and interpretation.",
      ),
      section("Observations", [newBlock("paragraph")]),
      section("Figures", [
        pair(frame("Figure 1", "image"), frame("Figure 2", "image")),
      ]),
      section("Results table", [
        {
          ...newBlock("table"),
          rows: [
            ["Sample", "Observation", "Measurement", "Unit"],
            ["", "", "", ""],
          ],
        },
      ]),
      section("Interpretation", [newBlock("paragraph")]),
      section("Conclusion", [
        {
          ...newBlock("note"),
          tone: "conclusion",
          html: "<p>Record the conclusion supported by these observations.</p>",
        },
      ]),
    ];
  if (kind === "troubleshoot")
    blocks = [
      ...intro(
        "Troubleshooting record",
        "Track what changed and the evidence for its effect.",
      ),
      ...[
        "Problem",
        "Suspected cause",
        "Experimental changes",
        "Evidence",
        "Result",
        "Resolution",
      ].map((label) => section(label, [newBlock("paragraph")])),
    ];
  if (kind === "milestone")
    blocks = [
      ...intro(
        "Project milestone",
        "A chronological record of the work and its validation.",
      ),
      section("Goal", [newBlock("paragraph")]),
      section("Experimental progression", [
        newBlock("diagram"),
        {
          ...newBlock("table"),
          rows: [
            ["Date", "Experiment", "Evidence", "Status"],
            ["", "", "", ""],
          ],
        },
      ]),
      section("Validation", [
        frame("Validation figure", "image"),
        newBlock("paragraph"),
      ]),
      section("Final output", [
        frame("Final construct"),
        newBlock("paragraph"),
      ]),
    ];
  if (kind === "bli") blocks = bliBlocks();
  if (kind === "blank")
    blocks = [text("title", "Untitled report"), newBlock("paragraph")];
  if (kind === "nanobody-expression" || kind === "nanobody-expression-example")
    blocks = nanobodyExpressionBlocks(kind === "nanobody-expression-example");
  return {
    version: 1,
    ...(kind === "canvas"
      ? {
          canvas: {
            width: 1200,
            height: 1600,
            grid: true,
            snap: true,
            exportMode: "positioned" as const,
          },
        }
      : {}),
    id: uid(),
    name:
      kind === "canvas"
        ? "Untitled canvas"
        : kind === "nanobody-expression-example"
          ? "WHT3162 · expression reference redesign"
          : templateInfo.find((x) => x.id === kind)?.name || "Untitled report",
    theme: structuredClone(themes[0]),
    blocks,
    updatedAt: new Date().toISOString(),
    compatibility: true,
    svgMode: "svg",
  };
}
