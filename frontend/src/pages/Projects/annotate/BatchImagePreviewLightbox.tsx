import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import { createPortal } from "react-dom";
import { cn } from "@/lib/utils";
import type { ProjectImage } from "../shared/projectDatasetStore";
import { DatasetAnnotationThumb } from "../dataset/DatasetAnnotationThumb";

export function BatchImagePreviewLightbox({
  image,
  onClose,
  onDelete,
  showAnnotations = false,
  annotationData,
}: {
  image: ProjectImage;
  onClose: () => void;
  onDelete?: () => void;
  showAnnotations?: boolean;
  annotationData?: unknown;
}) {
  const { t } = useTranslation("projects");

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  useEffect(() => {
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = "";
    };
  }, []);

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center"
      role="dialog"
      aria-modal="true"
      aria-label={t("datasetPage.previewDialog", { name: image.name })}
    >
      <button
        type="button"
        className="absolute inset-0 bg-black/60"
        aria-label={t("preview.close")}
        onClick={onClose}
      />

      <div className="pointer-events-auto relative z-10 p-6 md:p-12">
        <div className="relative inline-block max-h-[85vh] max-w-[min(90vw,100%)] bg-[var(--surface-container-high)]">
          <DatasetAnnotationThumb
            src={image.previewUrl}
            alt={image.name}
            annotationData={annotationData}
            showAnnotations={showAnnotations}
            fit="contain"
            eager
            intrinsic
            imgClassName="max-h-[85vh] max-w-[min(90vw,100%)]"
          />

          <button
            type="button"
            className={cn(
              "absolute -right-10 top-0 flex size-8 items-center justify-center rounded-full",
              "bg-card text-foreground shadow-lg transition-colors duration-200",
              "hover:bg-red-500 hover:text-white md:-right-12 dark:hover:bg-red-600",
            )}
            aria-label={t("preview.close")}
            onClick={onClose}
          >
            <svg className="size-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden>
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={4} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>

          {onDelete ? (
            <div className="absolute -right-10 top-12 z-10 md:-right-12">
              <button
                type="button"
                className={cn(
                  "flex size-8 items-center justify-center rounded-full bg-red-500 shadow-lg dark:bg-red-600",
                  "transition-all duration-200 hover:scale-110 hover:bg-red-600 dark:hover:bg-red-700",
                )}
                title={t("preview.deleteImage")}
                aria-label={t("preview.deleteImage")}
                onClick={onDelete}
              >
                <i className="fas fa-trash text-sm text-white" aria-hidden />
              </button>
            </div>
          ) : null}
        </div>
      </div>
    </div>,
    document.body,
  );
}
