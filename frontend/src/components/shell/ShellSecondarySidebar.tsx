import { useEffect } from "react";
import { useShellNavStore } from "@/stores/shellNavStore";

/**
 * 包裹页面级第二列侧栏；挂载时折叠最左侧 RoboflowNav（与路由检测双保险）。
 */
export function ShellSecondarySidebar({ children }: { children: React.ReactNode }) {
  const setAutoCollapsed = useShellNavStore((s) => s.setAutoCollapsed);

  useEffect(() => {
    setAutoCollapsed(true);
  }, [setAutoCollapsed]);

  return children;
}
