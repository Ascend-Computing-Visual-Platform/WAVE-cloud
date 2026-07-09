import { useState } from "react";
import { useTranslation } from "react-i18next";
import { type Node, type NodeProps } from "@xyflow/react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useWorkflowStore } from "@/stores/workflowStore";
import type { RFNodeData } from "@/types/workflow";

const QUICK_CHIP_KEYS = [
  "quickChips.countAnimals",
  "quickChips.alertSafetyViolation",
  "quickChips.weldDefectInspection",
] as const;

export function EmptyPromptNode(props: NodeProps<Node<RFNodeData>>) {
  void props;
  const { t } = useTranslation("workflows");
  const [minimized, setMinimized] = useState(false);
  const [draft, setDraft] = useState("");
  const sendFromCanvas = useWorkflowStore((s) => s.sendFromCanvas);

  function handleSubmit(text?: string) {
    const value = (text ?? draft).trim();
    if (!value) return;
    sendFromCanvas(value);
    setDraft("");
    setMinimized(true);
  }

  function handleMinimize() {
    setMinimized(true);
    sendFromCanvas("");
  }

  if (minimized) {
    return (
      <div className="nodrag nowheel nopan flex w-[576px] flex-col items-center" style={{ pointerEvents: "all" }}>
        <Button type="button" variant="outline" size="sm" onClick={() => setMinimized(false)}>
          <i className="far fa-plus mr-2 text-xs" />
          {t("expandWorkflowPrompt")}
        </Button>
      </div>
    );
  }

  return (
    <div className="nodrag nowheel nopan flex w-[576px] flex-col items-center" style={{ pointerEvents: "all", transform: "translateY(-50%)" }}>
      <div className="workflow-panel w-full rounded-[var(--radius-xl)] border-2 border-border p-8 pb-4">
        <div className="mb-6 flex items-start justify-between">
          <div className="w-7" aria-hidden />
          <h2 className="text-xl font-semibold text-foreground">
            {t("whatAreYouBuilding")}
          </h2>
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            aria-label={t("minimize")}
            onClick={handleMinimize}
          >
            <i className="far fa-minus text-xs" />
          </Button>
        </div>

        <div className="relative">
          <textarea
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder={t("emptyPromptPlaceholder")}
            rows={4}
            className="w-full resize-none rounded-[var(--radius-md)] border-0 bg-muted/80 px-4 py-3 pr-12 font-sans text-sm text-foreground placeholder:text-muted-foreground ring-1 ring-border focus:outline-none focus:ring-2 focus:ring-ring"
            style={{ overflowY: "hidden", minHeight: 110, height: 110 }}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                handleSubmit();
              }
            }}
          />
          <span className="absolute bottom-3 right-3">
            <Button
              type="button"
              size="icon-sm"
              disabled={!draft.trim()}
              aria-label={t("send")}
              onClick={() => handleSubmit()}
            >
              <i className="fas fa-arrow-up text-sm" />
            </Button>
          </span>
        </div>

        <div className="mt-3 flex flex-wrap justify-center gap-1.5">
          {QUICK_CHIP_KEYS.map((key) => (
            <Button
              key={key}
              type="button"
              variant="tonal"
              size="xs"
              className="h-auto rounded-full px-2.5 py-1 text-[11px]"
              onClick={() => handleSubmit(t(key))}
            >
              {t(key)}
            </Button>
          ))}
        </div>
      </div>

      <div className="mt-5 flex w-full items-center gap-3 px-4">
        <div className="h-px flex-1 bg-border" />
        <span className="text-xs text-muted-foreground">{t("or")}</span>
        <div className="h-px flex-1 bg-border" />
      </div>

      <div className="mt-3 flex items-center gap-2">
        <Button
          type="button"
          variant="ghost"
          size="xs"
          className="gap-1.5"
          onClick={() => {
            sendFromCanvas(t("addDetectionBlockPrompt"));
            setMinimized(true);
          }}
        >
          <i className="far fa-plus text-[10px]" />
          {t("addBlock")}
        </Button>
        <span className="text-border">?</span>
        <Button
          type="button"
          variant="ghost"
          size="xs"
          className="gap-1.5"
          onClick={() => toast.info(`${t("templateLibrary")} - 功能开发中`)}
        >
          <i className="far fa-layer-group text-[10px]" />
          {t("loadTemplate")}
        </Button>
      </div>
    </div>
  );
}
