import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

export function TrainCanvasToolbar({
  pipelineName,
  dirty,
  onSave,
  onAutoLayout,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
}: {
  pipelineName: string;
  dirty: boolean;
  onSave: () => void;
  onAutoLayout: () => void;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
}) {
  return (
    <div className="absolute top-4 right-4 z-30 flex items-center gap-2">
      <div className="flex items-center gap-1.5 rounded-full bg-[var(--surface-container)] border border-[var(--outline-variant)] px-2 py-1.5 shadow-none">
        <span className="text-xs font-medium text-foreground max-w-[120px] truncate">
          {pipelineName}
        </span>
        {dirty ? (
          <span className="shrink-0 rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-medium text-amber-800 dark:bg-amber-900/30 dark:text-amber-400">
            Unsaved
          </span>
        ) : null}
      </div>

      <div className="flex items-center gap-1 rounded-full bg-[var(--surface-container)] border border-[var(--outline-variant)] px-1 py-1 shadow-none">
        <button
          type="button"
          className={cn(
            "flex size-7 items-center justify-center rounded-full text-muted-foreground hover:text-foreground hover:bg-[var(--state-hover)] transition-colors",
            !canUndo && "opacity-30 pointer-events-none",
          )}
          title="Undo"
          onClick={onUndo}
        >
          <i className="far fa-undo text-xs" aria-hidden />
        </button>
        <button
          type="button"
          className={cn(
            "flex size-7 items-center justify-center rounded-full text-muted-foreground hover:text-foreground hover:bg-[var(--state-hover)] transition-colors",
            !canRedo && "opacity-30 pointer-events-none",
          )}
          title="Redo"
          onClick={onRedo}
        >
          <i className="far fa-redo text-xs" aria-hidden />
        </button>
        <div className="w-px h-4 bg-[var(--divider)] mx-0.5" />
        <button
          type="button"
          className="flex size-7 items-center justify-center rounded-full text-muted-foreground hover:text-foreground hover:bg-[var(--state-hover)] transition-colors"
          title="Auto Layout"
          onClick={onAutoLayout}
        >
          <i className="far fa-arrows-to-dot text-xs" aria-hidden />
        </button>
      </div>

      <Button type="button" size="sm" className="gap-1.5 rounded-full" onClick={onSave}>
        <i className="far fa-floppy-disk text-[10px]" />
        Save
      </Button>
    </div>
  );
}
