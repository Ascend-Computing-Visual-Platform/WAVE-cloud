import { useTranslation } from "react-i18next";
import { Chip } from "@/components/ui/chip";
import { DataGrid, type GridColDef } from "@/components/ui/datagrid";
import { UpgradeFeatureCard } from "./UpgradeFeatureCard";

type DeviceRow = {
  id: string;
  status: "running" | "paused" | "stopped";
  name: string;
  type: string;
  container: string;
  version: string;
  updated: string;
};

const DEMO_DEVICES: DeviceRow[] = [
  { id: "1", status: "running", name: "Device 1", type: "NVIDIA Jetson", container: "Container 1", version: "1.0", updated: "2023-10-01" },
  { id: "2", status: "running", name: "Device 2", type: "NVIDIA Jetson", container: "Container 1", version: "1.0", updated: "2023-10-01" },
  { id: "3", status: "paused", name: "Device 3", type: "NVIDIA Jetson", container: "Container 2", version: "1.1", updated: "2023-09-15" },
  { id: "4", status: "paused", name: "Device 4", type: "NVIDIA Jetson", container: "Container 2", version: "1.1", updated: "2023-09-15" },
  { id: "5", status: "stopped", name: "Device 5", type: "NVIDIA Jetson", container: "Container 3", version: "1.2", updated: "2023-08-20" },
  { id: "6", status: "stopped", name: "Device 6", type: "NVIDIA Jetson", container: "Container 3", version: "1.2", updated: "2023-08-20" },
];

function statusChip(status: DeviceRow["status"]) {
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

const columns: GridColDef<DeviceRow>[] = [
  {
    field: "status",
    headerName: "状态",
    width: 120,
    renderCell: ({ row }) => statusChip(row.status),
  },
  { field: "name", headerName: "名称", flex: 1, minWidth: 100 },
  { field: "type", headerName: "类型", width: 140 },
  { field: "container", headerName: "容器", width: 120 },
  { field: "version", headerName: "版本", width: 80 },
  { field: "updated", headerName: "更新时间", width: 120 },
];

export function DeployEdgePanel() {
  const { t } = useTranslation("workflows");
  return (
    <div className="relative flex flex-col gap-4">
      <div className="pointer-events-none absolute inset-0 z-10 flex items-start justify-center pt-8">
        <div className="pointer-events-auto w-full max-w-lg px-4">
          <UpgradeFeatureCard
            icon="fa-microchip"
            title={t("tips.upgradeEdgeDevices")}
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
        <DataGrid rows={DEMO_DEVICES} columns={columns} autoHeight hideFooter />
      </div>
    </div>
  );
}
