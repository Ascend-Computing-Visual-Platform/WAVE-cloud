import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { notifyComingSoon } from "@/lib/uiFeedback";
import {
  sectionClass,
  sectionTitleClass,
  settingsRowClass,
  settingsRowDescClass,
  settingsRowTitleClass,
} from "./planBillingConstants";
import { SettingsRowIcon } from "./SettingsRowIcon";

export function BillingSettingsSection() {
  const { t } = useTranslation("workspace");

  return (
    <>
      <section className={sectionClass}>
        <h3 className={sectionTitleClass}>{t("billing")}</h3>
        <div className={settingsRowClass}>
          <SettingsRowIcon>
            <i className="fa-solid fa-credit-card" />
          </SettingsRowIcon>
          <div className="min-w-0 flex-1">
            <p className={settingsRowTitleClass}>{t("billingPortal")}</p>
            <p className={settingsRowDescClass}>{t("managePayment")}</p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="shrink-0"
            onClick={() => notifyComingSoon(t("billingPortal"))}
          >
            {t("goToPortal")}
          </Button>
        </div>
      </section>

      <section className={sectionClass}>
        <h3 className={sectionTitleClass}>{t("additionalSettings")}</h3>
        <div className={settingsRowClass}>
          <SettingsRowIcon>
            <i className="fa-solid fa-microscope" />
          </SettingsRowIcon>
          <div className="min-w-0 flex-1">
            <p className={settingsRowTitleClass}>{t("researchEducationTitle")}</p>
            <p className={settingsRowDescClass}>{t("researchEducationDesc")}</p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="shrink-0"
            onClick={() => notifyComingSoon(t("requestAccess"))}
          >
            {t("requestAccess")}
          </Button>
        </div>
      </section>
    </>
  );
}
