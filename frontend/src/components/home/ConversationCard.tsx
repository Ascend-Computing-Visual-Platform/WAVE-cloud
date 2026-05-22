import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { formatRelativeTime } from "@/lib/formatRelativeTime";
import type { CopilotSessionSummary } from "@/types/api";

function conversationTitle(session: CopilotSessionSummary): string {
  const text = session.goal_text?.trim();
  return text || "新对话";
}

type ConversationCardProps = {
  session: CopilotSessionSummary;
  onOpen: (id: string) => void;
  className?: string;
};

export function ConversationCard({ session, onOpen, className }: ConversationCardProps) {
  const title = conversationTitle(session);

  return (
    <div
      role="button"
      tabIndex={0}
      className={cn(
        "group flex w-full min-w-0 cursor-pointer gap-1 rounded-xl border border-border bg-card p-2 text-left shadow-[var(--elevation-1)] transition-all",
        "hover:bg-[var(--state-hover)] focus:outline-none focus-visible:ring-2 focus-visible:ring-ring",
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
        className="flex size-10 shrink-0 items-center justify-center rounded-md border border-transparent bg-muted text-muted-foreground transition-colors group-hover:border-border"
        aria-hidden
      >
        <i className="far fa-message text-sm" />
      </div>
      <div className="ml-2 mt-0.5 flex min-w-0 flex-1 flex-col items-start gap-1">
        <span className="line-clamp-1 w-full break-all text-sm font-medium leading-tight text-foreground">
          {title}
        </span>
        <div className="flex items-center gap-1.5">
          <span className="text-xs text-muted-foreground">
            {formatRelativeTime(session.updated_at)}
          </span>
        </div>
      </div>
      <div
        className="shrink-0 self-center opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => e.stopPropagation()}
      >
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              className="text-muted-foreground hover:border-border hover:bg-[var(--state-hover)] hover:shadow-[var(--elevation-1)]"
              aria-label="对话菜单"
              onClick={(e) => e.stopPropagation()}
            >
              <i className="fal fa-ellipsis-v fa-fw text-sm" aria-hidden />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="min-w-36">
            <DropdownMenuItem onClick={() => onOpen(session.id)}>打开对话</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </div>
  );
}
