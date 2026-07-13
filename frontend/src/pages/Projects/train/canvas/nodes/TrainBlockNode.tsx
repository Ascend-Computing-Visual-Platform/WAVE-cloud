import { Handle, Position, type Node, type NodeProps } from "@xyflow/react";
import { memo, useCallback, useMemo, useState } from "react";
import { cn } from "@/lib/utils";
import { useTrainCanvasStore } from "@/stores/trainCanvasStore";
import type { TrainNodeData, TrainBlockField } from "@/types/trainPipeline";
import { getTrainBlock, getCategoryMeta } from "../trainBlockRegistry";
import "./train-block-node.css";

const HANDLE_CLASS =
  "!h-5 !w-5 !border !border-border !bg-card";

/** Map category → CSS variable suffix used by .train-block-node.{suffix} */
const CATEGORY_CSS_CLASS: Record<string, string> = {
  data_layer:          "teal",
  model_architecture:  "purple",
  loss_functions:      "orange",
  optimizer_scheduler: "blue",
  training_control:    "green",
};

/** Standalone block card — pixel-identical to collapsed TrainBlockNode. */
export function TrainBlockCard({ data }: { data: TrainNodeData }) {
  const blockDef = getTrainBlock(data.blockType);
  const meta = getCategoryMeta(data.category);
  const colorSuffix = CATEGORY_CSS_CLASS[data.category] ?? "";
  const hasFields = (blockDef?.fields.length ?? 0) > 0;

  return (
    <>
      {/* Handle dots — match react-flow__handle exactly, sit on node edges */}
      <div className="react-flow__handle nodrag nopan !h-5 !w-5 !border !border-border !bg-card absolute -top-2.5 left-1/2 -translate-x-1/2" />
      <div className="react-flow__handle nodrag nopan !h-5 !w-5 !border !border-border !bg-card absolute -bottom-2.5 left-1/2 -translate-x-1/2" />

      <div
        className={cn(
          "train-block-node group relative w-[260px] overflow-visible selected",
          colorSuffix,
        )}
      >
        <div className="trainAccent transition-opacity" aria-hidden />

        <div className="trainCard flex flex-col overflow-visible rounded-r-lg border-l-0 p-3 transition-colors selected">
          <div className="flex w-full items-center justify-between gap-3">
            <div className="flex min-w-0 flex-1 items-center gap-3">
              <div className="trainBlockIcon">
                <i className={blockDef?.icon ?? meta?.icon} aria-hidden />
              </div>
              <div className="min-w-0 flex-1">
                <div className="truncate text-[11px] capitalize text-muted-foreground">
                  {meta?.title ?? data.category}
                </div>
                <div className="mt-0.5 truncate text-sm font-medium text-foreground">
                  {data.label}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              {hasFields && (
                <i className="far text-xs text-muted-foreground transition-transform fa-chevron-down" aria-hidden />
              )}
            </div>
          </div>
        </div>
      </div>
    </>
  );
}

function FieldRow({
  field,
  value,
  onChange,
}: {
  field: TrainBlockField;
  value: unknown;
  onChange: (name: string, value: unknown) => void;
}) {
  if (field.kind === "toggle") {
    const checked = Boolean(value ?? false);
    return (
      <label className="flex items-center gap-2 text-xs cursor-pointer py-0.5">
        <input
          type="checkbox"
          checked={checked}
          onChange={(e) => onChange(field.name, e.target.checked)}
          className="size-3.5 rounded accent-primary"
        />
        <span className="text-foreground">{field.label}</span>
      </label>
    );
  }

  if (field.kind === "subgroup") return null;

  const val = typeof value === "string" || typeof value === "number" || typeof value === "boolean"
    ? String(value)
    : "";

  const inputCls =
    "h-8 rounded-full border border-[var(--outline-variant)] bg-[var(--surface-container)] px-3 text-xs text-foreground placeholder:text-xs placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary";

  if (field.kind === "select") {
    return (
      <div className="flex flex-col gap-1">
        <label className="text-[10px] font-medium text-muted-foreground uppercase tracking-wide">
          {field.label}
        </label>
        <select
          value={val}
          onChange={(e) => onChange(field.name, e.target.value)}
          className={inputCls}
        >
          {field.options.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
      </div>
    );
  }

  if (field.kind === "number") {
    return (
      <div className="flex flex-col gap-1">
        <label className="text-[10px] font-medium text-muted-foreground uppercase tracking-wide">
          {field.label}
        </label>
        <input
          type="number"
          value={val}
          min={field.min}
          max={field.max}
          step={field.step}
          placeholder={field.label}
          onChange={(e) => onChange(field.name, e.target.value === "" ? "" : Number(e.target.value))}
          className={inputCls}
        />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-1">
      <label className="text-[10px] font-medium text-muted-foreground uppercase tracking-wide">
        {field.label}
      </label>
      <input
        type="text"
        value={val}
        placeholder={field.placeholder ?? field.label}
        onChange={(e) => onChange(field.name, e.target.value)}
        className={inputCls}
      />
    </div>
  );
}

function TrainBlockNodeComponent(props: NodeProps<Node<TrainNodeData>>) {
  const { id, data, selected } = props;
  const [expanded, setExpanded] = useState(false);

  const blockDef = useMemo(() => getTrainBlock(data.blockType), [data.blockType]);
  const meta = getCategoryMeta(data.category);
  const config = useMemo(() => data.config ?? {}, [data.config]);
  const colorSuffix = CATEGORY_CSS_CLASS[data.category] ?? "";

  const updateNodeData = useTrainCanvasStore((s) => s.updateNodeData);
  const deleteNode = useTrainCanvasStore((s) => s.deleteNode);

  const handleConfigChange = useCallback(
    (fieldName: string, value: unknown) => {
      updateNodeData(id, { config: { ...config, [fieldName]: value } });
    },
    [id, config, updateNodeData],
  );

  const handleDelete = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation();
      deleteNode(id);
    },
    [id, deleteNode],
  );

  const toggleExpanded = useCallback(() => {
    setExpanded((v) => !v);
  }, []);

  const visibleFields = useMemo(() => {
    if (!blockDef || !expanded) return [];
    return blockDef.fields.filter((f) => {
      if (f.kind === "subgroup") {
        return f.parentToggle ? Boolean(config[f.parentToggle]) : true;
      }
      if (f.kind === "toggle") return false;
      return true;
    });
  }, [blockDef, expanded, config]);

  const toggleFields = useMemo(() => {
    if (!blockDef) return [];
    return blockDef.fields.filter((f) => f.kind === "toggle");
  }, [blockDef]);

  const subgroupFields = useMemo(() => {
    if (!blockDef) return [];
    return blockDef.fields.filter(
      (f) => f.kind === "subgroup" && f.parentToggle && Boolean(config[f.parentToggle]),
    );
  }, [blockDef, config]);

  const hasExpandableContent =
    (blockDef?.fields.length ?? 0) > 0 ||
    toggleFields.length > 0 ||
    subgroupFields.length > 0;

  return (
    <>
      <Handle type="target" position={Position.Top} className={HANDLE_CLASS} />

      <div
        className={cn(
          "train-block-node group relative w-[260px] overflow-visible",
          colorSuffix,
          selected && "selected",
        )}
      >
        {/* Left accent strip — mirrors workflow-step-node .stepNodeAccent */}
        <div className="trainAccent transition-opacity" aria-hidden />

        <div
          className={cn(
            "trainCard relative z-10 flex flex-col overflow-visible rounded-r-lg border-l-0 p-3 transition-colors",
            selected ? "selected" : "",
          )}
        >
          {/* Header */}
          <div
            role="button"
            tabIndex={0}
            className="flex w-full cursor-pointer items-center justify-between gap-3 active:cursor-grabbing"
            onClick={toggleExpanded}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") toggleExpanded();
            }}
          >
            <div className="flex min-w-0 flex-1 items-center gap-3">
              <div className="trainBlockIcon">
                <i className={blockDef?.icon ?? meta.icon} aria-hidden />
              </div>
              <div className="min-w-0 flex-1">
                <div className="truncate text-[11px] capitalize text-muted-foreground">
                  {meta.title}
                </div>
                <div className="mt-0.5 truncate text-sm font-medium text-foreground">
                  {data.label}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              {hasExpandableContent ? (
                <i
                  className={cn(
                    "far text-xs text-muted-foreground transition-transform",
                    expanded ? "fa-chevron-up" : "fa-chevron-down",
                  )}
                  aria-hidden
                />
              ) : null}
              {selected ? (
                <button
                  type="button"
                  className="flex size-5 items-center justify-center rounded-full text-muted-foreground hover:bg-destructive/10 hover:text-destructive transition-colors"
                  onClick={handleDelete}
                  title="Delete block"
                >
                  <i className="far fa-trash text-[10px]" aria-hidden />
                </button>
              ) : null}
            </div>
          </div>

          {/* Expanded form */}
          {expanded ? (
            <div className="flex flex-col gap-2.5 border-t border-[var(--divider)]/60 pt-3 mt-3">
              {toggleFields.length > 0 ? (
                <div className="space-y-0.5">
                  {toggleFields.map((f) => (
                    <FieldRow
                      key={f.name}
                      field={f}
                      value={config[f.name]}
                      onChange={handleConfigChange}
                    />
                  ))}
                </div>
              ) : null}

              {subgroupFields.map((f) => (
                <div key={f.name} className="ml-3 pl-2 border-l-2 border-[var(--outline-variant)]">
                  <div className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wide mb-1.5">
                    {f.label}
                  </div>
                  <div className="flex flex-col gap-2">
                    {(f as Extract<TrainBlockField, { kind: "subgroup" }>).fields.map((sf) => (
                      <FieldRow
                        key={sf.name}
                        field={sf}
                        value={config[sf.name]}
                        onChange={handleConfigChange}
                      />
                    ))}
                  </div>
                </div>
              ))}

              {visibleFields.map((f) => (
                <FieldRow
                  key={f.name}
                  field={f}
                  value={config[f.name]}
                  onChange={handleConfigChange}
                />
              ))}
            </div>
          ) : null}
        </div>
      </div>

      <Handle type="source" position={Position.Bottom} className={HANDLE_CLASS} />
    </>
  );
}

export const TrainBlockNode = memo(
  TrainBlockNodeComponent,
  (prev, next) =>
    prev.id === next.id &&
    prev.selected === next.selected &&
    prev.data === next.data,
);
