import { useCallback, useEffect, useState, startTransition } from "react";
import { ResponsiveTable } from "@/components/ResponsiveTable";
import { listModels, presignModelDownload, uploadModelFile } from "@/api/models";
import type { ModelFileItem } from "@/types/api";

export function ModelsPage() {
  const [items, setItems] = useState<ModelFileItem[]>([]);
  const [error, setError] = useState<string | undefined>(undefined);
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(undefined);
    try {
      setItems(await listModels());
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

  async function onPickFile(file: File | undefined) {
    if (!file) return;
    setUploading(true);
    setError(undefined);
    try {
      await uploadModelFile(file);
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "上传失败");
    } finally {
      setUploading(false);
    }
  }

  async function onDownload(id: string) {
    try {
      const { url } = await presignModelDownload(id);
      window.open(url, "_blank", "noopener,noreferrer");
    } catch (e) {
      setError(e instanceof Error ? e.message : "获取下载链接失败");
    }
  }

  return (
    <div className="mx-auto max-w-6xl">
      <div className="mb-6 flex flex-col items-start justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-lg sm:text-xl font-semibold text-white">模型文件（OBS）</h1>
          <p className="mt-1 text-sm text-zinc-400">
            上传权重至对象存储（已配置 AK/SK 桶时直传 OBS；否则后端落盘并返回临时 URL）。列表示例与真实联调一致。
          </p>
        </div>
        <label className="touch-target w-full cursor-pointer rounded-md bg-indigo-600 px-4 py-2 text-center text-sm text-white hover:bg-indigo-500 disabled:opacity-40 sm:w-auto">
          {uploading ? "上传中…" : "上传模型"}
          <input
            type="file"
            className="hidden"
            disabled={uploading}
            accept=".pt,.pth,.onnx,.ckpt,.bin,.safetensors"
            onChange={(e) => {
              void onPickFile(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
        </label>
      </div>
      {error && (
        <div className="mb-4 rounded-md border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-200">
          {error}
        </div>
      )}
      <ResponsiveTable
        columns={[
          {
            key: "filename",
            label: "文件名",
            render: (row) => row.filename,
          },
          {
            key: "size_bytes",
            label: "大小",
            render: (row) => `${(row.size_bytes / (1024 * 1024)).toFixed(2)} MB`,
          },
          {
            key: "created_at",
            label: "创建时间",
            render: (row) => (row.created_at ? new Date(row.created_at).toLocaleString() : "—"),
          },
          {
            key: "actions",
            label: "操作",
            render: (row) => (
              <button
                type="button"
                className="touch-target text-sm text-indigo-300 hover:text-indigo-200"
                onClick={() => void onDownload(row.id)}
              >
                预签名下载
              </button>
            ),
          },
        ]}
        data={items}
        loading={loading}
        empty="暂无模型，请上传"
        rowKey={(row) => row.id}
        cardTitle={(row) => row.filename}
      />
    </div>
  );
}
