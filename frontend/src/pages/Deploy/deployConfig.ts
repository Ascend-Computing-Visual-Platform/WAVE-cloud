export type DeployTab = "overview" | "dedicated" | "batch" | "edge";

export const DEPLOY_TABS: Array<{
  id: DeployTab;
  label: string;
  icon: string;
}> = [
  { id: "overview", label: "概览", icon: "fa-chart-line" },
  { id: "dedicated", label: "专属部署", icon: "fa-server" },
  { id: "batch", label: "批处理", icon: "fa-layer-group" },
  { id: "edge", label: "边缘设备", icon: "fa-microchip" },
];

export function parseDeployTab(raw: string | null): DeployTab {
  if (raw === "dedicated" || raw === "batch" || raw === "edge") return raw;
  return "overview";
}
