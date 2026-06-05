import { cn } from "@/lib/utils";
import type { ImageAnnotationView } from "./datasetAnnotationShapes";

export function DatasetImageAnnotationOverlay({
  annotation,
  fit = "cover",
  className,
}: {
  annotation: ImageAnnotationView;
  fit?: "cover" | "contain";
  className?: string;
}) {
  if (annotation.shapes.length === 0) return null;

  const preserveAspectRatio = fit === "cover" ? "xMidYMid slice" : "xMidYMid meet";

  return (
    <svg
      className={cn("pointer-events-none absolute inset-0 size-full", className)}
      viewBox={`0 0 ${annotation.width} ${annotation.height}`}
      preserveAspectRatio={preserveAspectRatio}
      aria-hidden
    >
      {annotation.shapes.map((shape) => {
        if (shape.type === "box") {
          const w = shape.x2 - shape.x1;
          const h = shape.y2 - shape.y1;
          return (
            <g key={shape.id}>
              <rect
                x={shape.x1}
                y={shape.y1}
                width={w}
                height={h}
                fill={shape.color}
                fillOpacity={0.12}
                stroke={shape.color}
                strokeWidth={Math.max(1.5, annotation.width / 240)}
              />
            </g>
          );
        }

        const points = shape.points.map((p) => `${p.x},${p.y}`).join(" ");
        return (
          <g key={shape.id}>
            <polygon
              points={points}
              fill={shape.color}
              fillOpacity={0.12}
              stroke={shape.color}
              strokeWidth={Math.max(1.5, annotation.width / 240)}
            />
          </g>
        );
      })}
    </svg>
  );
}
