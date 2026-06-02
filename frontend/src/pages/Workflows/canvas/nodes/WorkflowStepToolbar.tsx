import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

function ToolbarIcon({ icon, label }: { icon: string; label: string }) {
  return (
    <button
      type="button"
      className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
      aria-label={label}
      onClick={() => toast.info(`${label} - 功能开发中`)}
    >
      <i className={cn("far text-xs", icon)} aria-hidden />
    </button>
  );
}

function ToolbarBtn({ icon, label, onClick }: { icon: string; label: string; onClick?: () => void }) {
  return (
    <button
      type="button"
      className="flex h-6 shrink-0 items-center gap-1 whitespace-nowrap rounded-md px-2 text-xs text-muted-foreground hover:bg-muted hover:text-foreground"
      onClick={onClick ?? (() => toast.info(`${label} - 功能开发中`))}
    >
      <i className={cn("far text-xs", icon)} aria-hidden />
      {label}
    </button>
  );
}

export function WorkflowStepToolbar({
  onDelete,
  className,
}: {
  onDelete: () => void;
  className?: string;
}) {
  const { t } = useTranslation("workflows");
  const { t: tc } = useTranslation("common");

  return (
    <div className={cn("flex w-max max-w-none flex-nowrap items-center gap-1 rounded-lg border border-border bg-card px-2 py-1 shadow-none", className)}>
      <ToolbarIcon icon="fa-info-circle" label={tc("info")} />
      <ToolbarIcon icon="fa-book" label={tc("docs")} />
      <ToolbarIcon icon="fa-code" label={tc("code")} />
      <span className="mx-1 h-4 w-px shrink-0 bg-border" />
      <ToolbarBtn icon="fa-file-code" label={tc("json")} />
      <ToolbarBtn icon="fa-play" label={tc("test")} />
      <span className="mx-1 h-4 w-px shrink-0 bg-border" />
      <ToolbarBtn icon="fa-edit" label={tc("rename")} />
      <ToolbarBtn icon="fa-note-sticky" label={t("addNote")} />
      <ToolbarBtn icon="fa-ban" label={tc("disable")} />
      <button
        type="button"
        className="flex h-6 shrink-0 items-center gap-1 whitespace-nowrap rounded-md px-2 text-xs text-pink-600 hover:bg-pink-50 hover:text-pink-700 dark:hover:bg-pink-950/30"
        onClick={onDelete}
      >
        <i className="far fa-trash text-xs" aria-hidden />
        {tc("delete")}
      </button>
    </div>
  );
}
