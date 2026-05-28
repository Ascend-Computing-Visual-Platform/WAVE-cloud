import { type ImageStatus } from "./previewAnnotationUtils";

export function ImageStatusBanner({ status, onRetry }: { status: ImageStatus; onRetry: () => void }) {
  if (status === "loaded" || status === "idle") return null;

  const messages: Record<string, string> = {
    loading: "加载中...",
    error: "图片加载失败",
    timeout: "图片加载超时",
  };

  return (
    <div className="tpl-preview-status-banner" role="alert">
      <span>{messages[status] ?? "未知状态"}</span>
      {(status === "error" || status === "timeout") && (
        <button type="button" className="tpl-preview-status-retry" onClick={onRetry}>
          重试
        </button>
      )}
    </div>
  );
}
