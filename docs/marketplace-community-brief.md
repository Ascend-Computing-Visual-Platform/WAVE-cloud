# WAVE-cloud 资源市场与用户社区功能简报

> **历史快照（2026-07-09）**：本文记录 PR #59 交付当时的实现与验证，不维护当前状态。现行功能说明见 [marketplace-community.md](marketplace-community.md)，项目级进度见 [project-progress.md](project-progress.md)。

日期：2026-07-09
分支：`feature/marketplace-community-mvp`
PR：[#59 feat: add marketplace and community MVP](https://github.com/Ascend-Computing-Visual-Platform/WAVE-cloud/pull/59)

## 一、工作背景

本次工作在上一轮后端 B 华为云接入交付基础上继续推进。上一轮已完成训练任务 checkpoint 列表查询、OBS 本地 fallback、STS 安全契约接口等云端训练支撑能力。本轮在此基础上，初步实现 WAVE-cloud 的资源市场与用户讨论社区功能，为后续模型、数据集、算力和训练配置的共享流通提供基础闭环。

## 二、交付内容

本次新增统一资源市场 MVP，覆盖四类资源：

| 模块 | 功能 |
|------|------|
| 开源模型市场 | 内置 YOLOv8n、ResNet-50 等示例模型资源，支持搜索、保存 |
| 算力市场 | 内置 Ascend 310B4 边缘推理算力资源示例 |
| 开源数据集市场 | 内置 COCO128 示例数据集 |
| 配置市场 | 内置 YOLO 蒸馏训练配置示例，支持用户保存自定义配置 |

同时支持用户自己的资源流转：

- 创建并保存自己的数据集、模型、算力资源或配置草稿。
- 将自己的资源发布到市场。
- 收藏或取消收藏市场资源。
- 在用户讨论社区发布主题。
- 围绕资源、算力、模型使用经验进行讨论和回复。

## 三、后端实现

新增后端路由：

```text
/api/marketplace
```

核心接口包括：

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/api/marketplace/assets` | 获取市场资源列表，支持资源类型、关键词和我的资源过滤 |
| GET | `/api/marketplace/assets/mine` | 获取当前用户自己的草稿和已发布资源 |
| POST | `/api/marketplace/assets` | 创建用户资源草稿 |
| PATCH | `/api/marketplace/assets/{asset_id}` | 更新用户自己的资源 |
| POST | `/api/marketplace/assets/{asset_id}/publish` | 发布资源到市场 |
| POST | `/api/marketplace/assets/{asset_id}/save` | 收藏资源 |
| DELETE | `/api/marketplace/assets/{asset_id}/save` | 取消收藏资源 |
| GET | `/api/marketplace/community/threads` | 获取社区讨论主题 |
| POST | `/api/marketplace/community/threads` | 发布讨论主题 |
| GET | `/api/marketplace/community/threads/{thread_id}` | 获取主题详情与回复 |
| POST | `/api/marketplace/community/threads/{thread_id}/replies` | 回复讨论 |

新增数据表：

| 数据表 | 用途 |
|--------|------|
| `marketplace_assets` | 保存用户上传、保存、发布的市场资源 |
| `marketplace_saves` | 保存用户收藏关系 |
| `community_threads` | 保存社区讨论主题 |
| `community_replies` | 保存讨论回复 |

后端同时补充了 SQLite 开发环境 schema 自动对齐逻辑，保证旧 Docker volume 或本地数据库启动时能够自动创建新增市场与社区表。

## 四、前端实现

新增前端页面：

```text
/marketplace
```

新增侧边栏入口：

```text
资源市场
```

页面主要能力：

- 顶部四类资源切换：开源模型、算力市场、开源数据集、配置市场。
- 支持关键词搜索和刷新。
- 市场资源以卡片形式展示，包含资源类型、标签、发布者、保存数等信息。
- 右侧提供上传/保存资源表单。
- 用户可先保存资源为草稿，再发布到市场。
- 页面底部提供用户讨论社区列表。
- 右侧支持快速发布讨论主题。

相关文件：

```text
frontend/src/api/marketplace.ts
frontend/src/pages/Marketplace/index.tsx
frontend/src/App.tsx
frontend/src/components/shell/shellNavConfig.ts
```

## 五、验证情况

本次已完成以下验证：

```bash
pre-commit run --files <changed files>
backend/.venv/Scripts/python.exe -m pytest backend/tests/test_marketplace.py backend/tests/test_health.py
npm run build
docker compose config
docker compose build --build-arg PYTHON_IMAGE=docker.m.daocloud.io/library/python:3.12-slim-bookworm --build-arg NODE_IMAGE=docker.m.daocloud.io/library/node:22-bookworm-slim api web
docker compose up -d --no-build api web
docker compose down
```

验证结果：

- 后端 marketplace 测试通过。
- 前端 TypeScript build 通过。
- pre-commit 全部通过。
- Docker API 和 Web 镜像构建成功。
- Docker compose 启动后，API `/health` 正常，前端返回 200。
- 浏览器 smoke test 通过：登录、打开 `/marketplace`、创建资源草稿、发布资源、发布社区讨论均成功。
- `git push` 的 pre-push CI parity 已通过。

## 六、当前边界

本次为 MVP 初版，已完成资源市场和社区的基础闭环，但以下能力仍属于后续增强：

- 市场资源审核机制。
- 资源版本管理。
- 真实算力调度、计费与订单管理。
- 模型和数据集安全扫描。
- 模型权重、数据集文件与 marketplace asset 的更深度绑定。
- 社区内容管理、置顶、举报、搜索排序。
- 下载量、使用量、评分等真实统计。

## 七、结论

本次交付完成了 WAVE-cloud 从“单用户资源管理”向“平台化资源共享”的第一步：用户可以浏览开源模型、算力、数据集和配置资源，也可以保存并发布自己的资源，同时通过讨论社区交流使用经验。该功能为后续模型市场、数据集市场、算力市场商业化和社区生态建设打下了基础。
