import { Menu, MenuButton, MenuItem, MenuItems } from "@headlessui/react";
import { Link, useNavigate } from "react-router-dom";
import { disconnectSocket } from "@/socket/socketClient";

export function AccountMenu() {
  const navigate = useNavigate();
  const username = localStorage.getItem("username") ?? "用户";
  const avatarUrl = localStorage.getItem("avatar_url");

  function signOut() {
    localStorage.removeItem("access_token");
    localStorage.removeItem("username");
    localStorage.removeItem("avatar_url");
    disconnectSocket();
    navigate("/login", { replace: true });
  }

  return (
    <Menu as="div" className="relative w-full">
      <MenuButton className="group flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left transition-colors hover:bg-nav-item-hover">
        <div className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-full bg-gray-600 ring-1 ring-gray-600">
          {avatarUrl ? (
            <img src={avatarUrl} alt="" className="h-full w-full object-cover" />
          ) : (
            <span className="text-xs font-semibold text-white">
              {username.slice(0, 1).toUpperCase()}
            </span>
          )}
        </div>
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-medium text-white">{username}</div>
        </div>
        <i className="far fa-chevron-right pr-1 text-[10px] text-gray-400 group-hover:text-white" />
      </MenuButton>
      <MenuItems
        anchor="right start"
        className="z-50 ml-2 min-w-[200px] rounded-lg border border-gray-700 bg-gray-900 py-1 shadow-xl focus:outline-none"
      >
        <MenuItem>
          {({ focus }) => (
            <Link
              to="/copilot"
              className={`block px-3 py-2 text-sm ${focus ? "bg-nav-item-hover text-white" : "text-gray-200"}`}
            >
              AI 助手（Copilot）
            </Link>
          )}
        </MenuItem>
        <MenuItem>
          {({ focus }) => (
            <Link
              to="/datasets"
              className={`block px-3 py-2 text-sm ${focus ? "bg-nav-item-hover text-white" : "text-gray-200"}`}
            >
              数据集
            </Link>
          )}
        </MenuItem>
        <MenuItem>
          {({ focus }) => (
            <Link
              to="/editor"
              className={`block px-3 py-2 text-sm ${focus ? "bg-nav-item-hover text-white" : "text-gray-200"}`}
            >
              图编辑器
            </Link>
          )}
        </MenuItem>
        <MenuItem>
          {({ focus }) => (
            <button
              type="button"
              className={`block w-full px-3 py-2 text-left text-sm ${
                focus ? "bg-nav-item-hover text-white" : "text-gray-200"
              }`}
              onClick={signOut}
            >
              退出登录
            </button>
          )}
        </MenuItem>
      </MenuItems>
    </Menu>
  );
}
