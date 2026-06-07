import { useTranslation } from "react-i18next";
import { SectionHeader } from "@/components/ui/section-header";
import { pe } from "../shared/projectM3Classes";

export function VersionsPageHeader({ iconClassName }: { iconClassName: string }) {
  const { t } = useTranslation("projects");
  return (
    <div className={pe.pageHeader}>
      <SectionHeader
        title={
          <span className="flex items-center gap-3">
            <span className={pe.iconFrame}>
              <i className={iconClassName} aria-hidden />
            </span>
            {t("versionsPage.title")}
          </span>
        }
        titleClassName="text-xl font-semibold"
      />
    </div>
  );
}
