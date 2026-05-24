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
  return (
    <>
      <section className={sectionClass}>
        <h3 className={sectionTitleClass}>Billing</h3>
        <div className={settingsRowClass}>
          <SettingsRowIcon>
            <i className="fa-solid fa-credit-card" />
          </SettingsRowIcon>
          <div className="min-w-0 flex-1">
            <p className={settingsRowTitleClass}>Billing Portal</p>
            <p className={settingsRowDescClass}>Manage payment methods &amp; view previous invoices.</p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="shrink-0"
            onClick={() => notifyComingSoon("Billing Portal")}
          >
            Go to Portal
          </Button>
        </div>
      </section>

      <section className={sectionClass}>
        <h3 className={sectionTitleClass}>Additional Settings</h3>
        <div className={settingsRowClass}>
          <SettingsRowIcon>
            <i className="fa-solid fa-microscope" />
          </SettingsRowIcon>
          <div className="min-w-0 flex-1">
            <p className={settingsRowTitleClass}>Using WAVE for research or education?</p>
            <p className={settingsRowDescClass}>
              Accounts with academic emails can request access to increased account limits.
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="shrink-0"
            onClick={() => notifyComingSoon("Request Access")}
          >
            Request Access
          </Button>
        </div>
      </section>
    </>
  );
}
