import { Handle, Position, type Node, type NodeProps } from "@xyflow/react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { notifyComingSoon } from "@/lib/uiFeedback";
import { useWorkflowStore } from "@/stores/workflowStore";
import type { RFNodeData } from "@/types/workflow";
import { getStepDefinition, type StepField } from "../workflowStepSchemas";
import "./workflow-step-node.css";

const STEP_HANDLE =
  "react-flow__handle nodrag nopan !h-5 !w-5 !border !border-border !bg-card";

export function WorkflowStepNode({ id, data, selected }: NodeProps<Node<RFNodeData>>) {
  const nodes = useWorkflowStore((s) => s.nodes);
  const edges = useWorkflowStore((s) => s.edges);
  const syncFromFlow = useWorkflowStore((s) => s.syncFromFlow);

  const def = getStepDefinition(data.blockType, data.label);
  const inputs = (data.inputs ?? {}) as Record<string, string>;
  const stepTitle = data.category ?? def.category;
  const stepKey = data.stepName ?? data.label ?? def.stepName;

  const deleteStep = () => {
    const nextNodes = nodes.filter((n) => n.id !== id);
    const nextEdges = edges.filter((e) => e.source !== id && e.target !== id);
    syncFromFlow(nextNodes, nextEdges);
    toast.success("已删除块");
  };

  const setInput = (name: string, value: string) => {
    const node = nodes.find((n) => n.id === id);
    if (!node) return;
    const nextNodes = nodes.map((n) =>
      n.id === id
        ? {
            ...n,
            data: {
              ...n.data,
              inputs: { ...(n.data.inputs as Record<string, unknown>), [name]: value },
            },
          }
        : n,
    );
    syncFromFlow(nextNodes, edges);
  };

  const modelMissing =
    def.fields.some((f) => f.kind === "model" && f.required) &&
    !String(inputs.model_id ?? "").trim();

  return (
    <div
      className={cn(
        "workflow-step-node stepNodeWrapper group relative flex w-[280px] overflow-visible",
        selected && "selected",
      )}
      style={{ width: 280 }}
    >
      <Handle type="target" position={Position.Top} className={STEP_HANDLE} />
      <div className="stepNodeAccent" aria-hidden />

      <div
        className={cn(
          "graphBlock relative z-10 flex w-full flex-col overflow-visible rounded-lg border border-border bg-card p-3 transition-opacity",
          selected && "ring-1 ring-primary/30",
        )}
      >
        <div className="flex w-full cursor-grab items-center justify-between gap-3 active:cursor-grabbing">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground">
              <i className={cn("far text-sm", def.icon)} aria-hidden />
            </div>
            <div className="min-w-0 flex-1">
              <div className="truncate text-[11px] capitalize text-muted-foreground">
                {stepTitle}
              </div>
              <div className="mt-0.5 truncate text-sm font-medium text-foreground">
                {stepKey}
              </div>
            </div>
          </div>
          {modelMissing ? (
            <div
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-destructive/15"
              title="缺少必填项"
            >
              <i className="far fa-exclamation-triangle text-xs text-destructive" aria-hidden />
            </div>
          ) : null}
        </div>

        {def.fields.length > 0 ? (
          <div className="workflow-form-fields mt-3 flex flex-col gap-2.5">
            {def.fields.map((field) => (
              <StepFieldRow
                key={field.name}
                field={field}
                value={inputs[field.name] ?? ""}
                onChange={(v) => setInput(field.name, v)}
                onClear={() => setInput(field.name, "")}
              />
            ))}
            <button
              type="button"
              className="flex h-8 w-full items-center justify-center gap-2 rounded-lg border border-border bg-card text-xs font-medium text-foreground transition-colors hover:bg-muted"
              onClick={() => notifyComingSoon("更多属性")}
            >
              <i className="far fa-chevron-left text-sm" aria-hidden />
              Show Additional Properties
            </button>
          </div>
        ) : null}

        <p className="mt-3 text-center text-[10px] text-muted-foreground">
          Powered by{" "}
          <a
            href="https://github.com/roboflow/inference"
            target="_blank"
            rel="noopener noreferrer"
            className="text-primary hover:underline"
          >
            Inference
          </a>
        </p>
      </div>

      <Handle
        type="source"
        position={Position.Bottom}
        className={STEP_HANDLE}
        data-walkthrough="step-source-handle"
      />

      {selected ? (
        <>
          <div className="nodrag nopan absolute -top-12 left-1/2 z-50 flex -translate-x-1/2 pb-4">
            <div className="flex items-center gap-1 rounded-lg border border-border bg-card px-2 py-1 shadow-none">
              <ToolbarIcon icon="fa-info-circle" label="Info" />
              <ToolbarIcon icon="fa-book" label="Docs" />
              <ToolbarIcon icon="fa-code" label="Code" />
              <span className="mx-1 h-4 w-px bg-border" />
              <ToolbarBtn icon="fa-file-code" label="JSON" />
              <ToolbarBtn icon="fa-play" label="Test" />
              <span className="mx-1 h-4 w-px bg-border" />
              <ToolbarBtn icon="fa-edit" label="Rename" />
              <ToolbarBtn icon="fa-note-sticky" label="Add note" />
              <ToolbarBtn icon="fa-ban" label="Disable" />
              <button
                type="button"
                className="flex h-6 items-center gap-1 rounded-md px-2 text-xs text-destructive hover:bg-destructive/10"
                onClick={deleteStep}
              >
                <i className="far fa-trash text-xs" aria-hidden />
                Delete
              </button>
            </div>
          </div>

          <div className="pointer-events-none absolute right-0 top-0 flex h-full translate-x-full flex-col justify-between pl-3">
            <div className="pointer-events-auto">
              <InputsSidePanel />
            </div>
            <div className="min-h-8 flex-grow" />
            <div className="pointer-events-auto">
              <OutputsSidePanel outputs={def.outputs} />
            </div>
          </div>
        </>
      ) : null}
    </div>
  );
}

function ToolbarIcon({ icon, label }: { icon: string; label: string }) {
  return (
    <button
      type="button"
      className="flex h-6 w-6 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
      aria-label={label}
      onClick={() => notifyComingSoon(label)}
    >
      <i className={cn("far text-xs", icon)} aria-hidden />
    </button>
  );
}

function ToolbarBtn({ icon, label }: { icon: string; label: string }) {
  return (
    <button
      type="button"
      className="flex h-6 items-center gap-1 rounded-md px-2 text-xs text-muted-foreground hover:bg-muted hover:text-foreground"
      onClick={() => notifyComingSoon(label)}
    >
      <i className={cn("far text-xs", icon)} aria-hidden />
      {label}
    </button>
  );
}

function StepFieldRow({
  field,
  value,
  onChange,
  onClear,
}: {
  field: StepField;
  value: string;
  onChange: (v: string) => void;
  onClear: () => void;
}) {
  const required = "required" in field && field.required;

  return (
    <div data-field-name={field.name} className="min-w-0">
      <label className="mb-1.5 flex items-center justify-between text-xs font-medium text-muted-foreground">
        <span>
          {field.label}
          {required ? <span className="ml-1 text-destructive">*</span> : null}
        </span>
        {"icon" in field && field.icon ? (
          <i className={cn("text-[10px]", field.icon)} aria-hidden />
        ) : null}
      </label>
      {"hint" in field && field.hint ? (
        <p className="mb-1.5 line-clamp-1 text-[11px] text-muted-foreground">{field.hint}</p>
      ) : null}

      {field.kind === "image_ref" ? (
        <div className="nodrag">
          {value ? (
            <div className="inline-flex max-w-full items-center gap-1 rounded-md border border-border bg-muted px-2 py-1 text-xs font-medium text-foreground">
              <i className="far fa-image" aria-hidden />
              <span className="min-w-0 truncate">{value}</span>
              <button
                type="button"
                className="ml-0.5 flex h-4 w-4 items-center justify-center rounded hover:bg-black/10"
                onClick={onClear}
              >
                <i className="far fa-times text-[10px]" aria-hidden />
              </button>
            </div>
          ) : (
            <button
              type="button"
              className="text-xs text-primary hover:underline"
              onClick={() => onChange("$inputs.image")}
            >
              Connect inputs.image
            </button>
          )}
        </div>
      ) : null}

      {field.kind === "model" ? (
        <div className="nodrag">
          <button
            type="button"
            className={cn(
              "flex h-8 w-full items-center justify-between rounded-lg border px-2.5 text-left text-xs transition-colors",
              value
                ? "border-border bg-card text-foreground hover:bg-muted"
                : "border-destructive/50 bg-card text-muted-foreground",
            )}
            onClick={() => notifyComingSoon("选择模型")}
          >
            <span className="truncate">{value || "No Model Selected"}</span>
            <i className="far fa-pencil ml-1 text-xs text-destructive" aria-hidden />
          </button>
          {!value ? (
            <p className="mt-1 text-[11px] text-destructive">Required input is missing</p>
          ) : null}
        </div>
      ) : null}

      {field.kind === "select" ? (
        <div className="nodrag">
          <select
            className="h-8 w-full rounded-lg border border-border bg-card px-2 text-xs"
            value={value || field.options[0]?.value}
            onChange={(e) => onChange(e.target.value)}
          >
            {field.options.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </div>
      ) : null}
    </div>
  );
}

function InputsSidePanel() {
  return (
    <div className="nodrag nopan flex w-[280px] flex-col overflow-hidden rounded-lg border border-border bg-card shadow-none">
      <div className="flex shrink-0 items-center justify-between gap-2 border-b border-border p-4 pb-3">
        <div className="text-sm font-semibold text-foreground">1 Input</div>
        <span className="text-[11px] text-muted-foreground">Drag to connect</span>
      </div>
      <div className="max-h-[400px] overflow-y-auto px-4 py-2">
        <div className="py-2">
          <div className="flex w-full items-center gap-2 py-1 text-xs font-medium text-foreground">
            <i className="far fa-arrow-down-to-line text-xs" aria-hidden />
            inputs
          </div>
          <div className="ml-5 mt-1">
            <div className="inline-flex max-w-full items-center gap-1 rounded-md border border-border bg-muted px-2 py-1 text-xs text-foreground">
              <i className="far fa-image" aria-hidden />
              <span className="truncate">image</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function OutputsSidePanel({
  outputs,
}: {
  outputs: { name: string; label: string; icon: string }[];
}) {
  return (
    <div className="nodrag w-[280px] rounded-lg border border-border bg-card p-4 shadow-none">
      <div className="mb-3 text-sm font-semibold text-foreground">
        {outputs.length} Outputs
      </div>
      <div className="flex flex-wrap gap-2">
        {outputs.map((o) => (
          <span
            key={o.name}
            className="inline-flex max-w-full items-center gap-1 rounded-md border border-primary/30 bg-primary/10 px-2 py-1 text-xs font-medium text-primary"
          >
            <i className={cn("far", o.icon)} aria-hidden />
            <span className="truncate">{o.label}</span>
          </span>
        ))}
      </div>
    </div>
  );
}
