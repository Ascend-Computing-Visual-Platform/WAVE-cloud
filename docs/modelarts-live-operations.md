# ModelArts 实时训练链路

本项目的 `huawei_cloud` 算力供应商在 `WAVE_COMPUTE_PROVIDER_MODE=live` 时，使用后端 AK/SK 签名调用 Huawei Cloud ModelArts。凭证只从后端环境变量或华为云 ECS 委托读取，绝不进入前端、任务 JSON、日志或 Git。

## 链路

1. 前端创建算力会话，后端把 `TaskSpec` 转成 ModelArts `CreateTrainingJob` 请求。
2. ModelArts 返回 `metadata.id`，后端保存为 `ComputeSession.instance_id`。
3. 前端轮询会话详情，后端查询 `status.phase`，并读取 `worker-0` 日志预览。
4. ModelArts 将 `algorithm.outputs` 指定的输出目录回写到 OBS，后端按 `artifact_uri` 列出对象并写入会话的 `training.artifacts`。
5. 关闭操作调用 ModelArts `actions` 接口，动作值为 `terminate`。

## 运行环境

ModelArts 既支持 SWR 自定义镜像，也支持预置引擎加 OBS 代码目录。后一种方式适合轻量联调，不需要把镜像推送到 SWR：

```env
WAVE_COMPUTE_PROVIDER_MODE=live
HW_REGION=cn-north-4
MODELARTS_PROJECT_ID=<华为云项目 ID>
MODELARTS_ENDPOINT=https://modelarts.cn-north-4.myhuaweicloud.com
MODELARTS_FLAVOR_ID=<账户实际可用的 flavor_id>
HUAWEI_OBS_DATA_BUCKET=<数据桶>
HUAWEI_OBS_ARTIFACT_BUCKET=<产物桶>
MODELARTS_ENGINE_ID=<ModelArts 预置引擎 ID>
HUAWEI_OBS_CODE_URI=obs://<数据桶>/wave/code/smoke/
MODELARTS_BOOT_FILE=modelarts_smoke_train.py
```

供应商就绪检查将 `HUAWEI_SWR_IMAGE`，或
`MODELARTS_ENGINE_ID` 加 `HUAWEI_OBS_CODE_URI`，视为二选一的运行环境。
使用预置引擎时不需要额外配置 SWR 镜像。网页轮询 ComputeSession 后，日志写入
`training.log_tail`，OBS 文件以 `name` 和 `path` 写入 `training.artifacts`，供训练页直接展示。

`HW_AK` 和 `HW_SK` 仅注入后端进程环境。不要把真实值写入 `.env.example`、前端变量、截图或提交记录。

委托或 IAM 用户至少需要允许当前项目中的 `modelarts:trainJob:create`、
`modelarts:trainJob:get` 和训练任务终止动作权限，并允许访问代码 OBS 桶和产物 OBS 桶。
`modelarts:trainJob:logExport` 只在启用 ModelArts 日志导出到 OBS 时需要；本项目默认不依赖该权限，网页日志使用日志预览接口。

## 接口行为

- 创建：`POST /v2/{project_id}/training-jobs`
- 状态：`GET /v2/{project_id}/training-jobs/{job_id}`
- 日志预览：`GET /v2/{project_id}/training-jobs/{job_id}/tasks/{task_id}/logs/preview`
- 日志 URL：`GET /v2/{project_id}/training-jobs/{job_id}/tasks/{task_id}/logs/url`
- 终止：`POST /v2/{project_id}/training-jobs/{job_id}/actions`，请求体 `{"action_type":"terminate"}`

状态映射为 WAVE 的 `queued/running/succeeded/failed/stopped`。ModelArts 任务刚创建时日志接口可能暂时返回 404，后端把日志作为 best effort，不会因此把任务误判为失败。

## 轻量验证

`tools/modelarts_smoke_train.py` 使用合成数据、单个 epoch 和 PyTorch 小型 MLP，只验证 ModelArts 创建、运行、日志和 OBS 产物回写。成功产物包括 `result.csv`、`model.pt` 和 `training.log`。验证结束后应在网页点击关闭，确认 ModelArts 进入终止状态，并在华为云控制台确认没有运行中的作业。

## 官方依据

- [CreateTrainingJob](https://support.huaweicloud.com/intl/en-us/api-modelarts/CreateTrainingJob.html)
- [ShowTrainingJobLogsPreview](https://support.huaweicloud.com/intl/en-us/api-modelarts/ShowTrainingJobLogsPreview.html)
- [StopTrainingJob](https://support.huaweicloud.com/intl/en-us/api-modelarts/StopTrainingJob.html)
- [Huawei Cloud API signature](https://support.huaweicloud.com/devg-apisign/api-sign-algorithm-002.html)
