import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";
import { api, unwrapApi } from "@/api/client";
import type { ApiEnvelope } from "@/types/api";
import { Button } from "@/components/ui/button";

export function JoinWorkspacePage() {
  const { token } = useParams();
  const navigate = useNavigate();
  const [joining, setJoining] = useState(() => Boolean(token));
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    void unwrapApi(
      api.post<ApiEnvelope<{ slug?: string; display_name?: string }>>(
        `/workspaces/join/${token}`,
      ),
    )
      .then((ws) => {
        if (cancelled) return;
        setDone(true);
        if (ws.slug) {
          localStorage.setItem("active_workspace_slug", ws.slug);
        }
        toast.success(`已加入工作区 ${ws.display_name ?? ""}`.trim());
        void navigate("/workspace-settings/members", { replace: true });
      })
      .catch((e) => {
        if (!cancelled) {
          toast.error(e instanceof Error ? e.message : "加入失败");
        }
      })
      .finally(() => {
        if (!cancelled) setJoining(false);
      });
    return () => {
      cancelled = true;
    };
  }, [token, navigate]);

  return (
    <div className="flex min-h-[50vh] flex-col items-center justify-center gap-4 p-8">
      <p className="text-sm text-muted-foreground">
        {joining ? "正在加入工作区…" : done ? "跳转中…" : "处理邀请"}
      </p>
      <Button variant="outline" asChild>
        <Link to="/home">返回首页</Link>
      </Button>
    </div>
  );
}
