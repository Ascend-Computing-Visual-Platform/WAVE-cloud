import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  fromLabelStudioPolygonResults,
  toLabelStudioPolygonResults,
  type LabelStudioPolygonResult,
} from "@/lib/previewAnnotations";
import {
  type ModeTool,
  type Point,
  type Rect,
  type CompletedPolygon,
  type ResizeHandle,
  CLOSE_THRESHOLD,
  ZOOM_STEP,
  MIN_ZOOM,
  MAX_ZOOM,
} from "./previewAnnotationTypes";
import {
  distance,
  generateId,
  getPolygonBounds,
  normalizeRect,
  rectsIntersect,
  computeResizedBounds,
  transformPointsToBounds,
  calcDisplayedImageSize,
  resolveLabelColor,
  findHandleAtPoint,
  findPolygonAtPoint,
  isTypingTarget,
  computeLabelToggle,
} from "./previewAnnotationHelpers";

interface UsePreviewAnnotationOptions {
  labels: Array<{ name: string; color: string; bg: string; hotkey: string; selected: boolean }>;
  imageSize: { w: number; h: number };
  annotationResults?: LabelStudioPolygonResult[];
  onAnnotationsChange?: (results: LabelStudioPolygonResult[]) => void;
  templateLabelsName: string;
  templateImageName: string;
  imageWrapRef: React.RefObject<HTMLDivElement | null>;
}

export function usePreviewAnnotation({
  labels,
  imageSize,
  annotationResults,
  onAnnotationsChange,
  templateLabelsName,
  templateImageName,
  imageWrapRef,
}: UsePreviewAnnotationOptions) {
  const [modeTool, setModeTool] = useState<ModeTool>("move");
  const [drawingPoints, setDrawingPoints] = useState<Point[]>([]);
  const [completedPolygons, setCompletedPolygons] = useState<CompletedPolygon[]>([]);
  const [mousePos, setMousePos] = useState<Point | null>(null);
  const [visibleLabelNames, setVisibleLabelNames] = useState<Set<string>>(() => new Set());
  const [drawLabelName, setDrawLabelName] = useState<string | null>(null);
  const visibleLabelNamesRef = useRef(visibleLabelNames);
  const drawLabelNameRef = useRef<string | null>(null);
  const prevLabelNamesRef = useRef<Set<string>>(new Set());
  const labelsInitializedRef = useRef(false);
  const visibleBeforePolygonRef = useRef<Set<string> | null>(null);
  const [selectedPolygonIds, setSelectedPolygonIds] = useState<Set<string>>(new Set());
  const svgRef = useRef<SVGSVGElement>(null);

  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [zoomPresetsOpen, setZoomPresetsOpen] = useState(false);

  const dragRef = useRef<{
    type: "select" | "pan" | "resize";
    startClient: Point;
    startPan: Point;
    startSvg: Point;
    currentSvg: Point;
    handle?: ResizeHandle;
    startBounds?: Rect;
    originalPoints?: Map<string, Point[]>;
  } | null>(null);
  const [selectionRect, setSelectionRect] = useState<Rect | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const didDragRef = useRef(false);
  const suppressClickRef = useRef(false);
  const lastEmittedResultsJson = useRef("");
  const completedPolygonsRef = useRef(completedPolygons);
  const labelsRef = useRef<Array<{ name: string; color: string }>>([]);

  useEffect(() => {
    drawLabelNameRef.current = drawLabelName;
    visibleLabelNamesRef.current = visibleLabelNames;
    completedPolygonsRef.current = completedPolygons;
    labelsRef.current = labels;
  }, [drawLabelName, visibleLabelNames, completedPolygons, labels]);

  useEffect(() => {
    const names = new Set(labels.map((l) => l.name));
    const prevNames = prevLabelNamesRef.current;

    setVisibleLabelNames((prev) => {
      const next = new Set<string>();
      for (const name of prev) {
        if (names.has(name)) next.add(name);
      }

      if (!labelsInitializedRef.current && labels.length > 0) {
        for (const l of labels) next.add(l.name);
        labelsInitializedRef.current = true;
      } else {
        for (const l of labels) {
          if (!prevNames.has(l.name)) next.add(l.name);
        }
      }

      return next;
    });

    setDrawLabelName((prev) => {
      const added = labels.filter((l) => !prevNames.has(l.name));
      if (added.length > 0) return added[added.length - 1].name;
      if (prev && names.has(prev)) return prev;
      return labels[0]?.name ?? null;
    });

    prevLabelNamesRef.current = names;
  }, [labels]);

  const toggleLabelVisibility = useCallback(
    (idx: number) => {
      const name = labels[idx]?.name;
      if (!name) return;

      const labelNames = labels.map((l) => l.name);
      const { visible, draw } = computeLabelToggle(
        visibleLabelNamesRef.current,
        drawLabelNameRef.current,
        name,
        labelNames,
      );
      visibleLabelNamesRef.current = visible;
      drawLabelNameRef.current = draw;
      setVisibleLabelNames(visible);
      setDrawLabelName(draw);

      setSelectedPolygonIds(new Set());
      setDrawingPoints([]);
      setMousePos(null);
    },
    [labels],
  );

  const selectDrawLabel = useCallback(
    (idx: number) => {
      const name = labels[idx]?.name;
      if (!name) return;
      drawLabelNameRef.current = name;
      setDrawLabelName(name);
      setSelectedPolygonIds(new Set());
      setDrawingPoints([]);
      setMousePos(null);
    },
    [labels],
  );

  const handleDeleteLabel = useCallback(
    (labelValue: string, onRemoveLabel?: (labelValue: string) => void) => {
      onRemoveLabel?.(labelValue);
      const labelNames = labels.map((l) => l.name);
      const nextVisible = new Set(visibleLabelNamesRef.current);
      nextVisible.delete(labelValue);
      const nextDraw =
        drawLabelNameRef.current === labelValue
          ? labelNames.find((n) => nextVisible.has(n)) ?? null
          : drawLabelNameRef.current;
      visibleLabelNamesRef.current = nextVisible;
      drawLabelNameRef.current = nextDraw;
      setVisibleLabelNames(nextVisible);
      setDrawLabelName(nextDraw);
      setCompletedPolygons((prev) => prev.filter((poly) => poly.labelName !== labelValue));
      setSelectedPolygonIds(new Set());
      setDrawingPoints([]);
      setMousePos(null);
      setSelectionRect(null);
      dragRef.current = null;
      setIsDragging(false);
      didDragRef.current = false;
    },
    [labels],
  );

  const drawLabel = useMemo(
    () => labels.find((l) => l.name === drawLabelName) ?? null,
    [labels, drawLabelName],
  );

  const visiblePolygons = useMemo(() => {
    if (visibleLabelNames.size === 0) return [];
    return completedPolygons.filter((poly) => visibleLabelNames.has(poly.labelName));
  }, [completedPolygons, visibleLabelNames]);

  const displayPolygons = useMemo(() => {
    if (modeTool === "polygon") return [];
    return visiblePolygons;
  }, [modeTool, visiblePolygons]);

  useEffect(() => {
    if (!onAnnotationsChange) return;
    const results = toLabelStudioPolygonResults(
      completedPolygons,
      imageSize,
      templateLabelsName,
      templateImageName,
    );
    lastEmittedResultsJson.current = JSON.stringify(results);
    onAnnotationsChange(results);
  }, [completedPolygons, imageSize, templateLabelsName, templateImageName, onAnnotationsChange]);

  useEffect(() => {
    if (annotationResults === undefined) return;
    const incoming = JSON.stringify(annotationResults);
    if (incoming === lastEmittedResultsJson.current) return;

    const localJson = JSON.stringify(
      toLabelStudioPolygonResults(
        completedPolygonsRef.current,
        imageSize,
        templateLabelsName,
        templateImageName,
      ),
    );
    if (localJson === lastEmittedResultsJson.current && incoming !== lastEmittedResultsJson.current) {
      return;
    }

    lastEmittedResultsJson.current = incoming;
    setCompletedPolygons(
      fromLabelStudioPolygonResults(annotationResults, imageSize, (labelName) => {
        const label = labelsRef.current.find((l) => l.name === labelName);
        return label ? resolveLabelColor(label.color) : "#2563eb";
      }),
    );
    setSelectedPolygonIds(new Set());
    setDrawingPoints([]);
    setMousePos(null);
  }, [annotationResults, imageSize, templateLabelsName, templateImageName]);

  const canDraw = Boolean(drawLabel);
  const isActivelyDrawing = modeTool === "polygon" && drawingPoints.length > 0;
  const isPolygonTool = modeTool === "polygon";

  const selectionBounds = useMemo(() => {
    if (selectedPolygonIds.size === 0) return null;
    const selected = visiblePolygons.filter((p) => selectedPolygonIds.has(p.id));
    if (selected.length === 0) return null;
    const bounds = getPolygonBounds(selected.flatMap((p) => p.points));
    return bounds.w > 0 || bounds.h > 0 ? bounds : null;
  }, [visiblePolygons, selectedPolygonIds]);

  const primarySelectedColor = useMemo(() => {
    const first = visiblePolygons.find((p) => selectedPolygonIds.has(p.id));
    return first?.labelColor ?? "#2563eb";
  }, [visiblePolygons, selectedPolygonIds]);

  const handleZoomFit = useCallback(() => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
    setZoomPresetsOpen(false);
  }, []);

  const handleZoomActual = useCallback(() => {
    const wrap = imageWrapRef.current;
    if (!wrap || !imageSize.w) return;
    const { width: cw, height: ch } = wrap.getBoundingClientRect();
    const displayed = calcDisplayedImageSize(cw, ch, imageSize.w, imageSize.h);
    const actualZoom = imageSize.w / displayed.w;
    setZoom(Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, actualZoom)));
    setPan({ x: 0, y: 0 });
    setZoomPresetsOpen(false);
  }, [imageSize.w, imageSize.h, imageWrapRef]);

  const handleZoomIn = useCallback(() => {
    setZoom((z) => Math.min(MAX_ZOOM, z * ZOOM_STEP));
  }, []);

  const handleZoomOut = useCallback(() => {
    setZoom((z) => Math.max(MIN_ZOOM, z / ZOOM_STEP));
  }, []);

  const deleteSelectedPolygons = useCallback(() => {
    if (selectedPolygonIds.size === 0) return;
    setCompletedPolygons((prev) => prev.filter((poly) => !selectedPolygonIds.has(poly.id)));
    setSelectedPolygonIds(new Set());
  }, [selectedPolygonIds]);

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (isTypingTarget(e.target)) return;

      if (e.key === "Delete" || e.key === "Backspace") {
        if (drawingPoints.length > 0) {
          e.preventDefault();
          setDrawingPoints((prev) => prev.slice(0, -1));
          return;
        }
        if (selectedPolygonIds.size > 0) {
          e.preventDefault();
          deleteSelectedPolygons();
        }
        return;
      }

      if (e.key === "Escape") {
        if (drawingPoints.length > 0) {
          setDrawingPoints([]);
          setMousePos(null);
        } else if (selectionRect) {
          setSelectionRect(null);
        } else {
          setSelectedPolygonIds(new Set());
        }
        return;
      }
      if (!e.ctrlKey && !e.metaKey && !e.altKey && /^[1-9]$/.test(e.key)) {
        const idx = Number(e.key) - 1;
        if (idx < labels.length) {
          if (modeTool === "polygon") selectDrawLabel(idx);
          else toggleLabelVisibility(idx);
        }
        return;
      }
      if (e.shiftKey && e.key === "1") {
        e.preventDefault();
        handleZoomFit();
      }
      if (e.shiftKey && e.key === "2") {
        e.preventDefault();
        handleZoomActual();
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [
    drawingPoints.length,
    selectionRect,
    selectedPolygonIds.size,
    deleteSelectedPolygons,
    handleZoomFit,
    handleZoomActual,
    labels.length,
    modeTool,
    toggleLabelVisibility,
    selectDrawLabel,
  ]);

  const handleModeToolChange = useCallback(
    (tool: ModeTool) => {
      if (tool === "polygon") {
        visibleBeforePolygonRef.current = new Set(visibleLabelNamesRef.current);
        visibleLabelNamesRef.current = new Set();
        setVisibleLabelNames(new Set());
        setSelectedPolygonIds(new Set());
        if (!drawLabelNameRef.current && labels.length > 0) {
          const preferred =
            labels.find((l) => visibleBeforePolygonRef.current?.has(l.name))?.name ??
            labels[0].name;
          drawLabelNameRef.current = preferred;
          setDrawLabelName(preferred);
        }
      } else if (visibleBeforePolygonRef.current !== null) {
        const restored = new Set(visibleBeforePolygonRef.current);
        visibleLabelNamesRef.current = restored;
        setVisibleLabelNames(restored);
        visibleBeforePolygonRef.current = null;
      }

      setModeTool(tool);
      setDrawingPoints([]);
      setMousePos(null);
      setSelectionRect(null);
      dragRef.current = null;
      setIsDragging(false);
    },
    [labels],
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
  }, []);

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
    [displayPolygons],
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
    [modeTool, selectionBounds, completedPolygons, selectedPolygonIds, pan],
  );

  const handlePointerDown = useCallback(
    (e: React.PointerEvent) => {
      if (e.button !== 0) return;
      const pt = toSvgPoint(e.clientX, e.clientY);
      if (!pt) return;

      if (modeTool === "move") {
        if (selectionBounds) {
          const handle = findHandleAtPoint(pt, selectionBounds);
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
    [modeTool, pan, toSvgPoint, selectionBounds, beginResize],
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
    [isPolygonTool, canDraw, toSvgPoint],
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
    [finalizeSelection, toSvgPoint],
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
        if (distance(pt, first) < CLOSE_THRESHOLD) {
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
    [modeTool, canDraw, drawingPoints, displayPolygons, drawLabel, toSvgPoint],
  );

  const handleSvgDoubleClick = useCallback(
    (e: React.MouseEvent) => {
      if (modeTool !== "polygon" || drawingPoints.length === 0) return;
      e.preventDefault();
      setDrawingPoints([]);
      setMousePos(null);
    },
    [modeTool, drawingPoints.length],
  );

  const handleSvgContextMenu = useCallback(
    (e: React.MouseEvent) => {
      if (modeTool !== "polygon" || drawingPoints.length === 0) return;
      e.preventDefault();
      setDrawingPoints((prev) => prev.slice(0, -1));
    },
    [modeTool, drawingPoints.length],
  );

  const handleSvgMouseLeave = useCallback(() => {
    if (isPolygonTool) setMousePos(null);
  }, [isPolygonTool]);

  const handleSvgMouseMove = useCallback(
    (e: React.MouseEvent) => {
      if (!isPolygonTool || !canDraw || isDragging) return;
      const pt = toSvgPoint(e.clientX, e.clientY);
      if (pt) setMousePos(pt);
    },
    [isPolygonTool, canDraw, isDragging, toSvgPoint],
  );

  const isNearFirst =
    drawingPoints.length >= 3 &&
    mousePos !== null &&
    distance(mousePos, drawingPoints[0]) < CLOSE_THRESHOLD;

  return {
    modeTool,
    drawingPoints,
    completedPolygons,
    mousePos,
    visibleLabelNames,
    drawLabelName,
    selectedPolygonIds,
    svgRef,
    zoom,
    pan,
    zoomPresetsOpen,
    selectionRect,
    isDragging,
    canDraw,
    isActivelyDrawing,
    isPolygonTool,
    selectionBounds,
    primarySelectedColor,
    displayPolygons,
    visiblePolygons,
    drawLabel,
    isNearFirst,
    toggleLabelVisibility,
    selectDrawLabel,
    handleDeleteLabel,
    handleZoomFit,
    handleZoomActual,
    handleZoomIn,
    handleZoomOut,
    handleModeToolChange,
    beginResize,
    handlePointerDown,
    handlePointerMove,
    handlePointerUp,
    handleSvgClick,
    handleSvgDoubleClick,
    handleSvgContextMenu,
    handleSvgMouseLeave,
    handleSvgMouseMove,
    setZoomPresetsOpen,
  };
}
