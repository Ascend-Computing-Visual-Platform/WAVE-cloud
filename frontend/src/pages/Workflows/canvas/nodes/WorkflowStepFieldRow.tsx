import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { notifyComingSoon } from "@/lib/uiFeedback";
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
  const required = "required" in field && field.required;

  return (
    <div data-field-name={field.name} className="mb-4 min-w-0 last:mb-0">
      <div className="mb-1.5 flex cursor-help flex-col gap-0.5">
        <label className="flex cursor-help items-center justify-between text-xs font-medium text-muted-foreground">
          <div className="flex items-center gap-1">
            <span>
              {field.label}
              {required ? <span className="ml-1 text-pink-800">*</span> : null}
            </span>
          </div>
          {"icon" in field && field.icon ? (
            <i className={cn("text-[10px] text-muted-foreground", field.icon)} aria-hidden />
          ) : null}
        </label>
        {"hint" in field && field.hint ? (
          <p className="line-clamp-1 text-[11px] leading-relaxed text-muted-foreground">
            {field.hint}
          </p>
        ) : null}
      </div>

      <div className="nodrag drop-zone-base">
        {field.kind === "image_ref" ? (
          value ? (
            <div className="field-chip">
              <i className="far fa-image" aria-hidden />
              <span className="min-w-0 overflow-hidden text-ellipsis whitespace-nowrap">
                {value}
              </span>
              <button
                type="button"
                className="ml-0.5 flex h-4 w-4 items-center justify-center rounded text-current hover:bg-black/10"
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
              {t("connectInputsImage")}
            </button>
          )
        ) : null}

        {field.kind === "model" ? (
          <div className="flex w-full flex-col">
            <button
              type="button"
              className={cn(
                "flex h-8 min-h-8 w-full flex-1 cursor-pointer items-center justify-between rounded-lg border px-2.5 text-left text-xs transition-colors duration-200",
                value
                  ? "border-border bg-card text-foreground hover:border-muted-foreground/40 hover:bg-muted"
                  : "border-destructive/40 bg-card text-muted-foreground",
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
              ) : null}
              <i className="far fa-pencil ml-1 text-xs text-muted-foreground" aria-hidden />
            </button>
            {!value ? (
              <p className="mt-1 text-[11px] text-destructive">{t("requiredInputMissing")}</p>
            ) : null}
          </div>
        ) : null}

        {field.kind === "select" ? (
          <div className="nodrag w-full">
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
    </div>
  );
}
