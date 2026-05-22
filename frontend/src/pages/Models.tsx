import { useCallback, useEffect, useState, startTransition } from "react";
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
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-foreground">模型文件（OBS）</h1>
          <p className="mt-1 text-sm text-zinc-400">
            上传权重至对象存储（已配置 AK/SK 桶时直传 OBS；否则后端落盘并返回临时 URL）。列表示例与真实联调一致。
          </p>
        </div>
        <label className="cursor-pointer rounded-md bg-indigo-600 px-4 py-2 text-sm text-white hover:bg-indigo-500 disabled:opacity-40">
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
      {error ? <div className="mb-4 rounded-md border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-200">{error}</div> : null}
      <div className="overflow-hidden rounded-xl border border-white/10 bg-zinc-900/30">
        <table className="w-full border-collapse text-sm">
          <thead className="bg-black/30 text-left text-xs uppercase tracking-wide text-zinc-400">
            <tr>
              <th className="px-4 py-3">文件名</th>
              <th className="px-4 py-3">大小</th>
              <th className="px-4 py-3">创建时间</th>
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
                  暂无模型，请上传
                </td>
              </tr>
            ) : null}
            {items.map((m) => (
              <tr key={m.id} className="border-t border-white/10">
                <td className="px-4 py-3 text-white">{m.filename}</td>
                <td className="px-4 py-3 text-zinc-300">{(m.size_bytes / (1024 * 1024)).toFixed(2)} MB</td>
                <td className="px-4 py-3 text-zinc-300">{m.created_at ? new Date(m.created_at).toLocaleString() : "—"}</td>
                <td className="px-4 py-3">
                  <button
                    type="button"
                    className="text-indigo-300 hover:text-indigo-200"
                    onClick={() => void onDownload(m.id)}
                  >
                    预签名下载
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
