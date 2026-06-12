import { useMemo, useState, type CSSProperties } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { m3Grid } from "@/lib/m3Classes";
import { ScrollAreaFill } from "@/components/ui/scroll-area";
import { DataGridPagination } from "./DataGridPagination";
import { DataGridToolbar } from "./DataGridToolbar";
import {
  alignClass,
  buildRenderCellParams,
  formatCellValue,
  getCellValue,
  resolveRowId,
} from "./gridUtils";
import {
  DEFAULT_LOCALE_TEXT,
  type DataGridProps,
  type GridColDef,
  type GridPaginationModel,
  type GridValidRowModel,
} from "./types";

function DefaultNoRowsOverlay({ label }: { label: string }) {
  return <div className={m3Grid.empty}>{label}</div>;
}

function columnStyle<R extends GridValidRowModel>(col: GridColDef<R>): CSSProperties | undefined {
  if (col.width != null) return { width: col.width, minWidth: col.minWidth, maxWidth: col.maxWidth };
  if (col.flex != null) return { flex: `${col.flex} 1 0`, minWidth: col.minWidth ?? 0 };
  return col.minWidth != null ? { minWidth: col.minWidth } : undefined;
}

export function DataGrid<R extends GridValidRowModel>({
  rows,
  columns,
  loading = false,
  autoHeight = false,
  hideFooter = false,
  onRowClick,
  getRowId,
  pagination = false,
  pageSizeOptions = [10, 25, 50, 100],
  initialState,
  rowHeight = 40,
  columnHeaderHeight = 44,
  className,
  localeText: localeTextProp,
  slots,
  noRowsOverlay,
}: DataGridProps<R>) {
  const localeText = { ...DEFAULT_LOCALE_TEXT, ...localeTextProp };
  const initialPageSize =
    initialState?.pagination?.paginationModel?.pageSize ?? pageSizeOptions[0] ?? 25;
  const initialPage = initialState?.pagination?.paginationModel?.page ?? 0;

  const [paginationModel, setPaginationModel] = useState<GridPaginationModel>({
    page: initialPage,
    pageSize: initialPageSize,
  });

  const pageRows = useMemo(() => {
    if (!pagination) return [...rows];
    const start = paginationModel.page * paginationModel.pageSize;
    return [...rows].slice(start, start + paginationModel.pageSize);
  }, [rows, pagination, paginationModel]);

  const ToolbarSlot = slots?.toolbar;
  const NoRowsSlot = slots?.noRowsOverlay;

  const showFooter = !hideFooter && (pagination || rows.length > 0);

  return (
    <div
      className={cn(m3Grid.root, autoHeight && "h-auto", className)}
      role="grid"
      aria-busy={loading}
      aria-rowcount={rows.length}
      aria-colcount={columns.length}
    >
      {ToolbarSlot ? (
        <DataGridToolbar>
          <ToolbarSlot />
        </DataGridToolbar>
      ) : null}

      <ScrollAreaFill className={cn(m3Grid.main, autoHeight ? "max-h-none" : "max-h-[min(70vh,640px)]")}>
        <table className="w-full min-w-max border-collapse text-sm">
          <thead className={m3Grid.columnHeaders}>
            <tr style={{ height: columnHeaderHeight }}>
              {columns.map((col) => (
                <th
                  key={col.field}
                  scope="col"
                  className={cn(
                    m3Grid.columnHeader,
                    alignClass(col.headerAlign ?? col.align, "columnHeader"),
                  )}
                  style={columnStyle(col)}
                >
                  {col.renderHeader ? (
                    col.renderHeader({ colDef: col, field: col.field })
                  ) : (
                    <span className="inline-flex items-center gap-1">
                      {col.headerName ?? col.field}
                    </span>
                  )}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {pageRows.map((row) => {
              const rowId = resolveRowId(row, getRowId);
              const interactive = Boolean(onRowClick);
              return (
                <tr
                  key={String(rowId)}
                  role="row"
                  className={cn(m3Grid.row, interactive && m3Grid.rowInteractive)}
                  style={{ height: rowHeight }}
                  onClick={
                    onRowClick
                      ? () => onRowClick({ id: rowId, row })
                      : undefined
                  }
                >
                  {columns.map((col) => {
                    const params = buildRenderCellParams(row, rowId, col);
                    const content = col.renderCell
                      ? col.renderCell(params)
                      : (params.formattedValue ??
                        formatCellValue(getCellValue(row, col), row, col));
                    return (
                      <td
                        key={col.field}
                        role="gridcell"
                        className={cn(
                          m3Grid.cell,
                          alignClass(col.align, "cell"),
                        )}
                        style={columnStyle(col)}
                        onClick={
                          col.type === "actions"
                            ? (e) => e.stopPropagation()
                            : undefined
                        }
                      >
                        {content}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>

        {loading ? (
          <div className={m3Grid.overlay} aria-hidden>
            <Skeleton className="h-8 w-32" />
          </div>
        ) : null}

        {!loading && rows.length === 0 ? (
          noRowsOverlay ??
          (NoRowsSlot ? (
            <NoRowsSlot />
          ) : (
            <DefaultNoRowsOverlay label={localeText.noRowsLabel} />
          ))
        ) : null}
      </ScrollAreaFill>

      {showFooter ? (
        <div className={m3Grid.footer}>
          {pagination ? (
            <DataGridPagination
              paginationModel={paginationModel}
              onPaginationModelChange={setPaginationModel}
              rowCount={rows.length}
              pageSizeOptions={pageSizeOptions}
              localeText={localeText}
            />
          ) : (
            <span>{localeText.footerTotalRows(rows.length)}</span>
          )}
        </div>
      ) : null}
    </div>
  );
}
