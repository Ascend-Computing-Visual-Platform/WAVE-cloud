export type NavLinkConfig = {
  to: string;
  labelKey: string;
  icon: string;
  end?: boolean;
  /** 额外高亮前缀（如 /deploy 归入工作流） */
  matchPaths?: string[];
};

export type NavSubItemConfig = {
  to: string;
  labelKey: string;
  icon: string;
};

export type NavMenuConfig = {
  labelKey: string;
  icon: string;
  matchPaths?: string[];
  items: NavSubItemConfig[];
};

export type NavItemConfig = NavLinkConfig | NavMenuConfig;

export function isNavMenu(item: NavItemConfig): item is NavMenuConfig {
  return "items" in item;
}

export type NavSection = {
  titleKey?: string;
  items: NavItemConfig[];
};

/** 主导航：顶部入口 + 部署分组（label 由 nav namespace 解析） */
export const SHELL_NAV_SECTIONS: NavSection[] = [
  {
    items: [
      { to: "/home", labelKey: "agent", icon: "fa-bolt", end: true },
      { to: "/projects", labelKey: "projects", icon: "fa-inbox" },
      { to: "/models", labelKey: "models", icon: "fa-cubes" },
      { to: "/marketplace", labelKey: "marketplace", icon: "fa-store" },
      {
        labelKey: "deploy",
        icon: "fa-rocket",
        matchPaths: ["/deploy"],
        items: [
          { to: "/deploy?tab=overview", labelKey: "deployOverview", icon: "fa-table-cells" },
          { to: "/deploy?tab=dedicated", labelKey: "deployDedicated", icon: "fa-server" },
          { to: "/deploy?tab=batch", labelKey: "deployBatch", icon: "fa-layer-group" },
          { to: "/deploy?tab=edge", labelKey: "deployEdge", icon: "fa-microchip" },
        ],
      },
    ],
  },
  {
    items: [
      {
        to: "/workflows",
        labelKey: "workflows",
        icon: "fa-network-wired",
      },
      { to: "/vision-events", labelKey: "visionEvents", icon: "fa-eye" },
    ],
  },
];

export const SHELL_NAV_BOTTOM_ITEMS: NavLinkConfig[] = [
  { to: "/universe", labelKey: "explore", icon: "fa-globe" },
];

/** 工作区设置（Roboflow Settings 下拉） */
export const WORKSPACE_SETTINGS_NAV: NavMenuConfig = {
  labelKey: "workspaceSettings",
  icon: "fa-gear",
  matchPaths: [
    "/workspace-settings/plan",
    "/workspace-settings/usage",
    "/workspace-settings/audit-logs",
    "/workspace-settings/members",
    "/workspace-settings/api",
    "/workspace-settings/datasources",
    "/workspace-settings/trash",
    "/workspace-settings/teams",
    "/workspace-settings/roles",
  ],
  items: [
    { to: "/workspace-settings/plan", labelKey: "wsPlanBilling", icon: "fa-credit-card" },
    { to: "/workspace-settings/usage", labelKey: "wsCreditUsage", icon: "fa-coins" },
    { to: "/workspace-settings/audit-logs", labelKey: "wsAuditLogs", icon: "fa-clipboard-list" },
    { to: "/workspace-settings/members", labelKey: "wsTeamMembers", icon: "fa-users" },
    { to: "/workspace-settings/api", labelKey: "wsApiKeys", icon: "fa-key" },
    { to: "/workspace-settings/datasources", labelKey: "wsDatasources", icon: "fa-database" },
    { to: "/workspace-settings/trash", labelKey: "wsTrash", icon: "fa-trash-alt" },
  ],
};

/** nav labelKey → workspace namespace labelKey */
const WORKSPACE_LABEL_KEY_MAP: Record<string, string> = {
  wsPlanBilling: "planBilling",
  wsCreditUsage: "usage",
  wsTeamMembers: "teamMembers",
  wsApiKeys: "apiKeys",
  wsDatasources: "thirdPartyKeys",
  wsAuditLogs: "auditLogs",
  wsTrash: "trash",
};

/** 工作区设置侧栏链接 — shell 菜单与 WorkspaceSettingsLayout 共用 */
export const WORKSPACE_SETTINGS_SIDEBAR_LINKS = WORKSPACE_SETTINGS_NAV.items.map(
  (item) => ({
    to: item.to,
    path: item.to.replace("/workspace-settings/", ""),
    navLabelKey: item.labelKey,
    workspaceLabelKey: WORKSPACE_LABEL_KEY_MAP[item.labelKey] ?? item.labelKey,
  }),
);
