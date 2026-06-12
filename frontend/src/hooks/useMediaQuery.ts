import { useSyncExternalStore } from "react";

import { breakpoints } from "@/lib/mediaQueryBreakpoints";

function getMediaQueryList(query: string): MediaQueryList | null {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return null;
  }
  return window.matchMedia(query);
}

/**
 * 跟踪媒体查询匹配状态（viewport 变化时更新）。
 */
export function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (onStoreChange) => {
      const mediaQueryList = getMediaQueryList(query);
      if (!mediaQueryList) return () => {};
      mediaQueryList.addEventListener("change", onStoreChange);
      return () => mediaQueryList.removeEventListener("change", onStoreChange);
    },
    () => getMediaQueryList(query)?.matches ?? false,
    () => false,
  );
}

export function useIsMobile() {
  return useMediaQuery(`(max-width: ${breakpoints.md - 1}px)`);
}

export function useIsTablet() {
  return useMediaQuery(
    `(min-width: ${breakpoints.md}px) and (max-width: ${breakpoints.lg - 1}px)`,
  );
}

export function useIsDesktop() {
  return useMediaQuery(`(min-width: ${breakpoints.lg}px)`);
}

export function useIsSmallScreen() {
  return useMediaQuery(`(max-width: ${breakpoints.sm - 1}px)`);
}
