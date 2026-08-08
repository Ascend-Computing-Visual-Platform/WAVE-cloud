# 租户分级（Standard / Business）

本文说明 WAVE-cloud 的两档 SaaS 租户模型、策略网关、HTTP 语义和当前实现边界。项目级完成状态统一见 [project-progress.md](project-progress.md)。

## 范围与关键路径

| 路径 | 用途 |
|---|---|
| `backend/app/models/workspace.py` | `Workspace.plan_tier`、`WorkspaceTierConfig` 完整字段定义 |
| `backend/app/services/workspace_tier.py` | 默认值、升级/降级、`TierGateway` |
| `backend/app/services/tier_errors.py` | 402 / 403 / 409 领域异常 |
| `backend/app/routers/workspaces.py` | `/tier` 与 `/tier/config` API |
| `backend/app/schemas/workspace_tier.py` | 档位与配置请求模型 |
| `backend/app/db_migrate.py` | `ensure_tier_schema` 存量数据库迁移 |
| `frontend/src/api/client.ts` | 402 全局拦截 |
| `frontend/src/components/shell/UpgradePromptDialog.tsx` | 升级引导 |
| `frontend/src/pages/WorkspaceSettings/PlanBillingTab.tsx` | 档位展示与切换 UI |

本文不覆盖训练执行、正式支付、完整审计系统和涉密私有化部署。

## 两档定位

| 档位 | 目标用户 | 当前默认策略 |
|---|---|---|
| `standard` | 个人、开源和科研用户 | 外部 LLM 策略、基础 RBAC |
| `business` | 企业和商业数据场景 | 本地 LLM 策略、审计与 OBS STS 功能标志 |

正式涉密场景不作为 SaaS 第三档处理，应交付独立数据库、对象存储和内网 LLM 的私有化 WAVE 实例。

## 数据模型

### `workspaces.plan_tier`

- 取值：`standard` 或 `business`。
- 默认值：`standard`。
- `ensure_tier_schema` 会为旧数据库补列并回填默认值。

### `workspace_tier_config`

该表与 Workspace 为 1:1 关系。

| 字段 | Standard 默认 | Business 默认 | 当前作用 |
|---|---:|---:|---|
| `copilot_llm_provider` | `external` | `local` | 返回 Copilot LLM 策略；执行点尚未完全闭环 |
| `audit_log_enabled` | `false` | `true` | 审计能力开关 |
| `audit_log_retention_days` | `90` | `90` | 审计保留期策略 |
| `audit_log_immutable` | `true` | `true` | 不可变审计策略标志 |
| `obs_sts_enabled` | `false` | `true` | OBS 临时访问功能标志；当前实现为用户级 authenticated proxy，不向客户端签发 AK/SK |
| `obs_sts_token_ttl_seconds` | `900` | `900` | 目标 STS 有效期，单位秒 |
| `byok_kms_key_id` | `null` | `null` | 可选 BYOK 绑定标识 |
| `dedicated_queue_enabled` | `false` | `false` | 专属队列标志；执行层尚未实现 |

这些字段是数据库和策略网关的当前契约。配置标志为 `true` 不等于对应审计、STS、BYOK 或专属队列链路已经完成。

切换档位时，`set_workspace_tier()` 会重新应用该档位默认值。因此从 Business 降级到 Standard 后，Business 配置不会继续保留。

## 策略网关

`TierGateway` 提供以下检查：

| 方法 | 行为 |
|---|---|
| `require_tier(workspace, tier)` | 档位不足时抛出 402 `TIER_REQUIRED` |
| `require_feature(workspace, feature)` | 功能未启用时抛出 403 `FEATURE_NOT_ENABLED` |
| `get_llm_policy(workspace, sensitivity)` | 返回 LLM provider、是否允许外部调用及 ToS 要求 |
| `get_audit_config(workspace)` | 返回审计启用、保留期、不可变和可导出策略 |

可检查的 feature 键：

- `byok`
- `audit_export`
- `obs_sts`
- `dedicated_queue`

其中 `audit_export` 当前只检查 `audit_log_enabled`，并不代表审计导出 API 已经实现。

### LLM 策略

- `confidential`：必须为 Business，并强制 `local`、`allow_external=false`。
- Business 非涉密资源：按 `copilot_llm_provider` 返回策略。
- Standard：默认 `external`、允许外部调用，并要求 ToS consent。

当前策略函数存在，但 sensitivity 标签、Consent UI 和所有执行点尚未完整接入。

## HTTP 语义

| 场景 | HTTP 状态码 | `code` |
|---|---:|---|
| 档位不足 | 402 | `TIER_REQUIRED` |
| 功能未启用 | 403 | `FEATURE_NOT_ENABLED` |
| 降级存在阻塞项 | 409 | `TIER_DOWNGRADE_BLOCKED` |

402 示例：

```json
{
  "ok": false,
  "error": "tier_required",
  "code": "TIER_REQUIRED",
  "data": {
    "required": "business",
    "current": "standard",
    "upgrade_url": "/workspace-settings/plan?upgrade=business&workspace=my-ws"
  }
}
```

## API

表中使用兼容前缀 `/api`；相同端点也挂载在 `/api/v1`，新客户端优先使用版本化前缀。

| 方法 | 路径 | 权限 | 说明 |
|---|---|---|---|
| GET | `/api/workspaces/{slug}/tier` | 工作区成员 | 返回档位、完整配置和 `upgrade_url` |
| PATCH | `/api/workspaces/{slug}/tier` | admin | 切换 `standard` / `business` |
| PATCH | `/api/workspaces/{slug}/tier/config` | admin，且必须为 Business | 更新允许的 Business 配置 |

工作区列表和详情响应包含 `plan_tier`。

## 降级规则

Business 降级到 Standard 前会检查：

| 阻塞项 | 行为 |
|---|---|
| `byok_kms_key_id` 已设置 | 返回 409，需先解绑 |
| `dedicated_queue_enabled=true` | 返回 409，需先关闭 |

`audit_log_enabled` 和 `obs_sts_enabled` 不阻塞降级；降级时会被重置为 Standard 默认值。

## 前端状态

- Axios 全局拦截器会把 402 转换为 `UpgradePromptDialog`。
- `PlanBillingTab` 已接档位查询、切换、方案说明和模拟预付额度展示。
- 正式购买、账单、支付、发票和订阅生命周期尚未接入。
- sensitivity 标签、Business 配置编辑和完整降级检查 UI 尚未闭环。

## 当前实现边界

| 能力 | 状态 |
|---|---|
| Schema、迁移和 tier API | 已实现 |
| `TierGateway` 与 402/403/409 异常 | 已实现 |
| 前端 402 升级引导 | 已实现 |
| PlanBillingTab 档位展示与切换 | 部分实现；支付和账单未接 |
| 审计日志策略字段 | 已实现 |
| append-only 审计记录与导出 | 未实现 |
| OBS 临时访问配置和契约端点 | 已实现用户级 authenticated proxy、Job 归属检查、路径隔离和大小限制；不提供客户端 STS |
| Copilot confidential 策略 | 部分实现；策略函数存在，执行点和 UI 未闭环 |
| BYOK 与专属队列执行层 | 未实现 |

Business 的完整资源隔离还依赖 Dataset、Job、Model 等核心资源持续以 `workspace_id` 作为授权边界，不能仅依赖档位字段。

## 测试

```bash
python -m pytest \
  backend/tests/test_workspace_tier_api.py \
  backend/tests/test_workspace_tier.py \
  backend/tests/test_tier_schema_migrate.py -q

cd frontend
npm run test:coverage
```

相关前端用例包括 `tierUpgradeStore.test.ts`、`client.test.ts` 和 `UpgradePromptDialog.test.tsx`。
