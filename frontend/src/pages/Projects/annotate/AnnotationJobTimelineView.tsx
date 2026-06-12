import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { cn } from "@/lib/utils";
import "./project-annotate-board.css";

export type AnnotationJobTimelineEvent = {
  id: string;
  actorName: string;
  actorAvatarUrl?: string;
  message: string;
  timestamp: string;
};

function formatTimelineTimestamp(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}/${d.getMonth() + 1}/${d.getDate()} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

function TimelineAvatar({ name, avatarUrl }: { name: string; avatarUrl?: string }) {
  return (
    <div className="m3-timeline-avatar cursor-default">
      <Avatar size="sm" className="m3-timeline-avatar-circle">
        {avatarUrl ? <AvatarImage src={avatarUrl} alt={name} className="object-cover" /> : null}
        <AvatarFallback className="text-[10px] font-medium">
          {name.charAt(0).toUpperCase()}
        </AvatarFallback>
      </Avatar>
    </div>
  );
}

export function AnnotationJobTimelineView({ events }: { events: AnnotationJobTimelineEvent[] }) {
  if (events.length === 0) return null;

  return (
    <div className="AnnotationJobTimelineView relative py-4">
      <div className="AnnotationJobTimelineView-line" aria-hidden />
      <div className="relative flex flex-col">
        {events.map((event) => (
          <div key={event.id} className="flex flex-row pb-4 last:pb-0">
            <div className="shrink-0 p-2 pl-0 pt-0">
              <TimelineAvatar name={event.actorName} avatarUrl={event.actorAvatarUrl} />
            </div>
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <div className="text-xs font-normal text-foreground">{event.message}</div>
              <div className="font-mono text-xs font-normal text-muted-foreground">
                {formatTimelineTimestamp(event.timestamp)}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function AnnotationJobTimelineSection({
  title,
  events,
  className,
}: {
  title: string;
  events: AnnotationJobTimelineEvent[];
  className?: string;
}) {
  return (
    <div className={cn("pt-4", className)}>
      <div className="text-base font-semibold text-foreground">{title}</div>
      <AnnotationJobTimelineView events={events} />
    </div>
  );
}
