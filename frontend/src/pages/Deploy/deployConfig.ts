export type DeployTab = "overview" | "dedicated" | "batch" | "edge";

export const DEPLOY_TABS: Array<{
  id: DeployTab;
  labelKey: string;
  icon: string;
}> = [
  { id: "overview", labelKey: "tabs.overview", icon: "fa-chart-line" },
  { id: "dedicated", labelKey: "tabs.dedicated", icon: "fa-server" },
  { id: "batch", labelKey: "tabs.batch", icon: "fa-layer-group" },
  { id: "edge", labelKey: "tabs.edge", icon: "fa-microchip" },
];

export function parseDeployTab(raw: string | null): DeployTab {
  if (raw === "dedicated" || raw === "batch" || raw === "edge") return raw;
  return "overview";
}
