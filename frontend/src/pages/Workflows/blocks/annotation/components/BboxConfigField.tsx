import { useTranslation } from "react-i18next";
import { cn } from "@/lib/utils";
import type { StepFieldComponentProps } from "../../../registry/types";

/** Example custom field for bounding-box annotation config (JSON). */
export function BboxConfigField({ field, value, onChange }: StepFieldComponentProps) {
  const { t } = useTranslation("workflows");

  return (
    <div className="space-y-1.5">
      <textarea
        className={cn(
          "nodrag nowheel min-h-[72px] w-full resize-y rounded-lg border border-border bg-background px-2.5 py-2",
          "font-mono text-xs text-foreground focus:border-primary focus:outline-none focus:ring-1 focus:ring-ring",
        )}
        value={value || "{}"}
        placeholder='{"min_box_size": 10}'
        aria-label={field.label}
        onChange={(e) => onChange(e.target.value)}
      />
      <p className="text-[10px] text-muted-foreground">
        {t("blocks.customFields.bboxConfigHint")}
      </p>
    </div>
  );
}
