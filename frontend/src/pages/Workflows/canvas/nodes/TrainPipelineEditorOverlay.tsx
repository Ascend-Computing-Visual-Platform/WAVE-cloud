import { ReactFlowProvider } from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { TrainCanvasInner } from "@/pages/Projects/train/canvas/TrainCanvasInner";

/**
 * Full-screen overlay shown when editing a training architecture from a workflow block.
 * Covers the workflow canvas and shows the full TrainCanvas with Save / Cancel buttons.
 */
export function TrainPipelineEditorOverlay({
  pipelineName,
  onSave,
  onCancel,
}: {
  pipelineName: string;
  onSave: () => void;
  onCancel: () => void;
}) {
  return (
    <div className="fixed inset-0 z-[9999] flex flex-col bg-background">
      {/* Top bar */}
      <div className="flex shrink-0 items-center justify-between border-b border-[var(--outline-variant)] bg-card px-4 py-2">
        <div className="flex items-center gap-2">
          <div className="flex size-7 items-center justify-center rounded bg-purple-100 dark:bg-purple-900/30">
            <i className="far fa-diagram-project text-sm text-purple-600" aria-hidden />
          </div>
          <span className="text-sm font-semibold text-foreground">
            Editing: {pipelineName}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            className="rounded-full px-4 py-1.5 text-sm text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
            onClick={onCancel}
          >
            Cancel
          </button>
          <button
            type="button"
            className="flex items-center gap-1.5 rounded-full bg-primary px-4 py-1.5 text-sm font-medium text-primary-foreground hover:bg-[var(--primary-interactive-hover)] transition-colors"
            onClick={onSave}
          >
            <i className="far fa-floppy-disk text-xs" aria-hidden />
            Save &amp; Close
          </button>
        </div>
      </div>

      {/* Canvas area */}
      <div className="flex-1 min-h-0">
        <ReactFlowProvider>
          <TrainCanvasInner onSave={onSave} hideToolbar />
        </ReactFlowProvider>
      </div>
    </div>
  );
}
