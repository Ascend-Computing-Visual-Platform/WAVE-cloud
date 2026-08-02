import { lazy, Suspense, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import "@uiw/react-md-editor/markdown-editor.css";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  getProjectBatch,
  updateBatchInstructions,
} from "../shared/projectDatasetStore";
import { useProjectDataset } from "../shared/useProjectDataset";
import { pe } from "../shared/projectM3Classes";

// 懒加载：MDEditor 整包（codemirror + remark + dompurify）约 1MB，仅进入编辑态时下载
const MDEditor = lazy(() => import("@uiw/react-md-editor"));

function useColorMode(): "light" | "dark" {
  const [mode, setMode] = useState<"light" | "dark">(() =>
    typeof document !== "undefined" && document.documentElement.classList.contains("dark")
      ? "dark"
      : "light",
  );

  useEffect(() => {
    const root = document.documentElement;
    const observer = new MutationObserver(() => {
      setMode(root.classList.contains("dark") ? "dark" : "light");
    });
    observer.observe(root, { attributes: true, attributeFilter: ["class"] });
    return () => observer.disconnect();
  }, []);

  return mode;
}

export function AnnotationInstructionsSection({
  projectSlug,
  batchId,
}: {
  projectSlug: string;
  batchId: string;
}) {
  const { t } = useTranslation(["projects", "common"]);
  useProjectDataset(projectSlug);
  const batch = getProjectBatch(projectSlug, batchId);
  const savedInstructions = batch?.instructions ?? "";
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(savedInstructions);
  const colorMode = useColorMode();

  if (!batch) return null;

  const hasChanges = draft !== savedInstructions;

  const handleCancel = () => {
    setDraft(savedInstructions);
    setEditing(false);
  };

  const handleSave = () => {
    updateBatchInstructions(projectSlug, batchId, draft);
    setEditing(false);
  };

  if (editing) {
    return (
      <div className="pt-4">
        <div className="text-base font-semibold">{t("annotateBoard.instructionsSection.title")}</div>
        <div
          className="editAnnotationInstructions mt-2"
          data-color-mode={colorMode}
        >
          <Suspense fallback={<div className="h-[200px] animate-pulse rounded bg-muted" />}>
            <MDEditor
              value={draft}
              onChange={(value) => setDraft(value ?? "")}
              height={200}
              preview="edit"
              visibleDragbar={false}
            />
          </Suspense>
        </div>
        <div className="mt-2 flex flex-row justify-end gap-2">
          <Button type="button" variant="secondary" size="xs" onClick={handleCancel}>
            {t("common:cancel")}
          </Button>
          <Button type="button" size="xs" disabled={!hasChanges} onClick={handleSave}>
            {t("annotateBoard.instructionsSection.save")}
          </Button>
        </div>
      </div>
    );
  }

  const hasInstructions = savedInstructions.trim().length > 0;

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-row items-center justify-between">
        <h3 className={pe.fieldLabel}>{t("annotateBoard.instructionsSection.title")}</h3>
        <Button
          type="button"
          variant="ghost"
          size="xs"
          className="h-auto px-1 text-primary shadow-none"
          onClick={() => {
            setDraft(savedInstructions);
            setEditing(true);
          }}
        >
          <i className="fas fa-edit text-[10px]" aria-hidden /> {t("annotateBoard.instructionsSection.edit")}
        </Button>
      </div>
      {hasInstructions ? (
        <div
          className={cn(
            "border-l-2 pl-3 text-sm text-foreground",
            pe.outline,
            "[&_p]:my-0 [&_p+p]:mt-2 [&_ul]:my-1 [&_ol]:my-1",
          )}
        >
          <ReactMarkdown remarkPlugins={[remarkGfm]}>{savedInstructions}</ReactMarkdown>
        </div>
      ) : (
        <div className={cn("border-l-2 pl-3", pe.outline, pe.body)}>
          <p>{t("annotateBoard.instructionsSection.empty")}</p>
        </div>
      )}
    </div>
  );
}
