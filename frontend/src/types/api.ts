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
  wave_project_id?: number | null;
};

export type DatasetImageItem = {
  id: string;
  filename: string;
  created_at?: string | null;
  annotated?: boolean;
  tags?: string[];
  metadata?: Record<string, unknown>;
  split?: string | null;
  is_empty?: boolean;
  classes?: string[];
  preview_url?: string;
};

export type DatasetBrowseSplitFacet = {
  value: string | null;
  count: number;
};

export type DatasetBrowseFacets = {
  splits: DatasetBrowseSplitFacet[];
  tags: string[];
  classes: string[];
  total_images: number;
};

export type DatasetBrowsePagination = {
  page: number;
  page_size: number;
  total: number;
  total_pages: number;
};

export type DatasetBrowseResult = {
  facets: DatasetBrowseFacets;
  images: DatasetImageItem[];
  pagination: DatasetBrowsePagination;
};

export type AnnotationStatusItem = {
  annotated: boolean;
  source: "database" | "file" | "none";
  format?: string;
};

export type AnnotationTaskItem = {
  id: string;
  image_id: string;
  filename: string;
  status: string;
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
    label?: string;
    polygonlabels?: string[];
    closed?: boolean;
    points: number[] | Array<[number, number]>;
  }>;
};

export type CopilotPendingAction = {
  id: string;
  tool_name: string;
  arguments: Record<string, unknown>;
  risk: string;
  risk_tier: number;
  summary: string;
  decision: string;
  comment?: string | null;
  request_source?: "builtin" | "mcp" | "rest" | "legacy_agent";
  approval_required?: boolean;
  created_at?: string | null;
};

export type AgentResourceLink = {
  kind: string;
  id: string;
  label: string;
  url: string;
};

export type CopilotMessageItem = {
  id: string;
  role: string;
  content: {
    text?: string;
    skill?: string | null;
    degraded_mode?: boolean;
    degraded_reason?: string | null;
    tools?: Array<{ name: string; status: string }>;
    resources?: AgentResourceLink[];
    proposal_id?: string | null;
    [key: string]: unknown;
  };
  created_at?: string | null;
};

export type CopilotSessionDetail = {
  id: string;
  status: string;
  goal_text?: string | null;
  workspace_id?: number | null;
  project_id?: number | null;
  job_id?: string | null;
  graph_thread_id: string;
  current_step?: string | null;
  llm_provider?: string | null;
  llm_model?: string | null;
  selected_skill?: string | null;
  degraded_mode?: boolean;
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
  workspace_id?: number | null;
  project_id?: number | null;
  job_id?: string | null;
  selected_skill?: string | null;
  degraded_mode?: boolean;
  updated_at?: string | null;
};

export type JobItem = {
  id: string;
  name: string;
  status: "queued" | "running" | "succeeded" | "failed" | "paused" | "stopped";
  mode: "local" | "cloud";
  remote_job_id?: string | null;
  accelerator?: string | null;
  git_commit?: string;
  obs_checkpoint_key?: string;
  db_meta_version?: string;
  wave_project_id?: number | null;
  wave_version_id?: string | null;
  experiment_id?: string | null;
  release_id?: string | null;
  stats_storage_key?: string | null;
  started_at?: string | null;
  finished_at?: string | null;
  queue_duration_ms?: number | null;
  training_duration_ms?: number | null;
  total_duration_ms?: number | null;
  stats_upload_error?: string | null;
  hyperparams?: Record<string, unknown> | null;
  metrics_summary?: Record<string, unknown> | null;
  updated_at: string | null;
};

export type TranslateDslResponse = {
  preview: string;
  commit_hint?: string;
};

export type ModelFileItem = {
  id: string;
  filename: string;
  size_bytes: number;
  wave_project_id?: number | null;
  storage_key?: string;
  created_at?: string | null;
};

export type HuaweiAuthorizeResponse = {
  mode: string;
  url?: string;
  message?: string;
  provider?: "github" | "wechat" | "huawei-consumer";
  client?: "web" | "app";
  flow_nonce?: string;
  expires_in?: number;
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

export type ProjectVersionItem = {
  id: string;
  version_num: number;
  name: string;
  notes?: string | null;
  status: string;
  image_count: number;
  class_count: number;
  train_count: number;
  valid_count: number;
  test_count: number;
  resize_strategy?: string | null;
  preprocessing: Record<string, unknown>[];
  augmentation: Record<string, unknown>[];
  created_by?: number | null;
  created_by_name?: string | null;
  created_at?: string | null;
};

export type VersionImageItem = {
  id: string;
  filename: string;
  storage_key: string;
  content_type?: string | null;
  split?: string | null;
  preview_url?: string;
  created_at?: string | null;
};

export type VersionImagesResult = {
  images: VersionImageItem[];
  total: number;
};

export type VersionExportResult = {
  version: ProjectVersionItem;
  image_ids: string[];
  preprocessing: Record<string, unknown>[];
  augmentation: Record<string, unknown>[];
};
