import { toast } from "sonner";
import i18n from "@/i18n";

const FEEDBACK_URL = "https://github.com/issues";

/** 功能尚未接入后端时的统一提示 */
export function notifyComingSoon(feature: string): void {
  toast.info(`${feature}即将推出`, {
    description: i18n.t("common:comingSoonDescription"),
  });
}

/** 复制工作流分享链接 */
export async function copyWorkflowShareUrl(urlSlug: string): Promise<void> {
  const url = `${window.location.origin}/workflows/${encodeURIComponent(urlSlug)}`;
  try {
    await navigator.clipboard.writeText(url);
    toast.success(i18n.t("common:linkCopied"));
  } catch {
    toast.error(i18n.t("common:linkCopyFailed"));
  }
}

/** 打开 GitHub 反馈（新标签页） */
export function openProductFeedback(): void {
  window.open(FEEDBACK_URL, "_blank", "noopener,noreferrer");
}

/** 触发 JSON 文件下载 */
export function downloadJsonFile(data: unknown, filename: string): void {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  triggerDownload(blob, filename);
}

/** 触发 base64 内容（如 VOC XML 压缩包）的下载 */
export function downloadBase64File(
  contentBase64: string,
  filename: string,
  mimeType = "application/octet-stream",
): void {
  const binary = atob(contentBase64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  triggerDownload(new Blob([bytes], { type: mimeType }), filename);
}

function triggerDownload(blob: Blob, filename: string): void {
  const href = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = href;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(href);
}
