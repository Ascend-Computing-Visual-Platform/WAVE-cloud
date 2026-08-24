import { api, unwrapApi } from "@/api/client";

export type MarketplaceKind = "model" | "dataset" | "compute" | "config" | "workflow";

export type MarketplaceAsset = {
  id: string;
  kind: MarketplaceKind;
  title: string;
  summary?: string | null;
  description?: string | null;
  license?: string | null;
  tags: string[];
  source_type?: string | null;
  source_id?: string | null;
  config?: Record<string, unknown> | null;
  visibility: string;
  status: string;
  downloads: number;
  publisher: string;
  owner_id?: number | null;
  saved: boolean;
  created_at?: string | null;
  updated_at?: string | null;
};

export type MarketplaceAssetInput = {
  kind: MarketplaceKind;
  title: string;
  summary?: string;
  description?: string;
  license?: string;
  tags?: string[];
  source_type?: string;
  source_id?: string;
  config?: Record<string, unknown>;
};

export type CommunityThread = {
  id: string;
  title: string;
  body: string;
  category: string;
  asset_id?: string | null;
  pinned: boolean;
  reply_count: number;
  author: string;
  created_at?: string | null;
  updated_at?: string | null;
  replies?: CommunityReply[];
};

export type CommunityReply = {
  id: string;
  body: string;
  author: string;
  created_at?: string | null;
};

export type ImportedMarketplaceWorkflow = {
  asset_id: string;
  workflow_id: string;
  url_slug: string;
  name: string;
  imported: true;
};

export async function listMarketplaceAssets(params: {
  kind?: MarketplaceKind;
  q?: string;
  include_mine?: boolean;
} = {}): Promise<MarketplaceAsset[]> {
  return unwrapApi(api.get("/marketplace/assets", { params }));
}

export async function listMyMarketplaceAssets(): Promise<MarketplaceAsset[]> {
  return unwrapApi(api.get("/marketplace/assets/mine"));
}

export async function createMarketplaceAsset(input: MarketplaceAssetInput): Promise<MarketplaceAsset> {
  return unwrapApi(api.post("/marketplace/assets", input));
}

export async function publishMarketplaceAsset(id: string): Promise<MarketplaceAsset> {
  return unwrapApi(api.post(`/marketplace/assets/${encodeURIComponent(id)}/publish`));
}

export async function saveMarketplaceAsset(id: string): Promise<{ asset_id: string; saved: boolean }> {
  return unwrapApi(api.post(`/marketplace/assets/${encodeURIComponent(id)}/save`));
}

export async function unsaveMarketplaceAsset(id: string): Promise<{ asset_id: string; saved: boolean }> {
  return unwrapApi(api.delete(`/marketplace/assets/${encodeURIComponent(id)}/save`));
}

export async function importMarketplaceWorkflow(id: string): Promise<ImportedMarketplaceWorkflow> {
  return unwrapApi(api.post(`/marketplace/assets/${encodeURIComponent(id)}/import`));
}

export async function listCommunityThreads(assetId?: string): Promise<CommunityThread[]> {
  return unwrapApi(api.get("/marketplace/community/threads", { params: { asset_id: assetId } }));
}

export async function createCommunityThread(input: {
  title: string;
  body: string;
  category?: string;
  asset_id?: string;
}): Promise<CommunityThread> {
  return unwrapApi(api.post("/marketplace/community/threads", input));
}

export async function createCommunityReply(threadId: string, body: string): Promise<CommunityReply> {
  return unwrapApi(
    api.post(`/marketplace/community/threads/${encodeURIComponent(threadId)}/replies`, { body }),
  );
}

// ---------------------------------------------------------------------------
// 资产管理（编辑/删除）+ 社区（详情/编辑/删除）（接口层对齐）
// ---------------------------------------------------------------------------

export type MarketplaceAssetPatch = {
  title?: string;
  summary?: string | null;
  description?: string | null;
  license?: string | null;
  tags?: string[];
  config?: Record<string, unknown> | null;
};

export async function updateMarketplaceAsset(id: string, patch: MarketplaceAssetPatch): Promise<MarketplaceAsset> {
  return unwrapApi(api.patch(`/marketplace/assets/${encodeURIComponent(id)}`, patch));
}

export async function deleteMarketplaceAsset(id: string): Promise<{ id: string; deleted: true }> {
  return unwrapApi(api.delete(`/marketplace/assets/${encodeURIComponent(id)}`));
}

export type CommunityThreadPatch = {
  title?: string;
  body?: string | null;
  category?: string | null;
};

export async function getCommunityThread(threadId: string): Promise<CommunityThread> {
  return unwrapApi(api.get(`/marketplace/community/threads/${encodeURIComponent(threadId)}`));
}

export async function updateCommunityThread(threadId: string, patch: CommunityThreadPatch): Promise<CommunityThread> {
  return unwrapApi(api.patch(`/marketplace/community/threads/${encodeURIComponent(threadId)}`, patch));
}

export async function deleteCommunityThread(threadId: string) {
  return unwrapApi(api.delete(`/marketplace/community/threads/${encodeURIComponent(threadId)}`));
}

export async function updateCommunityReply(replyId: string, body: string): Promise<CommunityReply> {
  return unwrapApi(api.patch(`/marketplace/community/replies/${encodeURIComponent(replyId)}`, { body }));
}

export async function deleteCommunityReply(replyId: string) {
  return unwrapApi(api.delete(`/marketplace/community/replies/${encodeURIComponent(replyId)}`));
}
