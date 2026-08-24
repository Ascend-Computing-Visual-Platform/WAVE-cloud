# WAVE 前端训练操作手册（用户视角）

> **操作参考，不是完成度事实源**：本文记录一条典型前端点击路径。TrainStudio 的当前能力、Provider 状态和已知限制以 [train-studio.md](train-studio.md)、[cloud-compute-integration.md](cloud-compute-integration.md) 和 [project-progress.md](project-progress.md) 为准；页面文字/步骤数如与当前代码冲突，以当前 UI 为准。

> 环境：`http://localhost:5173`（前端）+ `http://localhost:5000`（后端）+ 本地 Training Agent。
> 本手册回答："用户在前端点哪些按钮，能完成一次像 Demo 这样的训练？"
> 核对日期：2026-08-12（更新：新增分割任务前端导入支持）

## 0. 结论先行：哪些任务类型前端今天就能完整跑通

| 任务类型 | 前端按钮 | 前端数据导入 | 后端 Runner | 状态 |
|---|---|---|---|---|
| 目标检测 detect（Demo 1 频谱 / Demo 6 无人机） | ✅ | ✅ YOLO .txt 框标签 | ✅ `--task detect` | **完整可用** |
| 分类 classify（Demo 5 WM811K） | ✅ | ✅ TrainStudio 填 local_path | ✅ `--task classify` | **完整可用** |
| 实例分割 segment（Demo 4 管道腐蚀） | ✅ | ✅ YOLO-seg .txt 多边形标签（新增） | ✅ `--task segment` | **完整可用** |
| 语义分割 segment（Demo 2 Kvasir-SEG） | ✅ | ⚠️ 需先把 mask 转 YOLO-seg 多边形 .txt | ✅ `--task segment` | 可用（mask 直传待做） |
| 跟踪 track（Demo 3 MOT17） | ✅ | ❌ MOT 格式导入未做 | ❌ 无 `track` 管线 | **待开发** |

新增能力（本次会话）：前端上传页现在能解析 **YOLO-seg 多边形标签**（`class x1 y1 x2 y2 ...`），保存为平台 polygon 标注，后端物化为 YOLO-seg 标签并交给 segment runner 训练。Demo 4 已用真实数据跑通 1-epoch smoke（succeeded）。

---

## 1. 准备：登录与启动

1. 打开 `http://localhost:5173` → 登录页（本地测试账号 `demo1 / demo12345`，或注册新账号）。
2. 后端健康检查：`http://localhost:5000/health` 返回 `ok: true`。
3. 训练 Agent 需单独启动（本机 GPU）：
   ```bash
   cd WAVE-cloud
   WAVE_TRAINING_AGENT_ENABLED=true PYTHONPATH="backend" \
     .venv/bin/python backend/scripts/run_training_agent.py \
     --api-base http://127.0.0.1:5000 --runner-id local-gpu --poll-seconds 5
   ```

---

## 2. 第一步：创建项目

1. 左侧导航点 **项目**（Projects）→ 右上角 **新建项目** 按钮。
2. 填写项目名称（如 `RF 频谱检测`），点击 **创建**。
3. 进入项目页后，顶部分页签依次是：
   `上传 → 标注 → 数据集 → 版本 → 训练 → 分析 → 测试 → 部署 → 模型`

---

## 3. 第二步：上传数据（以 Demo 1 为例）

1. 点 **上传** 分页签 → **上传文件** 按钮，选择本地图片（PNG/JPG，可多选）。
2. 上传完成后每张图自动生成一个标注任务。
3. 如需一次性上传上千张图，界面会逐张上传（当前版本较慢）；大批量可用后端接口 `POST /api/v1/datasets/{id}/images`（脚本导入）。

---

## 4. 第三步：标注（可选，数据已带标签时跳过）

1. 点 **标注** 分页签 → 打开图片 → 拖动框选目标 → 选类别标签 → **保存标注**。
2. Demo 1 的三个类别：`Drone_Signal`、`WiFi`、`Bluetooth`（新建数据集时在标签配置里先填好）。

---

## 5. 第四步：训练（TrainStudio 向导，7 步）

点 **训练** 分页签 → 进入 **TrainStudio 低代码训练向导**，按顺序点击：

### 步骤 1/7：任务类型
- 点 **目标检测**（Demo 1/6）或 **分类**（Demo 5）卡片。
- （分割/跟踪可选但当前后端未接，见 §6）

### 步骤 2/7：数据集
- **数据集 ID**：下拉选择已上传的数据集。
- **数据集版本**：默认"不指定版本"。
- **本地数据集路径**：Demo 5 分类必须填（例如 `/home/vedaru/Projects/WAVE-cloud-training-outputs/demos/wm811k`）；检测类型可留空走平台物化。
- **数据集格式**：检测选 `yolo`；分类选 `imagefolder`。

### 步骤 3/7：模型与训练参数
- **模型**：检测选 `yolo11n`；分类选 `resnet50`。
- **轮数/批大小/输入尺寸/优化器/学习率/随机种子**：按 Demo 计划填写（例如 60 epochs、640、AdamW、0.001、42）。

### 步骤 4/7：压缩（可选）
- 蒸馏/剪枝/量化默认关闭，直接点 **下一步**。

### 步骤 5/7：算力配置
- **Provider**：本机训练选 `local_gpu_agent`。

### 步骤 6/7：导出格式
- 勾选 **ONNX**（`onnx`）。

### 步骤 7/7：预览与提交
- 核对 TaskSpec 摘要（任务类型/数据集/模型/参数/算力/导出）。
- 点 **提交训练** → 页面跳转到 **版本 → 训练进度**，显示 Job 状态：
  `排队中（queued）→ 运行中（running）→ 成功（succeeded）/ 失败（failed）`。
- 训练 Agent 领取任务后，日志、metrics、产物（best.pt / best.onnx / results.csv）回写模型库。

---

## 6. 尚未接通的按钮（诚实告知）

| 按钮 | 现状 |
|---|---|
| TrainStudio 步骤 1 的 **分割（segment）** | ✅ 已接通。前端支持 YOLO-seg 多边形标签导入 + mask 图直传（后端自动转多边形）；segment runner 已实现，Demo 2/4 已验证 |
| TrainStudio 步骤 1 的 **跟踪（track）** | ⚠️ 检测器训练已跑通（Demo 3）；ByteTrack 跟踪推理 runner `tools/wave_track.py` 已实现（450 帧 / 163 个稳定 track ID 已验证），但尚未接入 TrainStudio 表单 |
| Demo 2 的 **mask 图片直传** | ✅ 已支持。`POST /datasets/{id}/images` 接受可选 `mask` 文件 + `label` 字段，服务端 cv2 轮廓转多边形标注 |
| Demo 3 的 **MOT 格式导入** | ⚠️ 检测框导入已支持（丢弃 track_id 训练检测器）；frame_id/track_id/ignore 标志的完整 MOT importer 仍未实现 |
| Workflow 中 `rf_overlap_summary@v1` 等后处理块 | 部分 handler 仍为模拟输出 |

---

## 7. 一次完整点击序列速查（Demo 1）

```
登录 → 项目 → 新建项目（RF 频谱检测）
 → 上传 → 上传文件（选频谱 PNG）
 → 标注 → 抽检若干张保存框标签（已有标签可跳过）
 → 训练 → TrainStudio 向导：
    ① 任务类型：目标检测
    ② 数据集：选数据集，格式 yolo
    ③ 模型与训练：yolo11n，60 epochs，640，AdamW，0.001，seed 42
    ④ 压缩：下一步（跳过）
    ⑤ 算力配置：local_gpu_agent
    ⑥ 导出格式：onnx
    ⑦ 预览与提交：提交训练
 → 版本 → 训练进度 → 等待 succeeded（约 45 分钟，60 epochs）
 → 模型 分页签 → 查看 best.pt / best.onnx
 → 部署 分页签 → 发布 ONNX 服务 → 获取 API Key → 调推理接口
```

## 8. 一次完整点击序列速查（Demo 5 分类）

```
登录 → 项目 → 新建项目（WM811K 晶圆分类）
 → 训练 → TrainStudio 向导：
    ① 任务类型：分类
    ② 数据集：格式 imagefolder，本地数据集路径填 wm811k 目录
    ③ 模型与训练：resnet50，40 epochs，224，AdamW，3e-4，seed 42
    ④ 压缩：下一步
    ⑤ 算力配置：local_gpu_agent
    ⑥ 导出格式：onnx
    ⑦ 预览与提交：提交训练
 → 版本 → 训练进度 → succeeded（约 3 分钟）
```

---

## 9. 平台已知限制与建议

1. **分类必须填 local_path**：平台物化只对检测数据完整；ImageFolder 分类当前要求服务端可访问的本地路径。
2. **大批量上传慢**：单张上传接口是瓶颈，建议后端加批量导入端点。
3. **分割/跟踪 runner 缺失**：见 §6，需后端开发后再在前端开放对应按钮。
4. **Job 状态刷新**：训练 Agent 心跳期间页面轮询 `/api/jobs/{id}`；若长时间 running 请查 Agent 日志。
