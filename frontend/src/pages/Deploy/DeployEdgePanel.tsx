import { Chip } from "@/components/ui/Chip";
import { UpgradeFeatureCard } from "./UpgradeFeatureCard";

const DEMO_DEVICES = [
  { status: "running", name: "Device 1", type: "NVIDIA Jetson", container: "Container 1", version: "1.0", updated: "2023-10-01" },
  { status: "running", name: "Device 2", type: "NVIDIA Jetson", container: "Container 1", version: "1.0", updated: "2023-10-01" },
  { status: "paused", name: "Device 3", type: "NVIDIA Jetson", container: "Container 2", version: "1.1", updated: "2023-09-15" },
  { status: "paused", name: "Device 4", type: "NVIDIA Jetson", container: "Container 2", version: "1.1", updated: "2023-09-15" },
  { status: "stopped", name: "Device 5", type: "NVIDIA Jetson", container: "Container 3", version: "1.2", updated: "2023-08-20" },
  { status: "stopped", name: "Device 6", type: "NVIDIA Jetson", container: "Container 3", version: "1.2", updated: "2023-08-20" },
] as const;

function statusChip(status: (typeof DEMO_DEVICES)[number]["status"]) {
  if (status === "running") {
    return (
      <Chip color="muted" className="gap-1 bg-secondary text-secondary-foreground">
        <i className="fas fa-play text-[10px]" aria-hidden />
        运行中
      </Chip>
    );
  }
  if (status === "paused") {
    return (
      <Chip color="muted" className="gap-1">
        <i className="fas fa-pause text-[10px]" aria-hidden />
        已暂停
      </Chip>
    );
  }
  return (
    <Chip color="muted" className="gap-1 text-destructive">
      <i className="fas fa-stop text-[10px]" aria-hidden />
      已停止
    </Chip>
  );
}

export function DeployEdgePanel() {
  return (
    <div className="relative flex flex-col gap-4">
      <div className="pointer-events-none absolute inset-0 z-10 flex items-start justify-center pt-8">
        <div className="pointer-events-auto w-full max-w-lg px-4">
          <UpgradeFeatureCard
            icon="fa-microchip"
            title="升级以解锁边缘设备"
            description="集中托管并控制边缘设备的模型版本与部署："
            features={[
              "简化部署并提升可观测性",
              "规模化提升硬件利用率",
              "在边缘实时运行推理",
            ]}
            notice="请联系销售团队为工作区启用边缘设备功能。"
            tertiaryAction={{ label: "联系销售" }}
          />
        </div>
      </div>

      <div className="flex flex-col gap-4 opacity-30" aria-hidden>
        <div>
          <h2 className="flex items-center gap-2 text-base font-medium text-foreground">
            <i className="far fa-microchip text-muted-foreground" aria-hidden />
            边缘设备
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            将模型部署到 NVIDIA Jetson，在边缘运行推理。
          </p>
        </div>
        <div className="overflow-hidden rounded-lg border border-border">
          <table className="w-full border-collapse text-sm">
            <thead className="border-b border-border bg-muted/30 text-left text-xs uppercase tracking-wide text-muted-foreground">
              <tr>
                <th className="px-4 py-3 font-medium">状态</th>
                <th className="px-4 py-3 font-medium">名称</th>
                <th className="px-4 py-3 font-medium">类型</th>
                <th className="px-4 py-3 font-medium">容器</th>
                <th className="px-4 py-3 font-medium">版本</th>
                <th className="px-4 py-3 font-medium">更新时间</th>
              </tr>
            </thead>
            <tbody>
              {DEMO_DEVICES.map((d) => (
                <tr key={d.name} className="border-t border-border">
                  <td className="px-4 py-3">{statusChip(d.status)}</td>
                  <td className="px-4 py-3 text-foreground">{d.name}</td>
                  <td className="px-4 py-3 text-muted-foreground">{d.type}</td>
                  <td className="px-4 py-3 text-muted-foreground">{d.container}</td>
                  <td className="px-4 py-3 text-muted-foreground">{d.version}</td>
                  <td className="px-4 py-3 text-muted-foreground">{d.updated}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
