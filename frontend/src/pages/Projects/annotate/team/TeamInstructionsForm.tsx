import { lazy, Suspense } from "react";
import { useTranslation } from "react-i18next";
import "@uiw/react-md-editor/markdown-editor.css";
import { Button } from "@/components/ui/button";
import { useEditorColorMode } from "./useEditorColorMode";

// 懒加载：MDEditor 整包（codemirror + remark + dompurify）约 1MB，仅打开编辑器时下载
const MDEditor = lazy(() => import("@uiw/react-md-editor"));

export function TeamInstructionsForm({
  draft,
  onDraftChange,
  onClose,
  onSave,
}: {
  draft: string;
  onDraftChange: (value: string) => void;
  onClose: () => void;
  onSave: () => void;
}) {
  const { t } = useTranslation("projects");
  const colorMode = useEditorColorMode();

  return (
    <div className="m3-team-instructions-form flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <i className="far fa-file-alt shrink-0 text-muted-foreground" aria-hidden />
          <span className="text-sm font-semibold text-foreground">{t("teamPanel.instructionsTitle")}</span>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          className="size-6 shrink-0 rounded-full shadow-none"
          aria-label={t("teamPanel.instructionsClose")}
          onClick={onClose}
        >
          <i className="fal fa-times text-xs" aria-hidden />
        </Button>
      </div>
      <p className="text-sm text-muted-foreground">{t("teamPanel.instructionsDescFull")}</p>
      <div className="editAnnotationInstructions" data-color-mode={colorMode}>
        <Suspense fallback={<div className="h-[200px] animate-pulse rounded bg-muted" />}>
          <MDEditor
            value={draft}
            onChange={(value) => onDraftChange(value ?? "")}
            height={200}
            preview="edit"
            visibleDragbar={false}
          />
        </Suspense>
      </div>
      <Button type="button" size="sm" className="w-full shadow-none sm:w-auto" onClick={onSave}>
        {t("teamPanel.saveInstructionsBtn")}
      </Button>
    </div>
  );
}
