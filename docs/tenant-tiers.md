# 租户分级（Standard / Business）

## Scope

- **覆盖**：SaaS 两档租户模型、数据表、策略网关、HTTP 语义、API、前端 402 引导、实施步骤与后续项。
- **不覆盖**：Job 执行层、Copilot RAG、正式涉密私有化交付（见 [architecture-overview.md](architecture-overview.md)）。

## Key paths

| 路径 | 用途 |
|------|------|
| `backend/app/db_models.py` | `Workspace.plan_tier`、`WorkspaceTierConfig` |
| `backend/app/services/workspace_tier.py` | `TierGateway`、tier 默认值、升级/降级 |
| `backend/app/services/tier_errors.py` | `TierRequiredError` (402)、`FeatureNotEnabledError` (403) |
| `backend/app/routers/workspaces.py` | `/tier` API |
| `backend/app/db_migrate.py` | `ensure_tier_schema` 存量迁移 |
| `frontend/src/api/client.ts` | 402 → 升级 Modal |
| `frontend/src/components/shell/UpgradePromptDialog.tsx` | 升级引导 |

## When to read

- 扩展 Business 能力（审计、STS、confidential）前。
- 排查 402/403/409 响应或 Copilot LLM 策略时。

---

## 两档定位

| 档位 | 用户 | 默认能力 |
|------|------|----------|
| **standard** | 个人、开源/科研 | 外部 LLM Copilot（ToS）；基础 RBAC |
| **business** | 企业、商业数据 | 策略默认 `local` LLM、审计和 OBS STS 标志；具体审计/STS 执行仍需实现 |

**正式涉密（政务/军工）**：不进入 SaaS 第三档；交付 **私有化 WAVE 实例**（独立 DB、OBS、内网 LLM）。

---

## 数据模型

### `workspaces.plan_tier`

- 类型：`standard` \| `business`
- 默认：`standard`
- 启动时 `ensure_tier_schema` 为旧库 `ALTER TABLE` 补列

### `workspace_tier_config`（1:1）

| 字段 | Standard 默认 | Business 默认 |
|------|---------------|---------------|
| `copilot_llm_provider` | `external` | `local` |
| `audit_log_enabled` | `false` | `true` |
| `obs_sts_enabled` | `false` | `true` |
| `byok_kms_key_id` | `null` | `null`（可选配置） |
| `dedicated_queue_enabled` | `false` | `false` |

---

## 策略网关 `TierGateway`

[`workspace_tier.py`](../backend/app/services/workspace_tier.py) 提供两层检查：

1. **`require_tier(workspace, tier)`** → 402 `TIER_REQUIRED`
2. **`require_feature(workspace, feature)`** → 403 `FEATURE_NOT_ENABLED`

Feature 键：`byok`、`audit_export`、`obs_sts`、`dedicated_queue`。

**LLM 策略** `get_llm_policy(workspace, sensitivity)`：

- `confidential` 资源：仅 Business，且 `allow_external=false`
- Business：按 `copilot_llm_provider`
- Standard：默认 `external` + ToS

---

## HTTP 语义

| 场景 | 状态码 | `code` |
|------|--------|--------|
| tier 不足 | 402 | `TIER_REQUIRED` |
| feature 未启用 | 403 | `FEATURE_NOT_ENABLED` |
| 降级冲突 | 409 | `TIER_DOWNGRADE_BLOCKED` |

402 响应体示例：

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

---

## API

| 方法 | 路径 | 权限 | 说明 |
|------|------|------|------|
| GET | `/api/workspaces/{slug}/tier` | 成员 | 档位 + 配置 + `upgrade_url` |
| PATCH | `/api/workspaces/{slug}/tier` | admin | `{ "plan_tier": "standard"\|"business" }` |
| PATCH | `/api/workspaces/{slug}/tier/config` | admin | Business 专属配置项 |

工作区列表/详情响应含 `plan_tier` 字段。

---

## 降级规则（Business → Standard）

| 阻塞项 | 行为 |
|--------|------|
| `byok_kms_key_id` 已设置 | 409，须先解绑 |
| `dedicated_queue_enabled` | 409，须先关闭 |

---

## 前端

- 全局 axios 拦截 402 → [`UpgradePromptDialog`](../frontend/src/components/shell/UpgradePromptDialog.tsx)
- API：[`getWorkspaceTier` / `patchWorkspaceTier`](../frontend/src/api/workspaces.ts)
- `PlanBillingTab` 已接档位查询/切换、方案说明和预付额度 UI；购买与账单入口仍禁用。

---

## 实施进度

| Step | 内容 | 状态 |
|------|------|------|
| 1 | Schema + migration + tier API | 已完成 |
| 2 | TierGateway + 402/403 handlers + Upgrade Modal | 已完成 |
| 3a | AuditLog append-only | 待做 |
| 3b | OBS STS 签发 | 部分完成：契约端点存在，但返回 501，未签发真实凭据 |
| 4 | Copilot Consent + confidential 三执行点 | 部分完成：TierGateway 有策略返回，执行点/UI 未闭环 |
| 5 | sensitivity 标签 UI + 降级 checklist | 待做 |
| 6 | PlanBillingTab 改版 | 部分完成：档位切换与展示可用，支付/账单未接 |

**并行前提 W1**：核心资源 `workspace_id` 贯通（Dataset/Job/Model 等）—— Business 全资源隔离依赖此项。

---

## 测试

**后端（tier 服务与 API）**

```bash
python -m pytest backend/tests/test_workspace_tier_api.py backend/tests/test_workspace_tier.py backend/tests/test_tier_schema_migrate.py -q
cd backend && pytest tests/ --cov=app --cov-report=term-missing
```

**前端（402 升级链路与相关 lib）**

```bash
cd frontend && npm run test:coverage
```

相关用例：`tests/tierUpgradeStore.test.ts`、`tests/client.test.ts`（`extractTierRequiredPayload`）、`tests/UpgradePromptDialog.test.tsx`。
