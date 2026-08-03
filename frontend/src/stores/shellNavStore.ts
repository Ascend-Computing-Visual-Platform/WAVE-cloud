import { create } from "zustand";
import { loadStoredJson, saveStoredJson } from "@/lib/jsonStorage";

const STORAGE_KEY = "wave.shellNav.collapsed";

function readUserCollapsed(): boolean {
  return loadStoredJson(STORAGE_KEY, (v) => v === true) ?? false;
}

type ShellNavState = {
  collapsed: boolean;
  setCollapsed: (collapsed: boolean) => void;
  toggleCollapsed: () => void;
};

export const useShellNavStore = create<ShellNavState>((set, get) => ({
  collapsed: readUserCollapsed(),
  setCollapsed: (collapsed) => {
    if (get().collapsed === collapsed) return;
    saveStoredJson(STORAGE_KEY, collapsed);
    set({ collapsed });
  },
  toggleCollapsed: () => {
    const next = !get().collapsed;
    saveStoredJson(STORAGE_KEY, next);
    set({ collapsed: next });
  },
}));

export const SHELL_NAV_WIDTH_EXPANDED = 200;
export const SHELL_NAV_WIDTH_COLLAPSED = 52;
