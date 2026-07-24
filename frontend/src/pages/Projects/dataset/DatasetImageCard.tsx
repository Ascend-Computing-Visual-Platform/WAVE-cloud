import { memo } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { Checkbox } from "@/components/ui/checkbox";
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
          className="m3-dataset-similar-btn absolute left-4 top-4 z-30 flex size-6 cursor-pointer items-center justify-center rounded-md bg-[var(--surface-container)] text-foreground transition hover:bg-[var(--state-hover)]"
          onClick={(e) => {
            e.stopPropagation();
            toast.info(`${t("datasetPage.searchSimilar")} - 正在查找与 "${image.name}" 相似的图片...`);
          }}
        >
          <i className="fas fa-search text-xs" aria-hidden />
        </button>

        <div className="m3-dataset-image-thumb">
          <div className="absolute right-1 top-1 z-30" onClick={(e) => e.stopPropagation()}>
            <Checkbox
              checked={selected}
              onCheckedChange={() => onToggleSelect()}
              aria-label={t("datasetPage.selectImage", { name: image.name })}
            />
          </div>

          <DatasetAnnotationThumb
            src={image.previewUrl}
            annotationData={annotationData}
            showAnnotations={showAnnotations}
            fit="contain"
            className="absolute inset-0 size-full"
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
