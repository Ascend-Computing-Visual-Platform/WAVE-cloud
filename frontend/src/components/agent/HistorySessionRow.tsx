import { SessionListRow } from "@/components/agent/SessionListRow";
import type { CopilotSessionSummary } from "@/types/api";

export function HistorySessionRow({
  session,
  selected,
  onOpen,
  onDeleted,
}: {
  session: CopilotSessionSummary;
  selected?: boolean;
  onOpen: (id: string) => void;
  onDeleted?: (id: string) => void;
}) {
  return (
    <SessionListRow session={session} selected={selected} onOpen={onOpen} variant="history" onDeleted={onDeleted} />
  );
}
