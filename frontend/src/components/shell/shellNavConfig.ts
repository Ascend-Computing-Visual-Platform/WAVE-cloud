export type NavLinkConfig = {
  to: string;
  label: string;
  icon: string;
  end?: boolean;
  /** 额外高亮前缀（如 /deploy 归入工作流） */
  matchPaths?: string[];
};

export type NavSubItemConfig = {
  to: string;
  label: string;
  icon: string;
};

export type NavMenuConfig = {
  label: string;
  icon: string;
  matchPaths?: string[];
  items: NavSubItemConfig[];
};

export type NavItemConfig = NavLinkConfig | NavMenuConfig;

export function isNavMenu(item: NavItemConfig): item is NavMenuConfig {
  return "items" in item;
}

export type NavSection = {
  title?: string;
  items: NavItemConfig[];
};

/** 主导航：顶部入口 + 部署分组 */
export const SHELL_NAV_SECTIONS: NavSection[] = [
  {
    items: [
      { to: "/home", label: "Agent", icon: "fa-bolt", end: true },
      { to: "/projects", label: "项目", icon: "fa-inbox" },
      { to: "/models", label: "模型", icon: "fa-cubes" },
      {
        label: "部署",
        icon: "fa-rocket",
        matchPaths: ["/deploy"],
        items: [
          { to: "/deploy?tab=overview", label: "概览", icon: "fa-grid-2" },
          { to: "/deploy?tab=dedicated", label: "专属部署", icon: "fa-server" },
          { to: "/deploy?tab=batch", label: "批处理", icon: "fa-layer-group" },
          { to: "/deploy?tab=edge", label: "边缘设备", icon: "fa-microchip" },
        ],
      },
    ],
  },
  {
    title: "部署",
    items: [
      {
        to: "/workflows",
        label: "工作流",
        icon: "fa-network-wired",
      },
      { to: "/vision-events", label: "视觉事件", icon: "fa-eye" },
    ],
  },
];

export const SHELL_NAV_BOTTOM_ITEMS: NavLinkConfig[] = [
  { to: "/universe", label: "探索", icon: "fa-planet-ringed" },
];
