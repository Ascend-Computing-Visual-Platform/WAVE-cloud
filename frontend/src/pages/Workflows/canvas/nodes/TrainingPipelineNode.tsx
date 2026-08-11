import { Handle, Position, type Node, type NodeProps } from "@xyflow/react";
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { cn } from "@/lib/utils";
import { useWorkflowStore } from "@/stores/workflowStore";
import { useTrainCanvasStore } from "@/stores/trainCanvasStore";
import type { RFNodeData } from "@/types/workflow";
import type { TrainPipelineSpec, PipelineVersion } from "@/types/trainPipeline";
import { TrainBlockCard } from "@/pages/Workflows/training-canvas/nodes/TrainBlockNode";
import { TrainPipelineEditorOverlay } from "./TrainPipelineEditorOverlay";

const HANDLE_CLASS =
  "react-flow__handle nodrag nopan !h-5 !w-5 !border !border-border !bg-card";

function tryParseSpec(raw: string): TrainPipelineSpec | null {
  if (!raw?.trim()) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (
      typeof parsed === "object" &&
      parsed !== null &&
      "version" in parsed &&
      "nodes" in parsed &&
      "edges" in parsed
    ) {
      return parsed as TrainPipelineSpec;
    }
    return null;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Architecture block list preview — renders blocks at their original positions
// ---------------------------------------------------------------------------

const BLOCK_W = 260;
const BLOCK_H = 72;

function PipelineBlockList({ spec }: { spec: TrainPipelineSpec }) {
  const nodes = spec.nodes;
  const edges = spec.edges;

  if (nodes.length === 0) return null;

  // Find bounding box of original positions
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const n of nodes) {
    if (n.position.x < minX) minX = n.position.x;
    if (n.position.y < minY) minY = n.position.y;
    if (n.position.x + BLOCK_W > maxX) maxX = n.position.x + BLOCK_W;
    if (n.position.y + BLOCK_H > maxY) maxY = n.position.y + BLOCK_H;
  }

  const pad = 20;
  const handleOH = 10;
  const w = maxX - minX + pad * 2;
  const h = maxY - minY + pad * 2 + handleOH * 2;
  const ox = pad - minX;
  const oy = pad - minY + handleOH;

  // Compute edge endpoints (bottom of source → top of target)
  const nodeCenterX = new Map(nodes.map((n) => [n.id, n.position.x + BLOCK_W / 2]));
  const nodeBottomY = new Map(nodes.map((n) => [n.id, n.position.y + BLOCK_H]));
  const nodeTopY = new Map(nodes.map((n) => [n.id, n.position.y]));

  return (
    <div className="relative overflow-visible" style={{ width: w, height: h }}>
      <svg
        className="absolute top-0 left-0 pointer-events-none"
        width={w} height={h} viewBox={`0 0 ${w} ${h}`}
      >
        {edges.map((e) => {
          const sx = nodeCenterX.get(e.source);
          const tx = nodeCenterX.get(e.target);
          const sy = nodeBottomY.get(e.source);
          const ty = nodeTopY.get(e.target);
          if (sx == null || tx == null || sy == null || ty == null) return null;
          return (
            <line
              key={e.id}
              x1={sx + ox} y1={sy + oy}
              x2={tx + ox} y2={ty + oy}
              stroke="var(--border)"
              strokeWidth={1.5}
              strokeDasharray="4 3"
            />
          );
        })}
      </svg>

      {nodes.map((n) => (
        <div
          key={n.id}
          className="absolute"
          style={{ left: n.position.x + ox, top: n.position.y + oy }}
        >
          <TrainBlockCard data={n.data} />
        </div>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Main node component
// ---------------------------------------------------------------------------

function TrainingPipelineNodeComponent(props: NodeProps<Node<RFNodeData>>) {
  const { id, data, selected } = props;
  const [editing, setEditing] = useState(false);
  const [versionOpen, setVersionOpen] = useState(false);
  const versionRef = useRef<HTMLDivElement>(null);

  const inputs = (data.inputs ?? {}) as Record<string, string>;
  const rawSpec = inputs.pipeline_spec ?? inputs.config ?? "";
  const spec = useMemo(() => tryParseSpec(rawSpec), [rawSpec]);

  // Saved versions from the train canvas store
  const allVersions = useTrainCanvasStore((s) => s.versions);

  // Versions matching the current architecture name
  const matchingVersions = useMemo(() => {
    if (!spec) return [];
    return allVersions
      .filter((v) => v.spec.name === spec.name)
      .sort((a, b) => new Date(b.savedAt).getTime() - new Date(a.savedAt).getTime());
  }, [allVersions, spec]);

  // All unique architecture names from saved versions (for "no spec yet" picker)
  const savedArchitectureNames = useMemo(() => {
    const names = new Set(allVersions.map((v) => v.spec.name).filter(Boolean));
    return [...names].sort();
  }, [allVersions]);

  // Close version dropdown on outside click
  useEffect(() => {
    if (!versionOpen) return;
    function handleClick(e: MouseEvent) {
      if (versionRef.current && !versionRef.current.contains(e.target as HTMLElement)) {
        setVersionOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, [versionOpen]);

  /** Write a spec into this node's inputs. */
  const applySpec = useCallback(
    (newSpec: TrainPipelineSpec) => {
      const { nodes, edges, syncFromFlow } = useWorkflowStore.getState();
      const updated = nodes.map((n) =>
        n.id === id
          ? {
              ...n,
              data: {
                ...n.data,
                inputs: { ...(n.data.inputs as Record<string, unknown>), pipeline_spec: JSON.stringify(newSpec) },
              },
            }
          : n,
      );
      syncFromFlow(updated, edges);
    },
    [id],
  );

  /** Pick a saved version and apply it. */
  const handlePickVersion = useCallback(
    (version: PipelineVersion) => {
      applySpec(version.spec);
      setVersionOpen(false);
    },
    [applySpec],
  );

  /** Create a fresh architecture and open the editor. */
  const handleNewArchitecture = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation();
      const name = `Architecture ${allVersions.length + 1}`;
      useTrainCanvasStore.getState().loadSpec({
        version: "1.0",
        name,
        nodes: [],
        edges: [],
      });
      setEditing(true);
      setVersionOpen(false);
    },
    [allVersions.length],
  );

  const handleEdit = useCallback((e: React.MouseEvent) => {
    e.stopPropagation();
    if (spec) {
      useTrainCanvasStore.getState().loadSpec(spec);
    }
    setEditing(true);
  }, [spec]);

  const handleSave = useCallback(() => {
    const savedSpec = useTrainCanvasStore.getState().toSpec();
    // Also persist as a version so it shows up in the picker
    useTrainCanvasStore.getState().saveVersion();
    applySpec(savedSpec);
    setEditing(false);
  }, [applySpec]);

  const handleCancel = useCallback(() => {
    setEditing(false);
  }, []);

  // Determine the "current version label" for display
  const currentVersionLabel = useMemo(() => {
    if (!spec) return null;
    // Try to match against saved versions
    const match = matchingVersions.find(
      (v) => v.spec.nodes.length === spec.nodes.length &&
             v.spec.edges.length === spec.edges.length,
    );
    return match?.label ?? null;
  }, [spec, matchingVersions]);

  const hasVersions = allVersions.length > 0;
  const hasMatchingVersions = matchingVersions.length > 0;

  return (
    <>
      {/* Portal the overlay to document.body so it isn't clipped by the node bounds */}
      {editing
        ? createPortal(
            <TrainPipelineEditorOverlay
              pipelineName={spec?.name ?? "Training Architecture"}
              onSave={handleSave}
              onCancel={handleCancel}
            />,
            document.body,
          )
        : null}

      <Handle type="target" position={Position.Top} className={HANDLE_CLASS} />

      <div
        className={cn(
          "flex flex-col rounded-xl min-w-[300px]",
          "border-2 border-dashed",
          selected
            ? "border-primary bg-card shadow-md"
            : "border-[var(--outline-variant)] bg-card/60 hover:border-muted-foreground/30",
        )}
      >
        {/* Header */}
        <div className="flex items-center gap-2 px-3 py-2.5 border-b border-dashed border-[var(--divider)]/40">
          <div className="flex size-6 items-center justify-center rounded bg-purple-100 dark:bg-purple-900/30 text-purple-600 text-xs">
            <i className="far fa-graduation-cap" aria-hidden />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
              Training Architecture
            </div>
            <div className="truncate text-sm font-semibold text-foreground">
              {spec?.name ?? data.label ?? "Training Architecture"}
            </div>
          </div>
          {spec ? (
            <span className="shrink-0 rounded-full bg-green-100 dark:bg-green-900/30 px-1.5 py-0.5 text-[10px] font-medium text-green-700 dark:text-green-400">
              {spec.nodes.length} blocks
            </span>
          ) : null}
        </div>

        {/* Version selector + edit row */}
        <div className="flex items-center gap-2 px-3 pt-2.5">
          {/* Version dropdown */}
          <div ref={versionRef} className="relative flex-1 min-w-0">
            <button
              type="button"
              className="flex w-full items-center gap-1.5 rounded-md border border-[var(--outline-variant)] bg-[var(--surface-container)] px-2 py-1 text-xs text-foreground hover:bg-muted transition-colors"
              onClick={(e) => {
                e.stopPropagation();
                setVersionOpen((v) => !v);
              }}
            >
              <i className="far fa-code-branch text-[10px] text-muted-foreground shrink-0" aria-hidden />
              <span className="truncate flex-1 text-left">
                {spec
                  ? currentVersionLabel ?? spec.name
                  : "Select an architecture…"}
              </span>
              <i
                className={cn(
                  "far fa-chevron-down text-[10px] text-muted-foreground shrink-0 transition-transform",
                  versionOpen && "rotate-180",
                )}
                aria-hidden
              />
            </button>

            {versionOpen ? (
              <div className="absolute left-0 right-0 top-full z-50 mt-1 max-h-[180px] overflow-auto rounded-md border border-[var(--outline-variant)] bg-card shadow-lg">
                {/* "New architecture" option */}
                <button
                  type="button"
                  className="flex w-full items-center gap-2 px-2.5 py-1.5 text-xs text-left hover:bg-primary/10 transition-colors border-b border-[var(--divider)]/40"
                  onClick={handleNewArchitecture}
                >
                  <i className="far fa-plus text-[10px] text-primary" aria-hidden />
                  <span className="text-primary font-medium">New architecture…</span>
                </button>

                {/* Matching versions */}
                {hasMatchingVersions
                  ? matchingVersions.map((v) => (
                      <button
                        key={v.id}
                        type="button"
                        className="flex w-full items-center gap-2 px-2.5 py-1.5 text-xs text-left hover:bg-muted transition-colors"
                        onClick={(e) => {
                          e.stopPropagation();
                          handlePickVersion(v);
                        }}
                      >
                        <i className="far fa-clock-rotate-left text-[10px] text-muted-foreground shrink-0" aria-hidden />
                        <span className="truncate flex-1">{v.label}</span>
                        <span className="shrink-0 text-[10px] text-muted-foreground">
                          {v.spec.nodes.length}b
                        </span>
                      </button>
                    ))
                  : savedArchitectureNames.length > 0
                    ? savedArchitectureNames.map((name) => {
                        const latest = allVersions
                          .filter((v) => v.spec.name === name)
                          .sort((a, b) => new Date(b.savedAt).getTime() - new Date(a.savedAt).getTime())[0];
                        if (!latest) return null;
                        return (
                          <button
                            key={name}
                            type="button"
                            className="flex w-full items-center gap-2 px-2.5 py-1.5 text-xs text-left hover:bg-muted transition-colors"
                            onClick={(e) => {
                              e.stopPropagation();
                              handlePickVersion(latest);
                            }}
                          >
                            <i className="far fa-diagram-project text-[10px] text-muted-foreground shrink-0" aria-hidden />
                            <span className="truncate flex-1">{name}</span>
                            <span className="shrink-0 text-[10px] text-muted-foreground">
                              {latest.spec.nodes.length}b
                            </span>
                          </button>
                        );
                      })
                    : null}

                {!hasMatchingVersions && savedArchitectureNames.length === 0 ? (
                  <p className="px-2.5 py-3 text-center text-[11px] text-muted-foreground">
                    No saved architectures yet
                  </p>
                ) : null}
              </div>
            ) : null}
          </div>

          {/* Edit button */}
          <button
            type="button"
            className="flex shrink-0 items-center gap-1 rounded-md border border-[var(--outline-variant)] bg-[var(--surface-container)] px-2 py-1 text-xs text-foreground hover:bg-muted transition-colors"
            onClick={handleEdit}
          >
            <i className="far fa-pen-to-square text-[10px]" aria-hidden />
            Edit
          </button>
        </div>

        {/* Mini preview */}
        <div className="px-3 pt-2 pb-3">
          {spec ? (
            <PipelineBlockList spec={spec} />
          ) : (
            <div className="flex flex-col items-center justify-center gap-2 py-6 text-center">
              <i className="far fa-diagram-project text-2xl text-muted-foreground opacity-40" aria-hidden />
              <p className="text-xs text-muted-foreground">
                {hasVersions
                  ? "Select an architecture version above"
                  : "Click Edit to create a new architecture"}
              </p>
            </div>
          )}
        </div>
      </div>

      <Handle type="source" position={Position.Bottom} className={HANDLE_CLASS} />
    </>
  );
}

export const TrainingPipelineNode = memo(
  TrainingPipelineNodeComponent,
  (prev, next) => prev.id === next.id && prev.selected === next.selected && prev.data === next.data,
);
