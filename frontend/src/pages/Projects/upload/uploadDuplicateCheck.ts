import { browseDatasetImages } from "@/api/datasets";
import { getProjectDataset } from "../shared/projectDatasetStore";
import {
  buildExistingImageNameSet,
  getUploadFileIdentity,
  normalizeUploadFileName,
  type UploadFileItem,
} from "./uploadPageUtils";

/** 从服务端拉取数据集中已有图片的文件名（失败时回退到内存缓存） */
export async function fetchExistingDatasetBasenames(projectSlug: string): Promise<Set<string>> {
  try {
    const names: string[] = [];
    for (let page = 1; ; page += 1) {
      const result = await browseDatasetImages(projectSlug, {
        projectSlug,
        page,
        pageSize: 100,
      });
      names.push(...result.images.map((img) => img.filename));
      if (page >= result.pagination.total_pages) break;
    }
    return buildExistingImageNameSet(names);
  } catch {
    return buildExistingImageNameSet(getProjectDataset(projectSlug).images.map((img) => img.name));
  }
}

export function buildUploadExistingBasenames(
  serverBasenames: Set<string>,
  pendingFiles: UploadFileItem[],
): Set<string> {
  const merged = new Set(serverBasenames);
  for (const item of pendingFiles) {
    merged.add(normalizeUploadFileName(item.file.name));
  }
  return merged;
}

export function collectPendingUploadIdentities(pendingFiles: UploadFileItem[]): Set<string> {
  return new Set(pendingFiles.map((item) => getUploadFileIdentity(item.file)));
}
