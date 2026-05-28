import { useEffect } from "react";

const LEAVE_CONFIRM_MESSAGE = "你有未保存的标注修改，确定要离开吗？";

/** 未保存标注离开确认（beforeunload + 手动 confirmLeave；不依赖 Data Router 的 useBlocker） */
export function useUnsavedAnnotationGuard(active: boolean) {
  useEffect(() => {
    if (!active) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [active]);

  return {
    confirmLeave: () => !active || window.confirm(LEAVE_CONFIRM_MESSAGE),
  };
}
