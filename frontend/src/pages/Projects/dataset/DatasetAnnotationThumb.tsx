import { useMemo, useState } from "react";
import { cn } from "@/lib/utils";
import { DatasetImageAnnotationOverlay } from "./DatasetImageAnnotationOverlay";
import { parseAnnotationPayload, type ImageAnnotationView } from "./datasetAnnotationShapes";

export function DatasetAnnotationThumb({
  src,
  alt,
  annotationData,
  showAnnotations,
  fit = "cover",
  className,
  imgClassName,
  onClick,
}: {
  src: string;
  alt?: string;
  annotationData?: unknown;
  showAnnotations: boolean;
  fit?: "cover" | "contain";
  className?: string;
  imgClassName?: string;
  onClick?: () => void;
}) {
  const [loaded, setLoaded] = useState(false);
  const [naturalSize, setNaturalSize] = useState<{ width: number; height: number } | null>(null);

  const annotation = useMemo<ImageAnnotationView | null>(() => {
    if (!showAnnotations || !annotationData || !naturalSize) return null;
    return parseAnnotationPayload(annotationData, naturalSize);
  }, [annotationData, naturalSize, showAnnotations]);

  const content = (
    <>
      {!loaded ? (
        <div className="absolute inset-0 animate-pulse bg-[var(--surface-container-high)]" />
      ) : null}
      <img
        src={src}
        alt={alt ?? ""}
        data-testid={alt ? "SOURCE_IMAGE" : undefined}
        loading="lazy"
        decoding="async"
        onLoad={(e) => {
          setLoaded(true);
          setNaturalSize({
            width: e.currentTarget.naturalWidth,
            height: e.currentTarget.naturalHeight,
          });
        }}
        className={cn(
          fit === "cover" ? "size-full object-cover" : "size-full object-contain",
          "transition-opacity duration-200",
          loaded ? "opacity-100" : "opacity-0",
          imgClassName,
        )}
      />
      {annotation ? <DatasetImageAnnotationOverlay annotation={annotation} fit={fit} /> : null}
    </>
  );

  if (onClick) {
    return (
      <button
        type="button"
        className={cn("relative block overflow-hidden", className)}
        onClick={onClick}
      >
        {content}
      </button>
    );
  }

  return <div key={src} className={cn("relative overflow-hidden", className)}>{content}</div>;
}
