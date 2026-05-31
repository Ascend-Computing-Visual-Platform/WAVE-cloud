import type {
  GridColDef,
  GridRenderCellParams,
  GridRowId,
  GridValidRowModel,
} from "./types";

export function resolveRowId<R extends GridValidRowModel>(
  row: R,
  getRowId?: (row: R) => GridRowId,
): GridRowId {
  if (getRowId) return getRowId(row);
  const id = row.id;
  if (id !== undefined && id !== null) return id;
  throw new Error("DataGrid row must have `id` or provide `getRowId`");
}

export function getCellValue<R extends GridValidRowModel, V>(
  row: R,
  colDef: GridColDef<R, V>,
): V {
  const raw = row[colDef.field as keyof R];
  if (colDef.valueGetter) {
    return colDef.valueGetter(raw, row, colDef);
  }
  return raw as V;
}

export function formatCellValue<R extends GridValidRowModel, V>(
  value: V,
  row: R,
  colDef: GridColDef<R, V>,
): string | null {
  if (value == null) return null;
  if (colDef.valueFormatter) {
    return colDef.valueFormatter(value, row, colDef);
  }
  if (typeof value === "boolean") return value ? "是" : "否";
  return String(value);
}

export function buildRenderCellParams<R extends GridValidRowModel, V>(
  row: R,
  rowId: GridRowId,
  colDef: GridColDef<R, V>,
): GridRenderCellParams<R, V> {
  const value = getCellValue(row, colDef);
  return {
    id: rowId,
    field: colDef.field,
    value,
    formattedValue: formatCellValue(value, row, colDef),
    row,
    colDef,
    hasFocus: false,
    tabIndex: -1,
  };
}

export function alignClass(
  align: "left" | "center" | "right" | undefined,
  prefix: "columnHeader" | "cell",
): string {
  if (align === "center") {
    return prefix === "columnHeader"
      ? "text-center"
      : "text-center";
  }
  if (align === "right") {
    return prefix === "columnHeader" ? "text-right" : "text-right";
  }
  return "";
}
