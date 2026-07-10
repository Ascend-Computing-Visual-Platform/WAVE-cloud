# 后端 B：华为云接入状态与交付记录

## Scope

- **覆盖**：OBS 配置、文件上传链路、云服务 readiness、checkpoint 列表、STS 契约，以及 ModelArts / SWR / FunctionGraph 边界。
- **不覆盖**：通用后端 API、认证细节、前端页面实现；见 [backend.md](backend.md)、[integrations.md](integrations.md)。

## 当前状态

| 能力 | 状态 | 边界 |
|---|---|---|
| OBS / 本地文件双模式 | 已实现 | 三项 OBS 配置完整时直传，否则本地回退 |
| 云集成状态接口 | 已实现 | 只返回 readiness，不返回密钥 |
| checkpoint 列表 | 已实现 | OBS 或本地 fallback |
| STS | 部分实现 | 契约端点返回受限前缀和 TTL，但以 501 明确表示尚未签发凭据 |
| ModelArts / SWR / FunctionGraph | 设计中 | 只有配置与 readiness，没有真实作业/镜像/触发调用 |

真实训练 Provider 的统一规划见 [cloud-compute-integration.md](cloud-compute-integration.md)。

## 历史首轮交付

| 要求 | 当前落地 |
|------|----------|
| 开通华为云 OBS，记录开通步骤 | 本文「OBS 开通步骤」 |
| 写出文件上传接口骨架 | 已有 `POST /api/datasets/{id}/images` 与 `POST /api/models/upload`，自动走 OBS 或本地回退 |
| 基于 dev 新建 feature 分支 | `feature/backend-cloud-storage` |
| 提交前 pre-commit + Docker 自测 | 见 [development-and-ci.md](development-and-ci.md) 与根目录 `docker-compose.yml` |
| 保留 CodeArts / Agent 使用记录 | 本文「CodeArts 留档模板」 |

## 关键路径

| 路径 | 用途 |
|------|------|
| `backend/app/services/obs.py` | OBS URL 解析、预签名、直传 |
| `backend/app/storage_local.py` | OBS 未配置时的本地文件回退 |
| `backend/app/routers/datasets.py` | 数据集图片上传与预签名 |
| `backend/app/routers/models.py` | 模型文件上传与下载预签名 |
| `backend/app/services/huawei_cloud.py` | 后端 B 云集成状态汇总 |
| `backend/app/routers/deploy.py` | `/api/deploy/cloud/status` |
| `.env.example` | 华为云配置变量模板 |

## OBS 开通步骤

1. 登录华为云控制台，进入「对象存储服务 OBS」。
2. 创建私有桶，区域尽量与后端部署区域一致。
3. 在桶概览复制访问域名，填入 `OBS_URL`。
4. 创建 IAM 子用户或委托，仅授予该桶必要读写权限。
5. 创建访问密钥，分别填入本地 `.env` 的 `HW_AK`、`HW_SK`。
6. 保持桶策略私有；前端访问图片通过后端预签名 URL。
7. 若前端后续直传 OBS，再按需配置桶 CORS。

## 环境变量

```dotenv
HW_AK=
HW_SK=
OBS_URL=https://<bucket>.obs.<region>.myhuaweicloud.com

MODELARTS_PROJECT_ID=
MODELARTS_ENDPOINT=
SWR_ENDPOINT=
SWR_NAMESPACE=
FUNCTIONGRAPH_ENDPOINT=
FUNCTIONGRAPH_URN=
```

`HW_AK`、`HW_SK`、`OBS_URL` 三项均配置且 `OBS_URL` 可解析时，后端启用 OBS；否则文件保存在 `backend/data/files`。

## 文件上传链路

```mermaid
sequenceDiagram
    participant FE as Frontend
    participant API as FastAPI
    participant OBS as Huawei OBS
    participant FS as Local FS

    FE->>API: POST /api/datasets/{id}/images
    API->>API: new_storage_key("datasets/{id}", filename)
    alt OBS configured
        API->>OBS: put_object_bytes(storage_key, data)
    else OBS not configured
        API->>FS: write_local_file(storage_key, data)
    end
    API-->>FE: image_id + task_id
```

## 云集成状态接口

`GET /api/deploy/cloud/status`

- 认证：Bearer JWT。
- 用途：确认 OBS、ModelArts、SWR、FunctionGraph 的配置就绪情况。
- 安全：只返回布尔状态、桶名、必填变量名，不返回 AK/SK、token 或签名 URL。

响应示例：

```json
{
  "ok": true,
  "data": {
    "obs": {
      "configured": false,
      "bucket": null,
      "storage": "local",
      "required": ["HW_AK", "HW_SK", "OBS_URL"]
    },
    "modelarts": {
      "configured": false,
      "project_id_set": false,
      "endpoint_set": false,
      "required": ["MODELARTS_PROJECT_ID", "MODELARTS_ENDPOINT"]
    }
  }
}
```

## 后续能力状态

| 能力 | 状态 |
|---|---|
| IAM/STS 临时凭证，限制 OBS 前缀 | 契约已定义，真实签发待做 |
| `jobs/{id}/checkpoints` 列表与恢复元数据 | 已实现 |
| ModelArts 训练任务启动与状态查询 | 待做 |
| SWR 镜像 namespace/tag 管理 | 待做 |
| FunctionGraph 事件触发 | 待做 |

## 历史第三周交付：checkpoint 列表与 STS 契约

| 项目 | 落地 |
|----|------|
| Feature 分支 | `feature/backend-b-week3-cloud-checkpoints`，基于最新 `dev` |
| checkpoint 对象列表 | `GET /api/jobs/{job_id}/checkpoints`，按 `wave/jobs/{job_id}/checkpoints/` 汇总 OBS 对象；无 OBS 配置时走本地 fallback |
| STS 契约 | `POST /api/deploy/cloud/sts`，返回受限前缀、TTL、允许动作；当前明确 `501`，避免把 AK/SK 交给 Agent |
| 云状态 | `GET /api/deploy/cloud/status` 新增 `sts` readiness，不暴露任何密钥 |
| 验证 | `pytest backend/tests/test_jobs_api.py backend/tests/test_huawei_cloud.py backend/tests/test_obs_service.py backend/tests/test_storage_local.py` |

接口响应要点：

```json
{
  "ok": true,
  "data": {
    "job_id": "job-id",
    "prefix": "wave/jobs/job-id/checkpoints",
    "storage": "local",
    "checkpoints": [
      {
        "filename": "latest.pth",
        "storage_key": "wave/jobs/job-id/checkpoints/latest.pth",
        "uri": "local://wave/jobs/job-id/checkpoints/latest.pth",
        "size": 10,
        "is_latest": true
      }
    ]
  }
}
```

## CodeArts 留档模板

| 项 | 内容 |
|----|------|
| 日期 |  |
| 任务 | 例如：后端 B OBS 状态接口与文档 |
| 工具 | CodeArts / Codex / Cursor |
| Prompt | 粘贴核心提示词 |
| 生成文件 | 文件路径列表 |
| 人工修改 | 说明适配仓库架构的修改 |
| 验证 | pre-commit、pytest、Docker compose |
| 截图 | 群文档链接或截图文件名 |

通用分支、pre-commit 与 Docker 验证流程见 [development-and-ci.md](development-and-ci.md)，本文不再重复维护。
