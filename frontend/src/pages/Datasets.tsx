import { useCallback, useEffect, useState, startTransition } from "react";
import { Link } from "react-router-dom";
import { createDataset, listDatasets, uploadDatasetImage } from "@/api/datasets";
import type { DatasetItem } from "@/types/api";

export function DatasetsPage() {
  const [items, setItems] = useState<DatasetItem[]>([]);
  const [error, setError] = useState<string | undefined>(undefined);
  const [loading, setLoading] = useState(false);
  const [newName, setNewName] = useState("新建数据集");
  const [labels, setLabels] = useState("cat,dog,person");
  const [creating, setCreating] = useState(false);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(undefined);
    try {
      setItems(await listDatasets());
    } catch (e) {
      setError(e instanceof Error ? e.message : "加载失败");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    startTransition(() => {
      void refresh();
    });
  }, [refresh]);

  async function onCreate() {
    setCreating(true);
    setError(undefined);
    try {
      const labelList = labels
        .split(/[,，\s]+/)
        .map((s) => s.trim())
        .filter(Boolean);
      await createDataset(newName.trim() || "未命名", labelList.length ? { labels: labelList } : undefined);
      setNewName("新建数据集");
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "创建失败");
    } finally {
      setCreating(false);
    }
  }

  async function onUpload(datasetId: string, file: File | undefined) {
    if (!file) return;
    setError(undefined);
    try {
      await uploadDatasetImage(datasetId, file);
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "上传失败");
    }
  }

  return (
    <div className="mx-auto max-w-6xl">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-white">数据集（Label Studio 风格）</h1>
          <p className="mt-1 text-sm text-zinc-400">
            创建项目、上传图片至 OBS/本地、在标注页按任务队列标注并导出 JSON。
          </p>
        </div>
      </div>
      <div className="mb-6 rounded-xl border border-white/10 bg-zinc-900/30 p-4">
        <div className="flex flex-wrap items-end gap-3">
          <label className="text-sm text-zinc-300">
            名称
            <input
              className="mt-1 block w-56 rounded-md border border-white/10 bg-black/30 px-3 py-2 text-sm text-white"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
            />
          </label>
          <label className="text-sm text-zinc-300">
            标签（逗号分隔）
            <input
              className="mt-1 block w-64 rounded-md border border-white/10 bg-black/30 px-3 py-2 text-sm text-white"
              value={labels}
              onChange={(e) => setLabels(e.target.value)}
            />
          </label>
          <button
            type="button"
            disabled={creating}
            className="rounded-md bg-indigo-600 px-4 py-2 text-sm text-white hover:bg-indigo-500 disabled:opacity-40"
            onClick={() => void onCreate()}
          >
            {creating ? "创建中…" : "新建数据集"}
          </button>
        </div>
      </div>
      {error ? <div className="mb-4 rounded-md border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-200">{error}</div> : null}
      <div className="overflow-hidden rounded-xl border border-white/10 bg-zinc-900/30">
        <table className="w-full border-collapse text-sm">
          <thead className="bg-black/30 text-left text-xs uppercase tracking-wide text-zinc-400">
            <tr>
              <th className="px-4 py-3">名称</th>
              <th className="px-4 py-3">图片数</th>
              <th className="px-4 py-3">更新时间</th>
              <th className="px-4 py-3">操作</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td className="px-4 py-6 text-zinc-300" colSpan={4}>
                  加载中…
                </td>
              </tr>
            ) : null}
            {!loading && items.length === 0 ? (
              <tr>
                <td className="px-4 py-6 text-zinc-300" colSpan={4}>
                  暂无数据
                </td>
              </tr>
            ) : null}
            {items.map((d) => (
              <tr key={d.id} className="border-t border-white/10">
                <td className="px-4 py-3 text-white">{d.name}</td>
                <td className="px-4 py-3 text-zinc-300">{d.image_count}</td>
                <td className="px-4 py-3 text-zinc-300">{new Date(d.updated_at).toLocaleString()}</td>
                <td className="px-4 py-3">
                  <div className="flex flex-wrap items-center gap-3">
                    <label className="cursor-pointer text-sm text-zinc-300 hover:text-white">
                      上传图片
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          void onUpload(d.id, e.target.files?.[0]);
                          e.target.value = "";
                        }}
                      />
                    </label>
                    <Link className="text-indigo-300 hover:text-indigo-200" to={`/datasets/${d.id}/annotate`}>
                      标注工作台
                    </Link>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
