import { useCallback, useEffect, useState } from "react";
import { ResponsiveTable } from "@/components/ResponsiveTable";
import { listJobs, migrateJob } from "@/api/jobs";
import type { JobItem } from "@/types/api";

export function JobsPage() {
  const [items, setItems] = useState<JobItem[]>([]);
  const [error, setError] = useState<string | undefined>(undefined);
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState<string | undefined>(undefined);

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
      <div className="mb-4 flex flex-col items-start justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-lg sm:text-xl font-semibold text-white">任务与迁移</h1>
          <p className="mt-1 text-sm text-zinc-400">展示三位一体元数据字段；迁移云端走 API（Mock 直接成功）</p>
        </div>
        <button
          type="button"
          className="touch-target w-full rounded-md bg-white/10 px-3 py-2 text-sm text-white ring-1 ring-white/15 hover:bg-white/15 sm:w-auto"
          onClick={() => void refresh()}
        >
          刷新
        </button>
      </div>
      {error && (
        <div className="mb-4 rounded-md border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-200">
          {error}
        </div>
      )}
      <ResponsiveTable
        columns={[
          {
            key: "name",
            label: "任务",
            render: (row) => row.name,
          },
          {
            key: "status",
            label: "状态",
            render: (row) => <span className="rounded-full bg-white/10 px-2 py-1 text-xs">{row.status}</span>,
          },
          {
            key: "mode",
            label: "模式",
            render: (row) => row.mode,
          },
          {
            key: "git_commit",
            label: "Commit",
            render: (row) => row.git_commit ?? "—",
          },
          {
            key: "obs_checkpoint_key",
            label: "Checkpoint",
            render: (row) => <span className="text-xs">{row.obs_checkpoint_key ?? "—"}</span>,
          },
          {
            key: "db_meta_version",
            label: "Meta",
            render: (row) => row.db_meta_version ?? "—",
          },
          {
            key: "actions",
            label: "操作",
            render: (row) => (
              <button
                type="button"
                className="touch-target text-sm text-indigo-300 hover:text-indigo-200 disabled:opacity-40"
                disabled={busyId === row.id}
                onClick={() => void onMigrate(row.id)}
              >
                {busyId === row.id ? "提交中…" : "迁移云端"}
              </button>
            ),
          },
        ]}
        data={items}
        loading={loading}
        empty="暂无任务"
        rowKey={(row) => row.id}
        cardTitle={(row) => row.name}
      />
    </div>
  );
}
