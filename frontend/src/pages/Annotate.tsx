import { useEffect, useRef, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import {
  exportDatasetAnnotations,
  listAnnotationTasks,
  listDatasetImages,
  patchAnnotationTask,
  saveAnnotations,
} from "@/api/datasets";
import { usePresignedImage } from "@/hooks/usePresignedImage";
import type { AnnotationPayload, AnnotationTaskItem, DatasetImageItem } from "@/types/api";

type Box = AnnotationPayload["boxes"][number];

export function AnnotatePage() {
  const { datasetId = "" } = useParams();
  const [search, setSearch] = useSearchParams();
  const navigate = useNavigate();
  const imageIdFromUrl = search.get("imageId") ?? "";

  const [images, setImages] = useState<DatasetImageItem[]>([]);
  const [tasks, setTasks] = useState<AnnotationTaskItem[]>([]);
  const [imageId, setImageId] = useState<string>("");
  const [listErr, setListErr] = useState<string | undefined>(undefined);

  const { url, error, loading } = usePresignedImage(datasetId || undefined, imageId || undefined);

  const imgRef = useRef<HTMLImageElement | null>(null);
  const [natural, setNatural] = useState<{ w: number; h: number } | undefined>(undefined);
  const [boxes, setBoxes] = useState<Box[]>([]);
  const [label, setLabel] = useState("object");
  const [draft, setDraft] = useState<{ active: boolean; x0: number; y0: number; x1: number; y1: number } | null>(
    null,
  );
  const [saving, setSaving] = useState(false);
  const [saveMsg, setSaveMsg] = useState<string | undefined>(undefined);
  const [exporting, setExporting] = useState(false);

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
        const preferred = imageIdFromUrl && imgs.some((i) => i.id === imageIdFromUrl) ? imageIdFromUrl : imgs[0]?.id ?? "";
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

  function clientToImage(clientX: number, clientY: number): { x: number; y: number } | null {
    const el = imgRef.current;
    const nat = natural;
    if (!el || !nat) return null;
    const rect = el.getBoundingClientRect();
    const x = ((clientX - rect.left) / rect.width) * nat.w;
    const y = ((clientY - rect.top) / rect.height) * nat.h;
    return { x, y };
  }

  useEffect(() => {
    queueMicrotask(() => {
      setBoxes([]);
      setDraft(null);
      setSaveMsg(undefined);
      setNatural(undefined);
    });
  }, [datasetId, url, imageId]);

  async function onSelectImage(id: string) {
    setImageId(id);
    const next = new URLSearchParams(search);
    next.set("imageId", id);
    setSearch(next, { replace: true });
    const task = tasks.find((t) => t.image_id === id);
    if (task && task.status === "pending") {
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
    setSaveMsg(undefined);
    try {
      const payload: AnnotationPayload = {
        image_id: imageId,
        width: nat.w,
        height: nat.h,
        boxes,
      };
      await saveAnnotations(datasetId, payload);
      setSaveMsg("已保存");
      const ts = await listAnnotationTasks(datasetId);
      setTasks(ts);
    } catch (e) {
      setSaveMsg(e instanceof Error ? e.message : "保存失败");
    } finally {
      setSaving(false);
    }
  }

  async function onExport() {
    setExporting(true);
    setSaveMsg(undefined);
    try {
      const data = await exportDatasetAnnotations(datasetId, "json");
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `export-${datasetId}.json`;
      a.click();
      URL.revokeObjectURL(a.href);
      setSaveMsg("已导出 JSON");
    } catch (e) {
      setSaveMsg(e instanceof Error ? e.message : "导出失败");
    } finally {
      setExporting(false);
    }
  }

  const currentTask = tasks.find((t) => t.image_id === imageId);
  const completed = tasks.filter((t) => t.status === "completed").length;

  return (
    <div className="mx-auto max-w-6xl">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-foreground">标注工作台</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            数据集 <span className="text-zinc-200">{datasetId}</span> · 任务{" "}
            <span className="text-zinc-200">
              {completed}/{tasks.length}
            </span>{" "}
            已完成
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className="rounded-md bg-background/10 px-3 py-2 text-sm text-white ring-1 ring-white/15 hover:bg-background/15 disabled:opacity-40"
            disabled={exporting}
            onClick={() => void onExport()}
          >
            {exporting ? "导出中…" : "导出 JSON"}
          </button>
          <button
            type="button"
            className="rounded-md bg-background/10 px-3 py-2 text-sm text-white ring-1 ring-white/15 hover:bg-background/15"
            onClick={() => navigate("/datasets")}
          >
            返回数据集
          </button>
        </div>
      </div>
      {listErr ? <div className="mb-3 text-sm text-red-300">{listErr}</div> : null}
      <div className="grid gap-4 lg:grid-cols-[260px_1fr]">
        <div className="rounded-xl border border-white/10 bg-zinc-900/30 p-3">
          <div className="text-sm font-medium text-white">任务队列</div>
          <div className="mt-2 max-h-[60vh] space-y-1 overflow-auto text-sm">
            {tasks.length === 0 ? <div className="text-zinc-500">暂无任务，请先上传图片</div> : null}
            {tasks.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => void onSelectImage(t.image_id)}
                className={`flex w-full flex-col rounded-md px-2 py-2 text-left ${
                  t.image_id === imageId ? "bg-indigo-600/40 text-white" : "bg-black/20 text-zinc-300 hover:bg-black/40"
                }`}
              >
                <span className="truncate">{t.filename || t.image_id}</span>
                <span className="text-xs text-zinc-500">{t.status}</span>
              </button>
            ))}
          </div>
          <div className="mt-3 border-t border-white/10 pt-3 text-xs text-zinc-500">图片 ID：{imageId || "—"}</div>
        </div>
        <div>
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <label className="text-sm text-zinc-300">
              类别
              <input
                className="ml-2 rounded-md border border-white/10 bg-black/30 px-2 py-1 text-sm text-white"
                value={label}
                onChange={(e) => setLabel(e.target.value)}
              />
            </label>
            <button
              type="button"
              className="rounded-md bg-indigo-600 px-3 py-2 text-sm text-white hover:bg-indigo-500 disabled:opacity-40"
              disabled={!natural || saving || !imageId}
              onClick={() => void onSave()}
            >
              {saving ? "保存中…" : "保存标注"}
            </button>
            {currentTask ? (
              <span className="text-xs text-zinc-500">
                当前任务 <span className="text-zinc-300">{currentTask.id}</span>
              </span>
            ) : null}
          </div>
          {saveMsg ? <div className="mb-3 text-sm text-zinc-200">{saveMsg}</div> : null}
          {error ? <div className="mb-3 text-sm text-red-300">{error}</div> : null}
          <div className="grid gap-4 lg:grid-cols-[1fr_280px]">
            <div className="overflow-hidden rounded-xl border border-white/10 bg-black/30">
              {loading ? <div className="p-6 text-sm text-zinc-300">加载预签名图片…</div> : null}
              {url ? (
                <div className="relative inline-block max-w-full">
                  <img
                    ref={imgRef}
                    src={url}
                    alt="annotate"
                    className="max-h-[70vh] max-w-full select-none"
                    draggable={false}
                    onLoad={(e) => {
                      const t = e.currentTarget;
                      setNatural({ w: t.naturalWidth, h: t.naturalHeight });
                    }}
                    onMouseDown={(e) => {
                      const p = clientToImage(e.clientX, e.clientY);
                      if (!p) return;
                      setDraft({ active: true, x0: p.x, y0: p.y, x1: p.x, y1: p.y });
                    }}
                    onMouseMove={(e) => {
                      if (!draft?.active) return;
                      const p = clientToImage(e.clientX, e.clientY);
                      if (!p) return;
                      setDraft((d) => (d ? { ...d, x1: p.x, y1: p.y } : d));
                    }}
                    onMouseUp={() => {
                      if (!draft?.active) return;
                      const x1 = Math.max(draft.x0, draft.x1);
                      const x0 = Math.min(draft.x0, draft.x1);
                      const y1 = Math.max(draft.y0, draft.y1);
                      const y0 = Math.min(draft.y0, draft.y1);
                      if (Math.abs(x1 - x0) > 4 && Math.abs(y1 - y0) > 4) {
                        const id = `box_${Math.random().toString(16).slice(2)}`;
                        setBoxes((prev) => [...prev, { id, label, x1: x0, y1: y0, x2: x1, y2: y1 }]);
                      }
                      setDraft(null);
                    }}
                    onMouseLeave={() => {
                      if (draft?.active) setDraft(null);
                    }}
                  />
                  {natural
                    ? boxes.map((b) => (
                        <div
                          key={b.id}
                          className="pointer-events-none absolute box-border border-2 border-indigo-400/80"
                          style={{
                            left: `${(b.x1 / natural.w) * 100}%`,
                            top: `${(b.y1 / natural.h) * 100}%`,
                            width: `${((b.x2 - b.x1) / natural.w) * 100}%`,
                            height: `${((b.y2 - b.y1) / natural.h) * 100}%`,
                          }}
                        >
                          <div className="absolute -top-6 left-0 whitespace-nowrap rounded bg-black/70 px-2 py-0.5 text-xs text-white">
                            {b.label}
                          </div>
                        </div>
                      ))
                    : null}
                </div>
              ) : (
                <div className="p-6 text-sm text-zinc-500">{imageId ? "无法加载图片" : "请选择任务或上传图片"}</div>
              )}
            </div>
            <div className="rounded-xl border border-white/10 bg-zinc-900/30 p-4">
              <div className="text-sm font-medium text-white">当前框列表</div>
              <div className="mt-3 space-y-2">
                {boxes.length === 0 ? <div className="text-sm text-zinc-400">在图上拖拽绘制矩形框</div> : null}
                {boxes.map((b) => (
                  <div key={b.id} className="flex items-center justify-between gap-2 rounded-md bg-black/30 p-2 text-sm">
                    <div className="text-zinc-200">
                      {b.label}{" "}
                      <span className="text-zinc-500">
                        ({Math.round(b.x1)},{Math.round(b.y1)})-({Math.round(b.x2)},{Math.round(b.y2)})
                      </span>
                    </div>
                    <button
                      type="button"
                      className="text-xs text-red-300 hover:text-red-200"
                      onClick={() => setBoxes((prev) => prev.filter((x) => x.id !== b.id))}
                    >
                      删除
                    </button>
                  </div>
                ))}
              </div>
              <div className="mt-4 text-xs text-zinc-500">
                共 {images.length} 张图片；Label Studio 风格：每张图对应一个任务，状态随保存更新为 completed。
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
