import { useTranslation } from "react-i18next";
import { pe } from "../shared/projectM3Classes";

export function VersionsPageHeader({ iconClassName }: { iconClassName: string }) {
  const { t } = useTranslation("projects");
  return (
    <header className={pe.pageHeader}>
      <div className="flex size-10 items-center justify-center rounded-full bg-[var(--surface-container-high)] text-primary">
        <i className={iconClassName} aria-hidden />
      </div>
      <h1 className="text-2xl font-semibold tracking-tight text-foreground">{t("versionsPage.title")}</h1>
    </header>
  );
}
