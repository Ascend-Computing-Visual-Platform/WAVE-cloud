import { useState } from "react";
import { NavLink } from "react-router-dom";

type NavItem = {
  label: string;
  to: string;
  end?: boolean;
  disabled?: boolean;
};

type NavGroup = {
  title: string;
  items: NavItem[];
};

const groups: NavGroup[] = [
  {
    title: "社区",
    items: [{ label: "Universe", to: "/universe" }],
  },
  {
    title: "工作台",
    items: [
      { label: "Dashboard", to: "/workspaces", end: true },
      { label: "标注", to: "/datasets", end: true },
    ],
  },
  {
    title: "ML 流水线",
    items: [
      { label: "训练", to: "/train" },
      { label: "部署", to: "/deploy" },
      { label: "工作流", to: "/workflows" },
      { label: "任务", to: "/jobs" },
      { label: "监控", to: "/train/monitor" },
    ],
  },
  {
    title: "工具",
    items: [
      { label: "AI 助手", to: "/copilot" },
      { label: "模型画布", to: "/editor" },
      { label: "模型文件", to: "/models" },
    ],
  },
];

const linkCls = ({ isActive }: { isActive: boolean }) =>
  `block rounded-[var(--radius-sm)] px-3 py-2 text-sm ${
    isActive
      ? "bg-[var(--color-brand-muted)] font-medium text-[var(--color-brand)]"
      : "text-[var(--color-text-muted)] hover:bg-[var(--color-bg-muted)] hover:text-[var(--color-text)]"
  }`;

export function SidebarNav() {
  const [open, setOpen] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(groups.map((g) => [g.title, true])),
  );

  return (
    <nav className="flex flex-col gap-1">
      {groups.map((group) => (
        <div key={group.title} className="mb-2">
          <button
            type="button"
            className="mb-1 flex w-full items-center justify-between px-2 text-xs font-semibold uppercase tracking-wide text-[var(--color-text-muted)]"
            onClick={() => setOpen((o) => ({ ...o, [group.title]: !o[group.title] }))}
          >
            {group.title}
            <span className="text-[10px]">{open[group.title] ? "−" : "+"}</span>
          </button>
          {open[group.title] &&
            group.items.map((item) =>
              item.disabled ? (
                <span
                  key={item.to}
                  className="block cursor-not-allowed rounded-[var(--radius-sm)] px-3 py-2 text-sm text-muted-foreground"
                  title="即将推出"
                >
                  {item.label}
                </span>
              ) : (
                <NavLink key={item.to} to={item.to} end={item.end} className={linkCls}>
                  {item.label}
                </NavLink>
              ),
            )}
        </div>
      ))}
    </nav>
  );
}
