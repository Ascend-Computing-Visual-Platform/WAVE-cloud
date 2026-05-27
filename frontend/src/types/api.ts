export type ApiEnvelope<T> =
  | { ok: true; data: T; error?: undefined }
  | { ok: false; data?: undefined; error: string };

export type UserProfile = {
  id: number;
  username: string;
  display_name?: string | null;
  email?: string | null;
  avatar_url?: string | null;
  created_at?: string;
};

export type DatasetItem = {
  id: string;
  name: string;
  image_count: number;
  updated_at: string;
};

export type DatasetImageItem = {
  id: string;
  filename: string;
  created_at?: string | null;
};

export type AnnotationTaskItem = {
  id: string;
  image_id: string;
  filename: string;
  status: "pending" | "in_progress" | "completed" | "skipped" | string;
};

export type PresignResponse = {
  url: string;
  expires_at: string;
};

export type AnnotationPayload = {
  image_id: string;
  width: number;
  height: number;
  boxes: Array<{
    id: string;
    label: string;
    x1: number;
    y1: number;
    x2: number;
    y2: number;
  }>;
  polygons?: Array<{
    id: string;
    label: string;
    points: number[];
  }>;
};

export type CopilotPendingAction = {
  id: string;
  tool_name: string;
  arguments: Record<string, unknown>;
  risk: string;
  summary: string;
  decision: string;
  comment?: string | null;
  created_at?: string | null;
};

export type CopilotMessageItem = {
  id: string;
  role: string;
  content: { text?: string; [key: string]: unknown };
  created_at?: string | null;
};

export type CopilotSessionDetail = {
  id: string;
  status: string;
  goal_text?: string | null;
  job_id?: string | null;
  graph_thread_id: string;
  current_step?: string | null;
  pipeline_config: Record<string, unknown>;
  pending_action?: CopilotPendingAction | null;
  messages: CopilotMessageItem[];
  created_at?: string | null;
  updated_at?: string | null;
};

export type CopilotSessionSummary = {
  id: string;
  status: string;
  goal_text?: string | null;
  job_id?: string | null;
  updated_at?: string | null;
};

export type JobItem = {
  id: string;
  name: string;
  status: "queued" | "running" | "succeeded" | "failed" | "paused";
  mode: "local" | "cloud";
  git_commit?: string;
  obs_checkpoint_key?: string;
  db_meta_version?: string;
  hyperparams?: Record<string, unknown> | null;
  metrics_summary?: Record<string, unknown> | null;
  updated_at: string;
};

export type TranslateDslResponse = {
  preview: string;
  commit_hint?: string;
};

export type ModelFileItem = {
  id: string;
  filename: string;
  size_bytes: number;
  storage_key?: string;
  created_at?: string | null;
};

export type HuaweiAuthorizeResponse = {
  mode: string;
  url?: string;
  message?: string;
};

export type CodeArtsRepoItem = {
  id: string;
  name: string;
  repo_url: string;
  default_branch: string;
  project_id?: string | null;
  created_at?: string | null;
  meta?: unknown;
};

export type WorkflowValidateResponse = {
  valid: boolean;
  errors: string[];
};
