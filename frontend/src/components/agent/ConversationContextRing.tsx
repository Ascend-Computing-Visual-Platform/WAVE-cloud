import { useTranslation } from "react-i18next";

/** Roboflow Agent 对话上下文用量环（视觉占位，后续可接真实 token 统计） */
export function ConversationContextRing({
  percent,
  className,
}: {
  percent: number;
  className?: string;
}) {
  const { t } = useTranslation("agent");
  const clamped = Math.max(0, Math.min(100, percent));
  const r = 7;
  const circumference = 2 * Math.PI * r;
  const offset = circumference - (clamped / 100) * circumference;

  return (
    <span
      className={className}
      aria-label={`${t("contextUsage")}: ${Math.round(clamped)}%`}
      role="img"
      style={{ width: 16, height: 16 }}
    >
      <svg width={16} height={16} viewBox="0 0 16 16" className="text-primary/40">
        <circle cx={8} cy={8} r={r} fill="none" strokeWidth={2} className="stroke-muted" />
        <circle
          cx={8}
          cy={8}
          r={r}
          fill="none"
          strokeWidth={2}
          strokeLinecap="round"
          stroke="currentColor"
          className="text-primary"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          transform="rotate(-90 8 8)"
          style={{ transition: "stroke-dashoffset 300ms, stroke 300ms" }}
        />
      </svg>
    </span>
  );
}
