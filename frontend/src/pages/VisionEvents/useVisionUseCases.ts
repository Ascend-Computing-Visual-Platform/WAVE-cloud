import { useCallback, useEffect, useMemo, useState, startTransition } from "react";
import { toast } from "sonner";
import { getActiveWorkspaceId } from "@/components/shell/workspaceActiveStorage";
import {
  archiveVisionUseCase,
  deleteVisionUseCase,
  listVisionUseCases,
  unarchiveVisionUseCase,
  type VisionUseCase,
} from "./visionEventsStorage";

export function useVisionUseCases() {
  const [useCases, setUseCases] = useState<VisionUseCase[]>([]);
  const wsSlug = getActiveWorkspaceId();

  const refresh = useCallback(() => {
    startTransition(() => {
      setUseCases(listVisionUseCases({ includeArchived: true }));
    });
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh, wsSlug]);

  const activeRows = useMemo(() => useCases.filter((u) => !u.archived), [useCases]);
  const archivedRows = useMemo(() => useCases.filter((u) => u.archived), [useCases]);
  const activeCount = activeRows.length;
  const hasUseCases = activeCount > 0;

  const archive = useCallback(
    (row: VisionUseCase) => {
      archiveVisionUseCase(row.id);
      toast.success(`已归档「${row.name}」`);
      refresh();
    },
    [refresh],
  );

  const unarchive = useCallback(
    (row: VisionUseCase) => {
      unarchiveVisionUseCase(row.id);
      toast.success(`已取消归档「${row.name}」`);
      refresh();
    },
    [refresh],
  );

  const remove = useCallback(
    (row: VisionUseCase) => {
      if (!window.confirm(`确定删除用例「${row.name}」？`)) return;
      deleteVisionUseCase(row.id);
      toast.success("已删除");
      refresh();
    },
    [refresh],
  );

  return {
    useCases,
    activeRows,
    archivedRows,
    activeCount,
    hasUseCases,
    refresh,
    archive,
    unarchive,
    remove,
  };
}
