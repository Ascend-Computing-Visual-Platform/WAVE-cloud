# WAVE 六个跨学科 Demo 详细实施方案

| 属性 | 当前值 |
|---|---|
| 核对日期 | 2026-08-02 |
| 核对环境 | 本机 `D:\GitHub\WAVE-cloud`、`E:\Doc\WAVE-demo-datasets`、`E:\Drone_dataset_train` |
| 六个案例 | 通信 RF 频谱、医学 Kvasir-SEG、交通 MOT17、化工管道腐蚀、集成电路 WM811K、反无人机 |
| 总体结论 | 六案实施技术材料已达到 **6/6**，可以进入 runner、入库和真实训练开发；仍为 **0/6 达到“数据入平台、真实训练、产物评估、真实部署、Workflow 应用验收”全部完成** |

本文给出每个案例从数据治理、平台标注、模型训练、评估、发布到应用演示的实施方案。可执行配置、固定清单生成方法和最新审计见 [六案例实施材料包](../demo_cases/README.md) 与 [实施前置材料审计](../demo_cases/readiness-report.md)。项目能力事实以 [project-progress.md](project-progress.md) 为准；单机 ONNX 服务见 [model-serving.md](model-serving.md)，Ascend 310 POC 见 [ascend-310-vision-8-models.md](ascend-310-vision-8-models.md)。

## 1. 当前准备状态

### 1.1 完成判定

一个 Demo 只有同时留下以下证据，才能标记为“前置准备完成、可以进入正式训练部署”：

1. 数据来源、许可、文件清单、校验值、标签定义和固定 train/val/test 划分已记录。
2. 数据集已经进入 WAVE 数据集与版本体系，不再依赖 Workflow 中的本机绝对路径。
3. 对应任务执行器能从同一份 TaskSpec 读取页面参数，真实执行 detect、segment、classify 或 track。
4. 至少完成一次可复现训练，保存 Job ID、日志、曲线、最佳权重、ONNX 和评估报告。
5. ONNX 或 OM 使用固定测试集完成精度回归和设备性能测试。
6. 模型进入真实在线服务或 Atlas 设备，Workflow 使用真实推理结果产生业务输出。
7. 演示输入、输出、模型版本和事件记录可以复核，所有模拟路径均有明确标识。

### 1.2 六案审计

| Demo | 本地原始数据 | 数据治理与平台入库 | Workflow 画布 | 指定任务真实训练 | 案例模型 | 真实应用部署 | 当前判定 |
|---|---|---|---|---|---|---|---|
| 通信 RF 频谱 | 已有，5,960 图/标签 | 5,959 条固定清单与版本已生成；1 个坏样本排除，未入 WAVE | 已有 | 未做 | 无 | 无 | 可开始实现 |
| 医学 Kvasir-SEG | 已有，1,000 图 + 1,000 mask | 配对完整；固定 700/150/150，未入 WAVE | 已有 | 未做 | 无 | 无 | 可开始实现 |
| 交通 MOT17 | 已有，7 train + 7 test 序列 | 固定 2,664/2,652/5,919 帧清单，未入 WAVE | 已有 | 未做 | 无 | 无 | 可开始实现 |
| 化工管道腐蚀 | 已有，110 图、709 个实例 | 固定 77/16/17；许可和 README 口径作为外部门槛保留 | 已有 | 未做 | 无 | 无 | 可开始内部 POC |
| 集成电路 WM811K | 已有，902 张平衡子集 | 分层固定 630/134/138；lot 与许可仍待补 | 已有 | 未做 | 无 | 无 | 可开始内部 POC |
| 反无人机 | 已有，47,750 图/标签 | 全量配对校验；固定 30,655/14,010/3,085，路径由统一配置接管 | 已有 | 平台内未做 | 有 4 个 `.pt`，缺可复核报告 | 无案例 ONNX/OM 服务 | 可开始实现 |

本机 WAVE 前后端和健康检查当前可用；通用 ModelArts、AutoDL、Training Agent、ONNX Runtime 和 Ascend 310 POC 证明平台存在可复用底座，不等于六个案例已经逐一验收。

### 1.3 当前共同阻塞项

- 六张 Workflow 仍引用 `E:\...` 绝对路径，Docker、ModelArts 和其他成员机器无法直接复现。
- `wave/training_pipeline@v1`、实例分割、分类、混淆矩阵、视觉分析、`custom/python_block@v1` 和多个可视化块没有真实后端 handler；目标检测和视频流 handler 仍含模拟输出。
- 当前 `tools/wave_train.py` 主要支持 YOLO detect。分割、分类和跟踪不能只靠修改表单选项完成。
- 当前在线 ONNX 服务可处理分类向量和常见检测张量，尚不能返回 U-Net mask、YOLO segmentation 多输出或有状态视频轨迹。
- Ascend 310 的八类结果是通用工程 POC；SiamFC++、UNET 是最小探针，UNET++ 使用板端样例 OM，没有六个案例各自训练权重的板端精度证据。

## 2. 六案统一交付链

六个案例共用以下工程链，只替换数据适配器、模型 runner、后处理和业务规则：

```text
数据来源与许可确认
→ 原始文件只读归档 + manifest + SHA-256
→ 格式检查、去重、按来源分组划分 train/val/test
→ 导入 WAVE 数据集并创建 v1 版本
→ 已有标签作为预标注导入，人工抽检和复核困难样本
→ TrainStudio 生成唯一 TaskSpec
→ 本地 / ModelArts / AutoDL 真实训练
→ 固定 val/test 评估并生成模型卡
→ 导出 ONNX，做 PyTorch/ONNX 数值回归
→ 发布单机 ONNX 服务或转换 Ascend OM FP16
→ Workflow 调用真实模型和固定 schema 后处理器
→ 保存事件、错误样本和部署成绩卡
```

每案统一产物：

- `dataset_manifest.csv`：相对路径、来源组、split、标签、大小、SHA-256。
- `dataset_card.md`：许可、引用、用途、限制、标签规范和 QA 结果。
- WAVE Dataset ID、Version ID 和导出包校验值。
- WAVE TrainingJob / ComputeSession ID、完整 TaskSpec、训练日志和曲线。
- `best.pt` 或任务原生权重、`best.onnx`、可选 `best.om`。
- `metrics.json`、混淆矩阵或 PR 曲线、PyTorch/ONNX/OM 精度差异。
- 在线 Service ID 或 Atlas Device/Package ID、延迟/FPS/内存成绩卡。
- 一段固定演示输入和对应 Workflow 真实输出。

下文数值门槛是首轮比赛 Demo 的建议验收线，不是医学、交通、化工或安防行业合格线；首轮 baseline 明显偏低时，应保留原始结果，再以相对提升和错误分析调整。

## 3. Demo 1：通信工程——2.4 GHz RF 频谱信号共存检测

### 3.1 场景目标

输入由 SDR/STFT 生成的频谱图，检测 `Drone_Signal`、`WiFi` 和 `Bluetooth` 区域，计算频谱占用与框重叠，输出共存或潜在干扰摘要。这个 Demo 展示“非自然图像也能使用同一套视觉工程底座”。

### 3.2 数据集方案

- 本地路径：`E:\Doc\WAVE-demo-datasets\01_communication\RF-Spectrum-Drone-WiFi-Bluetooth\Dataset_Drones_Bluetooth_Wifi`。
- 本地现状：5,960 张 PNG、5,960 个 YOLO 标签；已把 1 个损坏标签对排除在 split manifest 外。
- 当前划分：train 4,767、val 596、test 596，共 5,959 个可用样本。
- 当前实例统计：Drone 10,323、WiFi 3,691、Bluetooth 15,005。
- 数据源：Mendeley Data `Dataset_Drones_Bluetooth_Wifi`，页面标记 CC BY 4.0。

训练前必须完成：

1. 对照发布版本重新核对文件数和实例数。本地 5,960 图/29,019 个有效框，与发布页的 6,842 图/22,375 个实例不一致，必须记录本地包版本和差异原因。
2. 确认 split 按采集批次、环境或原始 IQ 片段分组，防止同一信号片段生成的近重复频谱图跨集合泄漏；仅随机按图片划分不够。
3. 保留损坏的 `SpectrogramBTFinal_SVG_183` 原文件作为 QA 证据，但不导入训练版本。
4. 将 YOLO 标签导入 WAVE，随机复核每类至少 100 张，并重点标记 `low_snr`、`multipath`、`overlap`。
5. 固化三类名称和 ID，禁止在导出或部署时变为二分类“有/无无人机”。
6. 把现有 Workflow 中的历史模型名 `yolov11n` 统一为执行器可解析的 `yolo11n.pt`，并把规范名称写入 TaskSpec。

### 3.3 模型与训练

- 主模型：`YOLO11n`，延续当前 Workflow，便于先复用现有 YOLO detect 训练链。
- 对照模型：`YOLO26n`；只有在相同 split、输入尺寸和后处理下优于 YOLO11n 才替换主模型。
- 初始化：COCO 预训练权重；输入 640×640，保持原图比例并 letterbox。
- 首轮参数：60 epochs、batch auto、AdamW、初始学习率 0.001、早停 patience 15、固定 seed 42。
- 增强：轻度缩放、平移、亮度和噪声；禁止会破坏时间—频率语义的任意大角度旋转、上下翻转和强透视。
- 类别不均衡：记录 per-class batch 频率；先用 sampler 或 loss 权重解决 WiFi 样本偏少，不复制 test 样本。
- 训练位置：先用本地 Training Agent 做 1 epoch smoke，确认 TaskSpec 参数和数据路径；正式任务优先走 ModelArts，并把数据版本同步到 OBS。

### 3.4 评估与验收

- 指标：box mAP50-95、mAP50、每类 precision/recall、低 SNR recall、重叠场景 recall、每图误报数。
- 建议门槛：mAP50 ≥ 0.90、三类 recall 均 ≥ 0.85，ONNX 与 PyTorch mAP50 差值 ≤ 0.5 个百分点。
- 必做错误集：只含背景、只含 WiFi、只含 Bluetooth、Drone + WiFi、Drone + Bluetooth、三类重叠。

### 3.5 部署与应用

1. 导出固定 batch=1、640×640 的 ONNX，完成 `onnx.checker`、WAVE Runtime 加载和 test split 回归。
2. 将 ONNX 上传模型库并发布为真实在线 Service，用 `X-API-Key` 接受单张频谱图；结果返回三类框、置信度和延迟。
3. 增加固定 schema 的 `rf_overlap_summary@v1` 后处理块，计算每类数量、频率区间近似占用和框间重叠。不要执行 Workflow 中的任意 Python 字符串。
4. Workflow 改为“频谱图输入 → 在线检测 → 置信度过滤 → overlap summary → 条件告警 → 框可视化”。
5. 可选边缘版：ONNX → ATC → OM FP16，在 Atlas 200I DK A2 上使用 `ais_bench`/ACL，保存真实 FPS 和精度差异。

演示输入为一张无重叠频谱图和一张三类共存频谱图；演示结果必须来自模型服务，不使用固定框。

## 4. Demo 2：医学——Kvasir-SEG 内镜息肉分割教学辅助

### 4.1 场景目标与边界

输入内镜静态图，输出息肉区域 mask、面积比例和人工复核提示。用途限定为算法教学、辅助观察和流程演示，不宣传临床诊断、治疗建议或自主决策。

Kvasir-SEG 官方页面说明数据仅限研究和教育用途，商业使用需书面许可；正式对外展示必须附论文引用和用途声明。

### 4.2 数据集方案

- 本地路径：`E:\Doc\WAVE-demo-datasets\02_medical\Kvasir-SEG\Kvasir-SEG`。
- 本地现状：1,000 张 JPEG 图像、1,000 张同名 mask，配对缺失数为 0；另有 bounding box JSON。
- 标签：二类语义分割，背景 0、息肉 1。

训练前必须完成：

1. 生成 mask QA：尺寸与原图一致、前景非空、mask 二值化规则固定；保存异常清单。
2. 做感知哈希和元数据聚类，尽可能按检查视频或患者来源分组划分。若官方包没有可用组 ID，需在 dataset card 明确该限制。
3. 建议固定 800/100/100 的 train/val/test；test 在模型选择完成前保持封存。
4. 将原 mask 作为预标注导入 WAVE；当前平台需先补真实 mask/polygon 持久化、查看和版本导出，才能把语义分割标注页当作已实现能力展示。
5. 医学成员抽检边界困难、反光、模糊、小息肉样本，并记录复核规则。

### 4.3 模型与训练

- 主模型：`UNet++` + ResNet34 encoder，ImageNet 预训练；延续当前 Workflow，又比完整 ResNet50 encoder 更适合边缘演示。
- 对照模型：标准 UNet；统一输入 512×512。
- 损失：Dice loss + BCE；前景过小时增加 focal/Tversky 对照实验。
- 首轮参数：60 epochs、batch 8 或按显存自动调整、AdamW、学习率 1e-4、cosine schedule、patience 12、seed 42。
- 增强：水平/垂直翻转、小角度旋转、缩放、亮度/对比度；增强必须同时作用于图和 mask，mask 插值使用 nearest。
- 执行器：新增 `segment_semantic` runner 和 ModelArts 任务镜像；必须输出 Dice/IoU 曲线、最佳 checkpoint 和 ONNX。

### 4.4 评估与验收

- 指标：Dice、IoU、precision、recall、每图 Dice 分布和空预测率。
- 建议门槛：test Dice ≥ 0.85、IoU ≥ 0.75，ONNX Dice 与 PyTorch 差值 ≤ 0.005。
- 人工检查：至少展示 10 个典型成功、5 个反光/模糊困难和所有低于阈值的失败样本。

### 4.5 部署与应用

1. 导出 ONNX，输出固定 `1×1×512×512` logits 或概率 mask，并固化 threshold。
2. 先扩展 WAVE ONNX Runtime 的 segmentation parser，使服务返回压缩 mask、轮廓、面积比例和 overlay；当前检测/分类 parser 不能直接承接 U-Net 输出。
3. Workflow 改为“图像输入 → 真实 segmentation service → mask overlay → 面积统计 → 低置信度/边界异常人工复核”。
4. Atlas 版使用案例自有 UNet++ ONNX 转 OM FP16，不能用仓库现存样例 OM 替代；对固定 test 子集重新算 Dice/IoU。
5. 页面显著显示“研究与教学演示，不用于临床诊断”。

## 5. Demo 3：交通——MOT17 行人多目标跟踪与流量统计

### 5.1 场景目标

输入道路或公共空间视频，检测并跟踪行人，输出 `track_id`、轨迹、越线方向计数和区域停留统计。当前 MOT17 本地标签类别是 `pedestrian`，因此首版应用应表述为“行人流量”，不能写成车辆检测。

### 5.2 数据集方案

- 本地路径：`E:\Doc\WAVE-demo-datasets\03_traffic\MOT17\MOT17`。
- 本地现状：7 个 train、7 个 test 序列；COCO `train.json` 含 5,316 帧、85,828 个过滤后 pedestrian 标注。
- 已有半集：train_half 2,664 帧/45,732 标注，val_half 2,652 帧/40,096 标注。

训练前必须完成：

1. 记录 COCO 转换时对可见度、类别和 ignore region 的过滤规则；本地标注数与 MOTChallenge 页面总框数口径不同。
2. 保持按连续序列和时间段划分，禁止逐帧随机打散。
3. 将 half train/val 用于开发和阈值选择；官方 test 标签不可见，正式 benchmark 结果通过 MOTChallenge 规则提交。
4. WAVE 数据集版本需同时保存帧、bbox、frame_id、track_id、sequence_id 和 ignore 标志；当前矩形框数据结构不足以表达完整 MOT 标签，需补 importer。

### 5.3 模型与训练

- 检测器主线：YOLO11n pedestrian detector，优先复用 WAVE YOLO detect；对照原版 ByteTrack 的 YOLOX detector。
- 跟踪器：ByteTrack。它是检测框关联算法，不单独训练 OM；训练重点是 pedestrian detector，跟踪阶段调 `track_thresh`、`match_thresh` 和轨迹缓存。
- detector 首轮：30 epochs、640×640、batch auto、AdamW、学习率 0.001；使用 train_half 训练、val_half 调参。
- 遮挡增强：随机裁剪、尺度变化、合理 mosaic；保留小目标和密集场景，不把相邻帧同时放入不同 split。
- runner：新增 `track` pipeline，明确“detector 训练 → 逐帧推理 → ByteTrack 关联 → MOT 格式评估”，不能把 `task=track` 静默交给 detect-only runner。

### 5.4 评估与验收

- 指标：HOTA、MOTA、IDF1、ID switches、FP、FN、每序列 FPS。
- 建议门槛：val_half HOTA ≥ 0.50、IDF1 ≥ 0.65；固定 640 输入的端侧整链 FPS ≥ 25。
- 额外业务指标：越线计数 MAE、重复计数率、漏计率；至少在一段人工计数视频上校验。

### 5.5 部署与应用

1. detector 导出 ONNX 和 Ascend OM FP16；NPU 负责逐帧检测，CPU 运行 ByteTrack 和越线/停留状态机。
2. 增加独立视频推理 worker，接受文件、USB 摄像头或 RTSP；当前 `wave/video_stream@v1` 模拟 handler 不能用于真实演示。
3. 实现固定 schema 的 `bytetrack@v1`、`line_counter@v1` 和 `time_in_zone@v1` 块，状态按 stream ID 隔离并支持重置。
4. Workflow 为“视频帧 → detector → ByteTrack → 越线/停留规则 → 轨迹可视化 → 计数事件”。
5. 演示必须展示同一人的稳定 ID、双向计数和遮挡后恢复，且注明不是交通执法系统。

## 6. Demo 4：化学化工——管道内壁腐蚀分割与严重度评估

### 6.1 场景目标

输入管道机器人图像，分割腐蚀区域，计算图像面积占比并给出 `low/medium/high` 演示级别，输出人工复核记录。面积占比受距离、镜头和透视影响，只能作为视觉严重度，不替代工程壁厚测量或安全判定。

### 6.2 数据集方案

- 本地路径：`E:\Doc\WAVE-demo-datasets\04_chemical\Corrosion_Pipelines`。
- 实际数据：110 张 JPEG、110 个 COCO image、709 个 instance segmentation 标注，引用文件均存在。
- 当前类别名为葡萄牙语 `corrosão`，Workflow 使用 `corrosion`。
- 关键问题：README 声称已有 660 张增强后图片和 462/132/66 划分，但本地并不存在该目录结构；README 中许可、日期和 DOI 仍有“recommended/update/placeholder”文本，不能视为许可已确认。

训练前必须完成：

1. 向数据提供方确认原始来源、真实许可和引用；补齐 dataset card，未确认前只在内部研究环境使用。
2. 将类别规范为 ID 0 / `corrosion`，转换后检查所有 polygon/RLE、bbox 和 area。
3. 先按原始视频或相邻帧组对 110 张图做 70/15/15 分组划分，再在 train 内增强；增强样本不得跨 val/test。
4. 建议保留“110 张原始版 v1”和“仅 train 增强版 v2”，不要覆盖原始文件。
5. 将 COCO polygon 导入 WAVE 并由化工成员复核腐蚀边界、氧化色和照明伪影。

### 6.3 模型与训练

- 主模型：`YOLO11n-seg`；若 640 下细边界不足，再对照 `YOLO11s-seg` 或 1024 输入。
- 初始化：COCO segmentation 预训练；80 epochs、batch 8 或 auto、AdamW、学习率 5e-4、patience 20、seed 42。
- 增强：亮度/对比度、轻度 blur/noise、合理缩放和裁剪；避免把腐蚀纹理增强成标签外观泄漏。
- 损失和采样：保留含小腐蚀区域图，增加 hard-negative 管壁、焊缝、反光样本。
- runner：新增 Ultralytics segment 执行路径，输出 box/mask 两套指标和 ONNX segmentation 产物。

### 6.4 评估与验收

- 指标：mask mAP50-95、mask AP50、IoU/Dice、recall、miss rate、面积比例误差。
- 建议门槛：mask AP50 ≥ 0.60、recall ≥ 0.80；ONNX 与 PyTorch mask AP50 差值 ≤ 1 个百分点。
- 严重度阈值 10%/30% 只作为 Demo 初值；需在 val 上查看分布并由化工成员签字确认。

### 6.5 部署与应用

1. 导出 YOLO segmentation ONNX，补 WAVE 的多输出、proto/mask coefficient 和 mask resize 后处理。
2. 在线服务返回实例 mask、总面积比例、严重度和 overlay，而不是把 mask 张量误当检测框。
3. Atlas 版将真实腐蚀模型转 OM FP16，保存 mask AP 和板端延迟；现存 UNET 探针不能作为本案结果。
4. Workflow 为“图像输入 → 腐蚀实例分割 → 面积统计 → 严重度规则 → mask 可视化 → 人工复核事件”。

## 7. Demo 5：集成电路——WM811K 晶圆缺陷图分类

### 7.1 场景目标

输入 wafer map 图像，分类为 Center、Donut、Edge Local、Edge Ring、Local、Near Full、None、Random 或 Scratch，并把低置信度样本送人工复核。它是缺陷分布模式分类，不是显微表面缺陷检测。

### 7.2 数据集方案

- 本地路径：`E:\Doc\WAVE-demo-datasets\05_semiconductor\WM811K-demo-902\WM811k_Dataset`。
- 本地现状：902 张 JPEG，9 类各 95–103 张，是近似平衡的 Demo 子集。
- 原始 WM811K 公开资料通常描述为 811,457 张 wafer map、只有部分样本有专家标签且类别严重不均衡；本地 902 张子集不能代表原始分布。

训练前必须完成：

1. 补 `source_sample_id`、原始 lot 或 wafer 标识、转换脚本、来源 URL、许可和选样规则；当前只有图片目录，无法复核它如何从原始包生成。
2. 先按 lot 分组，再做约 70/15/15 的分层划分；缺 lot ID 时至少用原始 sample ID 去重，并在模型卡注明泄漏风险。
3. 固化类别大小写和空格映射，例如 `Edge Local → edge_local`、`near full → near_full`、`none → none`。
4. 分类标签从文件夹导入 WAVE；当前需要补 imagefolder importer 和分类标签持久化/复核界面。

### 7.3 模型与训练

- 主模型：`ResNet50`，使用明确版本的 ImageNet-1K V2 预训练权重；仓库已有 ResNet50 Ascend 310 通用 POC。
- 边缘对照：ResNet18 或 MobileNetV3-Small；只有精度满足门槛时用于最终便携部署。
- 输入：224×224；训练和部署必须保存相同 resize、插值、归一化和颜色通道配置。
- 首轮参数：40 epochs、batch 32、AdamW、学习率 3e-4、weight decay 1e-4、cosine schedule、patience 10、seed 42。
- 增强：90° 旋转、小平移和轻缩放；禁止随机裁掉 wafer 边缘。当前子集已近似平衡，不需要把 weighted sampler 当作默认必选项。
- runner：新增 torchvision classify runner，输出 top-1、macro-F1、每类 recall、混淆矩阵、权重和 ONNX。

### 7.4 评估与验收

- 指标：accuracy、macro-F1、每类 precision/recall、混淆矩阵、置信度校准 ECE。
- 建议门槛：macro-F1 ≥ 0.90、每类 recall ≥ 0.80；ONNX top-1 与 PyTorch 差值 ≤ 0.5 个百分点。
- 必须单列 `none`，避免总 accuracy 掩盖缺陷类错误。

### 7.5 部署与应用

1. 导出固定 `1×3×224×224` ONNX，并写入九类 names metadata。
2. 当前 WAVE 在线分类服务可复用，但必须验证预处理与训练一致；发布后展示 top-5、置信度和耗时。
3. 低于 0.75 的结果进入固定 schema 人工复核队列，不使用字符串条件的伪判断。
4. Atlas 版将本案 ResNet50 ONNX 转 OM FP16，保存 test accuracy 和延迟；通用 ImageNet POC 只作为兼容性参考。
5. Workflow 为“wafer map → 真实分类 → 标签可视化 → 低置信度分支 → review queue”。

## 8. Demo 6：反无人机——YOLO 小目标检测、Ascend 部署与边缘告警

### 8.1 场景目标

输入监控图片或视频帧，检测空中无人机，在多帧持续命中后产生演示告警。系统只用于视觉算法和边缘部署展示，不接入干扰、反制或自动处置设备。

### 8.2 数据集方案

- 本地路径：`E:\Drone_dataset_train`。
- 本地现状：train 30,655、valid 14,010、test 3,085，合计 47,750 张图片；三套图片和 YOLO 标签数量一一相等。
- 本地已有 `drone_26n.pt`、`drone_26s.pt`、`drone_v5n.pt`、`drone_v5s.pt`，但缺对应训练日志、固定测试报告、来源清单和许可记录。
- 当前 `data.yaml` 写的是 `/Drone_dataset`，Workflow 使用 `E:\Drone_dataset_train`，本地训练脚本又引用历史 `F:\Drone_dataset` 和 150 epochs；三套参数契约不一致。

训练前必须完成：

1. 生成完整 manifest，记录每张图的原始数据源、视频/序列组、许可、split、标签、尺寸和哈希。
2. 做感知哈希和连续帧聚类，按视频/来源分组重新审计 split，避免相邻帧跨 train/valid/test。
3. 增加并单列 hard negatives：鸟、飞机、云、风筝、灯点、镜头污渍；报告每小时误报数。
4. 用现有四个权重做只读 baseline 评估。无法关联训练配置的权重保留为 legacy baseline，不直接标记为 WAVE 产物。
5. 统一唯一 TaskSpec：数据版本、checkpoint、epochs、imgsz、batch、optimizer、增强、导出和目标设备均从该规格生成。

### 8.3 模型与训练

- 主模型：`YOLO26n`，延续现有权重和 Workflow；对照 `YOLO26s`，用精度—速度成绩卡决定最终版本。
- smoke：1 epoch、640 输入，验证页面参数、runner 命令和 artifact metadata 完全一致。
- 正式训练：若从 COCO 预训练开始，建议 100 epochs；若确认 `drone_26n.pt` 可安全续训，则做 30–50 epochs 定向 fine-tune。
- 输入对照：640 为部署主线，另做 960 小目标 recall 对照；最终模型必须满足 Atlas 实时性。
- 增强：mosaic、轻度 mixup、尺度变化、光照和少量噪声；垂直翻转和强透视必须通过真实相机姿态合理性审核。
- 指标按目标尺寸分桶，不能只看总体 mAP。
- 训练位置：本地 RTX 做 smoke，ModelArts 或 AutoDL 做正式任务，所有产物回写 WAVE 模型库。

### 8.4 评估与验收

- 指标：mAP50-95、mAP50、recall、尺寸分桶 recall、每图 FP、hard-negative 每小时误报、端到端 FPS。
- 建议门槛：test recall ≥ 0.90；固定 hard-negative 视频误报 ≤ 1 次/小时；Atlas 整链 FPS ≥ 25。
- ONNX/OM 与 PyTorch 的 test mAP50 差值分别不超过 0.5/1 个百分点。

### 8.5 部署与应用

1. 从最佳 WAVE TrainingJob 导出 batch=1 的 ONNX，上传模型库并先完成真实单图 API 服务。
2. 将案例 ONNX 转 Ascend OM FP16，在 Atlas 上验证真实无人机图；仓库现有 YOLO26n 通用 POC 的约 34.77 FPS 不能直接写成本案成绩。
3. 用真实部署服务替换 Workflow 的 `performance_optimize` 和 `edge_deploy` 预览 handler，保存模型哈希、ATC 参数、CANN 版本、设备 ID 和回滚版本。
4. 增加 `temporal_persistence_alert@v1`：连续 N 帧命中、置信度和冷却时间均可配置，降低单帧误报。
5. Workflow 为“视频帧 → OM/ONNX detector → 多帧持续规则 → 框可视化 → 告警事件 → 低置信度样本回流”。

## 9. 平台补齐顺序

为了尽快得到真实可演示结果，按任务能力分两批完成：

### 第一批：当前在线服务可承接的输出

1. 通信 RF 频谱：YOLO detect。
2. 反无人机：YOLO detect + Atlas。
3. WM811K：ResNet classify；先补分类 runner，部署可复用现有分类 parser。

第一批关闭标准：三案均有 WAVE Dataset/Version、TrainingJob、ONNX Service、固定测试结果和真实 Workflow 输出。

### 第二批：需要新增输出解析或视频状态

1. Kvasir-SEG：semantic segmentation runner 和 mask service parser。
2. 管道腐蚀：instance segmentation runner、YOLO mask parser 和面积后处理。
3. MOT17：视频 worker、ByteTrack 状态和计数事件。

第二批关闭标准：两个分割案能返回真实 mask，一个跟踪案能在真实视频上保持 track ID 和计数；三案都不能使用 unknown handler 透传或模拟预测。

## 10. 每案最终现场演示

所有 Demo 使用统一五屏，形成“同一套 AI 工程底座，快速生成不同学科视觉应用”的产品主线：

1. **数据屏**：来源、许可、样本数、类别、固定划分、WAVE 标注/复核和数据版本。
2. **训练屏**：唯一 TaskSpec、真实 Provider/设备、日志、曲线、Job ID 和最佳 checkpoint。
3. **模型屏**：PyTorch、ONNX、OM 的精度、大小、延迟/FPS和哈希对比。
4. **应用屏**：固定图片、视频或频谱输入的实时真实推理。
5. **Workflow/事件屏**：固定 schema 业务规则、事件记录、人工复核和错误样本回流。

任何一屏使用模拟或 POC 时必须显示来源；训练完成、ONNX 服务可调用和 Atlas POC 通过应分别陈述。

## 11. 数据与模型参考

- 通信频谱数据：[Mendeley Data，DOI 10.17632/y4w96kzsb5.1](https://data.mendeley.com/datasets/y4w96kzsb5/1)。
- 医学数据与使用条款：[Kvasir-SEG 官方页面](https://datasets.simula.no/kvasir-seg/)。
- 跟踪数据与序列统计：[MOT17 官方数据页](https://motchallenge.net/data/MOT17Det/)。
- 跟踪算法和标准准备/评估流程：[ByteTrack 官方仓库](https://github.com/FoundationVision/ByteTrack)。
- WM811K 原始论文：[Wafer Map Failure Pattern Recognition and Similarity Ranking for Large-Scale Data Sets](https://doi.org/10.1109/TSM.2014.2364237)。
- Ultralytics 任务文档：[检测](https://docs.ultralytics.com/tasks/detect/)、[实例分割](https://docs.ultralytics.com/tasks/segment/)、[分类](https://docs.ultralytics.com/tasks/classify/)、[视频跟踪](https://docs.ultralytics.com/modes/track/)。
