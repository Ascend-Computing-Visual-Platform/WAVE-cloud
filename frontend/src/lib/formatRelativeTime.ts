/** 中文相对时间（用于对话列表等） */
export function formatRelativeTime(iso: string | null | undefined): string {
  if (!iso) return "刚刚";
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return "刚刚";
  const diffMs = Date.now() - then;
  if (diffMs < 60_000) return "刚刚";
  const mins = Math.floor(diffMs / 60_000);
  if (mins < 60) return `约 ${mins} 分钟前`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `约 ${hours} 小时前`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `约 ${days} 天前`;
  const months = Math.floor(days / 30);
  if (months < 12) return `约 ${months} 个月前`;
  return `约 ${Math.floor(months / 12)} 年前`;
}
