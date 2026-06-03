# Ascend 310 模型兼容性 POC

本文记录 WAVE 在 Atlas 200I DK A2 / Ascend 310B4 上的第一轮模型兼容性验证。目标不是完成产品化部署，而是证明常见视觉模型可以通过 `ONNX -> ATC -> OM -> ACLLite` 路径在昇腾 310 上完成推理，并形成可复现的性能基线。

## 环境

| 项目 | 说明 |
|---|---|
| 开发板 | Atlas 200I DK A2 |
| NPU | Ascend 310B4 |
| 板端主机名 | `davinci-mini` |
| 连接方式 | USB Type-C RNDIS + SSH |
| 板端默认 IP | `192.168.0.2` |
| PC 侧 RNDIS IP | `192.168.0.101/24` |
| CANN/ATC | `/usr/local/Ascend/ascend-toolkit` |
| 推理接口 | ACLLite / ACL |

## 通用流程

所有已验证模型都采用同一条工程路径：

```text
原始模型或权重 -> ONNX -> ATC 转 OM -> ACLLite 加载 OM -> 构造输入 Tensor -> Ascend 310B4 推理 -> 记录输出、延迟和 FPS
```

关键点：

- `.om` 是 Ascend 硬件实际执行的离线模型，PyTorch/ONNX Runtime 不参与板端推理。
- `atc --framework=5` 表示输入模型格式为 ONNX。
- `--soc_version=Ascend310B4` 对应本开发板的 NPU。
- 分类模型主要验证 `1x1000` 输出与吞吐；检测模型还包含输入预处理、输出解析和单图可视化。

## 已验证模型

| 模型 | 任务 | 转换 | 推理 | 输入 | 输出 | 平均延迟 | 纯模型 FPS | 备注 |
|---|---|---|---|---|---|---:|---:|---|
| YOLOv5n | COCO 检测 | 成功 | 成功 | FP16 `1x3x640x640` | FP16 `1x25200x85` | 28.24 ms | 35.41 | 脚本侧后处理/NMS |
| AlexNet | ImageNet 分类 | 成功 | 成功 | FP32 `1x3x224x224` | FP32 `1x1000` | 15.82 ms | 63.22 | ONNX Model Zoo |
| ResNet50 | ImageNet 分类 | 成功 | 成功 | FP32 `1x3x224x224` | FP32 `1x1000` | 8.49 ms | 117.76 | 固定 `data:1,3,224,224` |
| YOLO26n | COCO 检测 | 成功 | 成功 | FP32 `1x3x640x640` | FP32 `1x300x6` | 28.76 ms | 34.77 | 模型内 NMS 输出 |

说明：上表中的 FPS 是 ACLLite 执行 OM 的纯模型推理吞吐，不包含摄像头、视频流、图像读取、预处理和后处理的完整链路开销。

## 结果文件

本地结果记录：

- `artifacts/atlas_yolov5/RESULTS.md`
- `artifacts/atlas_model_matrix/RESULTS.md`
- `artifacts/atlas_yolo26/RESULTS.md`

本地可视化输出：

- `artifacts/atlas_yolov5/bus_detect.jpg`
- `artifacts/atlas_yolo26/bus_detect.jpg`

板端工作目录：

- `/root/wave_yolov5_poc`
- `/root/wave_model_matrix`
- `/root/wave_yolo26_poc`

模型权重、ONNX、wheel、deb 等大文件只作为本地/板端实验资产保留，不提交到 Git。仓库只保留脚本、日志、结果 Markdown 和必要检测图片。

## 脚本清单

| 脚本 | 用途 |
|---|---|
| `tools/atlas_exec.py` | 通过 SSH 在 Atlas 上执行命令 |
| `tools/atlas_put.py` | 通过 SFTP 上传文件到 Atlas |
| `tools/atlas_get.py` | 通过 SFTP 从 Atlas 下载文件 |
| `tools/atlas_run_script.py` | 上传并执行板端 shell 脚本 |
| `tools/atlas_convert_yolov5.sh` | YOLOv5n ATC 转换 |
| `tools/atlas_convert_model_matrix.sh` | AlexNet / ResNet50 / YOLOv3 转换入口；YOLOv3 本轮未执行 |
| `tools/atlas_convert_yolo26.sh` | YOLO26n ATC 转换 |
| `tools/atlas_generic_bench.py` | 通用 OM 纯推理 benchmark |
| `tools/atlas_yolov5_bench.py` | YOLOv5n 专项 benchmark |
| `tools/atlas_yolov5_detect.py` | YOLOv5n 单图检测与可视化 |
| `tools/atlas_yolo26_detect.py` | YOLO26n 单图检测与可视化 |

## 精度口径

本轮没有在 Atlas 上跑完整 COCO val2017 或 ImageNet val，因此完整 mAP / Top-1 / Top-5 不是板端实测值。

当前精度相关信息采用以下口径：

- YOLOv5n：引用 Ultralytics YOLOv5 v7.0 官方 COCO 指标。
- AlexNet / ResNet50：引用 ONNX Model Zoo 模型卡 ImageNet 指标。
- YOLO26n：引用 Ultralytics YOLO26 官方模型卡 COCO 指标。

若要形成正式硬件迁移精度结论，需要在板端或可比环境中跑固定验证集，并用转换后的 OM 输出重新统计 mAP 或 Top-K。

## 后续建议

1. 增加小规模固定验证集，例如 COCO128 或自建 50 张图，形成可重复的检测精度回归。
2. 补充视频流端到端 FPS，区分模型前向、预处理、后处理和 I/O 开销。
3. 将 ATC 转换参数沉淀成配置化矩阵，便于后续扩展 YOLOv8/YOLO11/RT-DETR 等模型。
4. 评估与 WAVE-cloud 后端任务 API 的衔接方式，再决定是否进入 WAVE-client 或独立边缘 Agent 实现。
