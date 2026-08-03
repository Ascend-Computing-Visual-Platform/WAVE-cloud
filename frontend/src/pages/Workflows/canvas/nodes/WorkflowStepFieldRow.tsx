import { createElement, useState } from "react";
import { useStore } from "@xyflow/react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { InfoIcon } from "@/components/ui/info-icon";
import { M3Select } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { workflowRegistry } from "../../registry";
import { readWorkflowInputRefFromDragEvent } from "../workflowInputRefDrag";
import {
  isPortBindableField,
  isWorkflowInputCompatibleWithField,
} from "../workflowBindableFields";
import {
  isOutputCompatibleWithField,
  parseStepOutputRef,
} from "../workflowPortBinding";
import { resolveStepFieldHint } from "../workflowFieldHints";
import type { StepField } from "../workflowStepSchemas";
import { ModelSelectDialog } from "@/components/workflow/ModelSelectDialog";

const IMAGE_REF_DROP_ZONE =
  "nodrag drop-zone-base flex min-h-[2.75rem] w-full items-center rounded-lg px-2 transition-all duration-200";

const IMAGE_REF_PLACEHOLDER =
  "flex h-7 w-full items-center rounded-full border border-dashed border-border bg-blue-50 px-3 text-xs text-muted-foreground dark:bg-blue-900/20";

function formatRefDisplayLabel(ref: string): string {
  const trimmed = ref.trim();
  if (trimmed.startsWith("$inputs.")) return trimmed.slice("$inputs.".length);
  if (trimmed.startsWith("$steps.")) {
    const parts = trimmed.slice("$steps.".length).split(".");
    if (parts.length >= 2) return `${parts.slice(0, -1).join(".")}.${parts[parts.length - 1]}`;
    return parts[parts.length - 1] ?? trimmed;
  }
  return trimmed.replace(/^\$/, "");
}

function refChipIcon(field: StepField, ref: string): string {
  if ((field.kind === "image_ref" || field.kind === "value_ref") && "icon" in field && field.icon) {
    return field.icon;
  }
  if (ref.includes("predictions") || ref.includes("mask")) return "far fa-object-intersect";
  if (ref.includes("image") || ref.includes("dataset")) return "far fa-image";
  if (ref.includes("url") || ref.includes("endpoint") || ref.includes("stream")) return "far fa-link";
  return "far fa-plug";
}

export function WorkflowStepFieldRow({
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
  const { t } = useTranslation("workflows");
  const [dragOver, setDragOver] = useState(false);
  const [modelDialogOpen, setModelDialogOpen] = useState(false);
  const canvasZoom = useStore((state) => state.transform[2]);
  const required = "required" in field && field.required;
  const acceptsInputRef = isPortBindableField(field);
  const fieldHint = resolveStepFieldHint(field, t);

  if (field.kind === "custom") {
    const CustomField = workflowRegistry.getFieldComponent(field.componentKey);
    if (CustomField) {
      return (
        <div data-field-name={field.name} className="min-w-0">
          <label className="mb-1.5 flex items-center justify-between text-xs font-medium text-muted-foreground">
            <span className="flex items-center gap-1">
              {field.label}
              {required ? <span className="ml-1 text-pink-800 dark:text-pink-300">*</span> : null}
              {fieldHint ? <InfoIcon content={fieldHint} /> : null}
            </span>
          </label>
          {createElement(CustomField, { field, value, onChange, onClear })}
        </div>
      );
    }
  }

  const handleDragOver = (event: React.DragEvent) => {
    if (!acceptsInputRef) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = "copy";
    setDragOver(true);
  };

  const handleDragLeave = (event: React.DragEvent) => {
    if (!acceptsInputRef) return;
    if (event.currentTarget.contains(event.relatedTarget as Node)) return;
    setDragOver(false);
  };

  const handleDrop = (event: React.DragEvent) => {
    if (!acceptsInputRef) return;
    event.preventDefault();
    setDragOver(false);
    const ref = readWorkflowInputRefFromDragEvent(event.nativeEvent);
    if (!ref) {
      toast.error(t("invalidInputRefDrop"));
      return;
    }
    if (ref.startsWith("$inputs.")) {
      const inputName = ref.slice("$inputs.".length);
      if (!isWorkflowInputCompatibleWithField(inputName, field)) {
        toast.error(t("incompatiblePortDrop"));
        return;
      }
    } else if (ref.startsWith("$steps.")) {
      const parsed = parseStepOutputRef(ref);
      if (!parsed || !isOutputCompatibleWithField(parsed.outputName, field)) {
        toast.error(t("incompatiblePortDrop"));
        return;
      }
    }
    onChange(ref);
  };

  return (
    <div data-field-name={field.name} className="min-w-0">
      <label className="mb-1.5 flex cursor-help items-center justify-between text-xs font-medium text-muted-foreground">
        <span className="flex min-w-0 items-center gap-1">
          {field.label}
          {required ? <span className="ml-1 text-pink-800 dark:text-pink-300">*</span> : null}
          {fieldHint ? <InfoIcon content={fieldHint} /> : null}
        </span>
        {"icon" in field && field.icon ? (
          <i className={cn("text-[10px] text-muted-foreground", field.icon)} aria-hidden />
        ) : null}
      </label>

      {acceptsInputRef ? (
        <div
          className={cn(IMAGE_REF_DROP_ZONE, dragOver && "drop-zone-active")}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
        >
          {value ? (
            <div className="flex w-full min-w-0 items-center gap-1.5">
              <div className="field-chip nodrag nopan flex min-h-7 min-w-0 flex-1 cursor-default select-none animate-in fade-in-0 zoom-in-95 duration-200">
                <i className={cn(refChipIcon(field, value), "text-[10px]")} aria-hidden />
                <span className="min-w-0 truncate">{formatRefDisplayLabel(value)}</span>
              </div>
              <button
                type="button"
                className="field-chip-dismiss shrink-0"
                aria-label={t("clearField")}
                onClick={onClear}
              >
                <i className="far fa-times text-[10px]" aria-hidden />
              </button>
            </div>
          ) : (
            <div className={IMAGE_REF_PLACEHOLDER}>
              {dragOver ? t("dropToConnect") : t("dragInputRefHere")}
            </div>
          )}
        </div>
      ) : null}

      {field.kind === "model" ? (
          <>
            <button
              type="button"
              className={cn(
                "flex h-8 w-full cursor-pointer items-center justify-between rounded-lg border px-2.5 text-left text-xs transition-colors duration-200",
                value
                  ? "border-border bg-card text-foreground hover:border-muted-foreground/40 hover:bg-muted"
                  : "border-pink-500 bg-card text-muted-foreground hover:border-muted-foreground/40 hover:bg-muted dark:border-pink-400",
              )}
              onClick={() => setModelDialogOpen(true)}
            >
              <span className="min-w-0 flex-1 truncate">{value || t("noModelSelected")}</span>
              {value ? (
                <span
                  role="button"
                  tabIndex={0}
                  className="ml-1 flex h-5 w-5 shrink-0 cursor-pointer items-center justify-center rounded text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                  title={t("copyModelName")}
                  onClick={(e) => {
                    e.stopPropagation();
                    void navigator.clipboard.writeText(value).then(() => {
                      toast.success(t("modelCopied"));
                    });
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") e.stopPropagation();
                  }}
                >
                  <i className="far fa-copy text-xs" aria-hidden />
                </span>
              ) : (
                <i className="far fa-pencil ml-1 text-xs text-pink-700 dark:text-pink-400" aria-hidden />
              )}
            </button>
            {!value ? (
              <p className="mt-1 text-[11px] text-pink-800 dark:text-pink-300">{t("requiredInputMissing")}</p>
            ) : null}
            <ModelSelectDialog
              open={modelDialogOpen}
              onOpenChange={setModelDialogOpen}
              onSelect={onChange}
              selectedModelId={value || undefined}
            />
          </>
      ) : null}

      {field.kind === "select" ? (
        <M3Select
          value={value || (field.options[0]?.value ?? "")}
          onValueChange={onChange}
          triggerClassName="nodrag nowheel w-full"
          contentClassName="nodrag nowheel"
          itemClassName="py-1.5 text-xs"
          contentScale={canvasZoom}
          options={field.options.map((o) => ({ value: o.value, label: o.label }))}
        />
      ) : null}

      {field.kind === "text" ? (
        <Input
          className="nodrag nowheel h-8 text-xs"
          value={value}
          placeholder={"placeholder" in field ? field.placeholder : undefined}
          onChange={(e) => onChange(e.target.value)}
        />
      ) : null}

      {field.kind === "number" ? (
        <Input
          type="number"
          className="nodrag nowheel h-8 text-xs"
          value={value}
          min={"min" in field ? field.min : undefined}
          max={"max" in field ? field.max : undefined}
          step={"step" in field ? field.step : undefined}
          onChange={(e) => onChange(e.target.value)}
        />
      ) : null}
    </div>
  );
}
