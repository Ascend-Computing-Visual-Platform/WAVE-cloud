import { useTranslation } from "react-i18next";

export function UsesCreditsChip({ showText }: { showText?: boolean }) {
  const { t } = useTranslation("projects");
  return (
    <span className="m3-version-credits-chip">
      <i className="far fa-coins" aria-hidden />
      {showText ? t("versionsPage.usesCredits") : null}
    </span>
  );
}
