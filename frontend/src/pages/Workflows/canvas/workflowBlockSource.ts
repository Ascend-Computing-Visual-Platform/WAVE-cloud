import { workflowRegistry, type BlockCategory } from "../registry";
import {
  WAVE_GITHUB_DEFAULT_BRANCH,
  WAVE_GITHUB_DEFAULT_REPO,
  WORKFLOW_BACKEND_HANDLER_SOURCE,
  WORKFLOW_BLOCK_SOURCE_BY_CATEGORY,
  resolveBlockSourceLine,
  resolveBlockSourcePath,
} from "./workflowBlockSourcePaths";

export {
  WORKFLOW_BLOCK_SOURCE_BY_CATEGORY,
  WORKFLOW_CANVAS_SOURCE_INDEX,
  WORKFLOW_BACKEND_HANDLER_SOURCE,
  WORKFLOW_REGISTRY_SOURCE_INDEX,
  resolveBlockSourcePath,
} from "./workflowBlockSourcePaths";

export type WorkflowBlockSourceMeta = {
  blockType: string;
  category: BlockCategory;
  label: string;
  repoPath: string;
  line?: number;
  blobUrl: string;
  treeUrl: string;
  backendBlobUrl: string;
};

export type WorkflowBlockSourceIndexGroup = {
  category: BlockCategory;
  repoPath: string;
  treeUrl: string;
  blocks: Array<{ type: string; key: string; blobUrl: string }>;
};

function githubRepo(): string {
  const raw = import.meta.env.VITE_WAVE_GITHUB_REPO as string | undefined;
  return (raw ?? WAVE_GITHUB_DEFAULT_REPO)
    .replace(/^https?:\/\/github\.com\//i, "")
    .replace(/\.git$/i, "");
}

function githubBranch(): string {
  return (import.meta.env.VITE_WAVE_GITHUB_BRANCH as string | undefined) ?? WAVE_GITHUB_DEFAULT_BRANCH;
}

export function githubBlobUrl(repoPath: string, line?: number): string {
  const repo = githubRepo();
  const branch = githubBranch();
  const base = `https://github.com/${repo}/blob/${branch}/${repoPath.replace(/^\//, "")}`;
  return line && line > 1 ? `${base}#L${line}` : base;
}

export function githubTreeUrl(repoPath: string): string {
  const repo = githubRepo();
  const branch = githubBranch();
  const dir = repoPath.replace(/^\//, "").replace(/\/[^/]+$/, "");
  return `https://github.com/${repo}/tree/${branch}/${dir}`;
}

export function githubRepoRootUrl(): string {
  return `https://github.com/${githubRepo()}`;
}

/** 分类目录在 GitHub 上的 tree 链接 */
export function getCategorySourceTreeUrl(category: BlockCategory): string {
  const path = WORKFLOW_BLOCK_SOURCE_BY_CATEGORY[category];
  return githubTreeUrl(path ?? "");
}

/** 块 schema 源码 blob（工具栏「代码」） */
export function getWorkflowBlockSourceUrl(blockType: string): string | null {
  const meta = getWorkflowBlockSourceMeta(blockType);
  return meta?.blobUrl ?? null;
}

export function getWorkflowBlockSourceMeta(blockType: string): WorkflowBlockSourceMeta | null {
  const block = workflowRegistry.getBlock(blockType);
  if (!block) return null;

  const repoPath = resolveBlockSourcePath(block);
  if (!repoPath) return null;

  const line = block.sourceLine ?? resolveBlockSourceLine(blockType);

  return {
    blockType,
    category: block.category,
    label: block.key,
    repoPath,
    line,
    blobUrl: githubBlobUrl(repoPath, line),
    treeUrl: getCategorySourceTreeUrl(block.category),
    backendBlobUrl: githubBlobUrl(WORKFLOW_BACKEND_HANDLER_SOURCE),
  };
}

/** 运行时生成分类索引（注册完成后调用） */
export function buildWorkflowBlockSourceIndex(): WorkflowBlockSourceIndexGroup[] {
  const byCategory = new Map<BlockCategory, WorkflowBlockSourceIndexGroup>();

  for (const block of workflowRegistry.getAllBlocks()) {
    const path = resolveBlockSourcePath(block);
    if (!path) continue;

    let group = byCategory.get(block.category);
    if (!group) {
      group = {
        category: block.category,
        repoPath: WORKFLOW_BLOCK_SOURCE_BY_CATEGORY[block.category] ?? path,
        treeUrl: getCategorySourceTreeUrl(block.category),
        blocks: [],
      };
      byCategory.set(block.category, group);
    }

    const line = block.sourceLine ?? resolveBlockSourceLine(block.type);
    group.blocks.push({
      type: block.type,
      key: block.key,
      blobUrl: githubBlobUrl(path, line),
    });
  }

  return [...byCategory.values()].sort((a, b) =>
    a.category.localeCompare(b.category),
  );
}

/** 开发态校验：所有已注册块均有 sourcePath */
export function validateWorkflowBlockSources(): string[] {
  const missing: string[] = [];
  for (const block of workflowRegistry.getAllBlocks()) {
    if (!resolveBlockSourcePath(block)) {
      missing.push(block.type);
    }
  }
  return missing;
}
