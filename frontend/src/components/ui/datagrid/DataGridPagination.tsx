import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";
import type { DataGridLocaleText, GridPaginationModel } from "./types";

export type DataGridPaginationProps = {
  paginationModel: GridPaginationModel;
  onPaginationModelChange: (model: GridPaginationModel) => void;
  rowCount: number;
  pageSizeOptions?: readonly number[];
  localeText: DataGridLocaleText;
  className?: string;
};

export function DataGridPagination({
  paginationModel,
  onPaginationModelChange,
  rowCount,
  pageSizeOptions = [10, 25, 50, 100],
  localeText,
  className,
}: DataGridPaginationProps) {
  const { page, pageSize } = paginationModel;
  const pageCount = Math.max(1, Math.ceil(rowCount / pageSize) || 1);
  const safePage = Math.min(page, pageCount - 1);
  const from = rowCount === 0 ? 0 : safePage * pageSize + 1;
  const to = Math.min((safePage + 1) * pageSize, rowCount);

  return (
    <div className={cn("flex flex-wrap items-center justify-between gap-3", className)}>
      <span>{localeText.footerPaginationOf(from, to, rowCount)}</span>
      <div className="flex flex-wrap items-center gap-4">
        <div className="flex items-center gap-2">
          <label htmlFor="data-grid-page-size" className="text-sm">
            {localeText.footerPaginationRowsPerPage}
          </label>
          <Select
            value={String(pageSize)}
            onValueChange={(v) =>
              onPaginationModelChange({ page: 0, pageSize: Number(v) })
            }
          >
            <SelectTrigger id="data-grid-page-size" size="sm" className="h-8 w-20">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {pageSizeOptions.map((n) => (
                <SelectItem key={n} value={String(n)}>
                  {n}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="flex items-center gap-2">
          <Button
            type="button"
            size="icon-sm"
            variant="ghost"
            disabled={safePage <= 0}
            aria-label="上一页"
            onClick={() =>
              onPaginationModelChange({ page: safePage - 1, pageSize })
            }
          >
            <i className="far fa-arrow-left" aria-hidden />
          </Button>
          <span className="min-w-[4rem] text-center text-sm">
            {safePage + 1} / {pageCount}
          </span>
          <Button
            type="button"
            size="icon-sm"
            variant="ghost"
            disabled={safePage >= pageCount - 1}
            aria-label="下一页"
            onClick={() =>
              onPaginationModelChange({ page: safePage + 1, pageSize })
            }
          >
            <i className="far fa-arrow-right" aria-hidden />
          </Button>
        </div>
      </div>
    </div>
  );
}
