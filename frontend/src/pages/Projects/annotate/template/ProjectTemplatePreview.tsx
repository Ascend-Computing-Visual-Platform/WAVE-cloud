import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  getPreviewHealth,
  getPreviewImage,
  getPreviewTemplate,
  logPreviewEvent,
  type ParsedTemplate,
  type PreviewHealthResponse,
} from "@/api/projectPreview";
import { type LabelStudioPolygonResult } from "@/lib/previewAnnotations";
import { parseProjectTemplateXml } from "@/lib/projectTemplateXml";
import { type ImageStatus } from "./preview/previewAnnotationUtils";
import { resolveLabelColor } from "./preview/previewAnnotationUtils";
import { usePreviewAnnotation } from "./preview/usePreviewAnnotation";
import { PreviewToolbar } from "./preview/PreviewToolbar";
import { ImageStatusBanner } from "./preview/ImageStatusBanner";
import { PreviewAnnotationSvg } from "./preview/PreviewAnnotationSvg";
import { PreviewLabelList } from "./preview/PreviewLabelList";
import "./project-template-preview.css";

const FALLBACK_IMAGE =
  "data:image/svg+xml," +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="600" viewBox="0 0 800 600">
      <rect width="800" height="600" fill="#1e1e2e"/>
      <text x="400" y="300" text-anchor="middle" dominant-baseline="middle"
            font-family="system-ui,sans-serif" font-size="20" fill="#6c6c8a">
        图片加载中...
      </text>
    </svg>`,
  );

const IMAGE_TIMEOUT_MS = 15_000;
const HEALTH_POLL_MS = 60_000;

export function ProjectTemplatePreview({
  workspaceSlug,
  projectSlug,
  taskImageUrl,
  templateXml,
  skipApiImageLoad = false,
  onRemoveLabel,
  onAddLabel,
  annotationResults,
  onAnnotationsChange,
  onImageSizeChange,
}: {
  workspaceSlug?: string;
  projectSlug?: string;
  taskImageUrl?: string | null;
  templateXml?: string;
  skipApiImageLoad?: boolean;
  onRemoveLabel?: (labelValue: string) => void;
  onAddLabel?: () => void;
  annotationResults?: LabelStudioPolygonResult[];
  onAnnotationsChange?: (results: LabelStudioPolygonResult[]) => void;
  onImageSizeChange?: (size: { w: number; h: number }) => void;
}) {
  const { t } = useTranslation("projects");
  const [parsed, setParsed] = useState<ParsedTemplate | null>(null);
  const [apiImageUrl, setApiImageUrl] = useState<string>(FALLBACK_IMAGE);
  const displayImageUrl = taskImageUrl ?? apiImageUrl;
  const [imageStatus, setImageStatus] = useState<ImageStatus>("idle");
  const [imageKey, setImageKey] = useState(0);
  const [health, setHealth] = useState<PreviewHealthResponse | null>(null);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const fetchSeqRef = useRef(0);
  const [imageSize, setImageSize] = useState<{ w: number; h: number }>({ w: 0, h: 0 });
  const [loadedImageUrl, setLoadedImageUrl] = useState<string | null>(null);
  const imageWrapRef = useRef<HTMLDivElement>(null);

  const safeLog = useCallback(
    (event: string, detail?: string) => {
      if (!workspaceSlug || !projectSlug) return;
      logPreviewEvent(workspaceSlug, projectSlug, event, detail).catch(() => {});
    },
    [workspaceSlug, projectSlug],
  );

  useEffect(() => {
    if (!workspaceSlug || !projectSlug) return;
    let cancelled = false;
    getPreviewTemplate(workspaceSlug, projectSlug)
      .then((res) => {
        if (cancelled) return;
        setParsed(res.parsed);
        safeLog("template_loaded");
      })
      .catch(() => {
        if (!cancelled) safeLog("template_error");
      });
    return () => {
      cancelled = true;
    };
  }, [workspaceSlug, projectSlug, safeLog]);

  useEffect(() => {
    if (skipApiImageLoad || !workspaceSlug || !projectSlug) return;
    let cancelled = false;
    fetchSeqRef.current += 1;
    const mySeq = fetchSeqRef.current;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- valid: tracking async loading state
    setImageStatus("loading");
    getPreviewImage(workspaceSlug, projectSlug)
      .then((res) => {
        if (cancelled || fetchSeqRef.current !== mySeq) return;
        const url = res.url ?? res.default_url ?? FALLBACK_IMAGE;
        setApiImageUrl(url);
        setImageKey((k) => k + 1);
        safeLog("image_url_resolved", res.source);
      })
      .catch(() => {
        if (cancelled || fetchSeqRef.current !== mySeq) return;
        setApiImageUrl(FALLBACK_IMAGE);
        setImageKey((k) => k + 1);
        setImageStatus("error");
        safeLog("image_url_error");
      });
    return () => {
      cancelled = true;
    };
  }, [workspaceSlug, projectSlug, safeLog, skipApiImageLoad]);

  useEffect(() => {
    if (imageStatus !== "loading") return;
    timeoutRef.current = setTimeout(() => {
      setImageStatus((prev) => {
        if (prev === "loading") {
          safeLog("image_timeout");
          return "timeout";
        }
        return prev;
      });
    }, IMAGE_TIMEOUT_MS);
    return () => {
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
    };
  }, [imageStatus, safeLog]);

  useEffect(() => {
    if (!workspaceSlug || !projectSlug) return;
    let cancelled = false;
    getPreviewHealth(workspaceSlug, projectSlug)
      .then((h) => {
        if (!cancelled) setHealth(h);
      })
      .catch(() => {});
    const id = setInterval(() => {
      getPreviewHealth(workspaceSlug, projectSlug)
        .then((h) => {
          if (!cancelled) setHealth(h);
        })
        .catch(() => {});
    }, HEALTH_POLL_MS);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, [workspaceSlug, projectSlug]);

  const hasTemplateXml = Boolean(templateXml?.trim());

  const parsedFromXml = useMemo(
    () => (hasTemplateXml ? parseProjectTemplateXml(templateXml!) : null),
    [templateXml, hasTemplateXml],
  );

  const title =
    (hasTemplateXml ? parsedFromXml?.title : parsed?.title) ?? t("preview.defaultTitle");
  const templateMeta = hasTemplateXml ? parsedFromXml : parsed;
  const xmlParseFailed = hasTemplateXml && parsedFromXml === null;
  const labels = useMemo(() => {
    const source = templateMeta?.labels;
    if (!source?.length) return [];
    return source.map((l, i) => {
      const color = resolveLabelColor(l.background);
      return {
        name: l.value,
        color,
        bg: `${color}26`,
        hotkey: String(i + 1),
        selected: false,
      };
    });
  }, [templateMeta?.labels]);

  const templateLabelsName = templateMeta?.labels_name ?? parsed?.labels_name ?? "label";
  const templateImageName = templateMeta?.image_name ?? parsed?.image_name ?? "image";

  const {
    modeTool,
    drawingPoints,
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
    isVertexDragging,
    canDraw,
    isActivelyDrawing,
    isPolygonTool,
    selectionBounds,
    primarySelectedColor,
    selectedPolygons,
    displayPolygons,
    drawLabel,
    isNearFirst,
    edgeSnap,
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
  } = usePreviewAnnotation({
    labels,
    imageSize,
    imageUrl: displayImageUrl,
    loadedImageUrl,
    annotationResults,
    onAnnotationsChange,
    templateLabelsName,
    templateImageName,
    imageWrapRef,
  });

  const handleImageLoad = useCallback(
    (e: React.SyntheticEvent<HTMLImageElement>) => {
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
      setImageStatus("loaded");
      const img = e.currentTarget;
      const size = { w: img.naturalWidth, h: img.naturalHeight };
      setImageSize(size);
      onImageSizeChange?.(size);
      setLoadedImageUrl(displayImageUrl);
      safeLog("image_loaded");
    },
    [displayImageUrl, onImageSizeChange, safeLog],
  );

  const handleImageError = useCallback(() => {
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    setImageStatus((prev) => {
      if (prev === "loaded") return prev;
      safeLog("image_error");
      return "error";
    });
    setApiImageUrl((prev) => {
      if (prev !== FALLBACK_IMAGE) return FALLBACK_IMAGE;
      return prev;
    });
    setImageKey((k) => k + 1);
  }, [safeLog]);

  const handleRetry = useCallback(() => {
    setImageStatus("loading");
    setApiImageUrl(FALLBACK_IMAGE);
    setImageKey((k) => k + 1);
    fetchSeqRef.current += 1;
    const mySeq = fetchSeqRef.current;
    if (!workspaceSlug || !projectSlug) return;
    getPreviewImage(workspaceSlug, projectSlug)
      .then((res) => {
        if (fetchSeqRef.current !== mySeq) return;
        const url = res.url ?? res.default_url ?? FALLBACK_IMAGE;
        setApiImageUrl(url);
        setImageKey((k) => k + 1);
      })
      .catch(() => {});
  }, [workspaceSlug, projectSlug]);

  const overlayCursorClass =
    modeTool === "pan"
      ? isDragging
        ? "tpl-preview-overlay--panning"
        : "tpl-preview-overlay--pan"
      : isPolygonTool
        ? "tpl-preview-overlay--drawing"
        : "tpl-preview-overlay--select";

  const hintText = (() => {
    if (labels.length === 0) {
      if (xmlParseFailed) return t("preview.hintXmlError");
      return t("preview.hintAddLabel");
    }
    if (modeTool === "polygon" && isActivelyDrawing) {
      if (isNearFirst) return t("preview.hintClosePolygon");
      return t("preview.hintDrawPolygon");
    }
    if (modeTool === "polygon") {
      if (!canDraw) return t("preview.hintSelectLabel");
      const marked = displayPolygons.length;
      const markedHint =
        marked > 0 ? t("preview.markedCountSuffix", { count: marked }) : "";
      return t("preview.hintDrawPolygonActive", {
        label: drawLabel?.name ?? "",
        markedHint,
      });
    }
    if (modeTool === "move" && edgeSnap) {
      return t("preview.hintAddNode");
    }
    if (modeTool === "move" && selectedPolygonIds.size > 0) {
      return t("preview.hintEditShape");
    }
    if (modeTool === "move") return t("preview.hintMoveSelect");
    if (modeTool === "pan") return t("preview.hintPan");
    return t("preview.hintToggleLabels");
  })();

  return (
    <div className="tpl-preview-ls">
      <div className="flex items-center justify-between">
        <h3 className="tpl-preview-ls__title">{title}</h3>
        <div className="flex items-center gap-1">
          {health && (
            <span
              className={cn(
                "inline-block size-2 rounded-full",
                health.status === "ready" ? "bg-green-500 dark:bg-green-400" : "bg-yellow-500 dark:bg-yellow-400",
              )}
              title={t("preview.previewStatus", { status: health.status })}
            />
          )}
          <Button type="button" variant="ghost" size="icon-sm" aria-label={t("preview.fullscreen")}>
            <i className="far fa-expand text-xs" aria-hidden />
          </Button>
        </div>
      </div>

      <div className="tpl-preview-object">
        <PreviewToolbar
          modeTool={modeTool}
          onModeToolChange={handleModeToolChange}
          onZoomIn={handleZoomIn}
          onZoomOut={handleZoomOut}
          zoomPresetsOpen={zoomPresetsOpen}
          onToggleZoomPresets={() => setZoomPresetsOpen((v) => !v)}
          onZoomFit={handleZoomFit}
          onZoomActual={handleZoomActual}
        />
        <div className="tpl-preview-container">
          <div className="tpl-preview-filler" aria-hidden />
          <div className="tpl-preview-stage">
            <div ref={imageWrapRef} className="tpl-preview-image-wrap">
              <div
                className="tpl-preview-viewport"
                style={{
                  transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
                }}
              >
                <img
                  key={taskImageUrl ?? `api-${imageKey}`}
                  alt={t("preview.imageAlt")}
                  src={displayImageUrl}
                  onLoad={handleImageLoad}
                  onError={handleImageError}
                  draggable={false}
                />
                <PreviewAnnotationSvg
                  imageSize={imageSize}
                  displayPolygons={displayPolygons}
                  drawingPoints={drawingPoints}
                  mousePos={mousePos}
                  drawLabel={drawLabel}
                  selectionRect={selectionRect}
                  modeTool={modeTool}
                  selectedPolygonIds={selectedPolygonIds}
                  selectionBounds={selectionBounds}
                  selectedPolygons={selectedPolygons}
                  primarySelectedColor={primarySelectedColor}
                  isNearFirst={isNearFirst}
                  isActivelyDrawing={isActivelyDrawing}
                  isVertexDragging={isVertexDragging}
                  edgeSnap={edgeSnap}
                  overlayCursorClass={overlayCursorClass}
                  pxToUnit={pxToUnit}
                  svgRef={svgRef}
                  onPointerDown={handlePointerDown}
                  onPointerMove={handlePointerMove}
                  onPointerUp={handlePointerUp}
                  onClick={handleSvgClick}
                  onDoubleClick={handleSvgDoubleClick}
                  onMouseMove={handleSvgMouseMove}
                  onMouseLeave={handleSvgMouseLeave}
                  onContextMenu={handleSvgContextMenu}
                  onBeginResize={beginResize}
                  onBeginVertexDrag={beginVertexDrag}
                />
              </div>
            </div>
          </div>
        </div>
      </div>

      <ImageStatusBanner status={imageStatus} onRetry={handleRetry} />

      <p className="tpl-preview-hint">{hintText}</p>

      <PreviewLabelList
        labels={labels}
        modeTool={modeTool}
        visibleLabelNames={visibleLabelNames}
        drawLabelName={drawLabelName}
        xmlParseFailed={xmlParseFailed}
        onToggleLabelVisibility={toggleLabelVisibility}
        onSelectDrawLabel={selectDrawLabel}
        onDeleteLabel={onRemoveLabel ? (labelValue) => handleDeleteLabel(labelValue, onRemoveLabel) : undefined}
        onAddLabel={onAddLabel}
      />
    </div>
  );
}
