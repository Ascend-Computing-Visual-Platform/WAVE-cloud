import { create } from "zustand";
import { loadStoredJson, saveStoredJson } from "@/lib/jsonStorage";

const STORAGE_KEY = "wave.shellNav.collapsed";

function readUserCollapsed(): boolean {
  return loadStoredJson(STORAGE_KEY, (v) => v === true) ?? false;
}

/** 主壳层外还有整列侧栏的路由（与 ShellNav 并存） */
export function pathnameHasSecondarySidebar(pathname: string): boolean {
  return (
    /^\/projects\/[^/]+/.test(pathname) ||
    pathname.startsWith("/workspace-settings")
  );
}

type ShellNavState = {
  collapsed: boolean;
  userCollapsed: boolean;
  autoCollapsed: boolean;
  setCollapsed: (collapsed: boolean) => void;
  toggleCollapsed: () => void;
  setAutoCollapsed: (active: boolean) => void;
};

const initialUserCollapsed = readUserCollapsed();

export const useShellNavStore = create<ShellNavState>((set, get) => ({
  collapsed: initialUserCollapsed,
  userCollapsed: initialUserCollapsed,
  autoCollapsed: false,
  setCollapsed: (collapsed) => {
    if (get().collapsed === collapsed) return;
    saveStoredJson(STORAGE_KEY, collapsed);
    set({ collapsed, userCollapsed: collapsed, autoCollapsed: false });
  },
  toggleCollapsed: () => {
    const next = !get().collapsed;
    saveStoredJson(STORAGE_KEY, next);
    set({ collapsed: next, userCollapsed: next, autoCollapsed: false });
  },
  setAutoCollapsed: (active) => {
    const s = get();
    if (active) {
      if (s.autoCollapsed && s.collapsed) return;
      set({ autoCollapsed: true, collapsed: true });
      return;
    }
    if (!s.autoCollapsed) return;
    set({ autoCollapsed: false, collapsed: s.userCollapsed });
  },
}));

export const SHELL_NAV_WIDTH_EXPANDED = 200;
export const SHELL_NAV_WIDTH_COLLAPSED = 52;
