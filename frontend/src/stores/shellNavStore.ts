import { create } from "zustand";
import { loadStoredJson, saveStoredJson } from "@/lib/jsonStorage";

const STORAGE_KEY = "wave.shellNav.collapsed";

/** 文字先淡出，再改宽度，避免坍缩过程中换行挤压 */
export const SHELL_NAV_LABELS_MS = 120;
/** 与 RoboflowNav `transition-[width] duration-200` 一致 */
export const SHELL_NAV_WIDTH_MS = 200;

function readUserCollapsed(): boolean {
  return loadStoredJson(STORAGE_KEY, (v) => v === true) ?? false;
}

/** 主壳层外还有整列侧栏的路由（与 RoboflowNav 并存） */
export function pathnameHasSecondarySidebar(pathname: string): boolean {
  return (
    /^\/projects\/[^/]+/.test(pathname) ||
    pathname.startsWith("/workspace-settings")
  );
}

type ShellNavState = {
  /** 控制侧栏宽度与 rail 布局 */
  collapsed: boolean;
  /** 控制标签/扩展块可见性（与宽度动画分步） */
  labelsVisible: boolean;
  userCollapsed: boolean;
  autoCollapsed: boolean;
  setCollapsed: (collapsed: boolean) => void;
  toggleCollapsed: () => void;
  setAutoCollapsed: (active: boolean) => void;
};

let layoutTimer: ReturnType<typeof setTimeout> | null = null;

function clearLayoutTimer() {
  if (layoutTimer !== null) {
    clearTimeout(layoutTimer);
    layoutTimer = null;
  }
}

function isShellNavAtLayout(
  s: Pick<ShellNavState, "collapsed" | "labelsVisible">,
  targetCollapsed: boolean,
): boolean {
  return targetCollapsed
    ? s.collapsed && !s.labelsVisible
    : !s.collapsed && s.labelsVisible;
}

function applyShellNavLayout(
  set: (partial: Partial<ShellNavState>) => void,
  get: () => ShellNavState,
  targetCollapsed: boolean,
  options?: { persistUser?: boolean },
) {
  clearLayoutTimer();
  const persistUser = options?.persistUser ?? true;
  const current = get();

  if (isShellNavAtLayout(current, targetCollapsed)) {
    if (persistUser) {
      saveStoredJson(STORAGE_KEY, targetCollapsed);
      set({ userCollapsed: targetCollapsed });
    }
    return;
  }

  if (targetCollapsed) {
    set({ labelsVisible: false });
    layoutTimer = setTimeout(() => {
      set({ collapsed: true });
      if (persistUser) {
        saveStoredJson(STORAGE_KEY, true);
        set({ userCollapsed: true });
      }
      layoutTimer = null;
    }, SHELL_NAV_LABELS_MS);
    return;
  }

  set({ collapsed: false, labelsVisible: false });
  if (persistUser) {
    saveStoredJson(STORAGE_KEY, false);
    set({ userCollapsed: false });
  }
  layoutTimer = setTimeout(() => {
    set({ labelsVisible: true });
    layoutTimer = null;
  }, SHELL_NAV_WIDTH_MS);
}

const initialUserCollapsed = readUserCollapsed();

export const useShellNavStore = create<ShellNavState>((set, get) => ({
  collapsed: initialUserCollapsed,
  labelsVisible: !initialUserCollapsed,
  userCollapsed: initialUserCollapsed,
  autoCollapsed: false,
  setCollapsed: (collapsed) => {
    const s = get();
    if (collapsed && s.collapsed && !s.labelsVisible) return;
    if (!collapsed && !s.collapsed && s.labelsVisible) return;
    applyShellNavLayout(set, get, collapsed, { persistUser: true });
  },
  toggleCollapsed: () => get().setCollapsed(!get().collapsed),
  setAutoCollapsed: (active) => {
    const s = get();
    if (active) {
      if (s.autoCollapsed) {
        if (isShellNavAtLayout(s, true)) return;
        if (layoutTimer !== null) return;
        applyShellNavLayout(set, get, true, { persistUser: false });
        return;
      }
      set({ autoCollapsed: true });
      if (isShellNavAtLayout(get(), true)) return;
      applyShellNavLayout(set, get, true, { persistUser: false });
      return;
    }
    const target = s.userCollapsed;
    if (!s.autoCollapsed && isShellNavAtLayout(s, target)) return;
    set({ autoCollapsed: false });
    if (isShellNavAtLayout(get(), target)) return;
    applyShellNavLayout(set, get, target, { persistUser: false });
  },
}));

export const SHELL_NAV_WIDTH_EXPANDED = 200;
export const SHELL_NAV_WIDTH_COLLAPSED = 52;
