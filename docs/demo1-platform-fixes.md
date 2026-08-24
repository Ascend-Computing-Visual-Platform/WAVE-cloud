# WAVE 平台 — Demo 训练改进总结

> **训练证据与修复记录**：本文保留五个已真实训练案例的指标、运行记录和对应平台修复，用于追溯工程证据；它不是项目级状态清单。最新总体完成度见 [project-progress.md](project-progress.md)，六场景当前交付口径见 [cross-disciplinary-6-demo-plan.md](cross-disciplinary-6-demo-plan.md)。

## 五案平台训练总览

| Demo | 任务 | 模型 | 核心指标 | 训练时长 | 状态 |
|---|---|---|---|---|---|
| 1 通信 RF 频谱 | 检测 | YOLO11n | mAP50 **0.934** | 44.8 min | ✅ 完整训练 |
| 2 医学 Kvasir-SEG | 分割 | YOLO11n-seg | mAP50 **0.995** | 6.0 min | ✅ 完整训练 |
| 3 交通 MOT17 | 检测+跟踪 | YOLO11n + ByteTrack | mAP50 0.561，163 稳定 ID | 11.8 min | ✅ 检测器训练+跟踪 runner |
| 4 化工管道腐蚀 | 分割 | YOLO11n-seg | mAP50 **0.747** | 1.6 min | ✅ 完整训练 |
| 5 集成电路 WM811K | 分类 | ResNet50 | val acc **0.754** | 2 min | ✅ 完整训练 |
| 6 反无人机 | 检测 | — | — | — | ⏸️ 数据集未提供 |

全部通过平台 API 创建训练任务、Training Agent 领取执行、产物（best.pt/best.onnx）回写模型库。

## Demo 1：RF 频谱检测（目标检测）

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

## Demo 5：WM811K 晶圆缺陷分类

| 指标 | 平台训练 |
|---|---|
| 任务 | 分类（ResNet50，ImageFolder） |
| 数据集 | 902 张，9 类（Center/Donut/Edge_Local/Edge_Ring/Local/Near_Full/None/Random/Scratch） |
| 划分 | train 630 / val 134 / test 138（70/15/15 分层） |
| 训练参数 | 40 epochs、batch 32、224×224、AdamW、lr 3e-4、seed 42 |
| 验证准确率 | **0.754**（val_accuracy） |
| 训练准确率 | 0.738 |
| 训练损失 | 0.729 |
| 训练时长 | ≈ 2 分钟 |
| 硬件 | RTX 5060 Laptop |

分类任务通过平台完整跑通（TrainStudio classify → ImageFolder 物化 → wave_train.py classify runner → ResNet50 训练）。过程中发现并修复了 2 个平台缺陷（见 Bug #11、#12）。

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

### 11. TaskSpec checkpoint 验证拒绝分类模型
- **文件：** `backend/app/schemas/task_spec.py`
- **问题：** checkpoint 校验正则只允许 YOLO 权重文件名，`resnet50` 等分类模型名被拒绝，导致分类任务在物化阶段直接失败
- **修复：** 新增 `resnet50|resnet18|alexnet|mobilenet` 匹配；分类任务 checkpoint 支持裸模型名

### 12. 分类数据集物化要求 local_path
- **文件：** `backend/app/services/autodl_project_training.py`（上游 #129 逻辑）
- **问题：** `prepare_autodl_training_dataset` 要求 TaskSpec 带 `dataset.local_path`，否则报 "Classification requires a server-accessible ImageFolder local_path"
- **修复：** 文档化该契约并在前端手册标注（分类任务必须在 TrainStudio 数据集步骤填写本地路径）；已在 Demo 5 实际验证

### 13. ONNX 导出缺 onnxscript
- **文件：** 依赖环境
- **问题：** torch 2.13 的 ONNX exporter 需要 `onnxscript`，缺失导致训练成功后导出失败
- **修复：** `pip install onnxscript`

### 14. 平台无分割训练能力（Demo 2/4 阻塞）
- **文件：** `tools/wave_train.py`、`backend/app/schemas/task_spec.py`、`backend/app/services/autodl_project_training.py`
- **问题：** `--task` 仅支持 detect/classify；checkpoint 校验拒绝 `-seg` 权重；数据集物化器只提取矩形框、忽略 `polygonlabels`
- **修复：**
  - `wave_train.py`：新增 `--task segment`；`normalize_model` 按任务自动补 `-seg` 后缀；分割指标按 `(M)` mask 前缀提取
  - `task_spec.py`：checkpoint 正则接受 `(?:-seg)?\.pt`
  - `autodl_project_training.py`：新增 `_polygon_shapes()` / `_yolo_seg_labels()` 多边形提取与 YOLO-seg 标签渲染；`prepare_autodl_yolo_dataset` 与派发器支持 segment

### 15. 前端无法导入多边形标注
- **文件：** `frontend/src/pages/Projects/upload/uploadAnnotationImport.ts`、`uploadBackend.ts`
- **问题：** 上传页只解析 YOLO 框标签，无法导入实例分割的多边形标签
- **修复：** `parseYoloAnnotationText` 识别 YOLO-seg 多边形行（`class x1 y1 x2 y2 …`）→ `polygonlabels`；`importedPayloadToAnnotationPayload` 输出 `polygons` 字段（flat points）；类型扩展 `ImportedAnnotationPolygonValue`

### 16. 训练环境缺依赖（filelock / python-dateutil / pyparsing）
- **问题：** 全新 venv 安装 torch/ultralytics 后缺失传递依赖，导入 ultralytics/matplotlib 直接崩溃
- **修复：** 补充安装 `filelock`、`python-dateutil`、`pyparsing`、`numpy`、`onnxscript`

## 训练结果

### Demo 4：管道腐蚀实例分割（平台训练）
| 指标 | 平台训练（80 epochs 完整） |
|---|---|
| 任务 | segment（YOLO11n-seg，COCO RLE → 平台 polygon 标注） |
| 数据集 | 109 张（110 原始），709 实例 → 多边形；train 76 / val 16 / test 17 |
| mAP50 | **0.747**（计划门槛 ≥ 0.60 ✅） |
| mAP50-95 | 0.398 |
| precision / recall | 1.0 / 0.572 |
| 训练时长 | 1.6 分钟 |
| ONNX | ✅ succeeded |
| 状态 | ✅ 完整 80 epochs 跑通（RLE→polygon→YOLO-seg→segment runner→ONNX） |

### Demo 2：Kvasir-SEG 息肉分割（平台训练）
| 指标 | 平台训练（60 epochs 完整） |
|---|---|
| 任务 | segment（YOLO11n-seg，mask 轮廓 → 平台 polygon 标注） |
| 数据集 | 1,000 张图像 + 1,000 张 mask → 1,000 多边形标注 |
| mAP50 | **0.995** |
| mAP50-95 | 0.551 |
| precision / recall | 1.0 / 0.965 |
| 训练时长 | 6.0 分钟 |
| ONNX | ✅ succeeded（11 MB） |
| 状态 | ✅ 完整 60 epochs 跑通 |

### Demo 3：MOT17 行人检测器（平台训练完成）
| 指标 | 平台训练（30 epochs 完整） |
|---|---|
| 任务 | detect（YOLO11n pedestrian detector，MOT 标签丢弃 track_id） |
| 数据集 | 5,316 帧（7 序列，序列级 split：5 train=3,741 / 2 val=1,575） |
| mAP50 | **0.561** |
| mAP50-95 | 0.313 |
| recall | 0.465 |
| 训练时长 | 11.8 分钟 |
| ONNX | ✅ succeeded |
| 状态 | ✅ 检测器训练跑通；ByteTrack 关联（track pipeline）仍为后续工作 |

## 测试结果
所有相关测试通过：
- `test_training_agent_worker.py`: 6/6 ✅
- `test_autodl_project_training.py`: 7/7 ✅
- `test_task_specs_api.py`: 13/13 ✅（含 ImageFolder 校验）
- `test_jobs_api.py`: 15/15 ✅
- 前端 `uploadAnnotationImport` / `uploadBackend` / `datasetAnnotationShapes`: 15/15 ✅
- 前端 `tsc --noEmit`: 通过 ✅
- 全量（本机）：621/621 通过（合并上游后重新验证）
