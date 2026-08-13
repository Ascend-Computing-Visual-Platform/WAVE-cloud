import { ReactFlowProvider } from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { Button } from "@/components/ui/button";
import { TrainCanvasInner } from "@/pages/Workflows/training-canvas/TrainCanvasInner";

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
          <Button type="button" variant="ghost" size="sm" onClick={onCancel}>
            Cancel
          </Button>
          <Button type="button" variant="default" size="sm" onClick={onSave}>
            <i className="far fa-floppy-disk text-xs" aria-hidden />
            Save &amp; Close
          </Button>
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
