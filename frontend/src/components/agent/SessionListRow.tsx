import { useState } from "react";
import { toast } from "sonner";
import { RowOverflowMenu } from "@/components/shell/RowOverflowMenu";
import { cn } from "@/lib/utils";
import { renameCopilotSession, deleteCopilotSession } from "@/api/copilot";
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
  onRenamed,
  onDeleted,
  variant = "card",
  emptyTitle = "新对话",
  className,
}: {
  session: CopilotSessionSummary;
  selected?: boolean;
  onOpen: (id: string) => void;
  onRenamed?: (id: string, newTitle: string) => void;
  onDeleted?: (id: string) => void;
  variant?: "card" | "history";
  emptyTitle?: string;
  className?: string;
}) {
  const title = sessionTitle(session, emptyTitle);
  const timeLabel = session.updated_at ? formatRelativeTime(session.updated_at) : "—";
  const isCard = variant === "card";
  const [isProcessing, setIsProcessing] = useState(false);

  const handleRename = async () => {
    const newTitle = prompt("请输入新名称", session.goal_text ?? "");
    if (newTitle === null || newTitle.trim() === "") return;
    setIsProcessing(true);
    try {
      await renameCopilotSession(session.id, newTitle.trim());
      toast.success("重命名成功");
      onRenamed?.(session.id, newTitle.trim());
    } catch {
      toast.error("重命名失败");
    } finally {
      setIsProcessing(false);
    }
  };

  const handleDelete = async () => {
    if (!confirm("确定要删除此对话吗？")) return;
    setIsProcessing(true);
    try {
      await deleteCopilotSession(session.id);
      toast.success("对话已删除");
      onDeleted?.(session.id);
    } catch {
      toast.error("删除失败");
    } finally {
      setIsProcessing(false);
    }
  };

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
        isProcessing && "opacity-60 pointer-events-none",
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
            { icon: "fa-pen", label: "重命名", onClick: () => void handleRename() },
            { icon: "fa-trash", label: "删除", danger: true, onClick: () => void handleDelete() },
          ]}
        />
      </div>
    </div>
  );
}
