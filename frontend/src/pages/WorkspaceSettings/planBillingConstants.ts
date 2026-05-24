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

export const PLAN_FEATURES = [
  { icon: "fa-coins", strong: "15 credits", rest: "per month" },
  { icon: "fa-globe", strong: "Public", rest: "data" },
  { icon: "fa-coins", strong: "$4", rest: "per overage credit" },
  { icon: "fa-headset", text: "Community Support" },
] as const;

export function planDescription(plan: string): string {
  if (/public/i.test(plan)) {
    return "Best for personal, open source, and research projects, with public datasets and models for the community to use.";
  }
  if (/free/i.test(plan)) {
    return "Free tier for getting started with public projects and community resources.";
  }
  return "Manage your workspace plan, credits, and billing preferences.";
}
