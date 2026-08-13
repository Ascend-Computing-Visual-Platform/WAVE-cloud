import type { TaskType } from "@/types/taskSpec";

export type TrainStudioVersionOption = {
  id: string;
  label: string;
  imageCount?: number;
  status?: string;
};

export type TrainStudioProjectBinding = {
  projectId?: number;
  projectSlug: string;
  projectName: string;
  datasetId?: string;
  defaultVersionId?: string;
  versions?: TrainStudioVersionOption[];
  versionsLoading?: boolean;
  modelPreset?: {
    taskType: TaskType;
    modelName: string;
    variant?: string;
    checkpoint?: string;
  };
};

export type ComputeTrainingView = {
  stage?: string;
  message?: string;
  logTail?: string;
  artifacts: Array<{ name?: string; path?: string }>;
};
