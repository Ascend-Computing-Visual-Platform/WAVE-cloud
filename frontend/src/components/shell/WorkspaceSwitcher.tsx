import { useEffect, useState } from "react";
import { listWorkspaces } from "@/api/workspaces";
import type { WorkspaceSummary } from "@/types/workspace";

const STORAGE_KEY = "active_workspace_id";

export function getActiveWorkspaceId(): string | null {
  return localStorage.getItem(STORAGE_KEY);
}

export function setActiveWorkspaceId(id: string) {
  localStorage.setItem(STORAGE_KEY, id);
}

export function WorkspaceSwitcher() {
  const [workspaces, setWorkspaces] = useState<WorkspaceSummary[]>([]);
  const [activeId, setActiveId] = useState<string | null>(() => getActiveWorkspaceId());
  const [open, setOpen] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const list = await listWorkspaces();
        if (cancelled) return;
        setWorkspaces(list);
        if (list.length && !activeId) {
          const first = list[0]!.id;
          setActiveWorkspaceId(first);
          setActiveId(first);
        }
      } catch {
        if (!cancelled) setWorkspaces([]);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const active = workspaces.find((w) => w.id === activeId) ?? workspaces[0];

  return (
    <div className="relative px-2">
      <button
        type="button"
        className="group relative flex w-full flex-col gap-1 rounded-lg px-2 py-2.5 text-left transition-colors hover:bg-nav-item-hover"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        title="切换工作区"
      >
        <span className="truncate text-sm font-medium text-white">
          {active?.name ?? "工作区"}
        </span>
        <span className="flex items-center gap-1 text-[10px] font-normal text-gray-300">
          <span>{active?.plan ?? "Free"}</span>
          <span>•</span>
          <span>{active?.member_count ?? 1} 成员</span>
        </span>
        <i className="far fa-arrows-up-down absolute right-2 top-3 hidden text-[10px] text-gray-400 group-hover:text-white md:inline" />
      </button>
      {open && workspaces.length > 1 && (
        <div className="absolute left-2 right-2 top-full z-50 mt-1 rounded-lg border border-gray-700 bg-gray-900 py-1 shadow-xl">
          {workspaces.map((w) => (
            <button
              key={w.id}
              type="button"
              className="block w-full px-3 py-2 text-left text-sm text-gray-200 hover:bg-nav-item-hover"
              onClick={() => {
                setActiveWorkspaceId(w.id);
                setActiveId(w.id);
                setOpen(false);
              }}
            >
              {w.name}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
