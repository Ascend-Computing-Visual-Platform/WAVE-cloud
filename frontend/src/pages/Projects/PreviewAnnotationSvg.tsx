import { cn } from "@/lib/utils";
import {
  type ModeTool,
  type Point,
  type Rect,
  type CompletedPolygon,
  type ResizeHandle,
  HANDLE_VISUAL,
  HANDLE_CURSORS,
} from "./previewAnnotationTypes";
import { pointsToString, getHandlePositions } from "./previewAnnotationHelpers";

interface PreviewAnnotationSvgProps {
  imageSize: { w: number; h: number };
  displayPolygons: CompletedPolygon[];
  drawingPoints: Point[];
  mousePos: Point | null;
  drawLabel: { name: string; color: string } | null;
  selectionRect: Rect | null;
  modeTool: ModeTool;
  selectedPolygonIds: Set<string>;
  selectionBounds: Rect | null;
  primarySelectedColor: string;
  isNearFirst: boolean;
  isActivelyDrawing: boolean;
  overlayCursorClass: string;
  svgRef: React.RefObject<SVGSVGElement | null>;
  onPointerDown: (e: React.PointerEvent) => void;
  onPointerMove: (e: React.PointerEvent) => void;
  onPointerUp: (e: React.PointerEvent) => void;
  onClick: (e: React.MouseEvent) => void;
  onDoubleClick: (e: React.MouseEvent) => void;
  onMouseMove: (e: React.MouseEvent) => void;
  onMouseLeave: () => void;
  onContextMenu: (e: React.MouseEvent) => void;
  onBeginResize: (e: React.PointerEvent, handle: ResizeHandle) => void;
}

export function PreviewAnnotationSvg({
  imageSize,
  displayPolygons,
  drawingPoints,
  mousePos,
  drawLabel,
  selectionRect,
  modeTool,
  selectedPolygonIds,
  selectionBounds,
  primarySelectedColor,
  isNearFirst,
  isActivelyDrawing,
  overlayCursorClass,
  svgRef,
  onPointerDown,
  onPointerMove,
  onPointerUp,
  onClick,
  onDoubleClick,
  onMouseMove,
  onMouseLeave,
  onContextMenu,
  onBeginResize,
}: PreviewAnnotationSvgProps) {
  return (
    <svg
      ref={svgRef}
      className={cn("tpl-preview-overlay", overlayCursorClass)}
      viewBox={`0 0 ${imageSize.w} ${imageSize.h}`}
      preserveAspectRatio="xMinYMin meet"
      onClick={onClick}
      onDoubleClick={onDoubleClick}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onMouseMove={onMouseMove}
      onMouseLeave={onMouseLeave}
      onContextMenu={onContextMenu}
    >
      {displayPolygons.map((poly) => {
        const isSelected = selectedPolygonIds.has(poly.id);
        return (
          <polygon
            key={poly.id}
            className={cn(
              "tpl-annotation-polygon",
              modeTool === "move" && "tpl-annotation-polygon--clickable",
              isSelected && "tpl-annotation-polygon--selected",
            )}
            points={pointsToString(poly.points)}
            fill={poly.labelColor}
            fillOpacity={isSelected ? 0.28 : 0.18}
            stroke={poly.labelColor}
            strokeWidth={isSelected ? 3.5 : 2.5}
          />
        );
      })}

      {drawingPoints.length >= 1 && (
        <polyline
          className="tpl-annotation-drawing-line"
          points={pointsToString(drawingPoints)}
          fill="none"
          stroke={drawLabel?.color ?? "#2563eb"}
          strokeWidth={2}
          strokeDasharray={drawingPoints.length >= 2 ? "6 3" : undefined}
        />
      )}

      {drawingPoints.length >= 1 && mousePos && (
        <line
          className="tpl-annotation-rubber"
          x1={drawingPoints[drawingPoints.length - 1].x}
          y1={drawingPoints[drawingPoints.length - 1].y}
          x2={mousePos.x}
          y2={mousePos.y}
          stroke={drawLabel?.color ?? "#2563eb"}
          strokeWidth={1.5}
          strokeDasharray="5 4"
          opacity={0.6}
        />
      )}

      {drawingPoints.length >= 3 && mousePos && isNearFirst && (
        <line
          x1={drawingPoints[drawingPoints.length - 1].x}
          y1={drawingPoints[drawingPoints.length - 1].y}
          x2={drawingPoints[0].x}
          y2={drawingPoints[0].y}
          stroke={drawLabel?.color ?? "#2563eb"}
          strokeWidth={1.5}
          strokeDasharray="5 4"
          opacity={0.4}
        />
      )}

      {drawingPoints.map((pt, i) => {
        const isFirst = i === 0;
        return (
          <circle
            key={`dp-${i}`}
            className={cn("tpl-annotation-point", isFirst && "tpl-annotation-point--first")}
            cx={pt.x}
            cy={pt.y}
            r={isFirst && isNearFirst ? 7 : 4}
            fill={isFirst ? (drawLabel?.color ?? "#2563eb") : "#fff"}
            stroke={drawLabel?.color ?? "#2563eb"}
            strokeWidth={2}
            style={{ pointerEvents: "none" }}
          />
        );
      })}

      {isActivelyDrawing && drawingPoints.length > 0 && mousePos && !isNearFirst && (
        <circle
          cx={mousePos.x}
          cy={mousePos.y}
          r={3.5}
          fill={drawLabel?.color ?? "#2563eb"}
          fillOpacity={0.4}
          stroke={drawLabel?.color ?? "#2563eb"}
          strokeWidth={1}
          strokeOpacity={0.6}
          style={{ pointerEvents: "none" }}
        />
      )}

      {selectionRect && selectionRect.w > 0 && selectionRect.h > 0 && (
        <rect
          className="tpl-annotation-selection"
          x={selectionRect.x}
          y={selectionRect.y}
          width={selectionRect.w}
          height={selectionRect.h}
        />
      )}

      {modeTool === "move" && selectionBounds && selectedPolygonIds.size > 0 && (
        <g className="tpl-annotation-transform" aria-hidden={false}>
          <rect
            className="tpl-annotation-bbox"
            x={selectionBounds.x}
            y={selectionBounds.y}
            width={selectionBounds.w}
            height={selectionBounds.h}
            fill={primarySelectedColor}
          />
          {getHandlePositions(selectionBounds).map(({ handle, x, y }) => (
            <rect
              key={handle}
              className={cn("tpl-annotation-handle", `tpl-annotation-handle--${handle}`)}
              x={x - HANDLE_VISUAL / 2}
              y={y - HANDLE_VISUAL / 2}
              width={HANDLE_VISUAL}
              height={HANDLE_VISUAL}
              style={{ cursor: HANDLE_CURSORS[handle] }}
              onPointerDown={(e) => onBeginResize(e, handle)}
            />
          ))}
        </g>
      )}
    </svg>
  );
}
