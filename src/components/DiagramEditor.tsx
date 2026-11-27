import { useCallback, useMemo, useState } from "react";
import {
  ReactFlow,
  Background,
  Controls,
  MarkerType,
  applyNodeChanges,
  addEdge,
  Handle,
  Position,
  NodeResizer,
  type Node,
  type NodeProps,
  type NodeChange,
  type Connection,
  type Edge,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import {
  Plus,
  Trash,
  AlignCenterHorizontal,
  ArrowsOutLineHorizontal,
} from "@phosphor-icons/react";
import { uid, type Block, type Theme, type DiagramNode } from "../core/model";
import { Field, Numeric } from "./UI";
function ScientificNode({ data, selected }: NodeProps) {
  return (
    <>
      <NodeResizer isVisible={selected} minWidth={90} minHeight={42} />
      <Handle type="target" position={Position.Left} />
      <div
        className={
          "scientific-node " + (data.shape === "diamond" ? "diamond" : "")
        }
        style={{
          background: String(data.color),
          borderRadius: data.shape === "rounded" ? 8 : 0,
        }}
      >
        {String(data.label)}
      </div>
      <Handle type="source" position={Position.Right} />
    </>
  );
}
const nodeTypes = { scientific: ScientificNode };
export function DiagramEditor({
  block,
  theme,
  update,
}: {
  block: Block;
  theme: Theme;
  update: (patch: Partial<Block>, key?: string) => void;
}) {
  const [selected, setSelected] = useState<string>(),
    [selectedEdge, setSelectedEdge] = useState<string>();
  const nodes = useMemo<Node[]>(
    () =>
      (block.nodes || []).map((n) => ({
        id: n.id,
        type: "scientific",
        position: { x: n.x, y: n.y },
        data: {
          label: n.label,
          shape: n.shape,
          color: n.color || theme.surface,
        },
        style: {
          width: n.width,
          height: n.height,
          color: theme.text,
          borderColor: theme.accent,
        },
        selected: n.id === selected,
      })),
    [block.nodes, theme, selected],
  );
  const edges = useMemo<Edge[]>(
    () =>
      (block.edges || []).map((e) => ({
        ...e,
        type: e.elbow ? "smoothstep" : "straight",
        markerEnd: {
          type: MarkerType.ArrowClosed,
          color: e.color || theme.accent,
        },
        style: { stroke: e.color || theme.accent, strokeWidth: e.thickness },
        labelStyle: { fill: theme.text },
        labelBgStyle: { fill: theme.surface },
      })),
    [block.edges, theme],
  );
  const onNodesChange = useCallback(
    (changes: NodeChange[]) => {
      const ns = applyNodeChanges<Node>(changes, nodes);
      if (
        changes.some((c) =>
          ["position", "dimensions", "remove"].includes(c.type),
        )
      )
        update(
          {
            nodes: ns.map((n) => {
              const old = block.nodes!.find((x) => x.id === n.id)!;
              return {
                ...old,
                x: n.position.x,
                y: n.position.y,
                width: n.measured?.width || Number(n.style?.width) || old.width,
                height:
                  n.measured?.height || Number(n.style?.height) || old.height,
              };
            }),
          },
          "diagram:" + block.id,
        );
    },
    [nodes, block, update],
  );
  const connect = (c: Connection) => {
    if (c.source && c.target)
      update({
        edges: [
          ...(block.edges || []),
          {
            id: uid(),
            source: c.source,
            target: c.target,
            label: "",
            elbow: true,
            thickness: 2,
          },
        ],
      });
  };
  const node = block.nodes?.find((n) => n.id === selected),
    edge = block.edges?.find((e) => e.id === selectedEdge);
  const patchNode = (p: Partial<DiagramNode>) =>
    update(
      {
        nodes: block.nodes?.map((n) =>
          n.id === selected ? { ...n, ...p } : n,
        ),
      },
      "node:" + selected,
    );
  return (
    <div className="diagram-editor">
      <div className="diagram-tools">
        <button
          onClick={() => {
            const id = uid();
            update({
              nodes: [
                ...(block.nodes || []),
                {
                  id,
                  label: "New step",
                  x: 100 + (block.nodes?.length || 0) * 25,
                  y: 190,
                  width: 180,
                  height: 70,
                  shape: "rounded",
                },
              ],
            });
            setSelected(id);
            setSelectedEdge(undefined);
          }}
        >
          <Plus size={16} />
          Node
        </button>
        <button
          title="Align nodes horizontally"
          onClick={() =>
            update({ nodes: block.nodes?.map((n) => ({ ...n, y: 85 })) })
          }
        >
          <AlignCenterHorizontal size={17} />
          Align
        </button>
        <button
          title="Distribute nodes"
          onClick={() =>
            update({
              nodes: block.nodes?.map((n, i) => ({ ...n, x: 30 + i * 250 })),
            })
          }
        >
          <ArrowsOutLineHorizontal size={17} />
          Distribute
        </button>
        <span>Drag between handles to connect</span>
      </div>
      <div style={{ height: block.diagramHeight || 340 }}>
        <ReactFlow
          nodes={nodes}
          edges={edges}
          nodeTypes={nodeTypes}
          onNodesChange={onNodesChange}
          onNodeClick={(_, n) => {
            setSelected(n.id);
            setSelectedEdge(undefined);
          }}
          onEdgeClick={(_, e) => {
            setSelectedEdge(e.id);
            setSelected(undefined);
          }}
          onConnect={connect}
          onEdgesDelete={(es) =>
            update({
              edges: block.edges?.filter((e) => !es.some((x) => x.id === e.id)),
            })
          }
          fitView
          minZoom={0.2}
          maxZoom={2}
          proOptions={{ hideAttribution: true }}
          deleteKeyCode={null}
        >
          <Background color={theme.border} gap={24} />
          <Controls showInteractive={false} />
        </ReactFlow>
      </div>
      {node && (
        <div className="diagram-properties" key={node.id}>
          <Field label="Node label">
            <input
              aria-label="Node label"
              value={node.label}
              onChange={(e) => patchNode({ label: e.target.value })}
            />
          </Field>
          <Field label="Shape">
            <select
              value={node.shape}
              onChange={(e) =>
                patchNode({ shape: e.target.value as DiagramNode["shape"] })
              }
            >
              <option value="rounded">Rounded</option>
              <option value="rectangle">Rectangle</option>
              <option value="diamond">Decision</option>
            </select>
          </Field>
          <Field label="Fill">
            <input
              type="color"
              value={node.color || theme.surface}
              onChange={(e) => patchNode({ color: e.target.value })}
            />
          </Field>
          <Numeric
            label="Node width"
            value={node.width}
            min={90}
            onChange={(width) => patchNode({ width })}
          />
          <Numeric
            label="Node height"
            value={node.height}
            min={42}
            onChange={(height) => patchNode({ height })}
          />
          <button
            aria-label="Delete node"
            className="icon-button danger"
            onClick={() => {
              update({
                nodes: block.nodes?.filter((n) => n.id !== node.id),
                edges: block.edges?.filter(
                  (e) => e.source !== node.id && e.target !== node.id,
                ),
              });
              setSelected(undefined);
            }}
          >
            <Trash size={18} />
          </button>
        </div>
      )}
      {edge && (
        <div className="diagram-properties" key={edge.id}>
          <Field label="Arrow label">
            <input
              value={edge.label}
              onChange={(ev) =>
                update(
                  {
                    edges: block.edges?.map((e) =>
                      e.id === edge.id ? { ...e, label: ev.target.value } : e,
                    ),
                  },
                  "edge:" + edge.id,
                )
              }
            />
          </Field>
          <Field label="Connector">
            <select
              value={edge.elbow ? "elbow" : "straight"}
              onChange={(ev) =>
                update({
                  edges: block.edges?.map((e) =>
                    e.id === edge.id
                      ? { ...e, elbow: ev.target.value === "elbow" }
                      : e,
                  ),
                })
              }
            >
              <option value="elbow">Elbow</option>
              <option value="straight">Straight</option>
            </select>
          </Field>
          <Numeric
            label="Thickness"
            value={edge.thickness}
            min={1}
            max={12}
            onChange={(thickness) =>
              update({
                edges: block.edges?.map((e) =>
                  e.id === edge.id ? { ...e, thickness } : e,
                ),
              })
            }
          />
          <Field label="Arrow colour">
            <input
              type="color"
              value={edge.color || theme.accent}
              onChange={(ev) =>
                update({
                  edges: block.edges?.map((e) =>
                    e.id === edge.id ? { ...e, color: ev.target.value } : e,
                  ),
                })
              }
            />
          </Field>
          <button
            aria-label="Delete arrow"
            className="icon-button danger"
            onClick={() => {
              update({ edges: block.edges?.filter((e) => e.id !== edge.id) });
              setSelectedEdge(undefined);
            }}
          >
            <Trash size={18} />
          </button>
        </div>
      )}
    </div>
  );
}
