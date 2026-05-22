import { useEffect, useState } from "react";
import { createCodeArtsBinding, listCodeArtsRepos } from "@/api/train";
import type { CodeArtsRepoItem } from "@/types/api";

export function TrainReposPage() {
  const [items, setItems] = useState<CodeArtsRepoItem[]>([]);
  const [error, setError] = useState<string | undefined>(undefined);
  const [loading, setLoading] = useState(false);
  const [name, setName] = useState("我的训练仓库");
  const [repoUrl, setRepoUrl] = useState("https://codearts.cn-north-4.huaweicloud.com/example/wave-train");
  const [branch, setBranch] = useState("main");
  const [saving, setSaving] = useState(false);

  async function refresh() {
    setLoading(true);
    setError(undefined);
    try {
      setItems(await listCodeArtsRepos());
    } catch (e) {
      setError(e instanceof Error ? e.message : "加载失败");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    queueMicrotask(() => {
      void refresh();
    });
  }, []);

  async function onBind() {
    setSaving(true);
    setError(undefined);
    try {
      await createCodeArtsBinding({ name, repo_url: repoUrl, default_branch: branch });
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "绑定失败");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mx-auto max-w-6xl">
      <div className="mb-6">
        <h1 className="text-xl font-semibold text-foreground">训练代码（CodeArts Repo）</h1>
        <p className="mt-1 text-sm text-zinc-400">
          绑定华为云 CodeArts 仓库与默认分支；元数据经后端拉取（需配置 CODEARTS_TOKEN）。点击下方链接在新窗口打开 CodeArts。
        </p>
      </div>
      <div className="mb-6 rounded-xl border border-white/10 bg-zinc-900/30 p-4">
        <div className="grid gap-3 md:grid-cols-2">
          <label className="text-sm text-zinc-300">
            显示名
            <input
              className="mt-1 w-full rounded-md border border-white/10 bg-black/30 px-3 py-2 text-sm text-white"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </label>
          <label className="text-sm text-zinc-300">
            默认分支
            <input
              className="mt-1 w-full rounded-md border border-white/10 bg-black/30 px-3 py-2 text-sm text-white"
              value={branch}
              onChange={(e) => setBranch(e.target.value)}
            />
          </label>
          <label className="md:col-span-2 text-sm text-zinc-300">
            仓库 URL
            <input
              className="mt-1 w-full rounded-md border border-white/10 bg-black/30 px-3 py-2 text-sm text-white"
              value={repoUrl}
              onChange={(e) => setRepoUrl(e.target.value)}
            />
          </label>
        </div>
        <button
          type="button"
          disabled={saving || !repoUrl.trim()}
          className="mt-4 rounded-md bg-indigo-600 px-4 py-2 text-sm text-white hover:bg-indigo-500 disabled:opacity-40"
          onClick={() => void onBind()}
        >
          {saving ? "保存中…" : "绑定仓库"}
        </button>
      </div>
      {error ? <div className="mb-4 rounded-md border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-200">{error}</div> : null}
      <div className="overflow-hidden rounded-xl border border-white/10 bg-zinc-900/30">
        <table className="w-full border-collapse text-sm">
          <thead className="bg-black/30 text-left text-xs uppercase tracking-wide text-zinc-400">
            <tr>
              <th className="px-4 py-3">名称</th>
              <th className="px-4 py-3">分支</th>
              <th className="px-4 py-3">链接</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td className="px-4 py-6 text-zinc-300" colSpan={3}>
                  加载中…
                </td>
              </tr>
            ) : null}
            {!loading && items.length === 0 ? (
              <tr>
                <td className="px-4 py-6 text-zinc-300" colSpan={3}>
                  暂无绑定
                </td>
              </tr>
            ) : null}
            {items.map((r) => (
              <tr key={r.id} className="border-t border-white/10">
                <td className="px-4 py-3 text-white">{r.name}</td>
                <td className="px-4 py-3 text-zinc-300">{r.default_branch}</td>
                <td className="px-4 py-3">
                  <a className="text-indigo-300 hover:text-indigo-200" href={r.repo_url} target="_blank" rel="noreferrer">
                    打开仓库
                  </a>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
