import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import {
  exportDatasetAnnotations,
  listAnnotationTasks,
  listDatasetImages,
  patchAnnotationTask,
  saveAnnotations,
} from "@/api/datasets";
import { downloadJsonFile } from "@/lib/uiFeedback";
import type { LabelDef } from "./LabelPanel";
import { api } from "@/api/client";
import { usePresignedImage } from "@/hooks/usePresignedImage";
import type { AnnotationPayload, AnnotationTaskItem, DatasetImageItem } from "@/types/api";
import { ImageQueue } from "./ImageQueue";
import { LabelPanel } from "./LabelPanel";
import { Toolbar, type AnnotateTool } from "./Toolbar";

type Box = AnnotationPayload["boxes"][number];
type Polygon = { id: string; label: string; points: number[] };

export function AnnotatePage() {
  const { datasetId = "" } = useParams();
  const [search, setSearch] = useSearchParams();
  const navigate = useNavigate();
  const imageIdFromUrl = search.get("imageId") ?? "";

  const [images, setImages] = useState<DatasetImageItem[]>([]);
  const [tasks, setTasks] = useState<AnnotationTaskItem[]>([]);
  const [imageId, setImageId] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [tool, setTool] = useState<AnnotateTool>("box");
  const [zoom, setZoom] = useState(1);
  const [listErr, setListErr] = useState<string | undefined>();

  const { url, error, loading } = usePresignedImage(datasetId || undefined, imageId || undefined);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const [natural, setNatural] = useState<{ w: number; h: number } | undefined>();
  const [boxes, setBoxes] = useState<Box[]>([]);
  const [polygons, setPolygons] = useState<Polygon[]>([]);
  const [, setPolyDraft] = useState<number[]>([]);
  const [label, setLabel] = useState("object");
  const [labelDefs, setLabelDefs] = useState<LabelDef[]>([
    { name: "object", color: "#6066f0", visible: true },
    { name: "person", color: "#10b981", visible: true },
  ]);
  const [exporting, setExporting] = useState(false);
  const [draft, setDraft] = useState<{ active: boolean; x0: number; y0: number; x1: number; y1: number } | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveMsg, setSaveMsg] = useState<string | undefined>();

  useEffect(() => {
    let cancelled = false;
    async function loadLists() {
      if (!datasetId) return;
      setListErr(undefined);
      try {
        const [imgs, ts] = await Promise.all([listDatasetImages(datasetId), listAnnotationTasks(datasetId)]);
        if (cancelled) return;
        setImages(imgs);
        setTasks(ts);
        const preferred =
          imageIdFromUrl && imgs.some((i) => i.id === imageIdFromUrl) ? imageIdFromUrl : (imgs[0]?.id ?? "");
        setImageId((prev) => (prev && imgs.some((i) => i.id === prev) ? prev : preferred));
      } catch (e) {
        if (!cancelled) setListErr(e instanceof Error ? e.message : "加载列表失败");
      }
    }
    void loadLists();
    return () => {
      cancelled = true;
    };
  }, [datasetId, imageIdFromUrl]);

  useEffect(() => {
    if (!imageIdFromUrl && imageId) {
      const next = new URLSearchParams(search);
      next.set("imageId", imageId);
      setSearch(next, { replace: true });
    }
  }, [imageId, imageIdFromUrl, search, setSearch]);

  const clientToImage = useCallback((clientX: number, clientY: number) => {
    const el = imgRef.current;
    const nat = natural;
    if (!el || !nat) return null;
    const rect = el.getBoundingClientRect();
    return {
      x: ((clientX - rect.left) / rect.width) * nat.w,
      y: ((clientY - rect.top) / rect.height) * nat.h,
    };
  }, [natural]);

  useEffect(() => {
    const resetAnnotations = () => {
      setBoxes([]);
      setPolygons([]);
      setPolyDraft([]);
      setDraft(null);
      setNatural(undefined);
    };
    resetAnnotations();
  }, [datasetId, url, imageId]);

  async function onSelectImage(id: string) {
    setImageId(id);
    const next = new URLSearchParams(search);
    next.set("imageId", id);
    setSearch(next, { replace: true });
    const task = tasks.find((t) => t.image_id === id);
    if (task?.status === "pending") {
      try {
        await patchAnnotationTask(datasetId, task.id, { status: "in_progress" });
        setTasks((prev) => prev.map((t) => (t.id === task.id ? { ...t, status: "in_progress" } : t)));
      } catch {
        /* ignore */
      }
    }
  }

  async function onSave() {
    const nat = natural;
    if (!nat || !imageId) return;
    setSaving(true);
    try {
      const payload: AnnotationPayload = {
        image_id: imageId,
        width: nat.w,
        height: nat.h,
        boxes,
        polygons: polygons.map((p) => ({ id: p.id, label: p.label, points: p.points })),
      };
      await saveAnnotations(datasetId, payload);
      setSaveMsg("已保存");
      setTasks(await listAnnotationTasks(datasetId));
      toast.success("标注已保存");
    } catch (e) {
      setSaveMsg(e instanceof Error ? e.message : "保存失败");
      toast.error("保存失败");
    } finally {
      setSaving(false);
    }
  }

  async function onSmartClick(clientX: number, clientY: number) {
    const p = clientToImage(clientX, clientY);
    if (!p) return;
    try {
      await api.post("/detect", { x: p.x, y: p.y });
      const id = `box_smart_${Date.now()}`;
      setBoxes((prev) => [
        ...prev,
        { id, label, x1: p.x - 40, y1: p.y - 40, x2: p.x + 40, y2: p.y + 40 },
      ]);
      toast.success("智能标注已添加");
    } catch {
      toast.error("智能标注服务不可用");
    }
  }

  async function batchSetStatus(status: string) {
    for (const id of selectedIds) {
      const task = tasks.find((t) => t.image_id === id);
      if (task) await patchAnnotationTask(datasetId, task.id, { status });
    }
    setTasks(await listAnnotationTasks(datasetId));
    toast.success(`已批量更新 ${selectedIds.size} 项`);
    setSelectedIds(new Set());
  }

  const completed = tasks.filter((t) => t.status === "completed").length;

  const visibleLabelNames = new Set(
    labelDefs.filter((l) => l.visible).map((l) => l.name),
  );
  const visibleBoxes = boxes.filter((b) => visibleLabelNames.has(b.label));

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      const map: Record<string, AnnotateTool> = {
        "1": "box",
        "2": "polygon",
        "3": "smart",
        "4": "eraser",
      };
      const next = map[e.key];
      if (next) setTool(next);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  async function onExport() {
    setExporting(true);
    try {
      const data = await exportDatasetAnnotations(datasetId, "json");
      downloadJsonFile(data, `dataset-${datasetId}-annotations.json`);
      toast.success("导出已开始下载");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "导出失败");
    } finally {
      setExporting(false);
    }
  }

  function onToggleLabelVisible(name: string) {
    setLabelDefs((prev) =>
      prev.map((l) => (l.name === name ? { ...l, visible: !l.visible } : l)),
    );
  }

  return (
    <div className="mx-auto max-w-7xl">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">标注</h1>
          <p className="mt-1 text-sm text-[var(--color-text-muted)]">
            数据集 {datasetId} · {completed}/{tasks.length} 已完成
          </p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            className="rounded-[var(--radius-sm)] border px-3 py-2 text-sm"
            onClick={() => navigate("/datasets")}
          >
            返回
          </button>
          <button
            type="button"
            disabled={exporting || !datasetId}
            className="rounded-[var(--radius-sm)] border px-3 py-2 text-sm disabled:opacity-50"
            onClick={() => void onExport()}
          >
            {exporting ? "导出中…" : "导出 JSON"}
          </button>
          <button
            type="button"
            disabled={!natural || saving}
            className="rounded-[var(--radius-sm)] bg-[var(--color-brand)] px-3 py-2 text-sm text-white disabled:opacity-50"
            onClick={() => void onSave()}
          >
            {saving ? "保存中…" : "保存"}
          </button>
        </div>
      </div>
      {listErr && <p className="mb-2 text-sm text-red-600">{listErr}</p>}
      {saveMsg && <p className="mb-2 text-sm">{saveMsg}</p>}
      <div className="grid gap-4 lg:grid-cols-[240px_1fr_220px]">
        <ImageQueue
          tasks={tasks}
          imageId={imageId}
          statusFilter={statusFilter}
          onStatusFilterChange={setStatusFilter}
          onSelect={(id) => void onSelectImage(id)}
          selectedIds={selectedIds}
          onToggleSelect={(id) => {
            setSelectedIds((prev) => {
              const next = new Set(prev);
              if (next.has(id)) next.delete(id);
              else next.add(id);
              return next;
            });
          }}
        />
        <div>
          <div className="mb-3 flex flex-wrap items-center gap-3">
            <Toolbar tool={tool} onToolChange={setTool} />
            <label className="text-sm">
              缩放
              <input
                type="range"
                min={0.5}
                max={3}
                step={0.1}
                value={zoom}
                className="ml-2 align-middle"
                onChange={(e) => setZoom(Number(e.target.value))}
              />
            </label>
            {selectedIds.size > 0 && (
              <button
                type="button"
                className="text-xs text-[var(--color-brand)]"
                onClick={() => void batchSetStatus("in_progress")}
              >
                批量标为进行中 ({selectedIds.size})
              </button>
            )}
          </div>
          <div
            className="overflow-auto rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-bg-muted)] p-4"
            style={{ maxHeight: "70vh" }}
          >
            {loading && <p className="text-sm">加载图片…</p>}
            {url && (
              <div
                className="relative inline-block origin-top-left"
                style={{ transform: `scale(${zoom})` }}
              >
                <img
                  ref={imgRef}
                  src={url}
                  alt="annotate"
                  className="max-w-full select-none"
                  draggable={false}
                  onLoad={(e) => {
                    const t = e.currentTarget;
                    setNatural({ w: t.naturalWidth, h: t.naturalHeight });
                  }}
                  onMouseDown={(e) => {
                    if (tool === "smart") {
                      void onSmartClick(e.clientX, e.clientY);
                      return;
                    }
                    if (tool !== "box") return;
                    const p = clientToImage(e.clientX, e.clientY);
                    if (!p) return;
                    setDraft({ active: true, x0: p.x, y0: p.y, x1: p.x, y1: p.y });
                  }}
                  onMouseMove={(e) => {
                    if (!draft?.active || tool !== "box") return;
                    const p = clientToImage(e.clientX, e.clientY);
                    if (p) setDraft((d) => (d ? { ...d, x1: p.x, y1: p.y } : d));
                  }}
                  onMouseUp={() => {
                    if (tool === "eraser") {
                      setBoxes([]);
                      setPolygons([]);
                      return;
                    }
                    if (!draft?.active || tool !== "box") return;
                    const x1 = Math.max(draft.x0, draft.x1);
                    const x0 = Math.min(draft.x0, draft.x1);
                    const y1 = Math.max(draft.y0, draft.y1);
                    const y0 = Math.min(draft.y0, draft.y1);
                    if (Math.abs(x1 - x0) > 4 && Math.abs(y1 - y0) > 4) {
                      setBoxes((prev) => [
                        ...prev,
                        { id: `box_${Date.now()}`, label, x1: x0, y1: y0, x2: x1, y2: y1 },
                      ]);
                    }
                    setDraft(null);
                  }}
                  onClick={(e) => {
                    if (tool !== "polygon") return;
                    const p = clientToImage(e.clientX, e.clientY);
                    if (!p) return;
                    setPolyDraft((prev) => {
                      const next = [...prev, p.x, p.y];
                      if (next.length >= 6 && e.detail === 2) {
                        setPolygons((polys) => [
                          ...polys,
                          { id: `poly_${Date.now()}`, label, points: next },
                        ]);
                        return [];
                      }
                      return next;
                    });
                  }}
                />
                {natural &&
                  visibleBoxes.map((b) => (
                    <div
                      key={b.id}
                      className="pointer-events-none absolute border-2 border-[var(--color-brand)]"
                      style={{
                        left: `${(b.x1 / natural.w) * 100}%`,
                        top: `${(b.y1 / natural.h) * 100}%`,
                        width: `${((b.x2 - b.x1) / natural.w) * 100}%`,
                        height: `${((b.y2 - b.y1) / natural.h) * 100}%`,
                      }}
                    />
                  ))}
              </div>
            )}
            {error && <p className="text-sm text-red-600">{error}</p>}
          </div>
          <p className="mt-2 text-xs text-[var(--color-text-muted)]">
            多边形：单击添加顶点，双击完成。共 {images.length} 张图。
          </p>
        </div>
        <LabelPanel
          labels={labelDefs}
          active={label}
          onActiveChange={setLabel}
          onToggleVisible={onToggleLabelVisible}
        />
      </div>
    </div>
  );
}
