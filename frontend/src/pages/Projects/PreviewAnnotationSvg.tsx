import { cn } from "@/lib/utils";
import {
  type ModeTool,
  type Point,
  type Rect,
  type CompletedPolygon,
  type ResizeHandle,
  HANDLE_VISUAL,
  HANDLE_CURSORS,
  pointsToString,
  getHandlePositions,
} from "./previewAnnotationUtils";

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
  pxToUnit: (px: number) => number;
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
  pxToUnit,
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
  const strokeColor = drawLabel?.color ?? "#2563eb";
  const lineStroke = pxToUnit(2);
  const rubberStroke = pxToUnit(1.5);
  const pointRadius = pxToUnit(4);
  const firstPointRadius = pxToUnit(isNearFirst ? 7 : 4);
  const previewPointRadius = pxToUnit(3.5);
  const polygonStroke = pxToUnit(2.5);
  const polygonStrokeSelected = pxToUnit(3.5);
  const handleSize = pxToUnit(HANDLE_VISUAL);
  const selectionStroke = pxToUnit(1.5);

  return (
    <svg
      ref={svgRef}
      className={cn("tpl-preview-overlay", overlayCursorClass)}
      viewBox={`0 0 ${imageSize.w} ${imageSize.h}`}
      preserveAspectRatio="xMinYMin meet"
      width="100%"
      height="100%"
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
              modeTool === "polygon" && "tpl-annotation-polygon--reference",
              isSelected && "tpl-annotation-polygon--selected",
            )}
            points={pointsToString(poly.points)}
            fill={poly.labelColor}
            fillOpacity={modeTool === "polygon" ? 0.14 : isSelected ? 0.28 : 0.18}
            stroke={poly.labelColor}
            strokeWidth={modeTool === "polygon" ? polygonStroke : isSelected ? polygonStrokeSelected : polygonStroke}
          />
        );
      })}

      {drawingPoints.length >= 1 && (
        <polyline
          className="tpl-annotation-drawing-line"
          points={pointsToString(drawingPoints)}
          fill="none"
          stroke={strokeColor}
          strokeWidth={lineStroke}
          strokeDasharray={drawingPoints.length >= 2 ? `${pxToUnit(6)} ${pxToUnit(3)}` : undefined}
        />
      )}

      {drawingPoints.length >= 1 && mousePos && (
        <line
          className="tpl-annotation-rubber"
          x1={drawingPoints[drawingPoints.length - 1].x}
          y1={drawingPoints[drawingPoints.length - 1].y}
          x2={mousePos.x}
          y2={mousePos.y}
          stroke={strokeColor}
          strokeWidth={rubberStroke}
          strokeDasharray={`${pxToUnit(5)} ${pxToUnit(4)}`}
          opacity={0.85}
        />
      )}

      {drawingPoints.length >= 3 && mousePos && isNearFirst && (
        <line
          x1={drawingPoints[drawingPoints.length - 1].x}
          y1={drawingPoints[drawingPoints.length - 1].y}
          x2={drawingPoints[0].x}
          y2={drawingPoints[0].y}
          stroke={strokeColor}
          strokeWidth={rubberStroke}
          strokeDasharray={`${pxToUnit(5)} ${pxToUnit(4)}`}
          opacity={0.65}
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
            r={isFirst ? firstPointRadius : pointRadius}
            fill={isFirst ? strokeColor : "#fff"}
            stroke={strokeColor}
            strokeWidth={pxToUnit(2)}
            style={{ pointerEvents: "none" }}
          />
        );
      })}

      {isActivelyDrawing && drawingPoints.length > 0 && mousePos && !isNearFirst && (
        <circle
          cx={mousePos.x}
          cy={mousePos.y}
          r={previewPointRadius}
          fill={strokeColor}
          fillOpacity={0.45}
          stroke={strokeColor}
          strokeWidth={pxToUnit(1)}
          strokeOpacity={0.75}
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
          strokeWidth={selectionStroke}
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
            strokeWidth={selectionStroke}
          />
          {getHandlePositions(selectionBounds).map(({ handle, x, y }) => (
            <rect
              key={handle}
              className={cn("tpl-annotation-handle", `tpl-annotation-handle--${handle}`)}
              x={x - handleSize / 2}
              y={y - handleSize / 2}
              width={handleSize}
              height={handleSize}
              strokeWidth={selectionStroke}
              style={{ cursor: HANDLE_CURSORS[handle] }}
              onPointerDown={(e) => onBeginResize(e, handle)}
            />
          ))}
        </g>
      )}
    </svg>
  );
}
