import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { createJob } from "@/api/jobs";
import { Btn } from "@/components/ui/Btn";
import { Card } from "@/components/ui/card";
import { PageContainer } from "@/components/ui/PageContainer";
import { PageHeader } from "@/components/ui/PageHeader";

export function TrainPage() {
  const navigate = useNavigate();
  const [lr, setLr] = useState(0.001);
  const [epochs, setEpochs] = useState(50);
  const [name, setName] = useState("YOLOv8 微调");
  const [busy, setBusy] = useState(false);

  async function onCreateTraining() {
    if (!name.trim()) {
      toast.error("请输入训练任务名称");
      return;
    }
    setBusy(true);
    try {
      await createJob({
        name: name.trim(),
        status: "queued",
        mode: "local",
        hyperparams: { learning_rate: lr, epochs },
      });
      toast.success("训练任务已创建");
      navigate("/jobs");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "创建失败");
    } finally {
      setBusy(false);
    }
  }

  return (
    <PageContainer>
      <PageHeader
        title="训练"
        description="配置超参并启动训练任务"
        actions={
          <Btn disabled={busy} onClick={() => void onCreateTraining()}>
            {busy ? "创建中…" : "新建训练"}
          </Btn>
        }
      />
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <h3 className="text-sm font-semibold text-foreground">训练配置</h3>
          <div className="mt-4 space-y-3">
            <label className="block text-xs text-muted-foreground">
              任务名称
              <input
                type="text"
                className="mt-1 w-full rounded-lg border border-border px-3 py-2 text-sm"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </label>
            <label className="block text-xs text-muted-foreground">
              学习率
              <input
                type="number"
                className="mt-1 w-full rounded-lg border border-border px-3 py-2 text-sm"
                value={lr}
                step={0.0001}
                onChange={(e) => setLr(Number(e.target.value))}
              />
            </label>
            <label className="block text-xs text-muted-foreground">
              Epochs
              <input
                type="number"
                className="mt-1 w-full rounded-lg border border-border px-3 py-2 text-sm"
                value={epochs}
                min={1}
                onChange={(e) => setEpochs(Number(e.target.value))}
              />
            </label>
          </div>
          <p className="mt-4 text-xs text-muted-foreground">
            创建后可在
            <button
              type="button"
              className="mx-1 text-[var(--color-brand)] underline"
              onClick={() => navigate("/jobs")}
            >
              任务与迁移
            </button>
            中启动本地运行，并在
            <button
              type="button"
              className="mx-1 text-[var(--color-brand)] underline"
              onClick={() => navigate("/train/monitor")}
            >
              训练监控
            </button>
            查看曲线。
          </p>
        </Card>
        <Card>
          <h3 className="text-sm font-semibold text-foreground">版本历史</h3>
          <p className="mt-4 text-sm text-muted-foreground">创建任务后可在「任务与迁移」查看状态与版本元数据。</p>
        </Card>
      </div>
    </PageContainer>
  );
}
