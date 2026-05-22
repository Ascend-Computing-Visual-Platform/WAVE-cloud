import { NavLink } from "react-router-dom";

interface ResponsiveNavProps {
  onNavigate?: () => void; // Called when user navigates (for mobile drawer close)
  compact?: boolean; // Compact style for mobile drawer
}

const navCls = ({ isActive }: { isActive: boolean }) =>
  `rounded-md px-3 py-2 text-sm ${isActive ? "bg-background/10 text-white" : "text-zinc-200 hover:bg-background/5 hover:text-white"}`;

/**
 * ResponsiveNav component - Adaptive navigation that works in both drawer and sidebar
 * Can be configured for compact mobile drawer layout or desktop sidebar layout
 */
export function ResponsiveNav({ onNavigate, compact = false }: ResponsiveNavProps) {
  const handleNavigate = () => {
    onNavigate?.();
  };

  return (
    <nav className={`flex flex-col gap-1 ${compact ? "p-4" : ""}`}>
      <NavLink className={navCls} to="/datasets" end onClick={handleNavigate}>
        数据集
      </NavLink>
      <NavLink className={navCls} to="/models" onClick={handleNavigate}>
        模型 OBS
      </NavLink>
      <NavLink className={navCls} to="/editor" onClick={handleNavigate}>
        模型画布
      </NavLink>
      <NavLink className={navCls} to="/train/repos" onClick={handleNavigate}>
        训练代码
      </NavLink>
      <NavLink className={navCls} to="/train/monitor" onClick={handleNavigate}>
        训练监控
      </NavLink>
      <NavLink className={navCls} to="/jobs" onClick={handleNavigate}>
        任务与迁移
      </NavLink>
    </nav>
  );
}
