import { useCallback, useEffect, useState, startTransition } from "react";
import { Link } from "react-router-dom";
import { createDataset, listDatasets, uploadDatasetImage } from "@/api/datasets";
import { Btn } from "@/components/ui/Btn";
import { Card } from "@/components/ui/card";
import { PageContainer } from "@/components/ui/PageContainer";
import { PageHeader } from "@/components/ui/PageHeader";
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
    <PageContainer>
      <PageHeader
        title="数据集"
        description="创建项目、上传图片、在标注页按任务队列标注并导出 JSON。"
      />
      <Card className="mb-6">
        <div className="flex flex-wrap items-end gap-3">
          <label className="text-sm text-muted-foreground">
            名称
            <input
              className="mt-1 block w-56 rounded-lg border border-border px-3 py-2 text-sm"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
            />
          </label>
          <label className="text-sm text-muted-foreground">
            标签（逗号分隔）
            <input
              className="mt-1 block w-64 rounded-lg border border-border px-3 py-2 text-sm"
              value={labels}
              onChange={(e) => setLabels(e.target.value)}
            />
          </label>
          <Btn disabled={creating} onClick={() => void onCreate()}>
            {creating ? "创建中…" : "新建数据集"}
          </Btn>
        </div>
      </Card>
      {error ? (
        <div className="mb-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {error}
        </div>
      ) : null}
      <Card className="overflow-hidden !p-0">
        <table className="w-full border-collapse text-sm">
          <thead className="bg-muted/50 text-left text-xs uppercase tracking-wide text-muted-foreground">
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
                <td className="px-4 py-6 text-muted-foreground" colSpan={4}>
                  加载中…
                </td>
              </tr>
            ) : null}
            {!loading && items.length === 0 ? (
              <tr>
                <td className="px-4 py-6 text-muted-foreground" colSpan={4}>
                  暂无数据
                </td>
              </tr>
            ) : null}
            {items.map((d) => (
              <tr key={d.id} className="border-t border-border">
                <td className="px-4 py-3 text-foreground">{d.name}</td>
                <td className="px-4 py-3 text-muted-foreground">{d.image_count}</td>
                <td className="px-4 py-3 text-muted-foreground">{new Date(d.updated_at).toLocaleString()}</td>
                <td className="px-4 py-3">
                  <div className="flex flex-wrap items-center gap-3">
                    <label className="cursor-pointer text-sm text-primary hover:underline">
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
                    <Link className="text-primary hover:underline" to={`/datasets/${d.id}/annotate`}>
                      标注工作台
                    </Link>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </PageContainer>
  );
}
