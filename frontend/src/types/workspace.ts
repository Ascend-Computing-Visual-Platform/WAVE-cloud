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
};

export type WorkspaceApiKey = {
  id: string;
  name: string;
  prefix: string;
  full_key?: string;
  access: string;
  scope?: string;
  created_by?: string | null;
  created_by_name?: string | null;
  created_at: string;
  last_used_at?: string | null;
};
