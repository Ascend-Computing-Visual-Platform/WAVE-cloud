import { useTranslation } from "react-i18next";
import { pe } from "../shared/projectM3Classes";

export function VersionsPageHeader({ iconClassName }: { iconClassName: string }) {
  const { t } = useTranslation("projects");
  return (
    <header className="m3-versions-header">
      <div className="flex items-center gap-3">
        <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-(--surface-container-high) text-primary">
          <i className={iconClassName} aria-hidden />
        </div>
        <h1 className={pe.titleMd}>{t("versionsPage.title")}</h1>
      </div>
    </header>
  );
}
