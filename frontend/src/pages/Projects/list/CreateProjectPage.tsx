import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { toast } from "sonner";

import { createProject } from "@/api/projects";
import { listWorkspaces } from "@/api/workspaces";
import { getActiveWorkspaceId } from "@/components/shell/workspaceActiveStorage";

import { CreateProjectModal } from "./CreateProjectModal";
import { PROJECT_TYPES, type ProjectTypeId } from "../shared/projectTypes";

function parseProjectType(value: string | null): ProjectTypeId {
  const found = PROJECT_TYPES.find((t) => t.id === value);
  return found?.id ?? "object-detection";
}

export function CreateProjectPage() {
  const navigate = useNavigate();
  const [search] = useSearchParams();
  const workspaceParam = search.get("workspace") ?? getActiveWorkspaceId() ?? undefined;
  const initialType = parseProjectType(search.get("type"));

  const [workspaceName, setWorkspaceName] = useState("Workspace");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void listWorkspaces()
      .then((list) => {
        if (cancelled) return;
        const ws =
          list.find((w) => w.slug === workspaceParam || w.id === workspaceParam) ?? list[0];
        if (ws) setWorkspaceName(ws.name);
      })
      .catch(() => {
        if (!cancelled) setWorkspaceName("Workspace");
      });
    return () => {
      cancelled = true;
    };
  }, [workspaceParam]);

  function goBack() {
    void navigate(workspaceParam ? `/projects?workspace=${encodeURIComponent(workspaceParam)}` : "/projects");
  }

  async function onSubmit(payload: {
    name: string;
    visibility: "public" | "private";
    projectType: ProjectTypeId;
  }) {
    if (busy) return;
    setBusy(true);
    try {
      const created = await createProject(
        payload.name,
        workspaceParam,
        payload.projectType,
        payload.visibility,
      );
      toast.success(`已创建「${payload.name}」`);
      const qs = workspaceParam
        ? `?workspace=${encodeURIComponent(workspaceParam)}`
        : "";
      void navigate(`/projects/${encodeURIComponent(created.slug)}/upload${qs}`, {
        state: {
          visibility: payload.visibility,
          projectType: payload.projectType,
        },
      });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "创建失败");
    } finally {
      setBusy(false);
    }
  }

  return (
    <CreateProjectModal
      workspaceName={workspaceName}
      initialType={initialType}
      busy={busy}
      onCancel={goBack}
      onSubmit={(payload) => void onSubmit(payload)}
    />
  );
}
