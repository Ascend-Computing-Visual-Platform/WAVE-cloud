import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { listWorkspaces } from "@/api/workspaces";
import type { WorkspaceSummary } from "@/types/workspace";

export function WorkspaceSwitcher() {
  const navigate = useNavigate();
  const { slug } = useParams<{ slug?: string }>();
  const [items, setItems] = useState<WorkspaceSummary[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    listWorkspaces()
      .then((data) => {
        if (!cancelled) setItems(data);
      })
      .catch(() => {
        if (!cancelled) setItems([]);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const current = slug || localStorage.getItem("last_workspace_slug") || "";

  return (
    <label className="block text-xs text-[var(--color-text-muted)]">
      工作区
      <select
        className="mt-1 w-full rounded-[var(--radius-sm)] border border-[var(--color-border)] bg-background px-2 py-2 text-sm text-[var(--color-text)]"
        value={current}
        disabled={loading}
        onChange={(e) => {
          const s = e.target.value;
          if (!s) return;
          localStorage.setItem("last_workspace_slug", s);
          navigate(`/workspaces`);
        }}
      >
        <option value="">{loading ? "加载中…" : "选择工作区"}</option>
        {items.map((w) => (
          <option key={w.id} value={w.slug}>
            {w.name}
          </option>
        ))}
      </select>
    </label>
  );
}
