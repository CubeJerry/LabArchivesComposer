import { useState } from "react";
import { useDraggable, useDroppable } from "@dnd-kit/core";
import {
  CaretRight,
  CaretDown,
  Plus,
  TextT,
  TextHOne,
  TextHTwo,
  Paragraph,
  Table,
  ImageSquare,
  FileText,
  Columns,
  FlowArrow,
  Thermometer,
  Note,
  Minus,
  ListBullets,
  FolderSimple,
  DotsSixVertical,
  Flask,
  ClockCounterClockwise,
  Books,
  Rectangle,
  Circle,
  Diamond,
  ArrowRight,
  LineSegment,
} from "@phosphor-icons/react";
import {
  newBlock,
  blockLabel,
  type Block,
  type Report,
  type BlockType,
  type ShapeKind,
} from "../core/model";
import { CANVAS_DRAG_TYPE } from "../core/freeform";
export const blockLibrary: {
  category: string;
  items: {
    type: BlockType;
    title: string;
    description: string;
    icon: typeof TextT;
    kind?: "document" | "image";
    shape?: ShapeKind;
  }[];
}[] = [
  {
    category: "Write",
    items: [
      {
        type: "title",
        title: "Document title",
        description: "Main report title",
        icon: TextHOne,
      },
      {
        type: "heading",
        title: "Section heading",
        description: "Build a clear hierarchy",
        icon: TextHTwo,
      },
      {
        type: "paragraph",
        title: "Text",
        description: "Rich text and scientific symbols",
        icon: Paragraph,
      },
      {
        type: "steps",
        title: "Method steps",
        description: "Numbered experimental steps",
        icon: ListBullets,
      },
      {
        type: "note",
        title: "Note or conclusion",
        description: "Highlight an important point",
        icon: Note,
      },
      {
        type: "measurement",
        title: "Measurement",
        description: "Emphasize a value and unit",
        icon: Flask,
      },
      {
        type: "caption",
        title: "Figure caption",
        description: "Describe your evidence",
        icon: TextT,
      },
    ],
  },
  {
    category: "Data & figures",
    items: [
      {
        type: "table",
        title: "Scientific table",
        description: "Reagents, reactions, or results",
        icon: Table,
      },
      {
        type: "plate",
        title: "96-well plate",
        description: "Editable well map and SVG export",
        icon: Table,
      },
      {
        type: "media",
        kind: "image",
        title: "Image frame",
        description: "Paste, upload, or link a figure",
        icon: ImageSquare,
      },
      {
        type: "media",
        kind: "document",
        title: "Document viewer",
        description: "Embed a LabArchives gene file",
        icon: FileText,
      },
      {
        type: "diagram",
        title: "Workflow diagram",
        description: "Editable nodes and arrows",
        icon: FlowArrow,
      },
      {
        type: "pcr",
        title: "PCR thermocycler",
        description: "One cycle, sloped ramps",
        icon: Thermometer,
      },
    ],
  },
  {
    category: "Draw",
    items: [
      {
        type: "shape",
        shape: "rectangle",
        title: "Rectangle",
        description: "A resizable diagram shape",
        icon: Rectangle,
      },
      {
        type: "shape",
        shape: "ellipse",
        title: "Ellipse",
        description: "A circular or oval node",
        icon: Circle,
      },
      {
        type: "shape",
        shape: "diamond",
        title: "Decision diamond",
        description: "Branch your diagram",
        icon: Diamond,
      },
      {
        type: "shape",
        shape: "line",
        title: "Line",
        description: "Draw and resize a line",
        icon: LineSegment,
      },
      {
        type: "shape",
        shape: "arrow",
        title: "Arrow",
        description: "Indicate direction",
        icon: ArrowRight,
      },
    ],
  },
  {
    category: "Arrange",
    items: [
      {
        type: "layout",
        title: "Two columns",
        description: "Side-by-side content",
        icon: Columns,
      },
      {
        type: "section",
        title: "Section group",
        description: "Keep related blocks together",
        icon: FolderSimple,
      },
      {
        type: "divider",
        title: "Section divider",
        description: "A quiet horizontal rule",
        icon: Minus,
      },
    ],
  },
];
const icons: Partial<Record<BlockType, typeof TextT>> = {
  title: TextHOne,
  heading: TextHTwo,
  paragraph: TextT,
  layout: Columns,
  media: ImageSquare,
  table: Table,
  plate: Table,
  diagram: FlowArrow,
  pcr: Thermometer,
  section: FolderSimple,
  container: FolderSimple,
  note: Note,
};
function OutlineRow({
  b,
  depth,
  index,
  parent,
  selected,
  select,
  collapse,
}: {
  b: Block;
  depth: number;
  index: number;
  parent: string;
  selected: string | null;
  select: (id: string) => void;
  collapse: (id: string) => void;
}) {
  const { attributes, listeners, setNodeRef } = useDraggable({
    id: "outline:" + b.id,
    data: { blockId: b.id },
  });
  const drop = useDroppable({
    id: "outline-drop:" + b.id,
    data: { target: { parent, index } },
  });
  const children = !!b.children?.length || !!b.columns?.length;
  const Icon = icons[b.type] || TextT;
  return (
    <div ref={drop.setNodeRef}>
      <div
        className={
          "outline-row " +
          (selected === b.id ? "active " : "") +
          (drop.isOver ? "drop-before" : "")
        }
        style={{ paddingLeft: 12 + Math.min(depth, 5) * 14 }}
        ref={setNodeRef}
      >
        <button
          {...attributes}
          {...listeners}
          className="outline-drag"
          aria-label={"Drag " + blockLabel(b)}
        >
          <DotsSixVertical size={13} />
        </button>
        {children ? (
          <button
            className="outline-collapse"
            aria-label={(b.collapsed ? "Expand " : "Collapse ") + blockLabel(b)}
            onClick={() => collapse(b.id)}
          >
            {b.collapsed ? <CaretRight size={12} /> : <CaretDown size={12} />}
          </button>
        ) : (
          <Icon className="outline-icon" size={15} />
        )}
        <button className="outline-label" onClick={() => select(b.id)}>
          {blockLabel(b)}
        </button>
      </div>
      {!b.collapsed && (
        <>
          {b.children?.map((c, i) => (
            <OutlineRow
              key={c.id}
              b={c}
              depth={depth + 1}
              index={i}
              parent={b.id}
              selected={selected}
              select={select}
              collapse={collapse}
            />
          ))}
          {b.columns?.map((c, i) => (
            <div key={c.id}>
              <div
                className="outline-column"
                style={{ paddingLeft: 30 + depth * 14 }}
              >
                Column {i + 1}
              </div>
              {c.blocks.map((x, j) => (
                <OutlineRow
                  key={x.id}
                  b={x}
                  depth={depth + 2}
                  index={j}
                  parent={c.id}
                  selected={selected}
                  select={select}
                  collapse={collapse}
                />
              ))}
            </div>
          ))}
        </>
      )}
    </div>
  );
}
export function Sidebar({
  doc,
  selected,
  select,
  insert,
  collapse,
  onDocuments,
  onMedia,
  onNew,
  onCanvas,
  tab,
  setTab,
}: {
  doc: Report;
  selected: string | null;
  select: (id: string) => void;
  insert: (b: Block) => void;
  collapse: (id: string) => void;
  onDocuments: () => void;
  onMedia: () => void;
  onNew: () => void;
  onCanvas?: () => void;
  tab: string;
  setTab: (t: string) => void;
}) {
  const [query, setQuery] = useState("");
  return (
    <aside className="sidebar panel">
      <div className="workspace-heading">
        <span className="workspace-mark">
          <Flask size={18} />
        </span>
        <div>
          <strong>My workspace</strong>
          <span>Scientific reports</span>
        </div>
        <button
          className="icon-button"
          aria-label="New document"
          onClick={onNew}
        >
          <Plus size={18} />
        </button>
      </div>
      <div className="workspace-links">
        <button onClick={onDocuments}>
          <Books size={17} />
          Documents
        </button>
        <button onClick={onMedia}>
          <ImageSquare size={17} />
          Media library
        </button>
      </div>
      <button className="new-canvas-link" onClick={onCanvas}>
        <Plus size={15} />
        New blank canvas
      </button>
      <div className="panel-tabs">
        <button
          className={tab === "outline" ? "active" : ""}
          onClick={() => setTab("outline")}
        >
          {doc.canvas ? "Layers" : "Outline"}
        </button>
        <button
          className={tab === "insert" ? "active" : ""}
          onClick={() => setTab("insert")}
        >
          <Plus size={13} />
          Insert
        </button>
      </div>
      <div className="sidebar-scroll">
        {tab === "outline" ? (
          <>
            <div className="outline-document">{doc.name}</div>
            {doc.blocks.map((b, i) => (
              <OutlineRow
                key={b.id}
                b={b}
                index={i}
                parent="root"
                depth={0}
                selected={selected}
                select={select}
                collapse={collapse}
              />
            ))}
            <button
              className="sidebar-add"
              onClick={() =>
                doc.canvas ? setTab("insert") : insert(newBlock("section"))
              }
            >
              <Plus size={16} />
              {doc.canvas ? "Add an element" : "Add section"}
            </button>
            <div className="sidebar-help">
              {doc.canvas
                ? "Drag elements onto the canvas. Select an object to resize or style it."
                : "Drag a block to reorder. Select it to edit its properties."}
            </div>
          </>
        ) : (
          <div className="block-library">
            <input
              className="search-input"
              aria-label="Search blocks"
              placeholder="Find a block…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            {blockLibrary.map((group) => (
              <div key={group.category}>
                <div className="section-label">{group.category}</div>
                {group.items
                  .filter((item) =>
                    (item.title + " " + item.description)
                      .toLowerCase()
                      .includes(query.toLowerCase()),
                  )
                  .map((item) => (
                    <button
                      key={item.title}
                      className="insert-item"
                      draggable={!!doc.canvas}
                      onDragStart={(e) => {
                        e.dataTransfer.setData(
                          CANVAS_DRAG_TYPE,
                          JSON.stringify({
                            type: item.type,
                            kind: item.kind,
                            shape: item.shape,
                          }),
                        );
                        e.dataTransfer.effectAllowed = "copy";
                      }}
                      onClick={() => {
                        const b = newBlock(item.type);
                        if (item.shape)
                          b.shape = { kind: item.shape, thickness: 2 };
                        if (item.kind) {
                          b.mediaKind = item.kind;
                          if (item.kind === "document") b.height = 760;
                        }
                        insert(b);
                      }}
                    >
                      <item.icon size={21} weight="light" />
                      <span>
                        <strong>{item.title}</strong>
                        <small>{item.description}</small>
                      </span>
                    </button>
                  ))}
              </div>
            ))}
          </div>
        )}
      </div>
      <div className="panel-footer">
        <ClockCounterClockwise size={15} />
        <span>Saved on this device</span>
      </div>
    </aside>
  );
}
