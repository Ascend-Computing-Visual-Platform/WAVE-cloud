import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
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
            onClick={() => toast.info(`${t("billingPortal")} - 功能开发中`)}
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
            onClick={() => toast.info(`${t("requestAccess")} - 功能开发中`)}
          >
            {t("requestAccess")}
          </Button>
        </div>
      </section>
    </>
  );
}
