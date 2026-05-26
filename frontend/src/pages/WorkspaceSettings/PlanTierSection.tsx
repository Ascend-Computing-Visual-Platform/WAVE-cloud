import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { notifyComingSoon } from "@/lib/uiFeedback";
import {
  PLAN_FEATURE_KEYS,
  PREPAID_PACKS,
  planDescriptionKey,
  sectionClass,
  sectionTitleClass,
  settingsRowClass,
  settingsRowDescClass,
  settingsRowTitleClass,
} from "./planBillingConstants";
import { SettingsRowIcon } from "./SettingsRowIcon";

export function PlanTierSection({
  planName,
  planTier,
  selectedPack,
  onSelectPack,
  onChangePlan,
}: {
  planName: string;
  planTier: "standard" | "business";
  selectedPack: number;
  onSelectPack: (index: number) => void;
  onChangePlan?: () => void | Promise<void>;
}) {
  const { t } = useTranslation("workspace");
  const { t: tc } = useTranslation("common");
  const pack = PREPAID_PACKS[selectedPack];
  const tierLabel = planTier === "business" ? t("planTierBusiness") : t("planTierStandard");

  return (
    <>
      <section className={sectionClass}>
        <h3 className={sectionTitleClass}>{t("yourPlan")}</h3>

        <div className="flex flex-col gap-5 rounded-lg border border-border bg-secondary p-5">
          <div className="flex min-w-0 flex-1 flex-col gap-4 lg:flex-row lg:items-start lg:gap-6">
            <SettingsRowIcon variant="primary" size="lg">
              <i className="fa-solid fa-globe" />
            </SettingsRowIcon>
            <div className="flex min-w-0 flex-1 flex-col gap-4">
              <div>
                <h2 className="text-xl font-semibold capitalize text-foreground">{planName}</h2>
                <p className="mt-1 text-sm text-muted-foreground">{t(planDescriptionKey(planName))}</p>
              </div>
              <div>
                <p className="text-sm font-medium text-foreground">{t("whatsIncluded")}</p>
                <ul className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {PLAN_FEATURE_KEYS.map((feature) => (
                    <li
                      key={feature.key}
                      className="flex items-start gap-2 text-sm text-muted-foreground"
                    >
                      <i className={cn("fa-solid fa-fw mt-0.5 text-primary", feature.icon)} aria-hidden />
                      <span>{t(feature.key)}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
          <Button
            type="button"
            variant="default"
            size="sm"
            className="shrink-0 self-start lg:self-center"
            onClick={() => {
              if (!onChangePlan) {
                toast.message(t("cannotChangePlan"));
                return;
              }
              void onChangePlan();
            }}
          >
            {t("changePlan", { tier: tierLabel })}
          </Button>
        </div>

        <div className={settingsRowClass}>
          <SettingsRowIcon>
            <i className="fa-solid fa-download" />
          </SettingsRowIcon>
          <div className="min-w-0 flex-1">
            <p className={settingsRowTitleClass}>{t("addWeightsDownload")}</p>
            <p className={settingsRowDescClass}>{t("addWeightsDownloadDesc")}</p>
          </div>
          <Button
            type="button"
            variant="tonal"
            size="sm"
            className="shrink-0"
            onClick={() => notifyComingSoon(t("purchasePlan"))}
          >
            {t("purchasePlan")}
          </Button>
        </div>
      </section>

      <section className={sectionClass} id="prepaid-credits">
        <h3 className={sectionTitleClass}>{t("purchaseAdditionalCredits")}</h3>

        <div className={cn(settingsRowClass, "flex-col items-stretch")}>
          <div className="flex w-full min-w-0 flex-wrap items-start gap-4">
            <SettingsRowIcon>
              <i className="fa-solid fa-coins" />
            </SettingsRowIcon>
            <div className="min-w-0 flex-1">
              <p className={settingsRowTitleClass}>{t("prepaidCredits", { count: 0 })}</p>
              <p className={settingsRowDescClass}>{t("prepaidCreditsDesc")}</p>
            </div>
          </div>

          <div className="flex w-full flex-wrap gap-2" role="group" aria-label={t("selectPrepaidPack")}>
            {PREPAID_PACKS.map((p, i) => {
              const active = selectedPack === i;
              return (
                <button
                  key={p.credits}
                  type="button"
                  aria-pressed={active}
                  className={cn(
                    "flex min-w-[4.5rem] flex-1 flex-col items-center rounded-full border border-border bg-card px-3 py-2.5 text-sm text-muted-foreground transition-[background-color,color] duration-200 hover:bg-[var(--state-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    active && "border-primary bg-primary/10 text-foreground",
                  )}
                  onClick={() => onSelectPack(i)}
                >
                  <span className="text-sm font-semibold text-foreground">{p.credits}</span>
                  <span className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground">
                    {p.compareAt ? (
                      <span className="line-through opacity-70">${p.compareAt}</span>
                    ) : null}
                    <span className="font-medium text-foreground">${p.price}</span>
                  </span>
                </button>
              );
            })}
          </div>

          <Button
            type="button"
            variant="default"
            size="sm"
            className="w-full sm:w-auto"
            onClick={() => notifyComingSoon(t("buyFor", { price: pack.price }))}
          >
            {t("buyFor", { price: pack.price })}
          </Button>
        </div>

        <div
          className="flex items-start gap-3 rounded-md border border-primary/20 bg-primary/5 px-4 py-3.5"
          role="status"
        >
          <i className="fa-solid fa-circle-info shrink-0 text-primary" aria-hidden />
          <div className="min-w-0 flex-1 text-sm text-muted-foreground">
            <p className="font-medium text-foreground">{t("workspaceLimitedUsage")}</p>
            <p className="mt-1">
              {t("usageBlockedDesc")}{" "}
              <button
                type="button"
                className="font-medium text-primary underline-offset-2 hover:underline"
                onClick={() => notifyComingSoon(tc("upgrade"))}
              >
                {t("upgradeNow")}
                <i className="far fa-arrow-right ml-0.5 text-xs" aria-hidden />
              </button>
            </p>
          </div>
        </div>

        <div className={settingsRowClass}>
          <SettingsRowIcon aria-label={t("cloudProvidersAria")}>
            <i className="fa-brands fa-aws" />
          </SettingsRowIcon>
          <div className="min-w-0 flex-1">
            <p className={settingsRowTitleClass}>{t("cloudMarketplace")}</p>
            <p className={settingsRowDescClass}>{t("cloudMarketplaceDesc")}</p>
          </div>
          <Button variant="outline" size="sm" className="shrink-0" asChild>
            <a href="https://roboflow.com/sales" target="_blank" rel="noopener noreferrer">
              {t("contactSales")}
            </a>
          </Button>
        </div>
      </section>
    </>
  );
}
