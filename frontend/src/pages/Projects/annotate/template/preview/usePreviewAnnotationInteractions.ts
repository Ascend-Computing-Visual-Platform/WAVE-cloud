import { useCallback, useEffect, useRef, type Dispatch, type MutableRefObject, type RefObject, type SetStateAction } from "react";
import {
  type CompletedPolygon,
  type ModeTool,
  type Point,
  type Rect,
  type ResizeHandle,
  type VertexRef,
  type EdgeSnapTarget,
  CLOSE_THRESHOLD,
  EDGE_SNAP_DISTANCE,
  EDGE_SNAP_RELEASE,
  HANDLE_HIT,
  VERTEX_SNAP_CLEARANCE,
  computeResizedBounds,
  distance,
  findHandleAtPoint,
  findPolygonAtPoint,
  findVertexAtPoint,
  generateId,
  getPolygonBounds,
  insertPolygonVertex,
  normalizeRect,
  pointInRect,
  rectsIntersect,
  resolveLabelColor,
  resolveStickyEdgeSnap,
  transformPointsToBounds,
  translatePolygonPoints,
} from "./previewAnnotationUtils";

type DragState = {
  type: "select" | "pan" | "resize" | "translate" | "vertex";
  startClient: Point;
  startPan: Point;
  startSvg: Point;
  currentSvg: Point;
  handle?: ResizeHandle;
  startBounds?: Rect;
  originalPoints?: Map<string, Point[]>;
  vertexRef?: VertexRef;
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
  setEdgeSnap: Dispatch<SetStateAction<EdgeSnapTarget | null>>;
  setSelectionRect: Dispatch<SetStateAction<Rect | null>>;
  setIsDragging: Dispatch<SetStateAction<boolean>>;
  onVertexDragStart?: () => void;
  onVertexDragEnd?: () => void;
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
  setEdgeSnap,
  setSelectionRect,
  setIsDragging,
  onVertexDragStart,
  onVertexDragEnd,
}: UsePreviewAnnotationInteractionsOptions) {
  const edgeSnapRef = useRef<EdgeSnapTarget | null>(null);

  const commitEdgeSnap = useCallback(
    (next: EdgeSnapTarget | null) => {
      edgeSnapRef.current = next;
      setEdgeSnap(next);
    },
    [setEdgeSnap],
  );

  useEffect(() => {
    if (modeTool !== "move") edgeSnapRef.current = null;
  }, [modeTool]);

  const pickEdgeSnapAtPoint = useCallback(
    (pt: Point): EdgeSnapTarget | null => {
      const active = edgeSnapRef.current;
      if (active && distance(pt, active.point) <= pxToUnit(EDGE_SNAP_RELEASE)) {
        return active;
      }
      return resolveStickyEdgeSnap(
        pt,
        displayPolygons,
        active,
        pxToUnit(EDGE_SNAP_DISTANCE),
        pxToUnit(EDGE_SNAP_RELEASE),
        pxToUnit(VERTEX_SNAP_CLEARANCE),
      );
    },
    [displayPolygons, pxToUnit],
  );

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

  const updateEdgeSnap = useCallback(
    (clientX: number, clientY: number) => {
      if (modeTool !== "move" || isDragging) {
        if (edgeSnapRef.current !== null) commitEdgeSnap(null);
        return;
      }
      const pt = toSvgPoint(clientX, clientY);
      if (!pt) {
        if (edgeSnapRef.current !== null) commitEdgeSnap(null);
        return;
      }

      const next = resolveStickyEdgeSnap(
        pt,
        displayPolygons,
        edgeSnapRef.current,
        pxToUnit(EDGE_SNAP_DISTANCE),
        pxToUnit(EDGE_SNAP_RELEASE),
        pxToUnit(VERTEX_SNAP_CLEARANCE),
      );

      const prev = edgeSnapRef.current;
      const minMove = pxToUnit(0.5);
      const changed =
        (prev === null) !== (next === null) ||
        (prev !== null &&
          next !== null &&
          (prev.polygonId !== next.polygonId ||
            prev.afterIndex !== next.afterIndex ||
            distance(prev.point, next.point) > minMove));

      if (changed) commitEdgeSnap(next);
    },
    [modeTool, isDragging, toSvgPoint, displayPolygons, pxToUnit, commitEdgeSnap],
  );

  const insertEdgeSnapVertex = useCallback(
    (snap: EdgeSnapTarget) => {
      setCompletedPolygons((prev) =>
        prev.map((poly) =>
          poly.id === snap.polygonId
            ? { ...poly, points: insertPolygonVertex(poly.points, snap.afterIndex, snap.point) }
            : poly,
        ),
      );
      setSelectedPolygonIds(new Set([snap.polygonId]));
      commitEdgeSnap(null);
    },
    [setCompletedPolygons, setSelectedPolygonIds, commitEdgeSnap],
  );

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

  const captureOriginalPoints = useCallback((): Map<string, Point[]> => {
    const originalPoints = new Map<string, Point[]>();
    for (const poly of completedPolygons) {
      if (selectedPolygonIds.has(poly.id)) {
        originalPoints.set(
          poly.id,
          poly.points.map((p) => ({ ...p })),
        );
      }
    }
    return originalPoints;
  }, [completedPolygons, selectedPolygonIds]);

  const beginResize = useCallback(
    (e: React.PointerEvent, handle: ResizeHandle) => {
      e.stopPropagation();
      if (modeTool !== "move" || !selectionBounds) return;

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
        originalPoints: captureOriginalPoints(),
      };
      setIsDragging(true);
      svgRef.current?.setPointerCapture(e.pointerId);
    },
    [
      modeTool,
      selectionBounds,
      pan,
      didDragRef,
      suppressClickRef,
      dragRef,
      setIsDragging,
      svgRef,
      captureOriginalPoints,
    ],
  );

  const beginTranslate = useCallback(
    (e: React.PointerEvent, startSvg: Point) => {
      e.stopPropagation();
      if (modeTool !== "move" || selectedPolygonIds.size === 0) return;

      didDragRef.current = true;
      suppressClickRef.current = true;
      dragRef.current = {
        type: "translate",
        startClient: { x: e.clientX, y: e.clientY },
        startPan: { ...pan },
        startSvg,
        currentSvg: startSvg,
        originalPoints: captureOriginalPoints(),
      };
      setIsDragging(true);
      e.currentTarget.setPointerCapture(e.pointerId);
    },
    [
      modeTool,
      selectedPolygonIds.size,
      pan,
      didDragRef,
      suppressClickRef,
      dragRef,
      setIsDragging,
      captureOriginalPoints,
    ],
  );

  const beginVertexDrag = useCallback(
    (e: React.PointerEvent, vertexRef: VertexRef) => {
      e.stopPropagation();
      if (modeTool !== "move") return;

      const poly = completedPolygons.find((p) => p.id === vertexRef.polygonId);
      const originalPoints = new Map<string, Point[]>();
      if (poly) {
        originalPoints.set(
          poly.id,
          poly.points.map((p) => ({ ...p })),
        );
      }

      didDragRef.current = true;
      suppressClickRef.current = true;
      dragRef.current = {
        type: "vertex",
        startClient: { x: e.clientX, y: e.clientY },
        startPan: { ...pan },
        startSvg: { x: 0, y: 0 },
        currentSvg: { x: 0, y: 0 },
        vertexRef,
        originalPoints,
      };
      setIsDragging(true);
      onVertexDragStart?.();
      svgRef.current?.setPointerCapture(e.pointerId);
    },
    [
      modeTool,
      completedPolygons,
      pan,
      didDragRef,
      suppressClickRef,
      dragRef,
      setIsDragging,
      onVertexDragStart,
      svgRef,
    ],
  );

  const handlePointerDown = useCallback(
    (e: React.PointerEvent) => {
      if (e.button !== 0) return;
      const pt = toSvgPoint(e.clientX, e.clientY);
      if (!pt) return;

      if (modeTool === "move") {
        if (pickEdgeSnapAtPoint(pt)) {
          return;
        }

        const selected = displayPolygons.filter((poly) => selectedPolygonIds.has(poly.id));
        const vertexHit = findVertexAtPoint(pt, selected, pxToUnit(HANDLE_HIT));
        if (vertexHit) {
          beginVertexDrag(e, vertexHit);
          return;
        }

        if (selectionBounds) {
          const handle = findHandleAtPoint(pt, selectionBounds, pxToUnit(HANDLE_HIT));
          if (handle) {
            beginResize(e, handle);
            return;
          }
        }

        if (selected.length > 0) {
          const bodyHit = findPolygonAtPoint(pt, selected);
          if (bodyHit) {
            beginTranslate(e, pt);
            return;
          }
          if (
            selectionBounds &&
            pointInRect(pt, selectionBounds) &&
            !findHandleAtPoint(pt, selectionBounds, pxToUnit(HANDLE_HIT))
          ) {
            beginTranslate(e, pt);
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
      displayPolygons,
      selectedPolygonIds,
      pxToUnit,
      beginResize,
      beginTranslate,
      beginVertexDrag,
      didDragRef,
      suppressClickRef,
      dragRef,
      setIsDragging,
      pickEdgeSnapAtPoint,
    ],
  );

  const handlePointerMove = useCallback(
    (e: React.PointerEvent) => {
      const drag = dragRef.current;
      if (!drag) {
        if (isPolygonTool && canDraw) {
          const pt = toSvgPoint(e.clientX, e.clientY);
          if (pt) setMousePos(pt);
        } else if (modeTool === "move") {
          updateEdgeSnap(e.clientX, e.clientY);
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

      if (drag.type === "translate" && drag.originalPoints) {
        const pt = toSvgPoint(e.clientX, e.clientY);
        if (!pt) return;
        const dx = pt.x - drag.startSvg.x;
        const dy = pt.y - drag.startSvg.y;
        setCompletedPolygons((prev) =>
          prev.map((poly) => {
            const orig = drag.originalPoints?.get(poly.id);
            if (!orig) return poly;
            return { ...poly, points: translatePolygonPoints(orig, dx, dy) };
          }),
        );
        return;
      }

      if (drag.type === "vertex" && drag.vertexRef && drag.originalPoints) {
        const pt = toSvgPoint(e.clientX, e.clientY);
        if (!pt) return;
        const { polygonId, vertexIndex } = drag.vertexRef;
        const orig = drag.originalPoints.get(polygonId);
        if (!orig) return;
        setCompletedPolygons((prev) =>
          prev.map((poly) => {
            if (poly.id !== polygonId) return poly;
            return {
              ...poly,
              points: orig.map((p, i) => (i === vertexIndex ? { x: pt.x, y: pt.y } : p)),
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
      modeTool,
      toSvgPoint,
      dragRef,
      didDragRef,
      setPan,
      setCompletedPolygons,
      setIsDragging,
      setSelectionRect,
      setMousePos,
      updateEdgeSnap,
    ],
  );

  const handlePointerUp = useCallback(
    (e: React.PointerEvent) => {
      const drag = dragRef.current;
      if (!drag) return;

      const wasVertexDrag = drag.type === "vertex";

      if (drag.type === "resize" || drag.type === "translate" || drag.type === "vertex") {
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
      if (wasVertexDrag) onVertexDragEnd?.();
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
      onVertexDragEnd,
    ],
  );

  const handleSvgClick = useCallback(
    (e: React.MouseEvent) => {
      if (suppressClickRef.current) return;
      const pt = toSvgPoint(e.clientX, e.clientY);
      if (!pt) return;

      if (modeTool === "move") {
        const snap = pickEdgeSnapAtPoint(pt);
        if (snap) {
          insertEdgeSnapVertex(snap);
          return;
        }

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
        const first = drawingPoints[0]!;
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
      pickEdgeSnapAtPoint,
      setSelectedPolygonIds,
      setCompletedPolygons,
      setDrawingPoints,
      setMousePos,
      insertEdgeSnapVertex,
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
    if (modeTool === "move") commitEdgeSnap(null);
  }, [isPolygonTool, modeTool, setMousePos, commitEdgeSnap]);

  const handleSvgMouseMove = useCallback(
    (e: React.MouseEvent) => {
      if (isPolygonTool && canDraw && !isDragging) {
        const pt = toSvgPoint(e.clientX, e.clientY);
        if (pt) setMousePos(pt);
        return;
      }
      if (modeTool === "move" && !isDragging) {
        updateEdgeSnap(e.clientX, e.clientY);
      }
    },
    [isPolygonTool, modeTool, canDraw, isDragging, toSvgPoint, setMousePos, updateEdgeSnap],
  );

  return {
    beginResize,
    beginVertexDrag,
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
