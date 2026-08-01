# 资源市场与用户社区 MVP

## 范围

本轮实现五个市场入口：

- 工作流案例市场：已发布工作流可由任意登录用户导入为自己拥有的独立副本，并直接进入编辑器使用。
- 开源模型市场：内置 YOLOv8n、ResNet-50 等开源模型条目。
- 算力市场：内置 Ascend 310B4 边缘推理算力配置条目。
- 开源数据集市场：内置 COCO128 示例数据集。
- 配置市场：内置 YOLO 蒸馏训练配置示例，并支持用户保存自定义 JSON 配置。

同时支持用户：

- 保存自己的数据集、模型、算力资源或配置为草稿。
- 将自己的资源发布到市场。
- 从市场导入公共工作流案例。
- 收藏/取消收藏市场资源。
- 在用户讨论社区发布主题，并围绕资源或任务进行回复。

## 后端接口

前缀：`/api/marketplace` 或 `/api/v1/marketplace`，均需要 Bearer JWT；新客户端优先使用版本化前缀。

| 方法 | 路径 | 用途 |
|------|------|------|
| GET | `/assets` | 市场列表，支持 `kind=workflow|model|dataset|compute|config`、`q`、`include_mine` |
| GET | `/assets/mine` | 当前用户自己的草稿和已发布资源 |
| POST | `/assets` | 创建资源草稿 |
| PATCH | `/assets/{asset_id}` | 更新自己的资源 |
| POST | `/assets/{asset_id}/publish` | 发布自己的资源 |
| POST | `/assets/{asset_id}/import` | 将公共工作流导入为当前用户的独立副本 |
| POST | `/assets/{asset_id}/save` | 收藏资源 |
| DELETE | `/assets/{asset_id}/save` | 取消收藏资源 |
| GET | `/community/threads` | 讨论主题列表，支持 `asset_id` 过滤 |
| POST | `/community/threads` | 发布讨论主题 |
| GET | `/community/threads/{thread_id}` | 讨论详情和回复 |
| POST | `/community/threads/{thread_id}/replies` | 回复讨论 |

## 数据表

- `marketplace_assets`：用户保存/发布的工作流、模型、数据集、算力、配置资源。
- `marketplace_saves`：用户收藏资源。
- `community_threads`：社区主题。
- `community_replies`：社区回复。

## 前端入口

- 路由：`/marketplace`
- 导航：主侧边栏「资源市场」
- 文件：
  - `frontend/src/pages/Marketplace/index.tsx`
  - `frontend/src/api/marketplace.ts`

## 验证

```bash
python -m pytest backend/tests/test_marketplace.py
```

当前实现资源目录、工作流导入、草稿/发布和讨论闭环；真实付费算力调度、资源审核、资源版本管理、下载计费和安全扫描仍属于后续任务。
