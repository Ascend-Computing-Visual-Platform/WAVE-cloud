import { useTranslation } from "react-i18next";
import { cn } from "@/lib/utils";
import { ToolbarIconButton, ToolbarTextButton } from "@/components/ui/toolbar-icon-button";

export function WorkflowStepToolbar({
  onDelete,
  onInfo,
  onShowJson,
  onTest,
  onCode,
  className,
}: {
  onDelete: () => void;
  onInfo?: () => void;
  onShowJson?: () => void;
  onTest?: () => void;
  onCode?: () => void;
  className?: string;
}) {
  const { t } = useTranslation("workflows");
  const { t: tc } = useTranslation("common");

  return (
    <div
      className={cn(
        "flex w-max max-w-none flex-nowrap items-center gap-1 rounded-lg bg-[var(--surface-container)] px-2 py-1 shadow-none",
        className,
      )}
    >
      <ToolbarIconButton icon="fa-info-circle" label={tc("info")} onClick={onInfo} />
      <ToolbarIconButton icon="fa-code" label={tc("code")} onClick={onCode} />
      <span className="mx-1 h-4 w-px shrink-0 bg-border" />
      <ToolbarTextButton icon="fa-file-code" label={tc("json")} onClick={onShowJson} />
      <ToolbarTextButton icon="fa-play" label={tc("test")} onClick={onTest} />
      <span className="mx-1 h-4 w-px shrink-0 bg-border" />
      <ToolbarTextButton icon="fa-edit" label={tc("rename")} />
      <ToolbarTextButton icon="fa-note-sticky" label={t("addNote")} />
      <ToolbarTextButton icon="fa-ban" label={tc("disable")} />
      <ToolbarTextButton
        icon="fa-trash"
        label={tc("delete")}
        variant="danger"
        onClick={onDelete}
      />
    </div>
  );
}
