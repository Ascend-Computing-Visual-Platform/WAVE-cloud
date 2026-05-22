import { useCallback, useEffect, useState, startTransition } from "react";
import { Link } from "react-router-dom";
import { ResponsiveTable } from "@/components/ResponsiveTable";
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
      <div className="mb-6">
        <h1 className="text-lg sm:text-xl font-semibold text-white">数据集（Label Studio 风格）</h1>
        <p className="mt-1 text-sm text-zinc-400">
          创建项目、上传图片至 OBS/本地、在标注页按任务队列标注并导出 JSON。
        </p>
      </div>

      {/* Create form - responsive */}
      <div className="mb-6 rounded-xl border border-white/10 bg-zinc-900/30 p-4">
        <div className="flex flex-col gap-4 sm:flex-wrap sm:items-end sm:gap-3">
          <label className="text-sm text-zinc-300">
            名称
            <input
              className="mt-1 block w-full rounded-md border border-white/10 bg-black/30 px-3 py-2 text-base text-white sm:w-56"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="新建数据集"
            />
          </label>
          <label className="text-sm text-zinc-300">
            标签（逗号分隔）
            <input
              className="mt-1 block w-full rounded-md border border-white/10 bg-black/30 px-3 py-2 text-base text-white sm:w-64"
              value={labels}
              onChange={(e) => setLabels(e.target.value)}
              placeholder="cat,dog,person"
            />
          </label>
          <button
            type="button"
            disabled={creating}
            className="touch-target w-full rounded-md bg-indigo-600 px-4 py-2 text-sm text-white hover:bg-indigo-500 disabled:opacity-40 sm:w-auto"
            onClick={() => void onCreate()}
          >
            {creating ? "创建中…" : "新建数据集"}
          </button>
        </div>
      </div>

      {/* Error message */}
      {error && (
        <div className="mb-4 rounded-md border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-200">
          {error}
        </div>
      )}

      {/* Responsive table */}
      <ResponsiveTable
        columns={[
          {
            key: "name",
            label: "名称",
            render: (row) => row.name,
          },
          {
            key: "image_count",
            label: "图片数",
            render: (row) => row.image_count,
          },
          {
            key: "updated_at",
            label: "更新时间",
            render: (row) => new Date(row.updated_at).toLocaleString(),
          },
          {
            key: "actions",
            label: "操作",
            render: (row) => (
              <div className="flex flex-col gap-2 sm:flex-row sm:gap-3">
                <label className="touch-target cursor-pointer text-sm text-zinc-300 hover:text-white">
                  上传图片
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      void onUpload(row.id, e.target.files?.[0]);
                      e.target.value = "";
                    }}
                  />
                </label>
                <Link className="touch-target text-sm text-indigo-300 hover:text-indigo-200" to={`/datasets/${row.id}/annotate`}>
                  标注工作台
                </Link>
              </div>
            ),
          },
        ]}
        data={items}
        loading={loading}
        empty="暂无数据"
        rowKey={(row) => row.id}
        cardTitle={(row) => row.name}
      />
    </div>
  );
}
