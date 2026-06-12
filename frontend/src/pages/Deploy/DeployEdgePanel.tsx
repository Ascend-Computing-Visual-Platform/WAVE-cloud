import { useMemo } from "react";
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

export function DeployEdgePanel() {
  const { t } = useTranslation("deploy");
  const { t: tw } = useTranslation("workflows");

  const columns: GridColDef<DeviceRow>[] = useMemo(() => {
    function statusChip(status: DeviceRow["status"]) {
      if (status === "running") {
        return (
          <Chip color="muted" className="gap-1 bg-secondary text-secondary-foreground">
            <i className="fas fa-play text-[10px]" aria-hidden />
            {t("status.running")}
          </Chip>
        );
      }
      if (status === "paused") {
        return (
          <Chip color="muted" className="gap-1">
            <i className="fas fa-pause text-[10px]" aria-hidden />
            {t("status.paused")}
          </Chip>
        );
      }
      return (
        <Chip color="muted" className="gap-1 text-destructive">
          <i className="fas fa-stop text-[10px]" aria-hidden />
          {t("status.stopped")}
        </Chip>
      );
    }

    return [
    {
      field: "status",
      headerName: t("columns.status"),
      width: 120,
      renderCell: ({ row }) => statusChip(row.status),
    },
    { field: "name", headerName: t("columns.name"), flex: 1, minWidth: 100 },
    { field: "type", headerName: t("columns.type"), width: 140 },
    { field: "container", headerName: t("columns.container"), width: 120 },
    { field: "version", headerName: t("columns.version"), width: 80 },
    { field: "updated", headerName: t("columns.updatedAt"), width: 120 },
  ];
  }, [t]);

  return (
    <div className="relative flex flex-col gap-4">
      <div className="pointer-events-none absolute inset-0 z-10 flex items-start justify-center pt-8">
        <div className="pointer-events-auto w-full max-w-lg px-4">
          <UpgradeFeatureCard
            icon="fa-microchip"
            title={tw("tips.upgradeEdgeDevices")}
            description={t("edge.upgradeDescription")}
            features={[t("edge.feature1"), t("edge.feature2"), t("edge.feature3")]}
            notice={t("edge.notice")}
            tertiaryAction={{ label: t("contactSales") }}
          />
        </div>
      </div>

      <div className="flex flex-col gap-4 opacity-30" aria-hidden>
        <div>
          <h2 className="flex items-center gap-2 text-base font-medium text-foreground">
            <i className="far fa-microchip text-muted-foreground" aria-hidden />
            {t("edge.title")}
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {t("edge.description")}
          </p>
        </div>
        <DataGrid rows={DEMO_DEVICES} columns={columns} autoHeight hideFooter />
      </div>
    </div>
  );
}
