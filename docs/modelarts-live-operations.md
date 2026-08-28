# ModelArts live 联调手册

> 当前状态：create/status/log/stop 与 OBS 产物枚举已经接入；[PR #89](https://github.com/Ascend-Computing-Visual-Platform/WAVE-cloud/pull/89) 留存了一次真实 Huawei Cloud 账户验收记录。本文同时保存该证据与再次联调 Runbook；单次成功不代表生产容灾或所有地域、规格均已验证。

本项目在 `WAVE_COMPUTE_PROVIDER_MODE=live` 时使用后端身份签名调用 ModelArts。AK/SK 只从后端环境或云主机委托读取，不得进入前端、任务 JSON、数据库 payload、日志或 Git。

## 已有真实验收记录

PR #89 记录了以下脱敏结果：

- WAVE 会话：`59d243e8-0ddc-4dda-a40f-9266f2b70f9e`。
- ModelArts 作业：`84f6eea9-c421-4d9e-8c00-bb9b08daeb89`。
- 状态链：`queued -> running -> succeeded`；ModelArts 原始终态为 `Completed`。
- OBS 产物：`model.pt`、`result.csv`、`training.log`。
- 凭据只从后端环境读取，未写入前端、数据库 payload、日志或 Git。

该记录证明最小真实作业的创建、运行、日志与产物路径成功；停止接口的代码与测试已接入，后续仍应按下文在目标账户复验停止、资源回收和账单。

## 前置配置

```env
WAVE_COMPUTE_PROVIDER_MODE=live
HW_REGION=cn-north-4
HW_AK=
HW_SK=
MODELARTS_PROJECT_ID=
MODELARTS_ENDPOINT=https://modelarts.cn-north-4.myhuaweicloud.com
MODELARTS_FLAVOR_ID=
HUAWEI_OBS_ARTIFACT_BUCKET=
```

建议保留完整的 `https://`。为兼容已有部署，后端也接受
`modelarts.cn-north-4.myhuaweicloud.com` 形式的主机名，并会在签名请求前自动补全 HTTPS；其他协议会被判为无效配置。

运行环境二选一：

```env
# 方案 A：SWR 自定义镜像
HUAWEI_SWR_IMAGE=

# 方案 B：预置引擎与 OBS 代码
MODELARTS_ENGINE_ID=
HUAWEI_OBS_CODE_URI=obs://<bucket>/wave/code/smoke/
MODELARTS_BOOT_FILE=modelarts_smoke_train.py
```

可选配置：

- `MODELARTS_FLAVOR_MAP`
- `HUAWEI_MODELARTS_WORKSPACE_ID`
- `HUAWEI_MODELARTS_POOL_ID`
- `HUAWEI_OBS_DATA_BUCKET`

委托或 IAM 用户需要当前项目内训练作业创建、查询、停止、日志读取，以及代码和产物 OBS 桶访问权限。实际 action 名称以账户所在区域和 Huawei Cloud 官方文档为准。

## 调用链

1. 前端创建 Huawei 算力会话。
2. 后端把 `TaskSpec` 转成 ModelArts CreateTrainingJob 请求。
3. ModelArts 返回 job ID，后端写入 `ComputeSession.instance_id`。
4. 查询会话时，后端刷新远端状态和 worker 日志预览。
5. 作业输出到 `artifact_uri`，后端枚举 OBS 对象并写入 `training.artifacts`。
6. 停止操作向 ModelArts actions 接口发送 `terminate`。

日志接口在作业刚创建时可能暂时返回 404；后端按 best effort 处理，不应因此立即把任务判为失败。

## 最小烟雾训练

`tools/modelarts_smoke_train.py` 使用合成数据、单个 epoch 和小型 PyTorch MLP，只验证创建、运行、日志与 OBS 产物。预期产物：

- `result.csv`
- `model.pt`
- `training.log`

合成烟雾任务不能用于证明模型精度、性能或业务可用性。

## 验收步骤

1. 使用隔离测试项目和最低权限身份。
2. 确认 readiness 没有返回密钥，只列缺失配置。
3. 创建最小作业并记录 WAVE session ID 与 ModelArts job ID。
4. 在 WAVE 和云控制台同时确认 queued/running/终态。
5. 确认网页取得一段真实日志。
6. 确认 `training.artifacts` 至少列出一个 OBS 对象。
7. 调用停止并在云控制台确认作业终止。
8. 检查 OBS、训练作业和账单没有遗留运行资源。
9. 把 job ID、时间、区域、状态链和产物名脱敏后写入验收记录；不得记录 AK/SK、token 或签名请求头。

## 常见失败

| 现象 | 优先检查 |
|---|---|
| readiness 缺字段 | `MODELARTS_PROJECT_ID`、endpoint、flavor、运行环境和 OBS |
| create 401/403 | AK/SK、委托、项目 ID、区域与 IAM 权限 |
| flavor 不可用 | 账户实际 flavor ID、专属池和区域配额 |
| 镜像拉取失败 | SWR 区域、权限、标签和启动入口 |
| 日志 404 | 作业是否已创建 worker；短暂等待后重试 |
| 产物为空 | `artifact_uri`、OBS 权限和训练脚本输出目录 |
| stop 后仍计费 | 云控制台确认远端终态，不只看 WAVE 本地状态 |

## 官方参考

- [CreateTrainingJob](https://support.huaweicloud.com/intl/en-us/api-modelarts/CreateTrainingJob.html)
- [ShowTrainingJobLogsPreview](https://support.huaweicloud.com/intl/en-us/api-modelarts/ShowTrainingJobLogsPreview.html)
- [StopTrainingJob](https://support.huaweicloud.com/intl/en-us/api-modelarts/StopTrainingJob.html)
- [Huawei Cloud API 签名](https://support.huaweicloud.com/devg-apisign/api-sign-algorithm-002.html)

## Verify the flavor before a paid submission

ModelArts exposes the flavors available to the current IAM principal through
`GET /v2/{project_id}/training-job-flavors`. WAVE's signed client provides
`HuaweiModelArtsClient.list_training_job_flavors()` for this check. Treat the
returned list as account- and region-specific; a flavor present in static
configuration may still be rejected by its resource pool or user-group policy.

On 2026-08-26, `modelarts.p3.large.public.free` was rejected with
`ModelArts.2901` for the configured IAM user group, while the list endpoint
returned `modelarts.p3.large.public`. Do not silently replace a free flavor
with this paid flavor. After explicit one-job cost approval, the paid flavor
completed a real one-epoch YOLO run with the existing eight annotated images.
The sanitized acceptance IDs were WAVE job
`8a886f7b-f765-4644-8681-ab3dc4bb04be`, WAVE session
`164c003f-f91f-41de-a425-6cd04da03409`, and ModelArts job
`1a80be7b-fba6-46b0-8b6f-ce6df41e53bc`. The remote terminal phase was
`Completed` with a normal termination reason, fourteen OBS artifacts were
enumerated, and no active Huawei session remained. This one-job approval does
not authorize future paid submissions; restore the server's normal flavor
configuration after acceptance.

WAVE now performs this flavor-list check from Train Studio and again during
session creation. A selected A100 must resolve to an A100 flavor returned for
the current IAM principal, or to an explicit A100 entry in
`MODELARTS_FLAVOR_MAP` for an authorized private pool. A global V100 flavor is
never reused for A100. If the page marks A100 unavailable, grant the user's IAM
group access to the relevant A100 pool and refresh before submitting.
