# Train Studio

本文说明项目训练页的当前控制面、实际执行路径和验收边界。项目级状态见 [project-progress.md](project-progress.md)，云供应商细节见 [cloud-compute-integration.md](cloud-compute-integration.md)。

## 当前能力

Train Studio 可以：

- 选择任务、模型、数据集、epoch、batch、图像尺寸和优化参数。
- 创建 `TrainingJob`，查看状态、日志和指标。
- 使用 Agent API 领取任务并回写执行结果。
- 在满足开关和配置时，由本地 Training Agent 自动启动 `tools/wave_train.py`。
- 为 AutoDL、ModelArts 等创建算力会话，并在支持的供应商上查询远端状态。

页面能创建任务不代表所选后端一定真实执行。每条执行路径必须单独确认。

## 任务规格

前端把训练选择写入任务配置和 `TaskSpec`。供应商和 runner 应从同一规格生成：

- 任务类型和模型。
- 数据集 ID、格式和路径。
- epoch、batch、imgsz、优化器、学习率。
- 芯片、镜像、时长和产物目录。

当前本地 worker 直接读取 `TrainingJob.config_json` 顶层字段，而部分 Train Studio 数据仍可能嵌套在 `task_spec` 中。字段没有对齐时会回退到 `coco8.yaml` 和默认参数，因此在补齐映射测试前，不能把“任务创建成功”当作“按页面配置训练成功”。

## 本地训练

### 手工 Agent 回写

```bash
export JOB_AGENT_SECRET=<secret>
python backend/scripts/agent_ingest_demo.py --steps 5
```

该脚本演示 claim、日志、指标和 finish，不执行真实模型训练。

### 自动 Training Agent

```env
JOB_AGENT_SECRET=<secret>
WAVE_TRAINING_AGENT_ENABLED=true
```

后端生命周期会启动 `training_agent_worker.py`。worker 领取 `mode=local` 的任务，启动 `tools/wave_train.py`，解析 stdout 中的指标并回写任务。

已知限制：

- 进程内线程和子进程无法在后端重启后恢复。
- 取消、重试、租约、去重和资源隔离未完整实现。
- 任务规格嵌套映射需要补齐。
- 没有统一 GPU 调度与并发配额。

## AutoDL

真实项目训练需同时满足：

```env
WAVE_COMPUTE_PROVIDER_MODE=live
AUTODL_ENABLE_REAL_CREATE=true
AUTODL_PROJECT_TRAINING_ENABLED=true
AUTODL_TOKEN=<token>
AUTODL_IMAGE_UUID=<image-id>
```

后端会导出项目 YOLO 数据、创建实例、等待 SSH、上传数据、启动训练、回写日志和下载产物。训练后默认关机，释放实例必须由用户确认。

这条链路已有一次真实 RTX 4090 验收记录，但后台训练仍是 FastAPI 进程内任务。真实库存、单价和最终费用以 AutoDL 返回值与账单为准。

## ModelArts

ModelArts 适配器已实现 create/status/log/stop，并可在会话刷新时列出 OBS 产物。当前仓库只有代码和测试证据，没有脱敏的真实账户验收记录。

在完成真实 create/status/log/stop/OBS 验收前，页面应显示“已接入，待账户验收”，不能显示“已验证可用”。联调步骤见 [modelarts-live-operations.md](modelarts-live-operations.md)。

## Alibaba PAI

`dev` 中存在实验性适配器，但配置仍混用 Huawei/ModelArts 字段。后续修复位于未合并功能分支。当前禁止将 PAI 选项用于真实付费任务，也不能把 readiness 或 payload 预览写成真实作业成功。

## 状态与停止

本地任务和算力会话是不同对象：

- `TrainingJob`：描述训练任务及日志、指标和结果。
- `ComputeSession`：描述云实例或托管训练作业及供应商 ID、状态和费用信息。

对托管供应商查询会话时，后端可能刷新远端状态、日志和产物。不同操作也必须区分：

- `stop`：停止训练作业。
- `power_off`：关闭实例并停止主要 GPU 计费。
- `release`：删除/释放实例，通常不可恢复。

页面不得把 WAVE 本地状态更新等同于供应商资源已经回收。

## 最小验收

### 本地 worker

1. 创建带固定参数和数据集的本地任务。
2. 确认 worker 领取的是目标任务。
3. 确认 runner 实际参数与页面一致，而不是默认 `coco8`。
4. 确认日志、指标和最终状态进入网页。
5. 验证失败、取消和后端重启后的行为。

### 云供应商

1. readiness 不返回任何密钥。
2. 创建前显示供应商、SKU、时长和费用风险。
3. 记录真实远端 job/instance ID。
4. 能查询远端状态和日志。
5. 产物能回写或枚举。
6. stop/power_off/release 后在供应商控制台确认资源已停止计费。
7. 留存脱敏验收记录，并明确测试数据不代表模型精度。
