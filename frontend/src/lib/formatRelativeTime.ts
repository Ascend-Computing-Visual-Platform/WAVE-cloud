import i18n from "@/i18n";

/** 中文相对时间（用于对话列表等） */
export function formatRelativeTime(iso: string | null | undefined): string {
  const justNow = i18n.t("common:relativeTime.justNow");
  if (!iso) return justNow;
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return justNow;
  const diffMs = Date.now() - then;
  if (diffMs < 60_000) return justNow;
  const mins = Math.floor(diffMs / 60_000);
  if (mins < 60) return i18n.t("common:relativeTime.minutesAgo", { count: mins });
  const hours = Math.floor(mins / 60);
  if (hours < 24) return i18n.t("common:relativeTime.hoursAgo", { count: hours });
  const days = Math.floor(hours / 24);
  if (days < 30) return i18n.t("common:relativeTime.daysAgo", { count: days });
  const months = Math.floor(days / 30);
  if (months < 12) return i18n.t("common:relativeTime.monthsAgo", { count: months });
  return i18n.t("common:relativeTime.yearsAgo", { count: Math.floor(months / 12) });
}
