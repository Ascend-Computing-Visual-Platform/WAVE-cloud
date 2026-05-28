import type { ProjectImage } from "../shared/projectDatasetStore";

export type DatasetSortOption = "newest" | "oldest" | "name";

export type DatasetViewMode = "grid" | "list";

export function filterDatasetImages(
  images: ProjectImage[],
  {
    searchQuery,
    filenameFilter,
    sortBy,
  }: {
    searchQuery: string;
    filenameFilter: string;
    sortBy: DatasetSortOption;
  },
): ProjectImage[] {
  const q = searchQuery.trim().toLowerCase();
  const filename = filenameFilter.trim().toLowerCase();

  let list = images.filter((img) => {
    if (q && !img.name.toLowerCase().includes(q) && !img.id.toLowerCase().includes(q)) {
      return false;
    }
    if (filename && !img.name.toLowerCase().includes(filename)) {
      return false;
    }
    return true;
  });

  if (sortBy === "name") {
    list = [...list].sort((a, b) => a.name.localeCompare(b.name, "en"));
  } else if (sortBy === "oldest") {
    list = [...list].reverse();
  }

  return list;
}

export function paginateImages<T>(items: T[], page: number, pageSize: number): T[] {
  const start = (page - 1) * pageSize;
  return items.slice(start, start + pageSize);
}

export function formatPageRange(page: number, pageSize: number, total: number): string {
  if (total === 0) return "0";
  const start = (page - 1) * pageSize + 1;
  const end = Math.min(page * pageSize, total);
  return `${start} - ${end}`;
}
