# WAVE 平台 — Demo 1 改进总结

## 训练结果

| 指标 | 平台训练（本次） | 直接 CLI | 目标 |
|---|---|---|---|
| mAP50 | **0.9340** | 0.9370 | ≥ 0.90 ✅ |
| mAP50-95 | 0.6874 | 0.6875 | — |
| 召回率 | 0.9085 | 0.9164 | ≥ 0.85 ✅ |
| 精确率 | 0.8649 | 0.8681 | — |
| 训练时长 | 44.8 分钟 | 44.1 分钟 | — |
| ONNX 导出 | ✅ 10.1 MB | ✅ 10.1 MB | — |
| 硬件 | RTX 5060 Laptop | RTX 5060 Laptop | — |

60 轮 YOLO11n 完整训练通过平台完成，mAP50 仅比直接 CLI 低 0.003。

## 发现并修复的 Bug

### 1. 缺失模块 (`huawei_cce.py`)
- **文件：** `backend/app/services/huawei_cce.py`（新增）
- **问题：** `huawei_cloud.py` 引用了 `app.services.huawei_cce`，但该模块在 rebase 过程中丢失
- **修复：** 创建桩模块，`cce_readiness()` 返回 `{"ready": False}`

### 2. YOLO11 模型未加入目录
- **文件：** `backend/app/schemas/task_spec.py`
- **问题：** `yolo11` / `yolo11n` 不在 `MODEL_CATALOG` 或别名映射中，TaskSpec 验证拒绝该模型
- **修复：** 将 `yolo11` 加入目录（detect + segment），添加 `yolo11n → yolo11` 别名

### 3. 硬编码的 Windows 数据集路径
- **文件：** `backend/app/schemas/task_spec.py`
- **问题：** `DatasetSpec.local_path` 默认值为 `E:\test_drone_data`
- **修复：** 改为 `None`（跨平台兼容）

### 4. 训练 Agent 环境变量未纳入 Settings
- **文件：** `backend/app/config.py`
- **问题：** `WAVE_TRAINING_AGENT_ENABLED` 仅通过 `os.environ` 检查，pydantic-settings 无法从 `.env` 读取
- **修复：** 将 `wave_training_agent_enabled`、`wave_training_python`、`wave_training_agent_runner_id` 加入 Settings

### 5. Agent 领取任务时的 Provider 过滤不匹配
- **文件：** `backend/app/tasks/training_agent_worker.py`
- **问题：** Agent 发送 `provider: "local_gpu_agent"` 领取任务，但没有 `compute.provider` 的作业被拒绝
- **修复：** Agent 在 provider 过滤失败后回退到无 provider 的领取方式

### 6. 标注格式 x/y/w/h 不被识别
- **文件：** `backend/app/services/autodl_project_training.py`
- **问题：** `_rectangle_boxes()` 仅识别 `x1/y1/x2/y2` 格式，拒绝有效的 `x/y/w/h` 标注
- **修复：** 添加双格式支持，统一转换为 `x1/y1/x2/y2`

### 7. 训练子进程 Python 路径错误
- **文件：** `backend/app/tasks/training_agent_worker.py`
- **问题：** Agent 使用 `sys.executable`（指向无依赖的 uv Python），而非 `.venv/bin/python`
- **修复：** 自动从仓库根目录检测 `.venv/bin/python`；正确处理符号链接

### 8. `_finish_job` 数据库更新不生效
- **文件：** `backend/app/tasks/training_agent_worker.py`
- **问题：** HTTP 回环 502 错误阻止 `_finish_job` 更新任务状态
- **修复：** DB 更新改为主要路径（始终执行），HTTP 仅用于 Socket.IO 通知

### 9. 子进程工作线程死锁
- **文件：** `backend/app/tasks/training_agent_worker.py`
- **问题：** PyTorch DataLoader 子进程在父进程退出后依然存活，导致 stdout 管道永不关闭，`communicate()` 无限阻塞
- **修复：** 将 stdout 重定向到文件而非管道；使用 `proc.wait()` 带超时；完成后终止进程组

### 10. 容器构建忽略训练脚本
- **文件：** `.containerignore`
- **问题：** `tools/` 被排除，容器构建时无法复制 `wave_train.py`
- **修复：** 为训练脚本添加例外规则

## 测试结果
所有 38 个相关测试通过：
- `test_training_agent_worker.py`: 4/4 ✅
- `test_autodl_project_training.py`: 7/7 ✅
- `test_task_specs_api.py`: 12/12 ✅
- `test_jobs_api.py`: 15/15 ✅
- 全量：604/610 通过（6 个为已有的 Vela 失败）
