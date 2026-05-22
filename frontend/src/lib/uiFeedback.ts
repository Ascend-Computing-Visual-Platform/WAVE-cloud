import { toast } from "sonner";

const FEEDBACK_URL = "https://github.com/issues";

/** 功能尚未接入后端时的统一提示 */
export function notifyComingSoon(feature: string): void {
  toast.info(`${feature}即将推出`, {
    description: "当前版本可先使用编辑器、保存与部署页进行联调。",
  });
}

/** 复制工作流分享链接 */
export async function copyWorkflowShareUrl(urlSlug: string): Promise<void> {
  const url = `${window.location.origin}/workflows/${encodeURIComponent(urlSlug)}`;
  try {
    await navigator.clipboard.writeText(url);
    toast.success("链接已复制到剪贴板");
  } catch {
    toast.error("复制失败，请手动复制地址栏链接");
  }
}

/** 打开 GitHub 反馈（新标签页） */
export function openProductFeedback(): void {
  window.open(FEEDBACK_URL, "_blank", "noopener,noreferrer");
}

/** 触发 JSON 文件下载 */
export function downloadJsonFile(data: unknown, filename: string): void {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  const href = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = href;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(href);
}
