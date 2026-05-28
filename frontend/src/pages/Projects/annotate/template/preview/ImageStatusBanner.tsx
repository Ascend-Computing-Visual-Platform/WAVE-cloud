import { useTranslation } from "react-i18next";
import { type ImageStatus } from "./previewAnnotationUtils";

export function ImageStatusBanner({ status, onRetry }: { status: ImageStatus; onRetry: () => void }) {
  const { t } = useTranslation("projects");

  if (status === "loaded" || status === "idle") return null;

  const messages: Record<string, string> = {
    loading: t("preview.statusLoading"),
    error: t("preview.statusError"),
    timeout: t("preview.statusTimeout"),
  };

  return (
    <div className="tpl-preview-status-banner" role="alert">
      <span>{messages[status] ?? t("preview.statusUnknown")}</span>
      {(status === "error" || status === "timeout") && (
        <button type="button" className="tpl-preview-status-retry" onClick={onRetry}>
          {t("preview.retry")}
        </button>
      )}
    </div>
  );
}
