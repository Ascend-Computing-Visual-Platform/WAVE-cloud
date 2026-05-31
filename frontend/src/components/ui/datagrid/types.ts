import type { ReactNode } from "react";

/** 与 @mui/x-data-grid 对齐的行 ID 类型 */
export type GridRowId = string | number;

export type GridValidRowModel = Record<string, unknown> & { id?: GridRowId };

export type GridAlignment = "left" | "center" | "right";

export type GridColType =
  | "string"
  | "number"
  | "date"
  | "dateTime"
  | "boolean"
  | "actions";

export type GridRenderCellParams<
  R extends GridValidRowModel = GridValidRowModel,
  V = unknown,
  F extends string = string,
> = {
  id: GridRowId;
  field: F;
  value: V;
  formattedValue: string | null;
  row: R;
  colDef: GridColDef<R, V, F>;
  hasFocus: boolean;
  tabIndex: 0 | -1;
};

export type GridColumnHeaderParams<
  R extends GridValidRowModel = GridValidRowModel,
  V = unknown,
  F extends string = string,
> = {
  colDef: GridColDef<R, V, F>;
  field: F;
};

export type GridRowParams<R extends GridValidRowModel = GridValidRowModel> = {
  id: GridRowId;
  row: R;
};

export type GridColDef<
  R extends GridValidRowModel = GridValidRowModel,
  V = unknown,
  F extends string = string,
> = {
  field: F;
  headerName?: string;
  description?: string;
  width?: number;
  flex?: number;
  minWidth?: number;
  maxWidth?: number;
  sortable?: boolean;
  filterable?: boolean;
  hideable?: boolean;
  disableColumnMenu?: boolean;
  align?: GridAlignment;
  headerAlign?: GridAlignment;
  type?: GridColType;
  valueGetter?: (value: unknown, row: R, column: GridColDef<R, V, F>) => V;
  valueFormatter?: (value: V, row: R, column: GridColDef<R, V, F>) => string;
  renderCell?: (params: GridRenderCellParams<R, V, F>) => ReactNode;
  renderHeader?: (params: GridColumnHeaderParams<R, V, F>) => ReactNode;
};

export type GridPaginationModel = {
  page: number;
  pageSize: number;
};

export type DataGridLocaleText = {
  noRowsLabel: string;
  footerRowSelected: (count: number) => string;
  footerTotalRows: (count: number) => string;
  footerPaginationRowsPerPage: string;
  footerPaginationOf: (from: number, to: number, count: number) => string;
};

export const DEFAULT_LOCALE_TEXT: DataGridLocaleText = {
  noRowsLabel: "暂无数据",
  footerRowSelected: (count) => `已选 ${count} 行`,
  footerTotalRows: (count) => `共 ${count} 行`,
  footerPaginationRowsPerPage: "每页",
  footerPaginationOf: (from, to, count) => `${from}–${to}，共 ${count}`,
};

export type DataGridProps<R extends GridValidRowModel = GridValidRowModel> = {
  rows: readonly R[];
  columns: readonly GridColDef<R>[];
  loading?: boolean;
  autoHeight?: boolean;
  hideFooter?: boolean;
  disableRowSelectionOnClick?: boolean;
  onRowClick?: (params: GridRowParams<R>) => void;
  getRowId?: (row: R) => GridRowId;
  pagination?: boolean;
  pageSizeOptions?: readonly number[];
  initialState?: {
    pagination?: { paginationModel?: Partial<GridPaginationModel> };
  };
  rowHeight?: number;
  columnHeaderHeight?: number;
  className?: string;
  localeText?: Partial<DataGridLocaleText>;
  slots?: {
    toolbar?: React.ComponentType;
    noRowsOverlay?: React.ComponentType;
  };
  slotProps?: {
    toolbar?: Record<string, unknown>;
  };
  /** 自定义空状态（覆盖默认 noRows overlay） */
  noRowsOverlay?: ReactNode;
};
