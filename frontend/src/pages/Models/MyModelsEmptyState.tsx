import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";

export function MyModelsEmptyState({
  onUpload,
  uploading,
}: {
  onUpload: () => void;
  uploading: boolean;
}) {
  const { t } = useTranslation("models");

  return (
    <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-white/[0.08] bg-[var(--surface-container)]/40 px-6 py-12 text-center">
      <span className="flex size-12 items-center justify-center rounded-full bg-primary/10">
        <i className="far fa-cubes text-xl text-primary/60" aria-hidden />
      </span>
      <div>
        <p className="text-sm font-medium text-foreground">{t("empty.title")}</p>
        <p className="mt-1 text-xs text-muted-foreground">{t("empty.description")}</p>
      </div>
      <div className="mt-2 flex flex-wrap items-center justify-center gap-2">
        <Button size="sm" asChild>
          <Link to="/projects">
            <i className="far fa-plus mr-1.5 text-xs" aria-hidden />
            {t("empty.createProject")}
          </Link>
        </Button>
        <Button type="button" variant="outline" size="sm" disabled={uploading} onClick={onUpload}>
          <i className="far fa-upload mr-1.5 text-xs" aria-hidden />
          {uploading ? t("uploading") : t("uploadWeights")}
        </Button>
      </div>
    </div>
  );
}
