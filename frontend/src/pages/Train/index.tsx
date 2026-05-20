<<<<<<< Updated upstream
import { Card } from "@/components/ui/Card";
import { PageContainer } from "@/components/ui/PageContainer";
import { PageHeader } from "@/components/ui/PageHeader";
import { Btn } from "@/components/ui/Btn";

export function TrainPage() {
  return (
    <PageContainer>
      <PageHeader
        title="训练"
        description="配置超参并启动训练任务"
        actions={<Btn>新建训练</Btn>}
      />
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <h3 className="text-sm font-semibold text-gray-900">训练配置</h3>
          <div className="mt-4 space-y-3">
            <label className="block text-xs text-gray-500">
              学习率
              <input
                type="number"
                className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
                defaultValue={0.001}
                step={0.0001}
              />
            </label>
            <label className="block text-xs text-gray-500">
              Epochs
              <input
                type="number"
                className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
                defaultValue={50}
              />
            </label>
          </div>
        </Card>
        <Card>
          <h3 className="text-sm font-semibold text-gray-900">版本历史</h3>
          <p className="mt-4 text-sm text-gray-500">暂无训练记录</p>
        </Card>
      </div>
    </PageContainer>
=======
import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { createJob, listJobs } from "@/api/jobs";
import type { JobItem } from "@/types/api";
import { toast } from "sonner";

export function TrainPage() {
  const [jobs, setJobs] = useState<JobItem[]>([]);
  const [name, setName] = useState("");
  const [baseModel, setBaseModel] = useState("yolov8n");
  const [epochs, setEpochs] = useState(50);
  const [lr, setLr] = useState(0.001);
  const [batch, setBatch] = useState(16);

  const refresh = useCallback(async () => {
    setJobs(await listJobs());
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  async function onCreate() {
    if (!name.trim()) return;
    try {
      await createJob({
        name: name.trim(),
        hyperparams: { base_model: baseModel, epochs, lr, batch_size: batch },
      });
      toast.success("训练任务已创建");
      setName("");
      await refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "创建失败");
    }
  }

  return (
    <div>
      <h1 className="text-2xl font-semibold">训练</h1>
      <div className="mt-6 grid gap-8 lg:grid-cols-2">
        <section className="rounded-[var(--radius-md)] border border-[var(--color-border)] p-6">
          <h2 className="text-lg font-medium">训练配置</h2>
          <div className="mt-4 space-y-3">
            <label className="block text-sm">
              任务名称
              <input
                className="mt-1 w-full rounded-[var(--radius-sm)] border px-3 py-2"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </label>
            <label className="block text-sm">
              基础模型
              <select
                className="mt-1 w-full rounded-[var(--radius-sm)] border px-3 py-2"
                value={baseModel}
                onChange={(e) => setBaseModel(e.target.value)}
              >
                <option value="yolov8n">YOLOv8n</option>
                <option value="yolov8s">YOLOv8s</option>
                <option value="yolov8m">YOLOv8m</option>
              </select>
            </label>
            <label className="block text-sm">
              Epochs
              <input
                type="number"
                className="mt-1 w-full rounded-[var(--radius-sm)] border px-3 py-2"
                value={epochs}
                onChange={(e) => setEpochs(Number(e.target.value))}
              />
            </label>
            <label className="block text-sm">
              学习率
              <input
                type="number"
                step="0.0001"
                className="mt-1 w-full rounded-[var(--radius-sm)] border px-3 py-2"
                value={lr}
                onChange={(e) => setLr(Number(e.target.value))}
              />
            </label>
            <label className="block text-sm">
              Batch size
              <input
                type="number"
                className="mt-1 w-full rounded-[var(--radius-sm)] border px-3 py-2"
                value={batch}
                onChange={(e) => setBatch(Number(e.target.value))}
              />
            </label>
            <button
              type="button"
              className="rounded-[var(--radius-sm)] bg-[var(--color-brand)] px-4 py-2 text-sm text-white"
              onClick={() => void onCreate()}
            >
              开始训练
            </button>
          </div>
        </section>
        <section>
          <h2 className="text-lg font-medium">版本历史</h2>
          <div className="mt-4 overflow-x-auto rounded-[var(--radius-md)] border">
            <table className="w-full text-left text-sm">
              <thead className="bg-[var(--color-bg-muted)]">
                <tr>
                  <th className="px-3 py-2">名称</th>
                  <th className="px-3 py-2">状态</th>
                  <th className="px-3 py-2">版本</th>
                  <th className="px-3 py-2">操作</th>
                </tr>
              </thead>
              <tbody>
                {jobs.map((j) => (
                  <tr key={j.id} className="border-t">
                    <td className="px-3 py-2">{j.name}</td>
                    <td className="px-3 py-2">{j.status}</td>
                    <td className="px-3 py-2">{j.db_meta_version ?? "—"}</td>
                    <td className="px-3 py-2">
                      <Link
                        to={`/train/monitor?job=${j.id}`}
                        className="text-[var(--color-brand)] hover:underline"
                      >
                        监控
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
>>>>>>> Stashed changes
  );
}
