import { useSyncExternalStore } from "react";
import { getActiveWorkspaceId, subscribeActiveWorkspaceId } from "./workspaceActiveStorage";

/**
 * 响应式获取当前激活的工作区 ID。
 * 当工作区切换时（通过 WorkspaceSwitcher 或跨标签页 storage 事件），自动触发组件重新渲染。
 */
export function useActiveWorkspaceId(): string | null {
  return useSyncExternalStore(subscribeActiveWorkspaceId, getActiveWorkspaceId, () => null);
}
