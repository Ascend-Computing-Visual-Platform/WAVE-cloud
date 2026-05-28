import { useCallback, type Dispatch, type MutableRefObject, type RefObject, type SetStateAction } from "react";
import {
  type CompletedPolygon,
  type ModeTool,
  type Point,
  type Rect,
  type ResizeHandle,
  CLOSE_THRESHOLD,
  HANDLE_HIT,
  computeResizedBounds,
  distance,
  findHandleAtPoint,
  findPolygonAtPoint,
  generateId,
  getPolygonBounds,
  normalizeRect,
  rectsIntersect,
  resolveLabelColor,
  transformPointsToBounds,
} from "./previewAnnotationUtils";

type DragState = {
  type: "select" | "pan" | "resize";
  startClient: Point;
  startPan: Point;
  startSvg: Point;
  currentSvg: Point;
  handle?: ResizeHandle;
  startBounds?: Rect;
  originalPoints?: Map<string, Point[]>;
} | null;

interface UsePreviewAnnotationInteractionsOptions {
  svgRef: RefObject<SVGSVGElement | null>;
  dragRef: MutableRefObject<DragState>;
  didDragRef: MutableRefObject<boolean>;
  suppressClickRef: MutableRefObject<boolean>;
  modeTool: ModeTool;
  pan: Point;
  setPan: Dispatch<SetStateAction<Point>>;
  completedPolygons: CompletedPolygon[];
  setCompletedPolygons: Dispatch<SetStateAction<CompletedPolygon[]>>;
  selectedPolygonIds: Set<string>;
  setSelectedPolygonIds: Dispatch<SetStateAction<Set<string>>>;
  selectionBounds: Rect | null;
  displayPolygons: CompletedPolygon[];
  drawingPoints: Point[];
  setDrawingPoints: Dispatch<SetStateAction<Point[]>>;
  drawLabel: { name: string; color: string } | null;
  canDraw: boolean;
  isPolygonTool: boolean;
  isDragging: boolean;
  pxToUnit: (px: number) => number;
  setMousePos: Dispatch<SetStateAction<Point | null>>;
  setSelectionRect: Dispatch<SetStateAction<Rect | null>>;
  setIsDragging: Dispatch<SetStateAction<boolean>>;
}

export function usePreviewAnnotationInteractions({
  svgRef,
  dragRef,
  didDragRef,
  suppressClickRef,
  modeTool,
  pan,
  setPan,
  completedPolygons,
  setCompletedPolygons,
  selectedPolygonIds,
  setSelectedPolygonIds,
  selectionBounds,
  displayPolygons,
  drawingPoints,
  setDrawingPoints,
  drawLabel,
  canDraw,
  isPolygonTool,
  isDragging,
  pxToUnit,
  setMousePos,
  setSelectionRect,
  setIsDragging,
}: UsePreviewAnnotationInteractionsOptions) {
  const toSvgPoint = useCallback((clientX: number, clientY: number): Point | null => {
    const svg = svgRef.current;
    if (!svg) return null;
    const ctm = svg.getScreenCTM();
    if (!ctm) return null;
    const inv = ctm.inverse();
    const pt = svg.createSVGPoint();
    pt.x = clientX;
    pt.y = clientY;
    const svgPt = pt.matrixTransform(inv);
    return { x: svgPt.x, y: svgPt.y };
  }, [svgRef]);

  const finalizeSelection = useCallback(
    (start: Point, end: Point) => {
      const rect = normalizeRect(start, end);
      if (rect.w < 3 && rect.h < 3) {
        setSelectedPolygonIds(new Set());
        return;
      }
      const matched = displayPolygons
        .filter((poly) => rectsIntersect(rect, getPolygonBounds(poly.points)))
        .map((poly) => poly.id);
      setSelectedPolygonIds(new Set(matched));
    },
    [displayPolygons, setSelectedPolygonIds],
  );

  const beginResize = useCallback(
    (e: React.PointerEvent, handle: ResizeHandle) => {
      e.stopPropagation();
      if (modeTool !== "move" || !selectionBounds) return;

      const originalPoints = new Map<string, Point[]>();
      for (const poly of completedPolygons) {
        if (selectedPolygonIds.has(poly.id)) {
          originalPoints.set(
            poly.id,
            poly.points.map((p) => ({ ...p })),
          );
        }
      }

      didDragRef.current = true;
      suppressClickRef.current = true;
      dragRef.current = {
        type: "resize",
        startClient: { x: e.clientX, y: e.clientY },
        startPan: { ...pan },
        startSvg: { x: 0, y: 0 },
        currentSvg: { x: 0, y: 0 },
        handle,
        startBounds: selectionBounds,
        originalPoints,
      };
      setIsDragging(true);
      svgRef.current?.setPointerCapture(e.pointerId);
    },
    [
      modeTool,
      selectionBounds,
      completedPolygons,
      selectedPolygonIds,
      pan,
      didDragRef,
      suppressClickRef,
      dragRef,
      setIsDragging,
      svgRef,
    ],
  );

  const handlePointerDown = useCallback(
    (e: React.PointerEvent) => {
      if (e.button !== 0) return;
      const pt = toSvgPoint(e.clientX, e.clientY);
      if (!pt) return;

      if (modeTool === "move") {
        if (selectionBounds) {
          const handle = findHandleAtPoint(pt, selectionBounds, pxToUnit(HANDLE_HIT));
          if (handle) {
            beginResize(e, handle);
            return;
          }
        }

        e.currentTarget.setPointerCapture(e.pointerId);
        didDragRef.current = false;
        suppressClickRef.current = false;
        dragRef.current = {
          type: "select",
          startClient: { x: e.clientX, y: e.clientY },
          startPan: { ...pan },
          startSvg: pt,
          currentSvg: pt,
        };
        return;
      }

      if (modeTool === "pan") {
        e.currentTarget.setPointerCapture(e.pointerId);
        dragRef.current = {
          type: "pan",
          startClient: { x: e.clientX, y: e.clientY },
          startPan: { ...pan },
          startSvg: pt,
          currentSvg: pt,
        };
        setIsDragging(true);
      }
    },
    [
      modeTool,
      pan,
      toSvgPoint,
      selectionBounds,
      pxToUnit,
      beginResize,
      didDragRef,
      suppressClickRef,
      dragRef,
      setIsDragging,
    ],
  );

  const handlePointerMove = useCallback(
    (e: React.PointerEvent) => {
      const drag = dragRef.current;
      if (!drag) {
        if (isPolygonTool && canDraw) {
          const pt = toSvgPoint(e.clientX, e.clientY);
          if (pt) setMousePos(pt);
        }
        return;
      }

      if (drag.type === "pan") {
        const dx = e.clientX - drag.startClient.x;
        const dy = e.clientY - drag.startClient.y;
        setPan({ x: drag.startPan.x + dx, y: drag.startPan.y + dy });
        return;
      }

      if (drag.type === "resize" && drag.handle && drag.startBounds && drag.originalPoints) {
        const pt = toSvgPoint(e.clientX, e.clientY);
        if (!pt) return;
        const newBounds = computeResizedBounds(drag.startBounds, drag.handle, pt);
        setCompletedPolygons((prev) =>
          prev.map((poly) => {
            const orig = drag.originalPoints?.get(poly.id);
            if (!orig) return poly;
            return {
              ...poly,
              points: transformPointsToBounds(orig, drag.startBounds!, newBounds),
            };
          }),
        );
        return;
      }

      if (drag.type === "select") {
        const dx = e.clientX - drag.startClient.x;
        const dy = e.clientY - drag.startClient.y;
        if (!didDragRef.current && (Math.abs(dx) > 4 || Math.abs(dy) > 4)) {
          didDragRef.current = true;
          setIsDragging(true);
          setSelectionRect(normalizeRect(drag.startSvg, drag.startSvg));
        }
        if (!didDragRef.current) return;

        const pt = toSvgPoint(e.clientX, e.clientY);
        if (!pt) return;
        drag.currentSvg = pt;
        setSelectionRect(normalizeRect(drag.startSvg, pt));
      }
    },
    [
      isPolygonTool,
      canDraw,
      toSvgPoint,
      dragRef,
      didDragRef,
      setPan,
      setCompletedPolygons,
      setIsDragging,
      setSelectionRect,
      setMousePos,
    ],
  );

  const handlePointerUp = useCallback(
    (e: React.PointerEvent) => {
      const drag = dragRef.current;
      if (!drag) return;

      if (drag.type === "resize") {
        e.preventDefault();
        suppressClickRef.current = true;
        window.setTimeout(() => {
          suppressClickRef.current = false;
        }, 0);
      }

      if (drag.type === "select" && didDragRef.current) {
        e.preventDefault();
        const pt = toSvgPoint(e.clientX, e.clientY);
        if (pt) finalizeSelection(drag.startSvg, pt);
        suppressClickRef.current = true;
        window.setTimeout(() => {
          suppressClickRef.current = false;
        }, 0);
      }

      dragRef.current = null;
      setSelectionRect(null);
      setIsDragging(false);
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        /* already released */
      }
    },
    [
      dragRef,
      didDragRef,
      suppressClickRef,
      finalizeSelection,
      toSvgPoint,
      setSelectionRect,
      setIsDragging,
    ],
  );

  const handleSvgClick = useCallback(
    (e: React.MouseEvent) => {
      if (suppressClickRef.current) return;
      const pt = toSvgPoint(e.clientX, e.clientY);
      if (!pt) return;

      if (modeTool === "move") {
        const hit = findPolygonAtPoint(pt, displayPolygons);
        if (hit) {
          setSelectedPolygonIds(new Set([hit.id]));
        } else {
          setSelectedPolygonIds(new Set());
        }
        return;
      }

      if (modeTool !== "polygon" || !canDraw) return;

      if (drawingPoints.length >= 3) {
        const first = drawingPoints[0];
        if (distance(pt, first) < pxToUnit(CLOSE_THRESHOLD)) {
          if (!drawLabel) return;
          setCompletedPolygons((prev) => [
            ...prev,
            {
              id: generateId(),
              points: drawingPoints,
              labelName: drawLabel.name,
              labelColor: resolveLabelColor(drawLabel.color),
            },
          ]);
          setDrawingPoints([]);
          setMousePos(null);
          setSelectedPolygonIds(new Set());
          return;
        }
      }

      setDrawingPoints((prev) => [...prev, pt]);
    },
    [
      suppressClickRef,
      toSvgPoint,
      modeTool,
      displayPolygons,
      canDraw,
      drawingPoints,
      drawLabel,
      pxToUnit,
      setSelectedPolygonIds,
      setCompletedPolygons,
      setDrawingPoints,
      setMousePos,
    ],
  );

  const handleSvgDoubleClick = useCallback(
    (e: React.MouseEvent) => {
      if (modeTool !== "polygon" || drawingPoints.length === 0) return;
      e.preventDefault();
      setDrawingPoints([]);
      setMousePos(null);
    },
    [modeTool, drawingPoints.length, setDrawingPoints, setMousePos],
  );

  const handleSvgContextMenu = useCallback(
    (e: React.MouseEvent) => {
      if (modeTool !== "polygon" || drawingPoints.length === 0) return;
      e.preventDefault();
      setDrawingPoints((prev) => prev.slice(0, -1));
    },
    [modeTool, drawingPoints.length, setDrawingPoints],
  );

  const handleSvgMouseLeave = useCallback(() => {
    if (isPolygonTool) setMousePos(null);
  }, [isPolygonTool, setMousePos]);

  const handleSvgMouseMove = useCallback(
    (e: React.MouseEvent) => {
      if (!isPolygonTool || !canDraw || isDragging) return;
      const pt = toSvgPoint(e.clientX, e.clientY);
      if (pt) setMousePos(pt);
    },
    [isPolygonTool, canDraw, isDragging, toSvgPoint, setMousePos],
  );

  return {
    beginResize,
    handlePointerDown,
    handlePointerMove,
    handlePointerUp,
    handleSvgClick,
    handleSvgDoubleClick,
    handleSvgContextMenu,
    handleSvgMouseLeave,
    handleSvgMouseMove,
  };
}
