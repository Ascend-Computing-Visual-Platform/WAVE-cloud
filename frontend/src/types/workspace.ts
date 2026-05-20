<<<<<<< Updated upstream
export type WorkspaceSummary = {
  id: string;
  name: string;
  slug: string;
  plan: string;
  member_count: number;
};

export type ProjectSummary = {
  id: string;
  workspace_id: string;
  name: string;
  type: string;
  cover_url?: string | null;
  updated_at: string;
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
=======
export type WorkspaceItem = {
  id: number;
  slug: string;
  display_name: string;
  description?: string | null;
  visibility: string;
  owner_id: number;
  my_role?: string;
  project_count?: number;
  member_count?: number;
};

export type WorkspaceMemberItem = {
  user: { id: number; username: string; display_name?: string | null; email?: string | null };
  role: string;
  custom_role_id?: number | null;
  joined_at?: string | null;
};

export type TeamItem = {
  id: number;
  name: string;
  slug: string;
  description?: string | null;
  visibility: string;
};

export type TeamProjectPerm = {
  project_slug: string;
  project_name: string;
  permission: string;
};

export type ProjectItem = {
  id: number;
  slug: string;
  name: string;
  description?: string | null;
  visibility: string;
  project_type: string;
  folder_id?: number | null;
  permission?: string;
  archived_at?: string | null;
  updated_at?: string | null;
  train_progress?: number | null;
  dataset_version?: string | null;
  recent_activity?: string | null;
};

export type ProjectFolderItem = {
  id: number;
  name: string;
  description?: string | null;
  position: number;
};

export type CustomRoleItem = {
  id: number;
  name: string;
  description?: string | null;
  permissions: Record<string, unknown>;
>>>>>>> Stashed changes
};
