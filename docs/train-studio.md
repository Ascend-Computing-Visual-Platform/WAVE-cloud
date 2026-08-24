# Train Studio

> 当前状态：Detect / Segment / Classify 已有真实平台训练证据；Tracking 通过独立 runner 组合。本文描述真实训练链和边界，不把 UI 选项数量等同于执行能力。

## 1. 统一训练链

```text
项目
→ 数据集/标注
→ 固定版本或训练数据物化
→ Train Studio 参数
→ TaskSpec
→ TrainingJob
→ 本地 Training Agent 或云 Provider
→ 日志/指标/终态
→ 权重/ONNX 等 artifact
→ 项目模型库
```

关键要求：页面参数、TaskSpec、runner 命令、训练日志和 artifact metadata 必须保持一致，不能静默回退到示例数据或默认模型。

## 2. 当前平台自有任务类型

`tools/wave_train.py` 当前明确支持：

| Task | 典型输入 | 当前验证 |
|---|---|---|
| `detect` | YOLO boxes | RF、MOT17 等已训练 |
| `segment` | polygon / mask 转 YOLO-seg | Kvasir-SEG、管道腐蚀已训练 |
| `classify` | ImageFolder | WM811K 已训练 |

Tracking 不属于 `wave_train.py` 的第四种训练 task；当前通过检测模型 + `tools/wave_track.py`/关联逻辑组成运行链。

## 3. 五个真实平台训练记录

详细指标见 [demo1-platform-fixes.md](demo1-platform-fixes.md)。当前可用作比赛证据的最小汇总：

| 场景 | Task | 结果 |
|---|---|---:|
| 2.4 GHz RF 频谱 | detect / YOLO11n | mAP50 0.934 |
| Kvasir-SEG | segment / YOLO11n-seg | mask mAP50 0.995 |
| MOT17 | detect + tracking runner | detector mAP50 0.561 |
| 管道腐蚀 | segment / YOLO11n-seg | mask mAP50 0.747 |
| WM811K | classify / ResNet50 | val accuracy 0.754 |

这些记录证明平台可承接多任务训练，不代表所有模型和所有数据格式都自动兼容。

## 4. 数据输入契约

### Detect

平台会把可识别的矩形标注物化为 YOLO 数据；已支持常见 `x1/y1/x2/y2` 与 `x/y/w/h` 语义转换。

### Segment

平台已增加 polygon 处理和 YOLO-seg 标签物化；前端也可导入 YOLO-seg 多边形。COCO RLE/Mask 需要先形成可用轮廓/多边形；具体转换质量仍应检查。

### Classify

分类训练使用 ImageFolder 语义。数据集必须能在执行训练的位置被 server/runner 访问；不要把浏览器本地文件路径误当作云端可见路径。

## 5. 本地 Training Agent

真实 worker：

`backend/app/tasks/training_agent_worker.py`

职责：

1. 领取 queued Job。
2. 物化/确认训练数据。
3. 选择训练 Python。
4. 拉起 `tools/wave_train.py`。
5. 回传日志、指标、状态。
6. 记录 artifact/模型结果。
7. 处理子进程退出和进程组清理。

配置：

```dotenv
JOB_AGENT_SECRET=...
WAVE_TRAINING_AGENT_ENABLED=true
WAVE_TRAINING_PYTHON=...
WAVE_TRAINING_AGENT_RUNNER_ID=...
```

边界：当前 worker 可完成真实训练，但还不是带持久租约、重试/恢复、跨 Worker 协调、资源隔离的生产级任务队列。

## 6. AutoDL

AutoDL 已有真实最小闭环：

- 查询资源/余额相关信息。
- 创建实例。
- 训练。
- 读取状态/日志。
- 同步 artifact。
- 关机/释放。

仍需生产加固：幂等、失败补偿、资源泄漏防护、真实账单对账、长期稳定性。

详见 [cloud-compute-integration.md](cloud-compute-integration.md)。

## 7. 华为 ModelArts

已验证的最小链：

- 作业创建。
- status/log。
- stop。
- OBS 输入/产物。
- BSS 余额相关能力。

平台允许用户配置自己的华为账号凭据；凭据必须服务端加密持久化，不能写入 TaskSpec 或前端状态。

详见 [modelarts-live-operations.md](modelarts-live-operations.md)。

## 8. 阿里云 PAI

当前只有 Adapter/配置/控制面准备，没有和 AutoDL/ModelArts 同等级的真实账号端到端验收。

因此 PAI 的正确状态是：**未闭环**。

关闭标准至少包括：create → status/log → stop → OSS artifact → 资源释放 → 失败场景。

## 9. 停止与状态

训练状态必须以 WAVE Job 和 Provider/runner 真实状态为准，不能只依赖前端动画或单个缓存字段。

对云任务：

- WAVE 状态与 Provider 状态可能短暂不一致。
- stop 应具有明确的 Provider 响应和最终同步。
- artifact 只有在实际存在且校验通过后才能标为可用。

## 10. 导出与模型产物

当前 Demo 训练已验证多次 ONNX 导出。模型导出成功只表示产生了对应文件；是否能部署还需要目标 runtime 实际加载。

当前最完整的在线部署链是 CPU ONNX Runtime，见 [model-serving.md](model-serving.md)。

## 11. 用户操作入口

用户视角可参考 [training-frontend-walkthrough.md](training-frontend-walkthrough.md)，但页面步骤和按钮以当前前端代码为准。

最小真实验收建议：

1. 导入带标注的数据。
2. 创建固定训练版本。
3. 在 Train Studio 选择 task/model/参数。
4. 提交真实 Job。
5. 观察真实日志增长。
6. 等待终态。
7. 核对指标。
8. 确认 best weight / ONNX 等 artifact 可下载或进入模型库。
9. 用该 artifact 做一次固定输入推理。

只有做到第 9 步，才接近“训练→模型→推理”的完整演示闭环。
