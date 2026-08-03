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
  polygons: Array<{
    id: string;
    label: string;
    points: Array<[number, number]>;
    from_name: string;
    to_name: string;
  }>;
};

export type DatasetAnnotationRecord = {
  version: 1;
  image_id: string;
  width: number;
  height: number;
  result: Array<{
    type: "polygonlabels";
    value: AnnotationPayload["polygons"][number];
  }>;
};

export type CopilotTurnContext = {
  workspace_slug?: string | null;
  project_slug?: string | null;
  dataset_id?: string | null;
  batch_id?: string | null;
  image_id?: string | null;
  current_route?: string | null;
  has_unsaved_changes?: boolean;
  active_tool?: string | null;
};

export type CopilotAnnotationScope = {
  workspace_id?: number | null;
  workspace_slug?: string | null;
  project_id?: number | null;
  project_slug?: string | null;
  dataset_id?: string | null;
  batch_id?: string | null;
  image_id?: string | null;
  user_role?: string | null;
};

export type AnnotationReadinessCheck = {
  code: string;
  passed: boolean;
  blocking: boolean;
  message: string;
  evidence?: Record<string, unknown>;
};

export type AnnotationMission = {
  goal?: string;
  task_type?: string | null;
  scope?: CopilotAnnotationScope;
  current_step?: string;
  next_recommended_step?: string | null;
  status?: string;
  blockers?: string[];
  [key: string]: unknown;
};

export type CopilotActionPreview = {
  before?: Record<string, unknown>;
  after?: Record<string, unknown>;
};

export type CopilotVerificationEvidence = Record<string, unknown>;

export type CopilotVerification = {
  verified: boolean;
  expected?: Record<string, unknown>;
  actual?: Record<string, unknown>;
  evidence?: CopilotVerificationEvidence[];
  [key: string]: unknown;
};

export type CopilotNavigation = {
  path: string;
  [key: string]: unknown;
};

export type CopilotAnnotationState = {
  mission?: AnnotationMission | null;
  scope?: CopilotAnnotationScope | null;
  readiness?: AnnotationReadinessCheck[];
  latest_action?: Record<string, unknown> | null;
  verification?: CopilotVerification | null;
  pending_action?: CopilotPendingAction | null;
  navigation?: CopilotNavigation | null;
};

export type CopilotPendingAction = {
  id: string;
  tool_name: string;
  arguments: Record<string, unknown>;
  risk: string;
  summary: string;
  decision: string;
  comment?: string | null;
  review_kind?: "approval" | "clarification";
  question?: string | null;
  scope?: CopilotAnnotationScope | null;
  preview?: CopilotActionPreview | null;
  approved_by_user_id?: number | null;
  decided_at?: string | null;
  created_at?: string | null;
};

export type CopilotSseEvent =
  | { type: "context"; scope: CopilotAnnotationScope }
  | { type: "mission"; mission: AnnotationMission; readiness?: AnnotationReadinessCheck[] }
  | { type: "action_proposed"; action: Record<string, unknown> }
  | { type: "approval_required"; pending_action: CopilotPendingAction; summary?: string }
  | { type: "clarification_required"; pending_action?: CopilotPendingAction; question: string; expected_answer_field?: string | null }
  | { type: "action_result"; result: Record<string, unknown> }
  | { type: "verification"; verification: CopilotVerification }
  | { type: "navigation"; navigation: CopilotNavigation }
  | { type: "error"; message: string; recoverable?: boolean }
  | { type: "message" | "plan" | "tool" | "interrupt" | "done"; [key: string]: unknown };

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
  annotation_state?: CopilotAnnotationState | null;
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
  remote_job_id?: string | null;
  accelerator?: string | null;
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
