import { useTranslation } from "react-i18next";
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
    <section className={sectionClass}>
      <h2 className={sectionTitleClass}>{t("billing")}</h2>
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
          disabled
        >
          {t("goToPortal")}
        </Button>
      </div>
    </section>
  );
}
