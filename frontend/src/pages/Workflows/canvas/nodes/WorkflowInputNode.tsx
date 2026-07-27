import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Handle, Position, useStore, type Node, type NodeProps } from "@xyflow/react";
import { toast } from "sonner";

import { getWorkflowSnapshot, useWorkflowStore } from "@/stores/workflowStore";
import type { RFNodeData } from "@/types/workflow";
import { cn } from "@/lib/utils";
import { M3Select } from "@/components/ui/select";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  WORKFLOW_NODE_HANDLE_CLASS,
  WORKFLOW_NODE_HEADER,
  WORKFLOW_NODE_HELP_BTN,
  WORKFLOW_NODE_ICON_BOX,
} from "../workflowNodeChrome";
import { INPUT_ID } from "@/lib/workflowAdapter";

type InputKind = "image" | "video_metadata" | "parameter";
type ParameterScalar = "string" | "number" | "boolean" | "json";

const INPUT_KIND_OPTIONS: { value: InputKind; labelKey: string }[] = [
  { value: "image", labelKey: "inputNode.types.image" },
  { value: "video_metadata", labelKey: "inputNode.types.videoMetadata" },
  { value: "parameter", labelKey: "inputNode.types.parameter" },
];

const PARAMETER_TYPE_OPTIONS: { value: ParameterScalar; labelKey: string }[] = [
  { value: "string", labelKey: "inputNode.paramTypes.string" },
  { value: "number", labelKey: "inputNode.paramTypes.number" },
  { value: "boolean", labelKey: "inputNode.paramTypes.boolean" },
  { value: "json", labelKey: "inputNode.paramTypes.json" },
];

function resolveWorkflowInputType(kind: InputKind, paramType: ParameterScalar): string {
  if (kind === "image") return "WorkflowImage";
  if (kind === "video_metadata") return "WorkflowVideo";
  if (paramType === "number") return "WorkflowNumber";
  if (paramType === "boolean") return "WorkflowBoolean";
  if (paramType === "json") return "WorkflowJSON";
  return "WorkflowText";
}

function iconForInputType(type: string): string {
  if (type.includes("Image")) return "far fa-image";
  if (type.includes("Video")) return "far fa-video";
  if (type.includes("Boolean")) return "far fa-toggle-on";
  if (type.includes("Number")) return "far fa-hashtag";
  if (type.includes("JSON")) return "far fa-code";
  return "far fa-font";
}

function nextInputName(inputs: { name: string }[]): string {
  let n = inputs.length + 1;
  let name = `input_${n}`;
  const taken = new Set(inputs.map((i) => i.name));
  while (taken.has(name)) {
    n += 1;
    name = `input_${n}`;
  }
  return name;
}

export function WorkflowInputNode({ data, selected }: NodeProps<Node<RFNodeData>>) {
  const { t } = useTranslation("workflows");
  const workflow = useWorkflowStore((s) => s.workflow);
  const setWorkflow = useWorkflowStore((s) => s.setWorkflow);
  const canvasZoom = useStore((state) => state.transform[2]);

  const inputs = useMemo(() => workflow.inputs ?? [], [workflow.inputs]);

  const [addingInput, setAddingInput] = useState(false);
  const [draftName, setDraftName] = useState("");
  const [draftKind, setDraftKind] = useState<InputKind>("image");
  const [draftParamType, setDraftParamType] = useState<ParameterScalar>("string");
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [editName, setEditName] = useState("");
  const editInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (editingIndex !== null) {
      editInputRef.current?.focus();
    }
  }, [editingIndex]);

  const patchInputs = (next: typeof inputs) => {
    const wf = getWorkflowSnapshot();
    setWorkflow({ ...wf, inputs: next });
  };

  const openAddForm = () => {
    setAddingInput(true);
    setDraftName(nextInputName(inputs));
    setDraftKind("image");
    setDraftParamType("string");
    setEditingIndex(null);
  };

  const submitAddInput = (event: React.FormEvent) => {
    event.preventDefault();
    const name = draftName.trim();
    if (!name) {
      toast.error(t("inputNode.nameRequired"));
      return;
    }
    const current = getWorkflowSnapshot().inputs ?? [];
    if (current.some((i) => i.name === name)) {
      toast.error(t("inputNode.nameTaken"));
      return;
    }
    const type = resolveWorkflowInputType(draftKind, draftParamType);
    patchInputs([...current, { type, name }]);
    setAddingInput(false);
    toast.success(t("inputNode.added", { name }));
  };

  const confirmEdit = (index: number) => {
    const name = editName.trim();
    if (!name) {
      toast.error(t("inputNode.nameRequired"));
      return;
    }
    const current = getWorkflowSnapshot().inputs ?? [];
    if (current.some((i, idx) => idx !== index && i.name === name)) {
      toast.error(t("inputNode.nameTaken"));
      return;
    }
    patchInputs(current.map((inp, i) => (i === index ? { ...inp, name } : inp)));
    setEditingIndex(null);
  };

  const removeInput = (index: number) => {
    if (inputs.length <= 1) {
      toast.info(t("inputNode.keepOne"));
      return;
    }
    const current = getWorkflowSnapshot().inputs ?? [];
    patchInputs(current.filter((_, i) => i !== index));
    toast.success(t("inputNode.removed"));
  };

  return (
    <div
      className={cn(
        "workflow-input-node group relative w-[280px] overflow-visible rounded-lg border-2 border-border bg-gradient-to-b from-muted/30 to-card shadow-sm transition-shadow hover:shadow-md",
      )}
    >
      <div className={WORKFLOW_NODE_HEADER}>
        <div className="flex items-center gap-3">
          <div className={WORKFLOW_NODE_ICON_BOX}>
            <i className="far fa-circle-down text-lg text-muted-foreground" aria-hidden />
          </div>
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-medium text-foreground">
              {data.label || t("inputs")}
            </div>
            <div className="text-[10px] text-muted-foreground">{t("inputNode.subtitle")}</div>
          </div>
        </div>
        <TooltipProvider delayDuration={200}>
          <Tooltip>
            <TooltipTrigger asChild>
              <div className={WORKFLOW_NODE_HELP_BTN}>
                <i className="far fa-question-circle text-xs" aria-hidden />
              </div>
            </TooltipTrigger>
            <TooltipContent side="top" sideOffset={6}>
              {t("tips.inputNodeHelp")}
            </TooltipContent>
          </Tooltip>
        </TooltipProvider>
      </div>

      <div className="p-3">
        <div className="space-y-3">
          {inputs.map((inp, index) => (
            <div key={`${inp.name}-${index}`} className="group/item transition-transform duration-200">
              <div className="inline-flex cursor-grab items-center gap-1.5 rounded-md bg-[var(--surface-container)]  px-2 py-1 text-xs font-medium text-foreground active:cursor-grabbing">
                <i className={cn(iconForInputType(inp.type), "text-[10px]")} aria-hidden />
                {editingIndex === index ? (
                  <input
                    ref={editInputRef}
                    className="nodrag w-24 bg-transparent text-xs outline-none"
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    onBlur={() => confirmEdit(index)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") confirmEdit(index);
                      if (e.key === "Escape") setEditingIndex(null);
                    }}
                  />
                ) : (
                  <span>{inp.name}</span>
                )}
                <div className="ml-0.5 flex items-center">
                  <button
                    type="button"
                    className="flex h-4 w-4 items-center justify-center rounded text-muted-foreground hover:bg-[var(--state-hover)] hover:text-foreground"
                    aria-label={t("inputNode.rename")}
                    onClick={() => {
                      setEditingIndex(index);
                      setEditName(inp.name);
                      setAddingInput(false);
                    }}
                  >
                    <i className="far fa-edit text-[10px]" aria-hidden />
                  </button>
                  <button
                    type="button"
                    className="flex h-4 w-4 items-center justify-center rounded text-muted-foreground hover:bg-[var(--state-hover)] hover:text-destructive"
                    aria-label={t("inputNode.remove")}
                    onClick={() => removeInput(index)}
                  >
                    <i className="far fa-times text-[10px]" aria-hidden />
                  </button>
                </div>
              </div>
            </div>
          ))}

          {selected && addingInput ? (
            <div className="rounded-lg bg-[var(--surface-container)] /30 p-3">
              <form className="flex flex-col gap-3" onSubmit={submitAddInput}>
                <div className="flex flex-col gap-1">
                  <label className="text-xs font-medium text-foreground" htmlFor="wf-input-name">
                    {t("inputNode.nameLabel")}
                  </label>
                  <input
                    id="wf-input-name"
                    type="text"
                    placeholder={t("inputNode.namePlaceholder")}
                    className="nodrag h-8 w-full rounded-md bg-background px-2 text-xs outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/20"
                    value={draftName}
                    onChange={(e) => setDraftName(e.target.value)}
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <span className="text-xs font-medium text-foreground">{t("inputNode.typeLabel")}</span>
                  <M3Select
                    compact
                    contentScale={canvasZoom}
                    itemClassName="py-1.5 text-xs"
                    value={draftKind}
                    onValueChange={(v) => setDraftKind(v as InputKind)}
                    aria-label={t("inputNode.typeLabel")}
                    triggerClassName="nodrag w-full"
                    options={INPUT_KIND_OPTIONS.map((o) => ({
                      value: o.value,
                      label: t(o.labelKey),
                    }))}
                  />
                </div>
                {draftKind === "parameter" ? (
                  <div className="flex flex-col gap-1">
                    <span className="text-xs font-medium text-foreground">
                      {t("inputNode.paramTypeLabel")}
                    </span>
                    <M3Select
                      compact
                      contentScale={canvasZoom}
                      itemClassName="py-1.5 text-xs"
                      value={draftParamType}
                      onValueChange={(v) => setDraftParamType(v as ParameterScalar)}
                      aria-label={t("inputNode.paramTypeLabel")}
                      triggerClassName="nodrag w-full"
                      options={PARAMETER_TYPE_OPTIONS.map((o) => ({
                        value: o.value,
                        label: t(o.labelKey),
                      }))}
                    />
                  </div>
                ) : null}
                <div className="flex gap-2">
                  <button
                    type="button"
                    className="nodrag flex h-8 min-h-8 flex-1 items-center justify-center rounded-lg bg-background text-xs font-medium text-foreground hover:bg-muted/50"
                    onClick={() => setAddingInput(false)}
                  >
                    {t("inputNode.cancel")}
                  </button>
                  <button
                    type="submit"
                    className="nodrag flex h-8 min-h-8 flex-1 items-center justify-center rounded-lg bg-primary text-xs font-medium text-primary-foreground hover:bg-[var(--primary-interactive-hover)] disabled:cursor-not-allowed disabled:opacity-50"
                    disabled={!draftName.trim()}
                  >
                    {t("inputNode.add")}
                  </button>
                </div>
              </form>
            </div>
          ) : (
            <button
              type="button"
              className="nodrag flex h-8 min-h-8 w-full items-center justify-center rounded-lg bg-[var(--surface-container)] px-2.5 text-xs font-medium text-foreground transition-colors hover:border-primary/40 hover:bg-[var(--state-hover)]"
              onClick={openAddForm}
            >
              <i className="far fa-plus mr-1" aria-hidden />
              {t("inputNode.addInput")}
            </button>
          )}
        </div>
      </div>

      <Handle
        type="source"
        position={Position.Bottom}
        className={WORKFLOW_NODE_HANDLE_CLASS}
        data-nodeid={INPUT_ID}
        data-walkthrough="input-source-handle"
      />
    </div>
  );
}
