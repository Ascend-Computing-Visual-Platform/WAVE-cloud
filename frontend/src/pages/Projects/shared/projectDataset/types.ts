import type { LabelStudioPolygonResult } from "@/lib/previewAnnotations";
import type { ImportedBrowseAnnotationPayload } from "../../upload/uploadAnnotationImport";
import type { UploadFileItem } from "../../upload/uploadPageUtils";

export type ProjectAnnotationEntry =
  | LabelStudioPolygonResult[]
  | ImportedBrowseAnnotationPayload;

export type ProjectImage = {
  id: string;
  name: string;
  previewUrl: string;
  annotated: boolean;
};

export type BatchStatus = "unassigned" | "annotating" | "dataset";

export type ProjectBatch = {
  id: string;
  name: string;
  createdAt: string;
  imageIds: string[];
  status?: BatchStatus;
  labeler?: string;
  assignedAt?: string;
  instructions?: string;
  displayName?: string;
};

export type DatasetJobChange = {
  imageId: string;
  polygonCount: number;
};

export type DatasetJob = {
  id: string;
  batchId: string;
  batchCreatedAt: string;
  jobNumber: number;
  savedAt: string;
  labeler: string;
  imageIds: string[];
  changes: DatasetJobChange[];
  acceptedImageCount: number;
  remainingImageCount: number;
  displayName?: string;
};

export type ProjectDataset = {
  datasetId: string | null;
  images: ProjectImage[];
  serverImageTotal: number | null;
  batches: ProjectBatch[];
  coverUrl: string | null;
  annotationsByImageId: Record<string, ProjectAnnotationEntry>;
  datasetJobs: DatasetJob[];
};

export const EMPTY_PROJECT_DATASET: ProjectDataset = {
  datasetId: null,
  images: [],
  serverImageTotal: null,
  batches: [],
  coverUrl: null,
  annotationsByImageId: {},
  datasetJobs: [],
};

export type ServerUploadedImageInput = {
  imageId: string;
  name: string;
  previewUrl: string;
  annotated: boolean;
  annotationPayload?: UploadFileItem["annotationPayload"];
};
