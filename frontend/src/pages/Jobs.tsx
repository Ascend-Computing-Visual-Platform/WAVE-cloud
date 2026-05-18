import { useCallback, useEffect, useState } from "react";
import { createJob, listJobs, migrateJob } from "@/api/jobs";
import type { JobItem } from "@/types/api";

export function JobsPage() {
  const [items, setItems] = useState<JobItem[]>([]);
  const [error, setError] = useState<string | undefined>(undefined);
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState<string | undefined>(undefined);
  const [creating, setCreating] = useState(false);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(undefined);
    try {
      setItems(await listJobs());
    } catch (e) {
      setError(e instanceof Error ? e.message : "加载失败");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    queueMicrotask(() => {
      void refresh();
    });
  }, [refresh]);

  async function onMigrate(jobId: string) {
    setBusyId(jobId);
    try {
      await migrateJob(jobId);
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "迁移失败");
    } finally {
      setBusyId(undefined);
    }
  }

  return (
    <div className="mx-auto max-w-6xl">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-white">任务与迁移</h1>
          <p className="mt-1 text-sm text-zinc-400">任务数据来自数据库；本地任务可迁移至云端队列</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className="rounded-md bg-indigo-600 px-3 py-2 text-sm text-white hover:bg-indigo-500 disabled:opacity-40"
            disabled={creating}
            onClick={() => {
              const name = window.prompt("任务名称", "训练任务");
              if (!name?.trim()) return;
              setCreating(true);
              void createJob({ name: name.trim(), status: "queued", mode: "local" })
                .then(() => refresh())
                .catch((e) => setError(e instanceof Error ? e.message : "创建失败"))
                .finally(() => setCreating(false));
            }}
          >
            {creating ? "创建中…" : "新建任务"}
          </button>
          <button
            type="button"
            className="rounded-md bg-white/10 px-3 py-2 text-sm text-white ring-1 ring-white/15 hover:bg-white/15"
            onClick={() => void refresh()}
          >
            刷新
          </button>
        </div>
      </div>
      {error ? <div className="mb-4 rounded-md border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-200">{error}</div> : null}
      <div className="overflow-hidden rounded-xl border border-white/10 bg-zinc-900/30">
        <table className="w-full border-collapse text-sm">
          <thead className="bg-black/30 text-left text-xs uppercase tracking-wide text-zinc-400">
            <tr>
              <th className="px-4 py-3">任务</th>
              <th className="px-4 py-3">状态</th>
              <th className="px-4 py-3">模式</th>
              <th className="px-4 py-3">Commit</th>
              <th className="px-4 py-3">Checkpoint</th>
              <th className="px-4 py-3">Meta</th>
              <th className="px-4 py-3">操作</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td className="px-4 py-6 text-zinc-300" colSpan={7}>
                  加载中…
                </td>
              </tr>
            ) : null}
            {!loading && items.length === 0 ? (
              <tr>
                <td className="px-4 py-6 text-zinc-300" colSpan={7}>
                  暂无任务
                </td>
              </tr>
            ) : null}
            {items.map((j) => (
              <tr key={j.id} className="border-t border-white/10">
                <td className="px-4 py-3 text-white">{j.name}</td>
                <td className="px-4 py-3 text-zinc-300">{j.status}</td>
                <td className="px-4 py-3 text-zinc-300">{j.mode}</td>
                <td className="px-4 py-3 text-zinc-300">{j.git_commit ?? "—"}</td>
                <td className="px-4 py-3 text-xs text-zinc-300">{j.obs_checkpoint_key ?? "—"}</td>
                <td className="px-4 py-3 text-zinc-300">{j.db_meta_version ?? "—"}</td>
                <td className="px-4 py-3">
                  <button
                    type="button"
                    className="text-indigo-300 hover:text-indigo-200 disabled:opacity-40"
                    disabled={busyId === j.id || j.mode === "cloud"}
                    onClick={() => void onMigrate(j.id)}
                  >
                    {j.mode === "cloud" ? "已在云端" : busyId === j.id ? "提交中…" : "迁移云端"}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
