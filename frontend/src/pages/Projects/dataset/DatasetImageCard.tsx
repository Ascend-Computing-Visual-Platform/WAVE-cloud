import { memo } from "react";
import { useTranslation } from "react-i18next";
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
        <div className="m3-dataset-image-thumb">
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

        <div className="absolute right-2 top-2 z-10">
          <Checkbox
            checked={selected}
            onClick={(event) => event.stopPropagation()}
            onCheckedChange={() => onToggleSelect()}
            aria-label={t("datasetPage.selectImage", { name: image.name })}
          />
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
