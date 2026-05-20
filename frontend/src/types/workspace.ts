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
};
