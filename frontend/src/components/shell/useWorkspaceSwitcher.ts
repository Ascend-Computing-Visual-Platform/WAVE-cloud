import { useEffect, useState } from "react";
import { toast } from "sonner";
import { createWorkspace, listWorkspaces } from "@/api/workspaces";
import type { WorkspaceSummary } from "@/types/workspace";
import { getActiveWorkspaceId, setActiveWorkspaceId } from "./workspaceActiveStorage";

export function useWorkspaceSwitcher() {
  const [workspaces, setWorkspaces] = useState<WorkspaceSummary[]>([]);
  const [menuOpen, setMenuOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [newName, setNewName] = useState("");
  const [creating, setCreating] = useState(false);
  const [activeSlug, setActiveSlug] = useState<string | null>(() => getActiveWorkspaceId());

  useEffect(() => {
    let cancelled = false;
    void listWorkspaces()
      .then((list) => {
        if (cancelled) return;
        setWorkspaces(list);
        const stored = getActiveWorkspaceId();
        const valid = stored && list.some((w) => w.slug === stored);
        if (list.length && !valid && list[0]) {
          const first = list[0].slug;
          setActiveWorkspaceId(first);
          setActiveSlug(first);
        }
      })
      .catch(() => {
        if (!cancelled) setWorkspaces([]);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const active = workspaces.find((w) => w.slug === activeSlug) ?? workspaces[0];

  function selectWorkspace(slug: string) {
    setActiveWorkspaceId(slug);
    setActiveSlug(slug);
    setMenuOpen(false);
  }

  async function onCreateWorkspace() {
    const name = newName.trim();
    if (!name) return;
    setCreating(true);
    try {
      const ws = await createWorkspace(name);
      const list = await listWorkspaces();
      setWorkspaces(list);
      selectWorkspace(ws.slug);
      setNewName("");
      setCreateOpen(false);
      toast.success("工作区已创建");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "创建失败");
    } finally {
      setCreating(false);
    }
  }

  return {
    workspaces,
    menuOpen,
    setMenuOpen,
    createOpen,
    setCreateOpen,
    newName,
    setNewName,
    creating,
    activeSlug,
    active,
    selectWorkspace,
    onCreateWorkspace,
  };
}
