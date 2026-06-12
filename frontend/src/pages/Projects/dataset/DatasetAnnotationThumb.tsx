import { useMemo, useState } from "react";
import { cn } from "@/lib/utils";
import { DatasetImageAnnotationOverlay } from "./DatasetImageAnnotationOverlay";
import { parseAnnotationPayload, type ImageAnnotationView } from "./datasetAnnotationShapes";

type DatasetAnnotationThumbProps = {
  src: string;
  alt?: string;
  annotationData?: unknown;
  showAnnotations: boolean;
  fit?: "cover" | "contain";
  className?: string;
  imgClassName?: string;
  onClick?: () => void;
  eager?: boolean;
  intrinsic?: boolean;
};

export function DatasetAnnotationThumb(props: DatasetAnnotationThumbProps) {
  return <DatasetAnnotationThumbInner key={props.src} {...props} />;
}

function DatasetAnnotationThumbInner({
  src,
  alt,
  annotationData,
  showAnnotations,
  fit = "cover",
  className,
  imgClassName,
  onClick,
  eager = false,
  intrinsic = false,
}: DatasetAnnotationThumbProps) {
  const [loaded, setLoaded] = useState(false);
  const [naturalSize, setNaturalSize] = useState<{ width: number; height: number } | null>(null);
  const absoluteFill = Boolean(className?.includes("absolute"));

  const annotation = useMemo<ImageAnnotationView | null>(() => {
    if (!showAnnotations || !annotationData || !naturalSize) return null;
    return parseAnnotationPayload(annotationData, naturalSize);
  }, [annotationData, naturalSize, showAnnotations]);

  const imgEl = (
    <img
      src={src}
      alt={alt ?? ""}
      data-testid={alt ? "SOURCE_IMAGE" : undefined}
      loading={eager ? "eager" : "lazy"}
      decoding="async"
      onLoad={(e) => {
        setLoaded(true);
        setNaturalSize({
          width: e.currentTarget.naturalWidth,
          height: e.currentTarget.naturalHeight,
        });
      }}
      className={cn(
        absoluteFill
          ? "absolute inset-0 block h-full w-full max-h-full max-w-full"
          : intrinsic
            ? "block h-auto w-auto max-h-full max-w-full"
            : "block size-full max-h-full max-w-full",
        fit === "cover" ? "object-cover" : "object-contain",
        "transition-opacity duration-200",
        loaded ? "opacity-100" : "opacity-0",
        imgClassName,
      )}
    />
  );

  const media = absoluteFill ? (
    <div className="absolute inset-0 overflow-hidden">
      {!loaded ? (
        <div className="absolute inset-0 animate-pulse bg-(--surface-container-high)" />
      ) : null}
      {imgEl}
      {annotation ? <DatasetImageAnnotationOverlay annotation={annotation} fit={fit} /> : null}
    </div>
  ) : (
    <>
      {!loaded ? (
        <div className="absolute inset-0 animate-pulse bg-(--surface-container-high)" />
      ) : null}
      {imgEl}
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
        {media}
      </button>
    );
  }

  return (
    <div
      className={cn(
        intrinsic ? "relative inline-block leading-none overflow-hidden" : "relative overflow-hidden",
        className,
      )}
    >
      {media}
    </div>
  );
}
