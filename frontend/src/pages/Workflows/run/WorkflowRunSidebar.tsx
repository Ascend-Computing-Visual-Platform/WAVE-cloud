import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { useTranslation } from "react-i18next";
import {
  clampWorkflowRunPanelWidth,
  loadWorkflowRunPanelWidth,
  saveWorkflowRunPanelWidth,
  WORKFLOW_RUN_PANEL_DEFAULT_WIDTH,
} from "../canvas/panels/panelLayouts";
import { useWorkflowRun } from "./useWorkflowRun";
import { WorkflowRunPanelContent } from "./WorkflowRunPanelContent";

export function WorkflowRunSidebar({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation("workflows");
  const run = useWorkflowRun();
  const [width, setWidth] = useState(loadWorkflowRunPanelWidth);
  const resizeRef = useRef<{ startX: number; startWidth: number } | null>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  const onResizePointerDown = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>) => {
      e.preventDefault();
      resizeRef.current = { startX: e.clientX, startWidth: width };
      e.currentTarget.setPointerCapture(e.pointerId);
    },
    [width],
  );

  const onResizePointerMove = useCallback((e: ReactPointerEvent<HTMLDivElement>) => {
    if (!resizeRef.current) return;
    const delta = resizeRef.current.startX - e.clientX;
    const parentW = panelRef.current?.parentElement?.clientWidth ?? 1200;
    setWidth(
      clampWorkflowRunPanelWidth(resizeRef.current.startWidth + delta, parentW - 48),
    );
  }, []);

  const onResizePointerUp = useCallback((e: ReactPointerEvent<HTMLDivElement>) => {
    if (!resizeRef.current) return;
    resizeRef.current = null;
    e.currentTarget.releasePointerCapture(e.pointerId);
    setWidth((w) => {
      saveWorkflowRunPanelWidth(w);
      return w;
    });
  }, []);

  useEffect(() => {
    if (width === WORKFLOW_RUN_PANEL_DEFAULT_WIDTH) return;
    saveWorkflowRunPanelWidth(width);
  }, [width]);

  return (
    <div
      ref={panelRef}
      className="relative flex h-full min-h-0 shrink-0 flex-col border-l border-border bg-card shadow-none"
      style={{ width }}
      data-walkthrough="preview-panel"
    >
      <div
        role="separator"
        aria-orientation="vertical"
        aria-label="Resize run panel"
        className="absolute -left-1.5 top-0 z-50 h-full w-3 cursor-col-resize after:absolute after:inset-y-0 after:left-1/2 after:w-px after:-translate-x-1/2 after:bg-border after:transition-colors hover:after:bg-primary/40 active:after:bg-primary"
        onPointerDown={onResizePointerDown}
        onPointerMove={onResizePointerMove}
        onPointerUp={onResizePointerUp}
        onPointerCancel={onResizePointerUp}
      />

      <div className="previewWorkflowUI flex min-h-0 flex-1 flex-col">
        <div className="flex shrink-0 items-center justify-between border-b border-border px-4 py-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
            <i className="far fa-play text-sm" aria-hidden />
            <span>{t("runWorkflow")}</span>
          </div>
          <button
            type="button"
            aria-label={t("close")}
            className="flex h-8 w-8 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            onClick={onClose}
          >
            <i className="far fa-times text-sm" aria-hidden />
          </button>
        </div>

        <WorkflowRunPanelContent run={run} fileInputId="workflow-run-file-input" />
      </div>
    </div>
  );
}
