import { useEffect, useState } from "react";
import { getFolder, resolveFolderPath, type FolderPathCrumb } from "@/api/folders";
import { buildProjectsListHref, type ProjectRouteQuery } from "./projectRouteQuery";

export function useFolderBackContext(
  folderGroupSlug: string | undefined,
  workspaceSlug: string | undefined,
) {
  const [folderPath, setFolderPath] = useState<FolderPathCrumb[]>([]);
  const [folderName, setFolderName] = useState<string | null>(null);

  useEffect(() => {
    if (!folderGroupSlug) {
      /* eslint-disable react-hooks/set-state-in-effect -- 无 group 时重置面包屑 */
      setFolderPath([]);
      setFolderName(null);
      /* eslint-enable react-hooks/set-state-in-effect */
      return;
    }
    let cancelled = false;
    void (async () => {
      try {
        const [path, folder] = await Promise.all([
          resolveFolderPath(folderGroupSlug, workspaceSlug),
          getFolder(folderGroupSlug, workspaceSlug),
        ]);
        if (cancelled) return;
        setFolderPath(path);
        setFolderName(folder.name);
      } catch {
        if (!cancelled) {
          setFolderPath([]);
          setFolderName(null);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [folderGroupSlug, workspaceSlug]);

  const routeQuery: ProjectRouteQuery = {
    workspace: workspaceSlug,
    group: folderGroupSlug,
  };

  const parentSlug =
    folderPath.length >= 2 ? folderPath[folderPath.length - 2]?.slug : undefined;

  const listHref = folderGroupSlug
    ? buildProjectsListHref(routeQuery)
    : buildProjectsListHref({ workspace: workspaceSlug });

  const parentHref = parentSlug
    ? buildProjectsListHref({ workspace: workspaceSlug, group: parentSlug })
    : buildProjectsListHref({ workspace: workspaceSlug });

  return {
    folderPath,
    folderName,
    listHref,
    parentHref,
    parentFolderName: parentSlug ? folderPath[folderPath.length - 2]?.name : null,
  };
}
