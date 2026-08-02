import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { PrepaidPack } from "@/api/billing";
import {
  PLAN_FEATURE_KEYS,
  planDescriptionKey,
  sectionClass,
  sectionTitleClass,
  settingsRowClass,
  settingsRowDescClass,
  settingsRowTitleClass,
} from "./planBillingConstants";
import { SettingsRowIcon } from "./SettingsRowIcon";

function formatUsd(cents: number | null | undefined): string {
  if (cents == null) return "";
  const dollars = cents / 100;
  return `$${Number.isInteger(dollars) ? dollars : dollars.toFixed(2)}`;
}

export function PlanTierSection({
  planName,
  planTier,
  packs,
  creditsBalance,
  selectedPack,
  onSelectPack,
  onChangePlan,
  onPurchase,
  purchasing,
}: {
  planName: string;
  planTier: "standard" | "business";
  packs: PrepaidPack[];
  creditsBalance: number;
  selectedPack: number;
  onSelectPack: (index: number) => void;
  onChangePlan?: () => void | Promise<void>;
  onPurchase?: (packType: string) => void | Promise<void>;
  purchasing?: boolean;
}) {
  const { t } = useTranslation("workspace");
  const tierLabel = planTier === "business" ? t("planTierBusiness") : t("planTierStandard");
  const pack = packs[selectedPack];

  return (
    <>
      <section className={sectionClass}>
        <h2 className={sectionTitleClass}>{t("yourPlan")}</h2>

        <div className="flex flex-col gap-5 rounded-xl border border-white/[0.06] bg-[var(--surface-container)] p-5 shadow-none">
          <div className="flex items-start gap-4">
            <SettingsRowIcon variant="primary" size="lg">
              <i className="fa-solid fa-globe" />
            </SettingsRowIcon>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-xl font-semibold capitalize text-foreground">{planName}</h2>
                <span className="inline-flex items-center rounded-full bg-primary/10 px-2.5 py-0.5 text-xs font-medium text-primary">
                  {t("currentPlan")}
                </span>
              </div>
              <p className="mt-1 text-sm text-muted-foreground">
                {t(planDescriptionKey(planName))}
              </p>
            </div>
          </div>

          <div className="border-t border-[var(--divider)] pt-4">
            <p className="mb-2 text-sm font-medium text-foreground">{t("whatsIncluded")}</p>
            <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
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

          <div className="flex flex-wrap items-center gap-3 border-t border-[var(--divider)] pt-4">
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium text-foreground">
                {t("changePlanPrompt", { tier: tierLabel })}
              </p>
              <p className="text-xs text-muted-foreground">{t("changePlanHint")}</p>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="shrink-0"
              onClick={() => { void onChangePlan?.(); }}
            >
              {t("changePlan", { tier: tierLabel })}
            </Button>
          </div>
        </div>
      </section>

      <section className="flex flex-col gap-4" id="prepaid-credits">
        <h2 className={sectionTitleClass}>{t("purchaseAdditionalCredits")}</h2>

        <div className={settingsRowClass}>
          <div className="flex w-full min-w-0 flex-wrap items-center gap-4">
            <SettingsRowIcon>
              <i className="fa-solid fa-coins" />
            </SettingsRowIcon>
            <div className="min-w-0 flex-1">
              <p className={settingsRowTitleClass}>{t("prepaidCredits", { count: creditsBalance })}</p>
              <p className={settingsRowDescClass}>{t("prepaidCreditsDesc")}</p>
            </div>
          </div>
        </div>

        <div className="grid w-full grid-cols-3 gap-2 sm:grid-cols-5" role="group" aria-label={t("selectPrepaidPack")}>
          {packs.map((p, i) => {
            const active = selectedPack === i;
            return (
              <button
                key={p.type}
                type="button"
                aria-pressed={active}
                onClick={() => onSelectPack(i)}
                className={cn(
                  "flex flex-col items-center gap-1 rounded-xl border border-transparent px-2 py-3 text-center transition-colors",
                  active
                    ? "border-primary bg-primary/10"
                    : "hover:border-[var(--outline-variant)] hover:bg-[var(--state-hover)]",
                )}
              >
                {p.recommended && (
                  <span className="rounded-full bg-primary px-1.5 py-0.5 text-[10px] font-medium text-primary-foreground">
                    {t("recommended")}
                  </span>
                )}
                <span className="text-sm font-semibold text-foreground">{p.credits}</span>
                <span className="flex items-center gap-1 text-xs text-muted-foreground">
                  {p.compare_at_cents ? (
                    <span className="line-through opacity-70">{formatUsd(p.compare_at_cents)}</span>
                  ) : null}
                  <span className="font-medium text-foreground">{formatUsd(p.price_cents)}</span>
                </span>
              </button>
            );
          })}
        </div>

        {pack ? (
          <div>
            <Button
              type="button"
              variant="default"
              size="sm"
              className="w-full sm:w-auto"
              disabled={purchasing}
              onClick={() => { void onPurchase?.(pack.type); }}
            >
              {purchasing ? t("purchasing") : t("buyFor", { price: formatUsd(pack.price_cents) })}
            </Button>
          </div>
        ) : null}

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
