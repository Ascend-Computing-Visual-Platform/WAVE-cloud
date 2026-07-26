# 用户数据管理交付说明

> **历史快照（2026-07-13）**：本文记录当时 PR 的交付范围和验证建议，不维护当前路由或功能状态。当前前后端入口以 [frontend.md](frontend.md)、[backend.md](backend.md) 和 [project-progress.md](project-progress.md) 为准。

日期：2026-07-13

分支：`feature/user-data-management`

## 任务范围

本次按任务截图补齐用户数据管理能力，重点覆盖：

- 用户只能查看和管理自己的数据集、模型、文件记录、市场草稿、帖子和回复管理入口。
- 不能通过修改 URL 或资源 ID 下载、修改、删除他人的私有数据。
- 用户可以新建、编辑、发布和删除自己的市场资源；市场资源创建后默认 `private` + `draft`，主动发布后才变为 `public` + `published`。
- 社区帖子和回复只能由作者本人或平台管理员修改、删除。
- 数据集图片、模型文件删除时，数据库记录、统一文件台账和本地实际文件同步删除。
- 存储接口保留本地/OBS 后端切换能力，业务路由只依赖统一文件服务。

## 后端实现

新增统一文件表：

- `resource_files`
- 字段记录：`owner_id`、`resource_type`、`resource_id`、`storage_backend`、`storage_key`、`filename`、`content_type`、`size_bytes`

新增服务：

- `app.services.resource_files.record_resource_file`
- `app.services.resource_files.list_resource_files`
- `app.services.resource_files.delete_resource_files`
- `app.services.resource_files.delete_storage_key`

新增或增强接口：

- `GET /api/resource-files`
- `DELETE /api/datasets/{dataset_id}`
- `DELETE /api/models/{model_id}`
- `DELETE /api/marketplace/assets/{asset_id}`
- `PATCH /api/marketplace/community/threads/{thread_id}`
- `DELETE /api/marketplace/community/threads/{thread_id}`
- `PATCH /api/marketplace/community/replies/{reply_id}`
- `DELETE /api/marketplace/community/replies/{reply_id}`

增强行为：

- 数据集图片上传后写入 `resource_files`。
- 模型上传后写入 `resource_files`。
- 数据集删除时同步删除图片、标注任务、文件台账和实际文件。
- 模型删除时同步删除模型记录、文件台账和实际文件。
- 收藏市场资源前校验资源是否对当前用户可见，避免收藏他人私有资源。

## 存储设计

当前默认使用本地文件存储：

- 业务层只记录 `storage_key`。
- 实际文件位于 `DATA_DIR` 下。
- 本地删除通过 `storage_local.delete_local_file()` 完成。

OBS 接入预留：

- `resource_files.storage_backend` 支持 `local` / `obs`。
- 删除入口统一走 `delete_storage_key()`。
- OBS 已预留 `obs.delete_object()`，后续只需配置并替换底层存储，不需要重写数据集、模型、市场和社区业务逻辑。

## 当时验证建议

```powershell
backend\.venv\Scripts\python.exe -m pytest backend/tests/test_datasets.py backend/tests/test_models.py backend/tests/test_marketplace.py
pre-commit run --files backend/app/models/resource_file.py backend/app/services/resource_files.py backend/app/routers/resource_files.py backend/app/routers/datasets.py backend/app/routers/models.py backend/app/routers/marketplace.py backend/app/services/dataset_bulk.py backend/tests/test_datasets.py backend/tests/test_models.py backend/tests/test_marketplace.py docs/user-data-management-2026-07-13.md
docker compose config
docker compose build --build-arg PYTHON_IMAGE=docker.m.daocloud.io/library/python:3.12-slim-bookworm api
docker compose up -d --no-build api
curl http://127.0.0.1:5000/health
docker compose down
```
