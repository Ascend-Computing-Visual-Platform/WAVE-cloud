import { RowOverflowMenu } from "@/components/shell/RowOverflowMenu";
import { cn } from "@/lib/utils";
import { notifyComingSoon } from "@/lib/uiFeedback";
import { formatRelativeTime } from "@/lib/formatRelativeTime";
import type { CopilotSessionSummary } from "@/types/api";

function sessionTitle(session: CopilotSessionSummary, emptyLabel: string): string {
  const text = session.goal_text?.trim();
  return text || emptyLabel;
}

export function SessionListRow({
  session,
  selected,
  onOpen,
  variant = "card",
  emptyTitle = "新对话",
  className,
}: {
  session: CopilotSessionSummary;
  selected?: boolean;
  onOpen: (id: string) => void;
  variant?: "card" | "history";
  emptyTitle?: string;
  className?: string;
}) {
  const title = sessionTitle(session, emptyTitle);
  const timeLabel = session.updated_at ? formatRelativeTime(session.updated_at) : "—";
  const isCard = variant === "card";

  return (
    <div
      role="button"
      tabIndex={0}
      className={cn(
        "group flex w-full min-w-0 cursor-pointer gap-1 rounded-xl p-2 text-left transition-colors",
        isCard && "border border-border bg-card transition-all hover:bg-[var(--state-hover)]",
        !isCard && "hover:bg-[var(--state-hover)]",
        "focus:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        selected && "bg-secondary ring-1 ring-primary/25",
        className,
      )}
      onClick={() => onOpen(session.id)}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onOpen(session.id);
        }
      }}
    >
      <div
        className={cn(
          "flex shrink-0 items-center justify-center rounded-md border border-transparent bg-muted text-muted-foreground transition-colors group-hover:border-border",
          isCard ? "size-10" : "size-9",
        )}
        aria-hidden
      >
        <i className="far fa-message text-sm" />
      </div>
      <div className="ml-2 mt-0.5 flex min-w-0 flex-1 flex-col items-start gap-1">
        <span className="line-clamp-1 w-full break-all text-sm font-medium leading-tight text-foreground">
          {title}
        </span>
        <span className="text-xs text-muted-foreground">{timeLabel}</span>
      </div>
      <div className="shrink-0 self-center opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100">
        <RowOverflowMenu
          ariaLabel="更多操作"
          panelClassName="!min-w-[12rem]"
          items={[
            { icon: "fa-pen", label: "重命名", onClick: () => notifyComingSoon("重命名对话") },
            { icon: "fa-trash", label: "删除", danger: true, onClick: () => notifyComingSoon("删除对话") },
          ]}
        />
      </div>
    </div>
  );
}
