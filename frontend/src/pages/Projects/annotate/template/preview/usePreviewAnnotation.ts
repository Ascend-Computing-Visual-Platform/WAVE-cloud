import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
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
  type EdgeSnapTarget,
  CLOSE_THRESHOLD,
  ZOOM_STEP,
  MIN_ZOOM,
  MAX_ZOOM,
  distance,
  getPolygonBounds,
  calcDisplayedImageSize,
  calcCenteredPanForZoom,
  resolveLabelColor,
  isTypingTarget,
  computeLabelToggle,
  screenPxToImageUnits,
} from "./previewAnnotationUtils";
import { usePreviewAnnotationInteractions } from "./usePreviewAnnotationInteractions";

interface UsePreviewAnnotationOptions {
  labels: Array<{ name: string; color: string; bg: string; hotkey: string; selected: boolean }>;
  imageSize: { w: number; h: number };
  imageUrl?: string | null;
  loadedImageUrl?: string | null;
  annotationResults?: LabelStudioPolygonResult[];
  onAnnotationsChange?: (results: LabelStudioPolygonResult[]) => void;
  templateLabelsName: string;
  templateImageName: string;
  imageWrapRef: React.RefObject<HTMLDivElement | null>;
}

export function usePreviewAnnotation({
  labels,
  imageSize,
  imageUrl,
  loadedImageUrl,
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
  const [edgeSnap, setEdgeSnap] = useState<EdgeSnapTarget | null>(null);
  const [isVertexDragging, setIsVertexDragging] = useState(false);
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
  const [containerSize, setContainerSize] = useState({ w: 0, h: 0 });

  useEffect(() => {
    const wrap = imageWrapRef.current;
    if (!wrap) return;

    const sync = () => {
      const { width, height } = wrap.getBoundingClientRect();
      setContainerSize({ w: width, h: height });
    };

    sync();
    const observer = new ResizeObserver(sync);
    observer.observe(wrap);
    return () => observer.disconnect();
  }, [imageWrapRef]);

  const pxToUnit = useCallback(
    (px: number) => screenPxToImageUnits(px, imageSize, containerSize, zoom),
    [imageSize, containerSize, zoom],
  );

  const dragRef = useRef<{
    type: "select" | "pan" | "resize" | "translate" | "vertex";
    startClient: Point;
    startPan: Point;
    startSvg: Point;
    currentSvg: Point;
    handle?: ResizeHandle;
    startBounds?: Rect;
    originalPoints?: Map<string, Point[]>;
    vertexRef?: { polygonId: string; vertexIndex: number };
  } | null>(null);
  const [selectionRect, setSelectionRect] = useState<Rect | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const didDragRef = useRef(false);
  const suppressClickRef = useRef(false);
  const lastEmittedResultsJson = useRef("");
  const lastImportedImageSizeRef = useRef({ w: 0, h: 0 });
  const suppressEmitRef = useRef(false);
  const polygonsReadyForUrlRef = useRef<string | null>(null);
  const onAnnotationsChangeRef = useRef(onAnnotationsChange);
  const completedPolygonsRef = useRef(completedPolygons);
  const labelsRef = useRef<Array<{ name: string; color: string }>>([]);

  useEffect(() => {
    onAnnotationsChangeRef.current = onAnnotationsChange;
    drawLabelNameRef.current = drawLabelName;
    visibleLabelNamesRef.current = visibleLabelNames;
    completedPolygonsRef.current = completedPolygons;
    labelsRef.current = labels;
  }, [onAnnotationsChange, drawLabelName, visibleLabelNames, completedPolygons, labels]);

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
      if (added.length > 0) return added[added.length - 1]!.name;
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

  const imageAnnotationsReady = useMemo(() => {
    if (!imageSize.w || !imageSize.h) return false;
    if (imageUrl && loadedImageUrl !== imageUrl) return false;
    if (annotationResults === undefined || annotationResults.length === 0) return true;
    const { original_width: ow, original_height: oh } = annotationResults[0]!;
    if (!ow || !oh) return true;
    return ow === imageSize.w && oh === imageSize.h;
  }, [annotationResults, imageSize, imageUrl, loadedImageUrl]);

  const renderedPolygons = useMemo(
    () => (imageAnnotationsReady ? completedPolygons : []),
    [imageAnnotationsReady, completedPolygons],
  );

  useLayoutEffect(() => {
    polygonsReadyForUrlRef.current = null;
    suppressEmitRef.current = true;
    lastEmittedResultsJson.current = "";
    lastImportedImageSizeRef.current = { w: 0, h: 0 };
    // 切换图像时需同步清空画布状态，避免上一张图的标注残留
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reset editor state on imageUrl change
    setCompletedPolygons([]);
    setSelectedPolygonIds(new Set());
    setDrawingPoints([]);
    setMousePos(null);
    setEdgeSnap(null);
  }, [imageUrl]);

  const templateLabelNames = useMemo(() => new Set(labels.map((l) => l.name)), [labels]);

  const visiblePolygons = useMemo(() => {
    // 模板中未定义的标签（例如自动标注返回的检测类别）没有可见性开关，
    // 必须始终渲染，否则这些标注会被静默过滤掉。
    return renderedPolygons.filter(
      (poly) =>
        !templateLabelNames.has(poly.labelName) ||
        visibleLabelNames.has(poly.labelName),
    );
  }, [renderedPolygons, visibleLabelNames, templateLabelNames]);

  const displayPolygons = useMemo(() => {
    if (modeTool === "polygon") {
      if (!drawLabelName) return [];
      return renderedPolygons.filter((poly) => poly.labelName === drawLabelName);
    }
    return visiblePolygons;
  }, [modeTool, visiblePolygons, drawLabelName, renderedPolygons]);

  useEffect(() => {
    if (!onAnnotationsChangeRef.current) return;
    // 拖动过程中不写回 Data Output，避免百分比坐标往返精度损失导致顶点抽动
    if (isDragging) return;
    if (!imageAnnotationsReady) return;
    if (!imageSize.w || !imageSize.h) return;
    if (polygonsReadyForUrlRef.current !== (imageUrl ?? null)) return;
    if (suppressEmitRef.current) {
      suppressEmitRef.current = false;
      return;
    }
    const results = toLabelStudioPolygonResults(
      completedPolygons,
      imageSize,
      templateLabelsName,
      templateImageName,
    );
    lastEmittedResultsJson.current = JSON.stringify(results);
    onAnnotationsChangeRef.current(results);
  }, [completedPolygons, imageSize, imageAnnotationsReady, imageUrl, templateLabelsName, templateImageName, isDragging]);

  useEffect(() => {
    if (annotationResults === undefined) return;
    if (!imageAnnotationsReady) return;

    const incoming = JSON.stringify(annotationResults);
    const sizeChanged =
      lastImportedImageSizeRef.current.w !== imageSize.w ||
      lastImportedImageSizeRef.current.h !== imageSize.h;

    if (incoming === lastEmittedResultsJson.current && !sizeChanged) return;

    if (
      annotationResults.length === 0 &&
      completedPolygonsRef.current.length > 0 &&
      polygonsReadyForUrlRef.current === null
    ) {
      polygonsReadyForUrlRef.current = imageUrl ?? null;
      return;
    }

    lastImportedImageSizeRef.current = imageSize;
    suppressEmitRef.current = true;
    lastEmittedResultsJson.current = incoming;
    polygonsReadyForUrlRef.current = imageUrl ?? null;
    setCompletedPolygons(
      fromLabelStudioPolygonResults(annotationResults, imageSize, (labelName) => {
        const label = labelsRef.current.find((l) => l.name === labelName);
        return label ? resolveLabelColor(label.color) : "#2563eb";
      }),
    );
    setSelectedPolygonIds(new Set());
    setDrawingPoints([]);
    setMousePos(null);
    setEdgeSnap(null);
  }, [annotationResults, imageSize, imageAnnotationsReady, imageUrl, templateLabelsName, templateImageName]);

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

  const selectedPolygons = useMemo(
    () => visiblePolygons.filter((p) => selectedPolygonIds.has(p.id)),
    [visiblePolygons, selectedPolygonIds],
  );

  const handleZoomFit = useCallback(() => {
    const wrap = imageWrapRef.current;
    if (!wrap || !imageSize.w || !containerSize.w) {
      setZoom(1);
      setPan({ x: 0, y: 0 });
      setZoomPresetsOpen(false);
      return;
    }
    setZoom(1);
    setPan(calcCenteredPanForZoom(containerSize.w, containerSize.h, 1));
    setZoomPresetsOpen(false);
  }, [imageSize.w, containerSize.w, containerSize.h, imageWrapRef]);

  const handleZoomActual = useCallback(() => {
    const wrap = imageWrapRef.current;
    if (!wrap || !imageSize.w || !containerSize.w) return;
    const displayed = calcDisplayedImageSize(containerSize.w, containerSize.h, imageSize.w, imageSize.h);
    const actualZoom = imageSize.w / displayed.w;
    const z = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, actualZoom));
    setZoom(z);
    setPan(calcCenteredPanForZoom(containerSize.w, containerSize.h, z));
    setZoomPresetsOpen(false);
  }, [imageSize.w, imageSize.h, containerSize.w, containerSize.h, imageWrapRef]);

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
            labels[0]!.name;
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
      setEdgeSnap(null);
      setIsVertexDragging(false);
      setSelectionRect(null);
      dragRef.current = null;
      setIsDragging(false);
    },
    [labels],
  );

  const {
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
  } = usePreviewAnnotationInteractions({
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
    onVertexDragStart: () => setIsVertexDragging(true),
    onVertexDragEnd: () => setIsVertexDragging(false),
  });

  const isNearFirst =
    drawingPoints.length >= 3 &&
    mousePos !== null &&
    distance(mousePos, drawingPoints[0]!) < pxToUnit(CLOSE_THRESHOLD);

  return {
    modeTool,
    drawingPoints,
    completedPolygons,
    mousePos,
    edgeSnap,
    visibleLabelNames,
    drawLabelName,
    selectedPolygonIds,
    svgRef,
    zoom,
    pan,
    zoomPresetsOpen,
    selectionRect,
    isDragging,
    isVertexDragging,
    canDraw,
    isActivelyDrawing,
    isPolygonTool,
    selectionBounds,
    primarySelectedColor,
    selectedPolygons,
    displayPolygons,
    visiblePolygons,
    drawLabel,
    isNearFirst,
    pxToUnit,
    toggleLabelVisibility,
    selectDrawLabel,
    handleDeleteLabel,
    handleZoomFit,
    handleZoomActual,
    handleZoomIn,
    handleZoomOut,
    handleModeToolChange,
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
    setZoomPresetsOpen,
  };
}
