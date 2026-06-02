import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
  getFolder,
  listFolders,
  resolveFolderPath,
  type FolderPathCrumb,
  type FolderSummary,
} from "@/api/folders";

export function useWorkspaceFolderNav(workspaceId?: string) {
  const navigate = useNavigate();
  const [search] = useSearchParams();
  const currentGroupId = search.get("group") ?? undefined;

  const [folders, setFolders] = useState<FolderSummary[]>([]);
  const [foldersLoading, setFoldersLoading] = useState(false);
  const [loadedFolder, setLoadedFolder] = useState<FolderSummary | null>(null);
  const [folderPath, setFolderPath] = useState<FolderPathCrumb[]>([]);
  const currentFolder = currentGroupId ? loadedFolder : null;
  const [refreshKey, setRefreshKey] = useState(0);
  const foldersFetchIdRef = useRef(0);
  const folderDetailFetchIdRef = useRef(0);

  // 从后端获取最新文件夹列表
  useEffect(() => {
    const id = ++foldersFetchIdRef.current;
    let cancelled = false;
    void (async () => {
      setFoldersLoading(true);
      try {
        const data = await listFolders(workspaceId, currentGroupId);
        if (!cancelled && foldersFetchIdRef.current === id) setFolders(data);
      } catch {
        if (!cancelled && foldersFetchIdRef.current === id) setFolders([]);
      } finally {
        if (!cancelled && foldersFetchIdRef.current === id) setFoldersLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [workspaceId, currentGroupId, refreshKey]);

  useEffect(() => {
    if (!currentGroupId) {
      // 离开文件夹视图时清空缓存，避免面包屑残留
      /* eslint-disable react-hooks/set-state-in-effect -- URL ?group= 驱动 */
      setLoadedFolder(null);
      setFolderPath([]);
      /* eslint-enable react-hooks/set-state-in-effect */
      return;
    }
    /* eslint-disable react-hooks/set-state-in-effect -- 切换文件夹时先清空再拉取 */
    setLoadedFolder(null);
    setFolderPath([]);
    /* eslint-enable react-hooks/set-state-in-effect */
    const id = ++folderDetailFetchIdRef.current;
    let cancelled = false;
    void (async () => {
      try {
        const [folder, path] = await Promise.all([
          getFolder(currentGroupId, workspaceId),
          resolveFolderPath(currentGroupId, workspaceId),
        ]);
        if (!cancelled && folderDetailFetchIdRef.current === id) {
          setLoadedFolder(folder);
          setFolderPath(path);
        }
      } catch {
        if (!cancelled && folderDetailFetchIdRef.current === id) {
          setLoadedFolder(null);
          setFolderPath([]);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [workspaceId, currentGroupId, refreshKey]);

  // 强制刷新函数
  const refreshFolders = useCallback(() => {
    setRefreshKey((k) => k + 1);
  }, []);

  function handleFolderRemoved(folder: FolderSummary) {
    setFolders((prev) => prev.filter((f) => f.id !== folder.id));
    // 删除后强制刷新以确保数据一致
    refreshFolders();
    if (currentGroupId === folder.slug) {
      const params = new URLSearchParams(search);
      if (folder.parent_slug) {
        params.set("group", folder.parent_slug);
      } else {
        params.delete("group");
      }
      const qs = params.toString();
      void navigate(qs ? `/projects?${qs}` : "/projects", { replace: true });
      setLoadedFolder(null);
      setFolderPath([]);
    }
  }

  function updateFolder(folderId: string, patch: Partial<FolderSummary>) {
    setFolders((prev) => prev.map((f) => (f.id === folderId ? { ...f, ...patch } : f)));
  }

  function appendFolder(folder: FolderSummary) {
    setFolders((prev) => [...prev, folder]);
  }

  const parentFolderSlug = currentFolder?.parent_slug ?? undefined;

  return {
    currentGroupId,
    folders,
    foldersLoading,
    currentFolder,
    folderPath,
    parentFolderSlug,
    handleFolderRemoved,
    updateFolder,
    appendFolder,
    refreshFolders,
  };
}
