import { cn } from "@/lib/utils";
import { notifyComingSoon } from "@/lib/uiFeedback";

function ToolbarIcon({ icon, label }: { icon: string; label: string }) {
  return (
    <button
      type="button"
      className="flex h-6 w-6 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
      aria-label={label}
      onClick={() => notifyComingSoon(label)}
    >
      <i className={cn("far text-xs", icon)} aria-hidden />
    </button>
  );
}

function ToolbarBtn({ icon, label }: { icon: string; label: string }) {
  return (
    <button
      type="button"
      className="flex h-6 items-center gap-1 rounded-md px-2 text-xs text-muted-foreground hover:bg-muted hover:text-foreground"
      onClick={() => notifyComingSoon(label)}
    >
      <i className={cn("far text-xs", icon)} aria-hidden />
      {label}
    </button>
  );
}

export function WorkflowStepToolbar({ onDelete }: { onDelete: () => void }) {
  return (
    <div className="nodrag nopan absolute -top-12 left-1/2 z-50 flex -translate-x-1/2 animate-in fade-in-0 slide-in-from-bottom-10 pb-4 duration-300">
      <div className="flex items-center gap-1 rounded-lg border border-border bg-card px-2 py-1">
        <ToolbarIcon icon="fa-info-circle" label="Info" />
        <ToolbarIcon icon="fa-book" label="Docs" />
        <ToolbarIcon icon="fa-code" label="Code" />
        <span className="mx-1 h-4 w-px bg-border" />
        <ToolbarBtn icon="fa-file-code" label="JSON" />
        <ToolbarBtn icon="fa-play" label="Test" />
        <span className="mx-1 h-4 w-px bg-border" />
        <ToolbarBtn icon="fa-edit" label="Rename" />
        <ToolbarBtn icon="fa-note-sticky" label="Add note" />
        <ToolbarBtn icon="fa-ban" label="Disable" />
        <button
          type="button"
          className="flex h-6 items-center gap-1 rounded-md px-2 text-xs text-pink-600 hover:bg-pink-50 hover:text-pink-700 dark:hover:bg-pink-950/30"
          onClick={onDelete}
        >
          <i className="far fa-trash text-xs" aria-hidden />
          Delete
        </button>
      </div>
    </div>
  );
}
