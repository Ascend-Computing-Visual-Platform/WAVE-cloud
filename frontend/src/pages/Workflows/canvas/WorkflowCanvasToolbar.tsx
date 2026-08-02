import { Panel } from "@xyflow/react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { BuilderAssistMenu } from "./BuilderAssistMenu";
import type { BuilderAssistMode } from "./builderAssist";

export function WorkflowCanvasToolbar({
  issueCount,
  showHistory,
  showRun,
  assistMode,
  flowLocked,
  dirty,
  saving,
  publishing,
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
  saving: boolean;
  publishing: boolean;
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
        <div className="pointer-events-auto flex items-center gap-2 rounded-xl bg-[var(--surface-container)] px-3 py-2 shadow-none">
          {issueCount > 0 ? (
            <div className="relative">
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                className="bg-destructive/15 text-destructive hover:bg-destructive/25"
                aria-label={t("validationIssues", { count: issueCount })}
                onClick={() => toast.info(t("issuesToFix", { count: issueCount }))}
              >
                <i className="far fa-exclamation-triangle text-sm text-destructive" aria-hidden />
              </Button>
              <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-bold text-destructive-foreground pointer-events-none">
                {issueCount}
              </span>
            </div>
          ) : null}
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant={showHistory ? "secondary" : "ghost"}
              size="icon-xs"
              aria-label={t("versionHistory")}
              aria-expanded={showHistory}
              onClick={onToggleHistory}
            >
              <i className="far fa-history text-sm" aria-hidden />
            </Button>
            <Button
              type="button"
              variant={showRun ? "secondary" : "ghost"}
              size="icon-xs"
              aria-label={t("runPreview")}
              aria-expanded={showRun}
              onClick={onToggleRun}
            >
              <i className="far fa-play text-sm" aria-hidden />
            </Button>
            <BuilderAssistMenu
              mode={assistMode}
              onModeChange={onAssistModeChange}
              disabled={flowLocked}
            />
            <div className="h-8 w-px shrink-0 bg-border" aria-hidden />
            <Button
              type="button"
              variant="outline"
              size="xs"
              aria-busy={saving}
              disabled={saving || publishing}
              onClick={onSave}
            >
              {saving ? t("saving") : tc("save")}
            </Button>
            <Button
              type="button"
              size="xs"
              aria-busy={publishing}
              disabled={saving || publishing}
              onClick={onPublish}
            >
              {publishing ? t("publishing") : t("publish")}
            </Button>
          </div>
        </div>
        {dirty ? (
          <div id="workflow-unsaved-changes-banner" className="pointer-events-auto text-[11px]">
            <span className="flex items-center gap-2 whitespace-nowrap">
              <span className="text-muted-foreground">{t("unsavedChanges")}</span>
              <Button
                type="button"
                variant="link"
                size="xs"
                className="h-auto px-1.5 py-0.5 text-[11px] text-muted-foreground"
                onClick={onDiscard}
              >
                {t("discard")}
              </Button>
            </span>
          </div>
        ) : null}
      </div>
    </Panel>
  );
}
