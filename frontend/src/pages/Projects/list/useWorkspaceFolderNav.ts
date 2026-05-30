import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { getFolder, listFolders, type FolderSummary } from "@/api/folders";

export function useWorkspaceFolderNav(workspaceId?: string) {
  const navigate = useNavigate();
  const [search] = useSearchParams();
  const currentGroupId = search.get("group") ?? undefined;

  const [folders, setFolders] = useState<FolderSummary[]>([]);
  const [foldersLoading, setFoldersLoading] = useState(false);
  const [currentFolder, setCurrentFolder] = useState<FolderSummary | null>(null);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      setFoldersLoading(true);
      try {
        const data = await listFolders(workspaceId, currentGroupId);
        if (!cancelled) setFolders(data);
      } catch {
        if (!cancelled) setFolders([]);
      } finally {
        if (!cancelled) setFoldersLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [workspaceId, currentGroupId]);

  useEffect(() => {
    if (!currentGroupId) {
      setCurrentFolder(null);
      return;
    }
    let cancelled = false;
    void getFolder(currentGroupId, workspaceId)
      .then((folder) => {
        if (!cancelled) setCurrentFolder(folder);
      })
      .catch(() => {
        if (!cancelled) setCurrentFolder(null);
      });
    return () => {
      cancelled = true;
    };
  }, [workspaceId, currentGroupId]);

  function handleFolderRemoved(folder: FolderSummary) {
    setFolders((prev) => prev.filter((f) => f.id !== folder.id));
    if (currentGroupId === folder.slug) {
      const params = new URLSearchParams(search);
      params.delete("group");
      const qs = params.toString();
      void navigate(qs ? `/projects?${qs}` : "/projects", { replace: true });
      setCurrentFolder(null);
    }
  }

  function updateFolder(folderId: string, patch: Partial<FolderSummary>) {
    setFolders((prev) => prev.map((f) => (f.id === folderId ? { ...f, ...patch } : f)));
  }

  function appendFolder(folder: FolderSummary) {
    setFolders((prev) => [...prev, folder]);
  }

  return {
    currentGroupId,
    folders,
    foldersLoading,
    currentFolder,
    handleFolderRemoved,
    updateFolder,
    appendFolder,
  };
}
