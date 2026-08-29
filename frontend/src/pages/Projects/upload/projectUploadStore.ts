import { toast } from "sonner";
import i18n from "i18next";
import { addServerUploadBatch } from "../shared/projectDatasetStore";
import { requestDatasetBrowseRefresh } from "../shared/projectDatasetHydration";
import {
  canStartUpload,
  chunkUploadItems,
  createUploadFileItem,
  getUploadBatchGapMs,
  getUploadProcessMs,
  hasMatchingAnnotation,
  isBlobPreviewUrl,
  isInstantUploadSimulation,
  partitionUploadFilesByDuplicate,
  processFilesWithAnnotations,
  revokeUploadFiles,
  UPLOAD_ENRICH_CONCURRENCY,
  UPLOAD_PROCESS_BATCH_SIZE,
  normalizeStem,
  type UploadFileItem,
  type UploadPhase,
} from "./uploadPageUtils";
import {
  buildUploadExistingBasenames,
  collectPendingUploadIdentities,
  fetchExistingDatasetBasenames,
} from "./uploadDuplicateCheck";
import {
  buildAnnotationFileIndex,
  findCocoAnnotationFile,
  findCocoPayload,
  loadClassNamesFromFiles,
  parseAnnotationFile,
  parseCocoAnnotationFile,
  readImageNaturalSize,
} from "./uploadAnnotationImport";
import {
  importAnnotationsForExistingImages,
  resolveUploadDataset,
  uploadItemsToDataset,
} from "./uploadBackend";

export function createDefaultBatchName(date = new Date()): string {
  const time = date.toLocaleString("zh-CN", {
    year: "numeric",
    month: "numeric",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
  return `于${time}创建`;
}

export type ProjectUploadSnapshot = {
  pendingFiles: UploadFileItem[];
  importingCount: number;
  uploadPhase: UploadPhase;
  batchName: string;
};

type UploadProjectContext = {
  projectId: string;
  projectName: string;
};

type UploadSession = {
  pendingFiles: UploadFileItem[];
  annotationFiles: File[];
  importingCount: number;
  uploadPhase: UploadPhase;
  batchName: string;
  uploadHandled: boolean;
  persistedPreviewUrls: Set<string>;
  processTimerIds: number[];
  publicSnapshot: ProjectUploadSnapshot;
};

const sessions = new Map<string, UploadSession>();
const projectContexts = new Map<string, UploadProjectContext>();
const listeners = new Set<() => void>();
const activeUploadPages = new Set<string>();
const navigateHandlers = new Map<string, () => void>();

function createEmptySnapshot(batchName = createDefaultBatchName()): ProjectUploadSnapshot {
  return {
    pendingFiles: [],
    importingCount: 0,
    uploadPhase: "idle",
    batchName,
  };
}

function syncPublicSnapshot(session: UploadSession) {
  session.publicSnapshot = {
    pendingFiles: session.pendingFiles,
    importingCount: session.importingCount,
    uploadPhase: session.uploadPhase,
    batchName: session.batchName,
  };
}

function emit() {
  listeners.forEach((fn) => fn());
}

function getSession(projectSlug: string): UploadSession {
  let session = sessions.get(projectSlug);
  if (!session) {
    const batchName = createDefaultBatchName();
    session = {
      pendingFiles: [],
      annotationFiles: [],
      importingCount: 0,
      uploadPhase: "idle",
      batchName,
      uploadHandled: false,
      persistedPreviewUrls: new Set(),
      processTimerIds: [],
      publicSnapshot: createEmptySnapshot(batchName),
    };
    sessions.set(projectSlug, session);
  }
  return session;
}

function notifySessionChanged(projectSlug: string) {
  const session = getSession(projectSlug);
  syncPublicSnapshot(session);
  emit();
}

function updateUploadFile(
  projectSlug: string,
  id: string,
  patch: Partial<UploadFileItem>,
) {
  const session = getSession(projectSlug);
  session.pendingFiles = session.pendingFiles.map((file) =>
    file.id === id ? { ...file, ...patch } : file,
  );
  notifySessionChanged(projectSlug);
}

function finishServerUpload(
  projectSlug: string,
  batchName: string,
  uploaded: Awaited<ReturnType<typeof uploadItemsToDataset>>,
  pendingSnapshot: UploadFileItem[],
) {
  const session = getSession(projectSlug);

  addServerUploadBatch(
    projectSlug,
    batchName,
    uploaded.map((item) => ({
      imageId: item.imageId,
      name: item.name,
      previewUrl: item.previewUrl,
      annotated: item.annotated,
      annotationPayload: item.annotationPayload,
    })),
  );

  for (const item of uploaded) {
    session.persistedPreviewUrls.add(item.previewUrl);
  }

  revokeUploadFiles(pendingSnapshot);

  const fileCount = uploaded.length;
  const datasetCount = uploaded.filter((item) => item.annotated).length;
  const batchPendingCount = uploaded.filter((item) => !item.annotated).length;

  toast.success(i18n.t("projects:uploadPage.uploadComplete"), {
    description: `已成功上传 ${fileCount} 张图片`,
  });

  if (datasetCount > 0 && batchPendingCount > 0) {
    toast.info(
      `${datasetCount} 张已标注图片已添加到数据集，${batchPendingCount} 张待标注`,
    );
  } else if (datasetCount > 0) {
    toast.info(`${datasetCount} 张已标注图片已添加到数据集`);
  }

  const shouldNavigate = activeUploadPages.has(projectSlug);
  const navigate = navigateHandlers.get(projectSlug);

  session.pendingFiles = [];
  session.annotationFiles = [];
  session.uploadPhase = "idle";
  session.batchName = createDefaultBatchName();
  session.uploadHandled = false;
  syncPublicSnapshot(session);
  emit();
  requestDatasetBrowseRefresh(projectSlug);

  if (shouldNavigate && navigate) {
    navigate();
  }
}

async function runBackendUpload(projectSlug: string, files: UploadFileItem[]) {
  const session = getSession(projectSlug);
  const ctx = projectContexts.get(projectSlug);
  if (!ctx) {
    toast.error("项目信息未就绪，请刷新页面后重试");
    session.uploadPhase = "idle";
    notifySessionChanged(projectSlug);
    return;
  }

  const batchName = session.batchName;
  const pendingSnapshot = [...files];

  try {
    const { datasetId } = await resolveUploadDataset(ctx.projectId, ctx.projectName);
    const uploaded = await uploadItemsToDataset(datasetId, files, (id, patch) => {
      updateUploadFile(projectSlug, id, patch);
    });

    if (uploaded.length === 0) {
      toast.error("上传失败，请检查网络或稍后重试");
      session.uploadPhase = "idle";
      notifySessionChanged(projectSlug);
      return;
    }

    if (uploaded.length < files.length) {
      toast.warning(`部分图片上传失败（${uploaded.length}/${files.length}）`);
    }

    finishServerUpload(projectSlug, batchName, uploaded, pendingSnapshot);
  } catch {
    toast.error("上传失败，请检查网络或稍后重试");
    session.uploadPhase = "idle";
    notifySessionChanged(projectSlug);
  }
}

function markFileReady(projectSlug: string, id: string) {
  const session = getSession(projectSlug);
  session.pendingFiles = session.pendingFiles.map((f) =>
    f.id === id ? { ...f, status: "ready" as const, progress: 0 } : f,
  );
  notifySessionChanged(projectSlug);
}

export function subscribeProjectUpload(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getProjectUploadSnapshot(projectSlug: string): ProjectUploadSnapshot {
  return getSession(projectSlug).publicSnapshot;
}

export function setUploadProjectContext(
  projectSlug: string,
  context: UploadProjectContext | null,
) {
  if (context) {
    projectContexts.set(projectSlug, context);
  } else {
    projectContexts.delete(projectSlug);
  }
}

export function setUploadPageActive(projectSlug: string, active: boolean) {
  if (active) {
    activeUploadPages.add(projectSlug);
    const session = getSession(projectSlug);
    if (!session.batchName.trim()) {
      session.batchName = createDefaultBatchName();
      syncPublicSnapshot(session);
      emit();
    }
  } else {
    activeUploadPages.delete(projectSlug);
  }
}

export function setUploadNavigateAfterComplete(
  projectSlug: string,
  navigate?: () => void,
) {
  if (navigate) navigateHandlers.set(projectSlug, navigate);
  else navigateHandlers.delete(projectSlug);
}

export function setUploadBatchName(projectSlug: string, batchName: string) {
  const session = getSession(projectSlug);
  session.batchName = batchName;
  notifySessionChanged(projectSlug);
}

export function removeUploadFile(projectSlug: string, id: string) {
  const session = getSession(projectSlug);
  if (session.uploadPhase === "uploading") return;

  const target = session.pendingFiles.find((f) => f.id === id);
  if (
    target &&
    isBlobPreviewUrl(target.previewUrl) &&
    !session.persistedPreviewUrls.has(target.previewUrl)
  ) {
    URL.revokeObjectURL(target.previewUrl);
  }
  session.pendingFiles = session.pendingFiles.filter((f) => f.id !== id);
  notifySessionChanged(projectSlug);
}

async function enrichUploadItemsWithAnnotations(
  list: FileList | File[] | null | undefined,
  files: File[],
): Promise<UploadFileItem[]> {
  const annotationIndex = buildAnnotationFileIndex(list);
  const classNames = await loadClassNamesFromFiles(list);
  const cocoFile = findCocoAnnotationFile(list);
  let cocoIndex: Map<string, import("./uploadAnnotationImport").ImportedBrowseAnnotationPayload> | undefined;
  if (cocoFile) {
    try {
      cocoIndex = await parseCocoAnnotationFile(cocoFile);
    } catch {
      cocoIndex = undefined;
    }
  }
  const items: UploadFileItem[] = [];

  for (let i = 0; i < files.length; i += UPLOAD_ENRICH_CONCURRENCY) {
    const chunk = files.slice(i, i + UPLOAD_ENRICH_CONCURRENCY);
    const chunkItems = await Promise.all(
      chunk.map(async (file) => {
        const stem = normalizeStem(file.name);
        const annFile = annotationIndex.get(stem);
        let annotationPayload: import("./uploadAnnotationImport").ImportedBrowseAnnotationPayload | undefined;
        if (annFile) {
          const imageSize = await readImageNaturalSize(file);
          annotationPayload = await parseAnnotationFile(annFile, classNames, imageSize ?? undefined) ?? undefined;
        }
        if (!annotationPayload && cocoIndex) {
          annotationPayload = findCocoPayload(cocoIndex, file.name);
        }
        const annotated = Boolean(annotationPayload) || hasMatchingAnnotation(file);
        const item = createUploadFileItem(file, annotated);
        if (annotationPayload) {
          item.annotationPayload = annotationPayload;
        }
        return isInstantUploadSimulation()
          ? { ...item, status: "ready" as const }
          : item;
      }),
    );
    items.push(...chunkItems);
    if (i + UPLOAD_ENRICH_CONCURRENCY < files.length) {
      await new Promise<void>((resolve) => {
        window.setTimeout(resolve, 0);
      });
    }
  }

  return items;
}

function schedulePendingFileBatches(projectSlug: string, items: UploadFileItem[]) {
  const session = getSession(projectSlug);
  const processMs = getUploadProcessMs();
  const batchGapMs = getUploadBatchGapMs();
  const instantMode = isInstantUploadSimulation();
  const batches = chunkUploadItems(items, UPLOAD_PROCESS_BATCH_SIZE);

  session.importingCount += items.length;
  notifySessionChanged(projectSlug);

  if (instantMode) {
    let batchIndex = 0;
    const pump = () => {
      if (batchIndex >= batches.length) {
        const current = getSession(projectSlug);
        current.importingCount = 0;
        notifySessionChanged(projectSlug);
        return;
      }
      const batch = batches[batchIndex];
      if (!batch) return;
      batchIndex += 1;
      const current = getSession(projectSlug);
      current.pendingFiles = [...current.pendingFiles, ...batch];
      current.importingCount = Math.max(0, current.importingCount - batch.length);
      notifySessionChanged(projectSlug);
      window.requestAnimationFrame(pump);
    };
    window.requestAnimationFrame(pump);
    return;
  }

  batches.forEach((batch, batchIndex) => {
    const batchDelay = batchIndex * (processMs + batchGapMs);
    const addTimerId = window.setTimeout(() => {
      const current = getSession(projectSlug);
      current.pendingFiles = [...current.pendingFiles, ...batch];
      current.importingCount = Math.max(0, current.importingCount - batch.length);
      notifySessionChanged(projectSlug);

      for (const item of batch) {
        const readyTimerId = window.setTimeout(
          () => markFileReady(projectSlug, item.id),
          processMs,
        );
        current.processTimerIds.push(readyTimerId);
      }
    }, batchDelay);
    session.processTimerIds.push(addTimerId);
  });
}

export async function addUploadFiles(
  projectSlug: string,
  list: FileList | File[] | null | undefined,
): Promise<{ ok: true } | { ok: false; reason: "no_images" | "all_duplicates" }> {
  const selected = Array.from(list ?? []);
  const session = getSession(projectSlug);
  session.annotationFiles = [
    ...session.annotationFiles,
    ...selected.filter((file) => /\.json$/i.test(file.name)),
  ];
  const context = projectContexts.get(projectSlug);
  const existingAnnotationImport = context
    ? await importAnnotationsForExistingImages(context.projectId, context.projectName, selected)
    : { matched: 0, saved: 0, failed: 0 };
  if (existingAnnotationImport.saved > 0) {
    requestDatasetBrowseRefresh(projectSlug);
    toast.success(`已为 ${existingAnnotationImport.saved} 张现有图片导入标注`);
  }
  if (existingAnnotationImport.failed > 0) {
    toast.error(`${existingAnnotationImport.failed} 个标注文件无法解析，请检查格式`);
  }

  const picked = processFilesWithAnnotations([...session.annotationFiles, ...selected]);
  if (!picked.length) {
    return existingAnnotationImport.saved > 0
      ? { ok: true }
      : { ok: false, reason: "no_images" };
  }


  const serverBasenames = await fetchExistingDatasetBasenames(projectSlug);
  const existingBasenames = buildUploadExistingBasenames(serverBasenames, session.pendingFiles);
  const pendingIdentities = collectPendingUploadIdentities(session.pendingFiles);
  const { unique, skippedExistingCount } = partitionUploadFilesByDuplicate(
    picked,
    existingBasenames,
    pendingIdentities,
  );

  if (unique.length === 0) {
    return existingAnnotationImport.saved > 0
      ? { ok: true }
      : { ok: false, reason: "all_duplicates" };
  }

  if (skippedExistingCount > 0) {
    toast.info(
      i18n.t("projects:uploadPage.partialDuplicatesSkipped", { count: skippedExistingCount }),
    );
  }

  const items = await enrichUploadItemsWithAnnotations([...session.annotationFiles, ...selected], unique);
  session.uploadPhase = "idle";
  schedulePendingFileBatches(projectSlug, items);

  const annotatedCount = items.filter((item) => item.annotated).length;
  if (annotatedCount > 0) {
    toast.success(`已添加 ${items.length} 张图片，其中 ${annotatedCount} 张检测到标注文件`);
  } else {
    toast.success(i18n.t("projects:uploadPage.filesAdded", { count: items.length }));
  }

  return { ok: true };
}

export function startProjectUpload(projectSlug: string): "started" | "not_ready" | "all_duplicates" {
  const session = getSession(projectSlug);
  if (!canStartUpload(session.pendingFiles)) {
    return "not_ready";
  }

  const filesToUpload = session.pendingFiles;

  if (filesToUpload.length === 0) {
    return "all_duplicates";
  }

  session.uploadHandled = false;
  session.uploadPhase = "uploading";
  session.pendingFiles = filesToUpload.map((file) => ({
    ...file,
    status: "ready" as const,
    progress: 0,
  }));
  notifySessionChanged(projectSlug);

  void runBackendUpload(projectSlug, filesToUpload);
  return "started";
}

export function releaseIdleUploadPreviews(projectSlug: string) {
  const session = sessions.get(projectSlug);
  if (!session) return;
  if (session.pendingFiles.length > 0) return;
  if (session.uploadPhase === "uploading" || session.importingCount > 0) return;
  if (session.pendingFiles.some((f) => f.status === "processing")) return;

  const disposable = session.pendingFiles.filter(
    (f) => !session.persistedPreviewUrls.has(f.previewUrl),
  );
  revokeUploadFiles(disposable);
}

export function isProjectUploading(projectSlug: string): boolean {
  const session = sessions.get(projectSlug);
  if (!session) return false;
  return session.uploadPhase === "uploading" || session.importingCount > 0;
}
