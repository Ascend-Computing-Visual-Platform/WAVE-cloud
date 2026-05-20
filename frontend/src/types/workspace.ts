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
};
