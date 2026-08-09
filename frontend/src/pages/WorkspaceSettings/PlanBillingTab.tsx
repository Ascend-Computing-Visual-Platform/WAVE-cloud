import { useCallback, useEffect, useState, startTransition } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import {
  getWorkspaceTier,
  patchWorkspaceTier,
} from "@/api/workspaces";
import {
  getSubscription,
  listPrepaidPacks,
  purchasePrepaidPack,
  listInvoices,
  upgradeSubscription,
  cancelSubscription,
  getInvoice,
  type BillingInvoice,
  type WorkspaceSubscription,
  type BillingPacksResult,
} from "@/api/billing";
import { getActiveWorkspaceId } from "@/components/shell/workspaceActiveStorage";
import { EmptyState } from "@/components/ui/empty-state";
import { Button } from "@/components/ui/button";
import { PlanTierSection } from "./PlanTierSection";
import { BillingSettingsSection } from "./BillingSettingsSection";
import { sectionClass, sectionTitleClass, settingsPageClass, settingsRowClass, settingsRowDescClass, settingsRowTitleClass } from "./planBillingConstants";
import { SettingsRowIcon } from "./SettingsRowIcon";

function formatUsd(cents: number): string {
  const dollars = cents / 100;
  return `$${Number.isInteger(dollars) ? dollars : dollars.toFixed(2)}`;
}

export function WorkspacePlanBillingTab() {
  const { t } = useTranslation("workspace");
  const wsSlug = getActiveWorkspaceId();
  const [planName, setPlanName] = useState("Public Plan");
  const [planTier, setPlanTier] = useState<"standard" | "business">("standard");
  const [selectedPack, setSelectedPack] = useState(0);
  const [subscription, setSubscription] = useState<WorkspaceSubscription | null>(null);
  const [packs, setPacks] = useState<BillingPacksResult | null>(null);
  const [invoices, setInvoices] = useState<BillingInvoice[]>([]);
  const [purchasing, setPurchasing] = useState(false);

  const refresh = useCallback(async () => {
    if (!wsSlug) return;
    const tier = await getWorkspaceTier(wsSlug);
    setPlanTier(tier.plan_tier);
    setPlanName(wsSlug);
    const [sub, pk, inv] = await Promise.all([
      getSubscription(wsSlug).catch(() => null),
      listPrepaidPacks(wsSlug).catch(() => null),
      listInvoices(wsSlug).catch(() => [] as BillingInvoice[]),
    ]);
    setSubscription(sub);
    setPacks(pk);
    setInvoices(inv);
  }, [wsSlug]);

  useEffect(() => {
    if (!wsSlug) return;
    let cancelled = false;
    startTransition(() => {
      void refresh().catch(() => {
        if (!cancelled) setPlanName("Public Plan");
      });
    });
    return () => {
      cancelled = true;
    };
  }, [wsSlug, refresh, t]);

  async function onTogglePlan() {
    if (!wsSlug) return;
    const next = planTier === "business" ? "standard" : "business";
    try {
      if (next === "business") {
        await upgradeSubscription(wsSlug);
      } else if (subscription?.status && subscription.status !== "canceled") {
        await cancelSubscription(wsSlug);
      }
      const tier = await patchWorkspaceTier(wsSlug, next);
      setPlanTier(tier.plan_tier);
      setPlanName(tier.plan_tier);
      toast.success(t("switchedToPlan", { tier: tier.plan_tier }));
      await refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t("switchPlanFailed"));
    }
  }

  async function onViewInvoice(inv: BillingInvoice) {
    if (!wsSlug) return;
    try {
      const detail = await getInvoice(wsSlug, inv.id);
      toast.info(`发票 ${detail.invoice_number}: ${formatUsd(detail.amount_cents)} ${detail.currency} · ${detail.status}`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t("invoiceLoadFailed"));
    }
  }

  async function onPurchase(packType: string) {
    if (!wsSlug) return;
    setPurchasing(true);
    try {
      await purchasePrepaidPack(wsSlug, packType);
      toast.success(t("packPurchased"));
      await refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t("packPurchaseFailed"));
    } finally {
      setPurchasing(false);
    }
  }

  if (!wsSlug) {
    return (
      <div className={settingsPageClass}>
        <EmptyState title={t("noWorkspaceSelected")} description={t("noWorkspaceSelectedDesc")} />
      </div>
    );
  }

  const creditsBalance = (packs?.purchased ?? []).reduce((sum, p) => sum + (p.credits ?? 0), 0);

  return (
    <div className={settingsPageClass}>
      <PlanTierSection
        planName={subscription?.plan_tier ? subscription.plan_tier : planName}
        planTier={planTier}
        packs={packs?.catalog ?? []}
        creditsBalance={creditsBalance}
        selectedPack={selectedPack}
        onSelectPack={setSelectedPack}
        onChangePlan={onTogglePlan}
        onPurchase={onPurchase}
        purchasing={purchasing}
      />

      {subscription ? (
        <section className={sectionClass}>
          <h2 className={sectionTitleClass}>{t("subscriptionStatus")}</h2>
          <div className={settingsRowClass}>
            <SettingsRowIcon>
              <i className="fa-solid fa-circle-check" />
            </SettingsRowIcon>
            <div className="min-w-0 flex-1">
              <p className={settingsRowTitleClass}>
                {subscription.status} · {subscription.plan_tier}
              </p>
              <p className={settingsRowDescClass}>
                {t("subscriptionPeriod", {
                  end: subscription.current_period_end
                    ? new Date(subscription.current_period_end).toLocaleDateString("zh-CN")
                    : "-",
                })}
              </p>
            </div>
            {subscription.cancel_at_period_end ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="shrink-0"
                onClick={() => { void onTogglePlan(); }}
              >
                {t("resumeSubscription")}
              </Button>
            ) : null}
          </div>
        </section>
      ) : null}

      {invoices.length > 0 ? (
        <section className={sectionClass}>
          <h2 className={sectionTitleClass}>{t("billingInvoices")}</h2>
          <div className="overflow-hidden rounded-xl border border-white/[0.06] bg-[var(--surface-container)] shadow-none">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[var(--divider)] bg-[var(--surface-container-high)]">
                  <th className="px-4 py-2.5 text-left font-medium text-foreground">{t("invoiceNumber")}</th>
                  <th className="px-4 py-2.5 text-left font-medium text-foreground">{t("invoiceAmount")}</th>
                  <th className="px-4 py-2.5 text-left font-medium text-foreground">{t("invoiceStatus")}</th>
                  <th className="px-4 py-2.5 text-left font-medium text-foreground">{t("invoiceDate")}</th>
                  <th className="w-1" />
                </tr>
              </thead>
              <tbody>
                {invoices.map((inv) => (
                  <tr key={inv.id} className="border-b border-[var(--divider)] last:border-0">
                    <td className="px-4 py-2.5 text-foreground">{inv.invoice_number}</td>
                    <td className="px-4 py-2.5 font-mono text-foreground">
                      {formatUsd(inv.amount_cents)} {inv.currency}
                    </td>
                    <td className="px-4 py-2.5 text-muted-foreground">{inv.status}</td>
                    <td className="px-4 py-2.5 text-muted-foreground">
                      {inv.created_at ? new Date(inv.created_at).toLocaleDateString("zh-CN") : "-"}
                    </td>
                    <td className="px-4 py-2.5">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        title={t("invoiceDetail")}
                        aria-label={t("invoiceDetail")}
                        onClick={() => void onViewInvoice(inv)}
                      >
                        <i className="far fa-eye" aria-hidden />
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}

      <BillingSettingsSection />
    </div>
  );
}
