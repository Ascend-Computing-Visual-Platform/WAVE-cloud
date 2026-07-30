export type WorkspaceSummary = {
  id: string;
  name: string;
  slug: string;
  plan: string;
  member_count: number;
};

export type ProjectSummary = {
  id: string;
  slug: string;
  workspace_id: string;
  workspace_slug?: string;
  name: string;
  type: string;
  visibility?: "public" | "private";
  description?: string | null;
  cover_url?: string | null;
  folder_id?: number | null;
  updated_at: string;
  created_at?: string;
};

/** 与 ProjectSummary 同构，供团队权限等页面使用 */
export type ProjectItem = ProjectSummary;

export type ProjectFolderItem = {
  id: string;
  name: string;
};

export type TeamItem = {
  id: number | string;
  name: string;
  slug: string;
};

export type TeamProjectPerm = {
  project_slug: string;
  project_name: string;
  permission: string;
};

export type WorkflowSpec = {
  version: string;
  inputs: Array<{ type: string; name: string }>;
  steps: Array<{
    type: string;
    name: string;
    inputs?: Record<string, unknown>;
    outputs?: Record<string, unknown>;
  }>;
  outputs: Array<{ type: string; name: string; selector?: string }>;
  /** 兼容早期保存格式的节点坐标。 */
  _positions?: {
    $inputs?: { x: number; y: number };
    $outputs?: { x: number; y: number };
    $emptyPrompt?: { x: number; y: number };
    steps?: Record<number, { x: number; y: number }>;
  };
  /** 编辑器专用画布元数据；执行引擎会忽略此字段。 */
  metadata?: {
    generated_by?: string;
    draft?: boolean;
    scenario?: string;
    original_request?: string;
    required_configuration?: string[];
    capability_boundary?: string;
    capability_context?: Record<string, unknown>;
    ui?: {
      nodes?: Record<string, { x: number; y: number }>;
      edges?: Array<{
        id: string;
        source: string;
        target: string;
        sourceHandle?: string | null;
        targetHandle?: string | null;
      }>;
      groups?: unknown[];
    };
    [key: string]: unknown;
  };
};
