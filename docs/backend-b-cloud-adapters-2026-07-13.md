# 后端 B 云服务适配器推进说明

> **历史快照（2026-07-13）**：本文只记录当时的 API 契约交付，后续真实实现已经推进。当前状态以 [backend-b-cloud.md](backend-b-cloud.md)、[cloud-compute-integration.md](cloud-compute-integration.md) 和 [project-progress.md](project-progress.md) 为准；不要继续把本文的“ModelArts 501”结论当成现状。

日期：2026-07-13
分支：`feature/backend-b-cloud-adapters`
负责人：后端 B（华为云全线对接：OBS / ModelArts / SWR / FunctionGraph）

## 背景

上一阶段已经完成 OBS 文件链路、checkpoint 列表查询、STS 安全契约和云集成状态接口。本次继续推进后端 B 任务，将 ModelArts、SWR、FunctionGraph 三条后续云服务链路补成可测试、可对接的 API 契约。

本次不伪造真实云调用结果，不下发 AK/SK，也不在接口中暴露任何密钥。所有真实 Huawei SDK / REST client 调用留给后续 PR 在具备账号、项目、委托、镜像仓库和网络环境后接入。

## 交付内容

| 模块 | 新增能力 | 当时状态 |
|------|----------|----------|
| ModelArts | 训练任务创建契约、任务列表占位 | 契约已固定，真实创建返回安全 `501` |
| SWR | 镜像 endpoint / namespace / repository / tag 元数据 | 可返回镜像 URI 模板，方便训练配置引用 |
| FunctionGraph | 训练事件异步触发契约 | 契约已固定，真实触发返回安全 `501` |
| Cloud Status | readiness 信息扩展 | 增补 adapter、supported actions、image URI template |

## 新增接口

前缀：`/api/deploy/cloud`

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/modelarts/jobs` | 返回 ModelArts 适配器状态和空任务列表占位 |
| POST | `/modelarts/jobs` | 接收训练任务创建参数，返回安全 `501` 和契约详情 |
| GET | `/swr/images` | 返回 SWR 镜像元数据，支持 `repository`、`tag` 查询参数 |
| POST | `/functiongraph/triggers` | 接收训练事件触发参数，返回安全 `501` 和契约详情 |

## 契约示例

ModelArts 创建训练任务请求：

```json
{
  "job_id": "job-123",
  "name": "wave-smoke-train",
  "image_uri": "swr.cn/test/wave:latest",
  "code_dir": "obs://wave/jobs/job-123/code/",
  "boot_file": "train.py",
  "obs_output_dir": "obs://wave/jobs/job-123/output/",
  "spec_id": "modelarts.spec.gpu"
}
```

FunctionGraph 触发事件请求：

```json
{
  "event_type": "training.completed",
  "job_id": "job-123",
  "payload": {
    "checkpoint": "local://wave/jobs/job-123/latest.pth"
  }
}
```

SWR 镜像元数据查询：

```text
GET /api/deploy/cloud/swr/images?repository=wave-trainer&tag=v1
```

## 当时验证

```bash
python -m pytest backend/tests/test_huawei_cloud.py
pre-commit run --files <changed files>
docker compose config
docker compose build --build-arg PYTHON_IMAGE=docker.m.daocloud.io/library/python:3.12-slim-bookworm api
docker compose up -d --no-build api
curl http://127.0.0.1:5000/health
docker compose down
```

## 当时后续任务

- 接入真实 ModelArts job create / get / list API。
- 将 `TrainingJob` 云端状态与 ModelArts job lifecycle 同步。
- 将 SWR 镜像 metadata 与训练任务 image_uri 绑定。
- 接入 FunctionGraph 异步调用，用于训练完成、checkpoint 到达、部署触发等事件。
- 与真实 IAM 委托 / STS 权限模型打通，避免 Agent 和前端持有 AK/SK。
