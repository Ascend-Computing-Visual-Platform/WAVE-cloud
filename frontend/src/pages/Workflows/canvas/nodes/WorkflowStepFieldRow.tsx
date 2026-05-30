import { useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { M3Select } from "@/components/ui/M3Select";
import { cn } from "@/lib/utils";
import { notifyComingSoon } from "@/lib/uiFeedback";
import { workflowRegistry } from "../../registry";
import { readWorkflowInputRefFromDragEvent } from "../workflowInputRefDrag";
import type { StepField } from "../workflowStepSchemas";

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
  const required = "required" in field && field.required;
  const acceptsInputRef = field.kind === "image_ref";

  if (field.kind === "custom") {
    const CustomField = workflowRegistry.getFieldComponent(field.componentKey);
    if (CustomField) {
      return (
        <div data-field-name={field.name} className="min-w-0">
          <label className="mb-1.5 flex cursor-help items-center justify-between text-xs font-medium text-muted-foreground">
            <span>
              {field.label}
              {required ? <span className="ml-1 text-pink-800">*</span> : null}
            </span>
          </label>
          {"hint" in field && field.hint ? (
            <p className="mb-1.5 line-clamp-1 text-[11px] leading-relaxed text-muted-foreground">
              {field.hint}
            </p>
          ) : null}
          <CustomField field={field} value={value} onChange={onChange} onClear={onClear} />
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
    onChange(ref);
  };

  return (
    <div data-field-name={field.name} className="min-w-0">
      <label className="mb-1.5 flex cursor-help items-center justify-between text-xs font-medium text-muted-foreground">
        <span>
          {field.label}
          {required ? <span className="ml-1 text-pink-800">*</span> : null}
        </span>
        {"icon" in field && field.icon ? (
          <i className={cn("text-[10px] text-muted-foreground", field.icon)} aria-hidden />
        ) : null}
      </label>
      {"hint" in field && field.hint ? (
        <p className="mb-1.5 line-clamp-1 text-[11px] leading-relaxed text-muted-foreground">{field.hint}</p>
      ) : null}

      <div
        className={cn(
          "nodrag drop-zone-base rounded-lg transition-all duration-200",
          acceptsInputRef && dragOver && "drop-zone-active",
        )}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
      >
        {field.kind === "image_ref" ? (
          value ? (
            <div className="field-chip animate-in fade-in-0 zoom-in-95 duration-200">
              <i className="far fa-image text-[10px]" aria-hidden />
              <span className="min-w-0 truncate">{value.replace(/^\$/, "")}</span>
              <button
                type="button"
                className="field-chip-dismiss"
                aria-label={t("clearField")}
                onClick={onClear}
              >
                <i className="far fa-times text-[10px]" aria-hidden />
              </button>
            </div>
          ) : (
            <div className="flex h-7 items-center rounded-full border border-dashed border-border px-3 text-xs text-muted-foreground">
              {dragOver ? t("dropToConnect") : t("dragInputRefHere")}
            </div>
          )
        ) : null}

        {field.kind === "model" ? (
          <>
            <button
              type="button"
              className={cn(
                "flex h-8 w-full cursor-pointer items-center justify-between rounded-lg border px-2.5 text-left text-xs transition-colors duration-200",
                value
                  ? "border-border bg-card text-foreground hover:border-muted-foreground/40 hover:bg-muted"
                  : "border-pink-500 bg-card text-muted-foreground hover:border-muted-foreground/40 hover:bg-muted",
              )}
              onClick={() => notifyComingSoon(t("selectModel"))}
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
                <i className="far fa-pencil ml-1 text-xs text-pink-700" aria-hidden />
              )}
            </button>
            {!value ? (
              <p className="mt-1 text-[11px] text-pink-800">{t("requiredInputMissing")}</p>
            ) : null}
          </>
        ) : null}

        {field.kind === "select" ? (
          <M3Select
            value={value || field.options[0]?.value}
            onValueChange={onChange}
            triggerClassName="nodrag nowheel w-full"
            contentClassName="nodrag nowheel"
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
    </div>
  );
}
