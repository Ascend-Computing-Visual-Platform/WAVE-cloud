import * as React from "react"

import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { EmptyState } from "@/components/ui/empty-state"
import { Table, TableBody, TableCell, TableContainer, TableHead, TableHeader, TableRow } from "./Table"

/** 将单元格原始值渲染为可显示文本：null/undefined → "-"，对象/数组 → JSON。 */
function renderCellValue(row: unknown, key: string): React.ReactNode {
  const value = (row as Record<string, unknown>)?.[key]
  if (value == null) return "-"
  if (typeof value === "object") return JSON.stringify(value)
  if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
    return String(value)
  }
  return "-"
}

export type DataTableColumn<T> = {
  key: string
  header: React.ReactNode
  /** 单元格渲染；不传则取 row[key] */
  render?: (row: T) => React.ReactNode
  /** 表头最小宽度（Tailwind 类，如 min-w-40） */
  headClassName?: string
  cellClassName?: string
  align?: "left" | "center" | "right"
  hideOn?: "sm"
}

export type DataTableProps<T> = {
  rows: T[]
  columns: DataTableColumn<T>[]
  getRowId: (row: T) => string
  /** 唯一渲染键；默认取 getRowId */
  getRowKey?: (row: T) => string
  loading?: boolean
  emptyTitle?: string
  emptyDescription?: string
  /** 骨架行数 */
  skeletonRows?: number
  onRowClick?: (row: T) => void
  className?: string
  /** 表头背景（默认 surface-container-high） */
  headerClassName?: string
}

export function DataTable<T>({
  rows,
  columns,
  getRowId,
  getRowKey,
  loading = false,
  emptyTitle = "暂无数据",
  emptyDescription,
  skeletonRows = 6,
  onRowClick,
  className,
  headerClassName,
}: DataTableProps<T>) {
  return (
    <TableContainer className={className}>
      <Table>
        <TableHeader className={headerClassName}>
          <TableRow className="hover:bg-transparent">
            {columns.map((col) => (
              <TableHead
                key={col.key}
                className={cn(
                  col.headClassName,
                  col.align === "right" && "text-right",
                  col.align === "center" && "text-center",
                  col.hideOn === "sm" && "hidden sm:table-cell",
                )}
              >
                {col.header}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {loading ? (
            Array.from({ length: skeletonRows }).map((_, i) => (
              <TableRow key={`skeleton-${i}`} className="hover:bg-transparent">
                {columns.map((col) => (
                  <TableCell key={col.key} className={cn(col.hideOn === "sm" && "hidden sm:table-cell")}>
                    <Skeleton className="h-4 w-full" />
                  </TableCell>
                ))}
              </TableRow>
            ))
          ) : rows.length === 0 ? (
            <TableRow className="hover:bg-transparent">
              <TableCell colSpan={columns.length} className="p-0">
                <EmptyState title={emptyTitle} description={emptyDescription} />
              </TableCell>
            </TableRow>
          ) : (
            rows.map((row) => {
              const key = getRowKey ? getRowKey(row) : getRowId(row)
              return (
                <TableRow
                  key={key}
                  onClick={onRowClick ? () => onRowClick(row) : undefined}
                  className={cn(onRowClick && "cursor-pointer")}
                >
                  {columns.map((col) => (
                    <TableCell
                      key={col.key}
                      className={cn(
                        col.cellClassName,
                        col.align === "right" && "text-right",
                        col.align === "center" && "text-center",
                        col.hideOn === "sm" && "hidden sm:table-cell",
                      )}
                    >
                      {col.render ? col.render(row) : renderCellValue(row, col.key)}
                    </TableCell>
                  ))}
                </TableRow>
              )
            })
          )}
        </TableBody>
      </Table>
    </TableContainer>
  )
}

/** 简单分页条（与 DataTable 配合） */
export function TablePagination({
  page,
  totalPages,
  total,
  onPageChange,
  className,
}: {
  page: number
  totalPages: number
  total?: number
  onPageChange: (page: number) => void
  className?: string
}) {
  return (
    <div className={cn("mt-4 flex items-center justify-between text-sm text-muted-foreground", className)}>
      <span>
        第 {page} / {totalPages} 页{total != null ? ` · 共 ${total} 条` : ""}
      </span>
      <div className="flex items-center gap-2">
        <Button
          type="button"
          variant="outline"
          size="xs"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
        >
          上一页
        </Button>
        <Button
          type="button"
          variant="outline"
          size="xs"
          disabled={page >= totalPages}
          onClick={() => onPageChange(page + 1)}
        >
          下一页
        </Button>
      </div>
    </div>
  )
}
