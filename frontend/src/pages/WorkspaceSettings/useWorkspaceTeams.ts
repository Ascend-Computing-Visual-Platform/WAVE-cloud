import { useCallback, useEffect, useState, startTransition } from "react";
import { createTeam, listTeams } from "@/api/teams";
import { getActiveWorkspaceId } from "@/components/shell/workspaceActiveStorage";
import type { TeamItem } from "@/types/workspace";

export function useWorkspaceTeams() {
  const wsSlug = getActiveWorkspaceId();
  const [teams, setTeams] = useState<TeamItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!wsSlug) {
      setTeams([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const rows = await listTeams(wsSlug);
      setTeams(rows);
    } catch (e) {
      setError(e instanceof Error ? e.message : "加载团队失败");
      setTeams([]);
    } finally {
      setLoading(false);
    }
  }, [wsSlug]);

  useEffect(() => {
    startTransition(() => {
      void refresh();
    });
  }, [refresh]);

  async function onCreateTeam(name: string) {
    if (!wsSlug) return;
    await createTeam(wsSlug, name);
    await refresh();
  }

  return { wsSlug, teams, loading, error, refresh, onCreateTeam };
}
