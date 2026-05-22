import { useIsTablet } from "@/hooks/useMediaQuery";

interface Column<T> {
  key: string;
  label: string;
  render?: (row: T, key: string) => React.ReactNode;
  className?: string;
}

interface ResponsiveTableProps<T> {
  columns: Column<T>[];
  data: T[];
  loading?: boolean;
  empty?: string;
  rowKey: (row: T, index: number) => string | number;
  cardTitle?: (row: T) => React.ReactNode; // Custom card title for mobile view
}

/**
 * ResponsiveTable component - Automatically switches between table view (desktop/tablet) and card grid (mobile)
 * Uses ResponsiveNav-style responsive design with card layout on mobile
 */
export function ResponsiveTable<T>({
  columns,
  data,
  loading = false,
  empty = "暂无数据",
  rowKey,
  cardTitle,
}: ResponsiveTableProps<T>) {
  const isTablet = useIsTablet();
  const isMobileView = !isTablet && typeof window !== "undefined" && window.innerWidth < 768;

  if (isMobileView) {
    // Mobile card grid view
    return (
      <div className="grid gap-3 sm:grid-cols-1">
        {loading && <div className="p-4 text-center text-zinc-300">加载中…</div>}
        {!loading && data.length === 0 && <div className="p-4 text-center text-zinc-300">{empty}</div>}
        {data.map((row, idx) => (
          <div
            key={rowKey(row, idx)}
            className="rounded-lg border border-white/10 bg-zinc-900/30 p-4"
          >
            {cardTitle && <div className="mb-3 font-semibold text-white">{cardTitle(row)}</div>}
            <div className="space-y-2">
              {columns.map((col) => (
                <div key={col.key} className="flex justify-between text-sm">
                  <span className="text-zinc-400">{col.label}</span>
                  <span className="text-zinc-200">
                    {col.render ? col.render(row, col.key) : (row[col.key as keyof T] as React.ReactNode)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    );
  }

  // Desktop/Tablet table view
  return (
    <div className="overflow-hidden rounded-xl border border-white/10 bg-zinc-900/30">
      <table className="w-full border-collapse text-sm">
        <thead className="bg-black/30 text-left text-xs uppercase tracking-wide text-zinc-400">
          <tr>
            {columns.map((col) => (
              <th key={col.key} className={`px-4 py-3 ${col.className ?? ""}`}>
                {col.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {loading && (
            <tr>
              <td className="px-4 py-6 text-zinc-300" colSpan={columns.length}>
                加载中…
              </td>
            </tr>
          )}
          {!loading && data.length === 0 && (
            <tr>
              <td className="px-4 py-6 text-zinc-300" colSpan={columns.length}>
                {empty}
              </td>
            </tr>
          )}
          {data.map((row, idx) => (
            <tr key={rowKey(row, idx)} className="border-t border-white/10">
              {columns.map((col) => (
                <td key={col.key} className={`px-4 py-3 text-white ${col.className ?? ""}`}>
                  {col.render ? col.render(row, col.key) : (row[col.key as keyof T] as React.ReactNode)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
