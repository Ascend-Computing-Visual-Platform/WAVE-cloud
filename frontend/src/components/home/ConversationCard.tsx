import { SessionListRow } from "@/components/agent/SessionListRow";
import type { CopilotSessionSummary } from "@/types/api";

export function ConversationCard({
  session,
  onOpen,
  className,
}: {
  session: CopilotSessionSummary;
  onOpen: (id: string) => void;
  className?: string;
}) {
  return (
    <SessionListRow
      session={session}
      onOpen={onOpen}
      variant="card"
      emptyTitle="未设置目标"
      className={className}
    />
  );
}
