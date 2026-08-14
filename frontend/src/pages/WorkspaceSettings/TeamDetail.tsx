import { useCallback, useEffect, useMemo, useState, startTransition } from "react";
import { Link, useParams } from "react-router-dom";
import { toast } from "sonner";
import { listProjects } from "@/api/projects";
import {
  getTeam,
  listTeamMembers,
  listTeamProjects,
  setTeamProjectPermission,
  addTeamMember,
  type TeamMemberRow,
} from "@/api/teams";
import { fetchWorkspaceMembers } from "@/api/workspaces";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  getTeamWorkload,
  getTeamActivity,
  getTeamTrainingJobs,
  getTeamDatasets,
  getMyAnnotationTasks,
  getReviewQueue,
  submitTaskForReview,
  reviewAnnotationTask,
  type TeamWorkloadResult,
  type TeamActivityItem,
  type AnnotationTaskSummary,
} from "@/api/collaboration";
import { getActiveWorkspaceId } from "@/components/shell/workspaceActiveStorage";
import { DataTable, type DataTableColumn } from "@/components/ui/table";
import { statusBadgeClass } from "@/lib/m3Classes";
import { Button } from "@/components/ui/button";
import { M3Select } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import type { ProjectItem, TeamItem, TeamProjectPerm } from "@/types/workspace";
import { settingsPageClass } from "./planBillingConstants";

const PERM_OPTIONS = [
  { value: "none", label: "No access" },
  { value: "read", label: "Read" },
  { value: "write", label: "Write" },
  { value: "admin", label: "Admin" },
];

export function TeamDetailPage() {
  const { teamSlug = "" } = useParams<{ teamSlug: string }>();
  const wsSlug = getActiveWorkspaceId() ?? "";
  const [teamInfo, setTeamInfo] = useState<TeamItem | null>(null);
  const [members, setMembers] = useState<TeamMemberRow[]>([]);
  const [perms, setPerms] = useState<TeamProjectPerm[]>([]);
  const [allProjects, setAllProjects] = useState<ProjectItem[]>([]);
  const [addProjectSlug, setAddProjectSlug] = useState("");
  const [workload, setWorkload] = useState<TeamWorkloadResult | null>(null);
  const [activity, setActivity] = useState<TeamActivityItem[]>([]);
  const [trainingJobs, setTrainingJobs] = useState<unknown[]>([]);
  const [teamDatasets, setTeamDatasets] = useState<unknown[]>([]);
  const [collabLoading, setCollabLoading] = useState(true);
  const [myTasks, setMyTasks] = useState<AnnotationTaskSummary[]>([]);
  const [reviewQueue, setReviewQueue] = useState<AnnotationTaskSummary[]>([]);
  const [addMemberOpen, setAddMemberOpen] = useState(false);
  const [workspaceUsers, setWorkspaceUsers] = useState<Array<{ user_id: number; username: string }>>([]);
  const [selectedUserId, setSelectedUserId] = useState("");
  const [addingMember, setAddingMember] = useState(false);

  const refresh = useCallback(async () => {
    if (!wsSlug || !teamSlug) return;
    const [t, m, p, ap] = await Promise.all([
      getTeam(wsSlug, teamSlug),
      listTeamMembers(wsSlug, teamSlug),
      listTeamProjects(wsSlug, teamSlug),
      listProjects(wsSlug),
    ]);
    setTeamInfo(t);
    setMembers(m);
    setPerms(p);
    setAllProjects(ap);
  }, [wsSlug, teamSlug]);

  useEffect(() => {
    if (!wsSlug || !teamSlug) return;
    let cancelled = false;
    startTransition(() => {
      void refresh().catch(() => {
        if (!cancelled) {
          setTeamInfo(null);
          setMembers([]);
          setPerms([]);
          setAllProjects([]);
        }
      });
    });
    return () => {
      cancelled = true;
    };
  }, [wsSlug, teamSlug, refresh]);

  // 协作数据（任务工作负载 / 活动 / 团队训练 / 团队数据集）— 依赖 teamInfo.id（数字）
  useEffect(() => {
    const teamId = teamInfo?.id;
    if (!wsSlug || teamId == null) return;
    let cancelled = false;
    startTransition(() => setCollabLoading(true));
    void Promise.all([
      getTeamWorkload(wsSlug, Number(teamId)).catch(() => ({ team_id: Number(teamId), members: [] })),
      getTeamActivity(wsSlug, Number(teamId)).catch(() => []),
      getTeamTrainingJobs(wsSlug, Number(teamId)).catch(() => [] as unknown[]),
      getTeamDatasets(wsSlug, Number(teamId)).catch(() => [] as unknown[]),
      getMyAnnotationTasks(wsSlug, Number(teamId)).catch(() => [] as AnnotationTaskSummary[]),
      getReviewQueue(wsSlug, Number(teamId)).catch(() => [] as AnnotationTaskSummary[]),
    ]).then(([w, a, tj, td, mt, rq]) => {
      if (cancelled) return;
      setWorkload(w);
      setActivity(a);
      setTrainingJobs(Array.isArray(tj) ? tj : []);
      setTeamDatasets(Array.isArray(td) ? td : []);
      setMyTasks(Array.isArray(mt) ? mt : []);
      setReviewQueue(Array.isArray(rq) ? rq : []);
      setCollabLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [wsSlug, teamInfo?.id]);

  const onPermChange = useCallback(
    async (projectSlug: string, permission: string) => {
      if (!wsSlug || !teamSlug) return;
      await setTeamProjectPermission(wsSlug, teamSlug, projectSlug, permission);
      await refresh();
    },
    [wsSlug, teamSlug, refresh],
  );

  const permBySlug = Object.fromEntries(perms.map((x) => [x.project_slug, x.permission]));

  async function openAddMember() {
    setAddMemberOpen(true);
    setSelectedUserId("");
    try {
      const payload = await fetchWorkspaceMembers(wsSlug);
      const existingIds = new Set(members.map((m) => m.user.id));
      setWorkspaceUsers(
        (payload.members ?? []).filter((m) => !existingIds.has(m.user_id)),
      );
    } catch {
      setWorkspaceUsers([]);
    }
  }

  async function handleAddMember() {
    if (!wsSlug || !teamSlug || !selectedUserId) return;
    setAddingMember(true);
    try {
      await addTeamMember(wsSlug, teamSlug, Number(selectedUserId));
      toast.success("已添加成员");
      setAddMemberOpen(false);
      await refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "添加成员失败");
    } finally {
      setAddingMember(false);
    }
  }

  async function refreshCollab() {
    const teamId = teamInfo?.id;
    if (!wsSlug || teamId == null) return;
    const [mt, rq] = await Promise.all([
      getMyAnnotationTasks(wsSlug, Number(teamId)).catch(() => [] as AnnotationTaskSummary[]),
      getReviewQueue(wsSlug, Number(teamId)).catch(() => [] as AnnotationTaskSummary[]),
    ]);
    setMyTasks(mt);
    setReviewQueue(rq);
  }

  async function handleSubmitForReview(taskId: string) {
    const teamId = teamInfo?.id;
    if (!wsSlug || teamId == null) return;
    try {
      const reviewerId = members[0]?.user.id;
      if (reviewerId == null) {
        toast.error("团队暂无成员可作为审核人");
        return;
      }
      await submitTaskForReview(wsSlug, Number(teamId), taskId, reviewerId);
      toast.success("已提交审核");
      await refreshCollab();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "提交审核失败");
    }
  }

  async function handleReview(taskId: string, decision: "approved" | "rejected" | "changes_requested") {
    const teamId = teamInfo?.id;
    if (!wsSlug || teamId == null) return;
    try {
      await reviewAnnotationTask(wsSlug, Number(teamId), taskId, decision);
      toast.success(decision === "approved" ? "已通过" : decision === "rejected" ? "已驳回" : "已请求修改");
      await refreshCollab();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "审核失败");
    }
  }

  const permColumns = useMemo((): DataTableColumn<TeamProjectPerm>[] => {
    return [
      { key: "project_name", header: "项目" },
      {
        key: "permission",
        header: "权限",
        render: (row) => (
          <M3Select
            value={row.permission}
            onValueChange={(v) => void onPermChange(row.project_slug, v)}
            options={PERM_OPTIONS.map((o) => ({ value: o.value, label: o.label }))}
            triggerClassName="h-9 min-w-[8rem]"
          />
        ),
      },
    ];
  }, [onPermChange]);

  if (!wsSlug) {
    return (
      <div className={settingsPageClass}>
        <p className="text-sm text-muted-foreground">请先在侧栏选择工作区</p>
      </div>
    );
  }

  return (
    <div className={settingsPageClass}>
      <Link
        to="/workspace-settings/teams"
        className="text-sm text-muted-foreground hover:text-foreground"
      >
        ← 团队列表
      </Link>
      <p className="mt-4 text-xl font-semibold text-foreground">{teamInfo?.name ?? teamSlug}</p>

      <h2 className="mt-6 text-base font-semibold text-foreground mb-4">团队成员</h2>
      <div className="rounded-xl border border-white/[0.06] bg-[var(--surface-container)] p-5 shadow-none mb-6">
        <div className="mb-3 flex items-center justify-between gap-3">
          <p className="text-sm font-medium text-foreground">成员列表（{members.length}）</p>
          <Button type="button" variant="outline" size="sm" className="gap-1.5" onClick={() => void openAddMember()}>
            <i className="far fa-user-plus text-xs" aria-hidden />
            添加成员
          </Button>
        </div>
        <ul className="space-y-1 text-sm text-muted-foreground">
          {members.map((m) => (
            <li key={m.user.id} className="flex items-center justify-between gap-2">
              <span>{m.user.username}</span>
              <span className={statusBadgeClass("neutral")}>{m.role}</span>
            </li>
          ))}
          {members.length === 0 ? <li>暂无成员</li> : null}
        </ul>
      </div>

      <h2 className="text-base font-semibold text-foreground mb-4">项目权限</h2>
      <DataTable
        rows={perms}
        columns={permColumns}
        getRowId={(row) => row.project_slug}
      />
      <div className="mt-4 flex flex-wrap items-center gap-2">
          <M3Select
            value={addProjectSlug || "_placeholder"}
            onValueChange={(v) => setAddProjectSlug(v === "_placeholder" ? "" : v)}
            aria-label="添加项目访问权"
            triggerClassName="min-w-[12rem]"
            options={[
              { value: "_placeholder", label: "+ 添加项目访问权" },
              ...allProjects
                .filter((p) => !permBySlug[p.slug])
                .map((p) => ({ value: p.slug, label: p.name })),
            ]}
          />
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={!addProjectSlug}
            onClick={() => void onPermChange(addProjectSlug, "read").then(() => setAddProjectSlug(""))}
          >
            添加
          </Button>
        </div>

      <h2 className="mt-6 text-base font-semibold text-foreground mb-4">团队协作</h2>
      {collabLoading ? (
        <div className="space-y-3">
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-24 w-full" />
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          {activity.length > 0 ? (
            <div className="rounded-xl border border-white/[0.06] bg-[var(--surface-container)] p-5 shadow-none">
              <p className="text-sm font-medium text-foreground mb-2">最近活动</p>
              <ul className="space-y-1.5 text-sm text-muted-foreground">
                {activity.slice(0, 6).map((a, i) => (
                  <li key={a.task_id ?? a.job_id ?? i} className="flex items-center justify-between gap-2">
                    <span className="truncate">
                      {a.type === "annotation_submitted"
                        ? `标注提交 ${a.dataset_id ? `· ${a.dataset_id.slice(0, 8)}` : ""}`
                        : a.type === "training_updated"
                          ? `训练更新 ${a.job_name ? `· ${a.job_name}` : ""}`
                          : a.type ?? "-"}
                    </span>
                    <span className="shrink-0">
                      {a.timestamp ? new Date(a.timestamp).toLocaleDateString("zh-CN") : ""}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {workload && workload.members.length > 0 ? (
            <div className="rounded-xl border border-white/[0.06] bg-[var(--surface-container)] p-5 shadow-none">
              <p className="text-sm font-medium text-foreground mb-2">任务工作负载</p>
              <ul className="space-y-1.5 text-sm text-muted-foreground">
                {workload.members.map((w) => (
                  <li key={w.user_id} className="flex items-center justify-between gap-2">
                    <span>{w.username ?? `#${w.user_id}`}</span>
                    <span className="shrink-0">
                      待办 {w.tasks_pending ?? 0} · 完成 {w.tasks_completed ?? 0} · 待审 {w.reviews_pending ?? 0}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {trainingJobs.length > 0 || teamDatasets.length > 0 ? (
            <div className="rounded-xl border border-white/[0.06] bg-[var(--surface-container)] p-5 shadow-none">
              <p className="text-sm font-medium text-foreground mb-2">共享资源</p>
              <p className="text-sm text-muted-foreground">
                共享训练任务 {trainingJobs.length} 个 · 共享数据集 {teamDatasets.length} 个
              </p>
            </div>
          ) : null}

          {myTasks.length > 0 || reviewQueue.length > 0 ? (
            <div className="rounded-xl border border-white/[0.06] bg-[var(--surface-container)] p-5 shadow-none">
              <p className="text-sm font-medium text-foreground mb-3">任务与审核</p>
              {myTasks.length > 0 ? (
                <div className="mb-4">
                  <p className="mb-2 text-xs font-medium text-muted-foreground">我的任务（{myTasks.length}）</p>
                  <ul className="flex flex-col gap-1.5">
                    {myTasks.map((task) => (
                      <li key={task.id} className="flex items-center justify-between gap-2 rounded-lg bg-[var(--surface-container-high)] px-3 py-2 text-sm">
                        <div className="min-w-0">
                          <span className="font-mono text-xs text-muted-foreground">{task.id.slice(0, 8)}</span>
                          <span className="ml-2 text-foreground">{task.status ?? "-"}</span>
                          {task.review_status ? (
                            <span className="ml-2 text-xs text-muted-foreground">审核:{task.review_status}</span>
                          ) : null}
                        </div>
                        {task.status === "in_progress" || task.status === "pending" ? (
                          <Button
                            type="button"
                            variant="outline"
                            size="xs"
                            onClick={() => void handleSubmitForReview(task.id)}
                          >
                            提交审核
                          </Button>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
              {reviewQueue.length > 0 ? (
                <div>
                  <p className="mb-2 text-xs font-medium text-muted-foreground">待审核队列（{reviewQueue.length}）</p>
                  <ul className="flex flex-col gap-1.5">
                    {reviewQueue.map((task) => (
                      <li key={task.id} className="flex flex-col gap-2 rounded-lg bg-[var(--surface-container-high)] px-3 py-2 text-sm sm:flex-row sm:items-center sm:justify-between">
                        <div className="min-w-0">
                          <span className="font-mono text-xs text-muted-foreground">{task.id.slice(0, 8)}</span>
                          <span className="ml-2 text-foreground">{task.status ?? "-"}</span>
                        </div>
                        <div className="flex shrink-0 items-center gap-1.5">
                          <Button
                            type="button"
                            variant="outline"
                            size="xs"
                            className="text-emerald-600 hover:bg-emerald-500/10 hover:text-emerald-600"
                            onClick={() => void handleReview(task.id, "approved")}
                          >
                            通过
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            size="xs"
                            className="text-amber-600 hover:bg-amber-500/10 hover:text-amber-600"
                            onClick={() => void handleReview(task.id, "changes_requested")}
                          >
                            请求修改
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            size="xs"
                            className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                            onClick={() => void handleReview(task.id, "rejected")}
                          >
                            驳回
                          </Button>
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </div>
          ) : null}
        </div>
      )}

      <Dialog open={addMemberOpen} onOpenChange={setAddMemberOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>添加团队成员</DialogTitle>
            <DialogDescription>从工作区成员中选择要加入此团队的用户。</DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-1.5">
            <span className="text-xs font-medium text-muted-foreground">用户</span>
            <M3Select
              value={selectedUserId || "_placeholder"}
              onValueChange={(v) => setSelectedUserId(v === "_placeholder" ? "" : v)}
              options={[
                { value: "_placeholder", label: "选择用户…" },
                ...workspaceUsers.map((u) => ({ value: String(u.user_id), label: `${u.username} (#${u.user_id})` })),
              ]}
              triggerClassName="h-10 w-full"
            />
            {workspaceUsers.length === 0 ? (
              <p className="text-xs text-muted-foreground">工作区中没有可添加的成员（或已全部加入团队）。</p>
            ) : null}
          </div>
          <DialogFooter>
            <Button type="button" variant="ghost" disabled={addingMember} onClick={() => setAddMemberOpen(false)}>
              取消
            </Button>
            <Button
              type="button"
              disabled={addingMember || !selectedUserId}
              onClick={() => void handleAddMember()}
            >
              {addingMember ? "正在添加…" : "添加"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
