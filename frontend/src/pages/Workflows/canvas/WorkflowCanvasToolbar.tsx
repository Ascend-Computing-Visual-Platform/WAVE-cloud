import { Panel } from "@xyflow/react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { BuilderAssistMenu } from "./BuilderAssistMenu";
import type { BuilderAssistMode } from "./builderAssist";

export function WorkflowCanvasToolbar({
  issueCount,
  showHistory,
  showRun,
  assistMode,
  flowLocked,
  dirty,
  onToggleHistory,
  onToggleRun,
  onAssistModeChange,
  onSave,
  onPublish,
  onDiscard,
}: {
  issueCount: number;
  showHistory: boolean;
  showRun: boolean;
  assistMode: BuilderAssistMode;
  flowLocked: boolean;
  dirty: boolean;
  onToggleHistory: () => void;
  onToggleRun: () => void;
  onAssistModeChange: (mode: BuilderAssistMode) => void;
  onSave: () => void;
  onPublish: () => void;
  onDiscard: () => void;
}) {
  const { t } = useTranslation("workflows");
  const { t: tc } = useTranslation("common");

  return (
    <Panel position="top-right" className="m-4!">
      <div className="flex shrink-0 flex-col items-end gap-2">
        <div className="pointer-events-auto flex items-center gap-2 rounded-xl border border-border bg-card px-3 py-2 shadow-none">
          {issueCount > 0 ? (
            <div className="relative">
              <button
                type="button"
                className="relative flex h-8 w-8 items-center justify-center rounded-full bg-destructive/15 transition-colors hover:bg-destructive/25"
                aria-label={t("validationIssues", { count: issueCount })}
                onClick={() => toast.info(t("issuesToFix", { count: issueCount }))}
              >
                <i className="far fa-exclamation-triangle text-sm text-destructive" aria-hidden />
                <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-bold text-destructive-foreground">
                  {issueCount}
                </span>
              </button>
            </div>
          ) : null}
          <div className="flex items-center gap-2">
            <button
              type="button"
              className={cn(
                "relative flex h-8 w-8 items-center justify-center rounded-full transition-colors hover:bg-border disabled:cursor-not-allowed disabled:opacity-40",
                showHistory
                  ? "bg-secondary text-secondary-foreground"
                  : "bg-muted text-foreground",
              )}
              aria-label={t("versionHistory")}
              aria-expanded={showHistory}
              onClick={onToggleHistory}
            >
              <i className="far fa-history text-sm" aria-hidden />
            </button>
            <button
              type="button"
              className={cn(
                "relative flex h-8 w-8 items-center justify-center rounded-full transition-colors hover:bg-border",
                showRun
                  ? "bg-secondary text-secondary-foreground"
                  : "bg-muted text-foreground",
              )}
              aria-label={t("runPreview")}
              aria-expanded={showRun}
              onClick={onToggleRun}
            >
              <i className="far fa-play text-sm" aria-hidden />
            </button>
            <BuilderAssistMenu
              mode={assistMode}
              onModeChange={onAssistModeChange}
              disabled={flowLocked}
            />
            <div className="h-8 w-px shrink-0 bg-border" aria-hidden />
            <Button type="button" variant="outline" size="xs" onClick={onSave}>
              {tc("save")}
            </Button>
            <Button type="button" size="xs" onClick={onPublish}>
              {t("publish")}
            </Button>
          </div>
        </div>
        {dirty ? (
          <div id="workflow-unsaved-changes-banner" className="pointer-events-auto text-[11px]">
            <span className="flex items-center gap-2 whitespace-nowrap">
              <span className="text-muted-foreground">{t("unsavedChanges")}</span>
              <button
                type="button"
                className="rounded px-1.5 py-0.5 text-[11px] text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                onClick={onDiscard}
              >
                {t("discard")}
              </button>
            </span>
          </div>
        ) : null}
      </div>
    </Panel>
  );
}
