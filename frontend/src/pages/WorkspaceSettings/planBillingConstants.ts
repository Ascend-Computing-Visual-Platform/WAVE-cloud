export const settingsPageClass = "w-full overflow-y-auto p-6 pb-10 md:px-8";
export const sectionClass = "flex flex-col gap-3";
export const sectionTitleClass =
  "text-xs font-semibold uppercase tracking-wide text-muted-foreground";
export const settingsRowClass =
  "flex flex-wrap items-center gap-4 rounded-md border border-border bg-card p-4 transition-colors hover:bg-muted/50";
export const settingsRowTitleClass = "text-[0.9375rem] font-semibold text-foreground";
export const settingsRowDescClass = "mt-1 text-sm leading-normal text-muted-foreground";

export const PREPAID_PACKS = [
  { credits: 15, price: 60, compareAt: null as number | null },
  { credits: 50, price: 190, compareAt: 200 },
  { credits: 100, price: 372, compareAt: 400 },
  { credits: 200, price: 728, compareAt: 800 },
  { credits: 600, price: 2136, compareAt: 2400 },
] as const;

export const PLAN_FEATURE_KEYS = [
  { icon: "fa-coins", key: "planFeatureMonthlyCredits" },
  { icon: "fa-globe", key: "planFeaturePublicData" },
  { icon: "fa-coins", key: "planFeatureOverageCredit" },
  { icon: "fa-headset", key: "planFeatureCommunitySupport" },
] as const;

export function planDescriptionKey(plan: string): "planDescPublic" | "planDescFree" | "planDescDefault" {
  if (/public/i.test(plan)) return "planDescPublic";
  if (/free/i.test(plan)) return "planDescFree";
  return "planDescDefault";
}
