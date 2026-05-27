import { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { createWorkflow, deleteWorkflow, listWorkflows } from "@/api/workflows";
import type { WorkflowSummary } from "@/api/workflows";
import { getActiveWorkspaceId } from "@/components/shell/workspaceActiveStorage";

export function useWorkflowsList() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const legacySlug = searchParams.get("workflowUrl");
  const [workflows, setWorkflows] = useState<WorkflowSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [creating, setCreating] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const workspaceId = getActiveWorkspaceId();

  useEffect(() => {
    if (legacySlug) {
      void navigate(`/workflows/${encodeURIComponent(legacySlug)}`, { replace: true });
    }
  }, [legacySlug, navigate]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      setLoading(true);
      try {
        const data = await listWorkflows(workspaceId);
        if (!cancelled) setWorkflows(data);
      } catch (e) {
        if (!cancelled) toast.error(e instanceof Error ? e.message : "加载工作流失败");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [workspaceId]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return workflows;
    return workflows.filter(
      (w) =>
        w.name.toLowerCase().includes(q) ||
        w.url_slug.toLowerCase().includes(q) ||
        w.id.toLowerCase().includes(q),
    );
  }, [workflows, query]);

  const selectedCount = selectedIds.size;

  function toggleWorkflowSelect(id: string) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function clearSelection() {
    setSelectedIds(new Set());
  }

  function removeWorkflowFromList(id: string) {
    setWorkflows((prev) => prev.filter((x) => x.id !== id));
    setSelectedIds((prev) => {
      if (!prev.has(id)) return prev;
      const next = new Set(prev);
      next.delete(id);
      return next;
    });
  }

  async function handleBatchDelete() {
    const targets = workflows.filter((w) => selectedIds.has(w.id));
    if (!targets.length) return;
    if (!window.confirm(`确定删除已选的 ${targets.length} 个工作流？`)) return;
    try {
      await Promise.all(targets.map((w) => deleteWorkflow(w.url_slug)));
      setWorkflows((prev) => prev.filter((w) => !selectedIds.has(w.id)));
      clearSelection();
      toast.success(`已删除 ${targets.length} 个工作流`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "批量删除失败");
    }
  }

  async function handleCreate() {
    setCreating(true);
    try {
      const w = await createWorkflow("Custom Workflow", workspaceId);
      void navigate(`/workflows/${encodeURIComponent(w.url_slug)}`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "创建工作流失败");
    } finally {
      setCreating(false);
    }
  }

  return {
    workflows,
    loading,
    query,
    setQuery,
    creating,
    filtered,
    selectedIds,
    selectedCount,
    toggleWorkflowSelect,
    clearSelection,
    removeWorkflowFromList,
    handleBatchDelete,
    handleCreate,
  };
}
