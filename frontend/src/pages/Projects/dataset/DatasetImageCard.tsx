import { memo } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import type { ProjectImage } from "../shared/projectDatasetStore";
import { DatasetAnnotationThumb } from "./DatasetAnnotationThumb";

export const DatasetImageCard = memo(function DatasetImageCard({
  image,
  selected,
  showAnnotations,
  annotationData,
  onToggleSelect,
  onPreview,
}: {
  image: ProjectImage;
  selected: boolean;
  showAnnotations: boolean;
  annotationData?: unknown;
  onToggleSelect: () => void;
  onPreview: () => void;
}) {
  const { t } = useTranslation("projects");

  return (
    <li
      className={cn(
        "m3-dataset-image-card list-none",
        selected && "m3-dataset-image-card--selected",
      )}
      data-image-id={image.id}
    >
      <div
        className="m3-dataset-image-card-link"
        role="button"
        tabIndex={0}
        onClick={onPreview}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") onPreview();
        }}
      >
        <button
          type="button"
          title={t("datasetPage.searchSimilar")}
          className="m3-dataset-similar-btn absolute left-4 top-4 z-30 flex size-6 cursor-pointer items-center justify-center rounded-md border border-[var(--outline-variant)] bg-card text-foreground transition hover:bg-[var(--state-hover)]"
          onClick={(e) => {
            e.stopPropagation();
            toast.info(`${t("datasetPage.searchSimilar")} - 正在查找与 "${image.name}" 相似的图片...`);
          }}
        >
          <i className="fas fa-search text-xs" aria-hidden />
        </button>

        <div className="m3-dataset-image-thumb">
          <div className="m3-dataset-checkbox-btn absolute -right-0.5 -top-0.5 z-30">
            <label className="flex cursor-pointer items-center" aria-label={t("datasetPage.selectImage", { name: image.name })}>
              <span
                className={cn(
                  "group relative flex size-6 items-center justify-center overflow-hidden rounded-md border border-[var(--outline-variant)] bg-card shadow-sm transition hover:bg-[var(--state-hover)]",
                  selected && "border-primary bg-primary/10",
                )}
              >
                <i
                  className={cn(
                    "far fa-check pointer-events-none text-xs",
                    selected ? "text-primary" : "text-muted-foreground group-hover:text-foreground",
                  )}
                  aria-hidden
                />
                <input
                  type="checkbox"
                  className="absolute inset-0 m-0 size-6 cursor-pointer opacity-0"
                  checked={selected}
                  aria-checked={selected}
                  onChange={(e) => {
                    e.stopPropagation();
                    onToggleSelect();
                  }}
                  onClick={(e) => e.stopPropagation()}
                />
              </span>
            </label>
          </div>

          <DatasetAnnotationThumb
            src={image.previewUrl}
            annotationData={annotationData}
            showAnnotations={showAnnotations}
            fit="contain"
            className="absolute inset-0 size-full rounded-[var(--radius-sm)]"
          />

          {image.annotated ? (
            <div className="m3-dataset-train-badge">
              <i className="fas fa-running text-xs" aria-hidden />
              <span className="m3-dataset-train-badge-label">{t("datasetPage.trainBadge")}</span>
            </div>
          ) : null}
        </div>

        <p
          title={image.name}
          className="mt-2 truncate break-all text-center text-xs font-normal text-muted-foreground"
        >
          {image.name}
        </p>
      </div>
    </li>
  );
});
