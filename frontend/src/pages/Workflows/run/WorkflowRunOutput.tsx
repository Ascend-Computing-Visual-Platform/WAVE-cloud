import { useTranslation } from "react-i18next";
import { ScrollAreaFill } from "@/components/ui/scroll-area";
import { toast } from "sonner";

export function WorkflowRunOutput({
  lastResult,
  showVizHint,
  onDismissVizHint,
  onTestRun,
  compact = false,
}: {
  lastResult: Array<Record<string, unknown>> | null;
  showVizHint: boolean;
  onDismissVizHint: () => void;
  onTestRun: () => void;
  compact?: boolean;
}) {
  const { t } = useTranslation("workflows");

  if (compact) {
    return lastResult ? (
      <ScrollAreaFill className="max-h-32 rounded-md bg-[var(--surface-container-highest)] border border-white/[0.06] overflow-auto">
        <pre className="p-3 text-left text-xs text-foreground whitespace-pre-wrap break-all">
          {JSON.stringify(lastResult, null, 2)}
        </pre>
      </ScrollAreaFill>
    ) : null;
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
      <div className="flex shrink-0 items-center gap-2 px-4 py-2.5">
        <span className="text-sm font-medium text-foreground">{t("output")}</span>
        <button
          type="button"
          className="flex h-6 w-6 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          aria-label={t("editOutput")}
          onClick={() => toast.info(`${t("editOutput")} - 功能开发中`)}
        >
          <i className="far fa-pencil text-xs" aria-hidden />
        </button>
      </div>

      {showVizHint ? (
        <div className="flex shrink-0 items-center gap-2 bg-primary/10 px-4 py-2">
          <i className="fas fa-vector-square text-primary" aria-hidden />
          <span className="flex-1 text-sm text-foreground">{t("tryVisualizationBlock")}</span>
          <button
            type="button"
            className="rounded-md bg-primary px-3 py-1 text-xs font-medium text-primary-foreground transition-colors hover:bg-primary-hover"
            onClick={() => {
              toast.success(`${t("addVisualizationBlock")} - 已添加`);
              onDismissVizHint();
            }}
          >
            {t("add")}
          </button>
          <button
            type="button"
            className="flex h-6 w-6 items-center justify-center rounded-md text-primary transition-colors hover:bg-primary/15"
            aria-label={t("dismissHint")}
            onClick={onDismissVizHint}
          >
            <i className="far fa-times text-sm" aria-hidden />
          </button>
        </div>
      ) : null}

      <ScrollAreaFill className="min-h-0 flex-1">
        <div className="p-4">
          {lastResult ? (
            <pre className="rounded-lg bg-[var(--surface-container-highest)] border border-white/[0.06] p-3 text-left text-xs text-foreground whitespace-pre-wrap break-all overflow-auto">
              {JSON.stringify(lastResult, null, 2)}
            </pre>
          ) : (
            <div className="flex h-full min-h-30 items-center justify-center text-sm text-muted-foreground">
              <button type="button" className="hover:text-primary hover:underline" onClick={onTestRun}>
                {t("testWorkflow")}
              </button>{" "}
              {t("toSeeOutputHere")}
            </div>
          )}
        </div>
      </ScrollAreaFill>
    </div>
  );
}
