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
