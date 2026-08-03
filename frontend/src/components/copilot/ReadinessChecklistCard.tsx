import type { AnnotationReadinessCheck } from "@/types/api";

export function ReadinessChecklistCard({ checks }: { checks: AnnotationReadinessCheck[] }) {
  if (!checks.length) return null;
  return (
    <section data-testid="annotation-readiness" className="rounded-[var(--radius-lg)] border border-border bg-[var(--surface-container)] p-3 text-sm">
      <h3 className="font-medium text-foreground">就绪检查</h3>
      <ul className="mt-2 space-y-1.5">
        {checks.map((check) => (
          <li key={check.code} className={`flex gap-2 text-xs ${check.passed ? "text-emerald-700 dark:text-emerald-300" : check.blocking ? "text-red-700 dark:text-red-300" : "text-muted-foreground"}`}>
            <i className={check.passed ? "far fa-circle-check mt-0.5" : "far fa-circle-exclamation mt-0.5"} aria-hidden />
            <span>{check.message}{!check.passed && check.blocking ? "（阻塞）" : ""}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
