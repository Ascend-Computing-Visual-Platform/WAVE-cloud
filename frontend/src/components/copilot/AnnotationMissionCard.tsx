import type { AnnotationMission } from "@/types/api";

const value = (mission: AnnotationMission, key: string) => mission[key];

export function AnnotationMissionCard({ mission }: { mission: AnnotationMission }) {
  const progress = value(mission, "progress");
  const progressValues = progress && typeof progress === "object"
    ? progress as Record<string, unknown>
    : null;
  const completed = progressValues?.completed_count;
  const total = progressValues?.image_count;
  const progressText = typeof completed === "number" && typeof total === "number"
    ? `${completed} / ${total}`
    : null;
  return (
    <section data-testid="annotation-mission" className="rounded-[var(--radius-lg)] border border-border bg-[var(--surface-container)] p-3 text-sm">
      <div className="flex items-center justify-between gap-2">
        <span className="font-medium text-foreground">Mission</span>
        {mission.status && <span className="rounded-full bg-muted px-2 py-0.5 text-xs text-foreground">{mission.status}</span>}
      </div>
      {mission.goal && <p className="mt-1 text-foreground">{mission.goal}</p>}
      <div className="mt-2 grid gap-1 text-xs text-muted-foreground sm:grid-cols-2">
        {mission.current_step && <span>当前步骤：{mission.current_step}</span>}
        {progressText && <span>进度：{progressText}</span>}
        {mission.next_recommended_step && <span className="sm:col-span-2">下一步：{mission.next_recommended_step}</span>}
      </div>
      {Array.isArray(mission.blockers) && mission.blockers.length > 0 && (
        <ul className="mt-2 space-y-1 text-xs text-amber-700 dark:text-amber-300">
          {mission.blockers.map((blocker) => <li key={blocker}>阻塞：{blocker}</li>)}
        </ul>
      )}
    </section>
  );
}
