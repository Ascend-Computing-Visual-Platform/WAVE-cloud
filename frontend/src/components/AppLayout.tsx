import { useEffect } from "react";
import { Link, NavLink, Outlet, useNavigate } from "react-router-dom";
import { ConnectionBadge } from "@/components/ConnectionBadge";
import { PRODUCT_NAME } from "@/brand";
import { connectSocket, disconnectSocket } from "@/socket/socketClient";

const navCls = ({ isActive }: { isActive: boolean }) =>
  `rounded-md px-3 py-2 text-sm ${isActive ? "bg-white/10 text-white" : "text-zinc-200 hover:bg-white/5 hover:text-white"}`;

export function AppLayout() {
  const navigate = useNavigate();

  useEffect(() => {
    connectSocket();
    return () => disconnectSocket();
  }, []);

  const username = localStorage.getItem("username") ?? "用户";

  return (
    <div className="flex min-h-full bg-zinc-950 text-zinc-50">
      <aside className="w-64 shrink-0 border-r border-white/10 bg-zinc-950/80 p-4">
        <div className="mb-6">
          <div className="text-sm font-semibold tracking-wide text-white">{PRODUCT_NAME}</div>
          <div className="mt-1 text-xs text-zinc-400">表现与交互层</div>
        </div>
        <nav className="flex flex-col gap-1">
          <NavLink className={navCls} to="/copilot">
            AI 助手
          </NavLink>
          <NavLink className={navCls} to="/workspaces" end>
            工作区
          </NavLink>
          <NavLink className={navCls} to="/datasets">
            数据集
          </NavLink>
          <NavLink className={navCls} to="/models">
            模型 OBS
          </NavLink>
          <NavLink className={navCls} to="/editor">
            模型画布
          </NavLink>
          <NavLink className={navCls} to="/train/repos">
            训练代码
          </NavLink>
          <NavLink className={navCls} to="/train/monitor">
            训练监控
          </NavLink>
          <NavLink className={navCls} to="/jobs">
            任务与迁移
          </NavLink>
        </nav>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center justify-between gap-4 border-b border-white/10 bg-zinc-950/60 px-6 py-3 backdrop-blur">
          <div className="flex items-center gap-3">
            <ConnectionBadge />
          </div>
          <div className="flex items-center gap-3">
            <span className="text-sm text-zinc-300">{username}</span>
            <Link className="text-sm text-zinc-300 hover:text-white" to="/datasets">
              进入工作台
            </Link>
            <button
              type="button"
              className="rounded-md bg-white/10 px-3 py-2 text-sm text-white ring-1 ring-white/15 hover:bg-white/15"
              onClick={() => {
                localStorage.removeItem("access_token");
                localStorage.removeItem("username");
                disconnectSocket();
                navigate("/login", { replace: true });
              }}
            >
              退出
            </button>
          </div>
        </header>
        <main className="min-h-0 flex-1 overflow-auto p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
