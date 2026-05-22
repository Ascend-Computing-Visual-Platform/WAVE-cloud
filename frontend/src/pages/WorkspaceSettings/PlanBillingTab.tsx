import { useEffect, useState, type ReactNode } from "react";
import { getWorkspace } from "@/api/workspaces";
import { getActiveWorkspaceId } from "@/components/shell/workspaceActiveStorage";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/EmptyState";
import { cn } from "@/lib/utils";
import { notifyComingSoon } from "@/lib/uiFeedback";
import { WorkspaceSettingsTitle } from "./WorkspaceSettingsTitle";

const settingsPageClass = "w-full overflow-y-auto p-6 pb-10 md:px-8";
const sectionClass = "flex flex-col gap-3";
const sectionTitleClass =
  "text-xs font-semibold uppercase tracking-wide text-muted-foreground";
const settingsRowClass =
  "flex flex-wrap items-center gap-4 rounded-md border border-border bg-card p-4 transition-colors hover:bg-muted/50";
const settingsRowTitleClass = "text-[0.9375rem] font-semibold text-foreground";
const settingsRowDescClass = "mt-1 text-sm leading-normal text-muted-foreground";

const PREPAID_PACKS = [
  { credits: 15, price: 60, compareAt: null as number | null },
  { credits: 50, price: 190, compareAt: 200 },
  { credits: 100, price: 372, compareAt: 400 },
  { credits: 200, price: 728, compareAt: 800 },
  { credits: 600, price: 2136, compareAt: 2400 },
] as const;

const PLAN_FEATURES = [
  { icon: "fa-coins", strong: "15 credits", rest: "per month" },
  { icon: "fa-globe", strong: "Public", rest: "data" },
  { icon: "fa-coins", strong: "$4", rest: "per overage credit" },
  { icon: "fa-headset", text: "Community Support" },
] as const;

function planDescription(plan: string): string {
  if (/public/i.test(plan)) {
    return "Best for personal, open source, and research projects, with public datasets and models for the community to use.";
  }
  if (/free/i.test(plan)) {
    return "Free tier for getting started with public projects and community resources.";
  }
  return "Manage your workspace plan, credits, and billing preferences.";
}

function SettingsRowIcon({
  children,
  variant = "muted",
  size = "md",
  "aria-label": ariaLabel,
}: {
  children: ReactNode;
  variant?: "primary" | "muted";
  size?: "md" | "lg";
  "aria-label"?: string;
}) {
  return (
    <div
      className={cn(
        "flex size-10 shrink-0 items-center justify-center rounded-md bg-muted text-base text-muted-foreground",
        size === "lg" && "size-12 text-xl",
        variant === "primary" && "bg-primary/10 text-primary",
      )}
      aria-hidden={ariaLabel ? undefined : true}
      aria-label={ariaLabel}
    >
      {children}
    </div>
  );
}

export function WorkspacePlanBillingTab() {
  const wsSlug = getActiveWorkspaceId();
  const [workspaceName, setWorkspaceName] = useState("Workspace");
  const [planName, setPlanName] = useState("Public Plan");
  const [selectedPack, setSelectedPack] = useState(0);

  useEffect(() => {
    if (!wsSlug) return;
    let cancelled = false;
    void getWorkspace(wsSlug)
      .then((ws) => {
        if (!cancelled) {
          setWorkspaceName(ws.name);
          setPlanName(ws.plan ?? "Public Plan");
        }
      })
      .catch(() => {
        if (!cancelled) {
          setWorkspaceName("Workspace");
          setPlanName("Public Plan");
        }
      });
    return () => {
      cancelled = true;
    };
  }, [wsSlug]);

  if (!wsSlug) {
    return (
      <div className={settingsPageClass}>
        <EmptyState title="未选择工作区" description="请先在侧栏选择或创建工作区" />
      </div>
    );
  }

  const pack = PREPAID_PACKS[selectedPack]!;

  return (
    <div className={settingsPageClass}>
      <WorkspaceSettingsTitle
        workspaceName={workspaceName}
        actions={
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="gap-1.5"
            onClick={() => notifyComingSoon("Rename Workspace")}
          >
            <i className="far fa-edit text-xs" aria-hidden />
            Rename Workspace
          </Button>
        }
      />

      <Card className="gap-6">
        <CardHeader>
          <h2 className="text-lg font-semibold text-foreground">Plan &amp; Billing</h2>
          <p className="text-sm text-muted-foreground">
            Change your plan or manage your billing settings
          </p>
        </CardHeader>

        <CardContent className="flex flex-col gap-8">
          <section className={sectionClass}>
            <h3 className={sectionTitleClass}>Your Plan</h3>

            <div className="flex flex-col gap-5 rounded-lg border border-border bg-secondary p-5">
              <div className="flex min-w-0 flex-1 flex-col gap-4 lg:flex-row lg:items-start lg:gap-6">
                <SettingsRowIcon variant="primary" size="lg">
                  <i className="fa-solid fa-globe" />
                </SettingsRowIcon>
                <div className="flex min-w-0 flex-1 flex-col gap-4">
                  <div>
                    <h2 className="text-xl font-semibold capitalize text-foreground">{planName}</h2>
                    <p className="mt-1 text-sm text-muted-foreground">{planDescription(planName)}</p>
                  </div>
                  <div>
                    <p className="text-sm font-medium text-foreground">What&apos;s included:</p>
                    <ul className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {PLAN_FEATURES.map((f) => (
                        <li
                          key={"text" in f ? f.text : `${f.strong}-${f.rest}`}
                          className="flex items-start gap-2 text-sm text-muted-foreground"
                        >
                          <i className={cn("fa-solid fa-fw mt-0.5 text-primary", f.icon)} aria-hidden />
                          <span>
                            {"text" in f ? (
                              f.text
                            ) : (
                              <>
                                <span className="font-semibold text-foreground">{f.strong} </span>
                                {f.rest}
                              </>
                            )}
                          </span>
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
                onClick={() => notifyComingSoon("Change Plan")}
              >
                Change Plan
              </Button>
            </div>

            <div className={settingsRowClass}>
              <SettingsRowIcon>
                <i className="fa-solid fa-download" />
              </SettingsRowIcon>
              <div className="min-w-0 flex-1">
                <p className={settingsRowTitleClass}>Add Weights Download</p>
                <p className={settingsRowDescClass}>
                  Your current plan does not include the ability to download model weights. You will
                  need to purchase a plan to use this feature.
                </p>
              </div>
              <Button
                type="button"
                variant="tonal"
                size="sm"
                className="shrink-0"
                onClick={() => notifyComingSoon("Purchase Plan")}
              >
                Purchase Plan
              </Button>
            </div>
          </section>

          <section className={sectionClass} id="prepaid-credits">
            <h3 className={sectionTitleClass}>Purchase Additional Credits</h3>

            <div className={cn(settingsRowClass, "flex-col items-stretch")}>
              <div className="flex w-full min-w-0 flex-wrap items-start gap-4">
                <SettingsRowIcon>
                  <i className="fa-solid fa-coins" />
                </SettingsRowIcon>
                <div className="min-w-0 flex-1">
                  <p className={settingsRowTitleClass}>Prepaid Credits: 0</p>
                  <p className={settingsRowDescClass}>
                    Prepaid credits are used after your included credits and before flex usage. They
                    expire after 1 year.
                  </p>
                </div>
              </div>

              <div className="flex w-full flex-wrap gap-2" role="group" aria-label="选择预付额度">
                {PREPAID_PACKS.map((p, i) => {
                  const active = selectedPack === i;
                  return (
                    <button
                      key={p.credits}
                      type="button"
                      aria-pressed={active}
                      className={cn(
                        "flex min-w-[4.5rem] flex-1 flex-col items-center rounded-md border border-border bg-card px-3 py-2.5 text-sm text-muted-foreground transition-colors hover:bg-[var(--state-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                        active && "border-primary bg-primary/10 text-foreground",
                      )}
                      onClick={() => setSelectedPack(i)}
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
                onClick={() => notifyComingSoon(`Buy for $${pack.price}`)}
              >
                Buy for ${pack.price}
              </Button>
            </div>

            <div
              className="flex items-start gap-3 rounded-md border border-primary/20 bg-primary/5 px-4 py-3.5"
              role="status"
            >
              <i className="fa-solid fa-circle-info shrink-0 text-primary" aria-hidden />
              <div className="min-w-0 flex-1 text-sm text-muted-foreground">
                <p className="font-medium text-foreground">Workspace limited by included usage</p>
                <p className="mt-1">
                  Usage may be blocked when this workspace uses all of its included credits. To avoid
                  this, purchase additional credits or enable flex usage.{" "}
                  <button
                    type="button"
                    className="font-medium text-primary underline-offset-2 hover:underline"
                    onClick={() => notifyComingSoon("Upgrade")}
                  >
                    Upgrade now
                    <i className="far fa-arrow-right ml-0.5 text-xs" aria-hidden />
                  </button>
                </p>
              </div>
            </div>

            <div className={settingsRowClass}>
              <SettingsRowIcon aria-label="AWS, Microsoft Azure, and Google Cloud">
                <i className="fa-brands fa-aws" />
              </SettingsRowIcon>
              <div className="min-w-0 flex-1">
                <p className={settingsRowTitleClass}>Cloud Marketplace</p>
                <p className={settingsRowDescClass}>
                  Custom annual plans are eligible to be purchased through AWS, Azure, or GCP
                  Marketplace to draw down your existing cloud commitment. Contact sales to get
                  started.
                </p>
              </div>
              <Button variant="outline" size="sm" className="shrink-0" asChild>
                <a href="https://roboflow.com/sales" target="_blank" rel="noopener noreferrer">
                  Contact Sales
                </a>
              </Button>
            </div>
          </section>

          <section className={sectionClass}>
            <h3 className={sectionTitleClass}>Billing</h3>
            <div className={settingsRowClass}>
              <SettingsRowIcon>
                <i className="fa-solid fa-credit-card" />
              </SettingsRowIcon>
              <div className="min-w-0 flex-1">
                <p className={settingsRowTitleClass}>Billing Portal</p>
                <p className={settingsRowDescClass}>
                  Manage payment methods &amp; view previous invoices.
                </p>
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
        </CardContent>
      </Card>
    </div>
  );
}
