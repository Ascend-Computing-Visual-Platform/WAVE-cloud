# YOLO26n 在 Atlas 200I DK A2 / Ascend 310 上的验证记录

## 结论

YOLO26n 可以在当前 Atlas 200I DK A2 开发者套件上完成 `ONNX -> OM` 转换，并通过 ACLLite 完成推理。当前验证使用的是带 NMS 输出的 YOLO26n ONNX，模型输出为 `1x300x6`，单行格式按 `[x1, y1, x2, y2, score, class_id]` 解析。

| 项目 | 结果 |
|---|---|
| 模型 | YOLO26n |
| 任务 | COCO 目标检测 |
| ONNX 来源 | `zwh20081/yolo26-onnx/yolo26n.onnx` |
| ATC 转换 | 成功 |
| 推理 | 成功 |
| 输入 | FP32 `1x3x640x640` |
| 输出 | FP32 `1x300x6` |
| OM 大小 | 6.2 MB |
| 平均延迟 | 28.76 ms/frame |
| 纯模型 FPS | 34.77 FPS |
| 单图检测耗时 | 62.69 ms |

## 模型与精度口径

- 使用 ONNX：`https://huggingface.co/zwh20081/yolo26-onnx/resolve/main/yolo26n.onnx`
- 该 ONNX 模型卡标注：opset 12，输入维度 `3x640x640`，模型大小约 5.5 MB。
- Ultralytics YOLO26 官方模型卡给出的 YOLO26n COCO 指标：mAP50-95 为 `40.9`，端到端 mAP50-95 为 `40.1`。
- 本轮没有在 Atlas 上跑完整 COCO 验证集精度评测；当前实测指标是兼容性、模型级延迟、FPS 和单图检测结果。完整 COCO mAP 需要额外准备 COCO val2017、标签和评估脚本。

## 转换记录

Atlas 侧路径：

- ONNX：`/root/wave_yolo26_poc/models/yolo26n.onnx`
- OM：`/root/wave_yolo26_poc/models/yolo26n.om`
- ATC 日志：`/root/wave_yolo26_poc/logs/atc_yolo26n.log`

ATC 参数：

```bash
atc \
  --model=/root/wave_yolo26_poc/models/yolo26n.onnx \
  --framework=5 \
  --output=/root/wave_yolo26_poc/models/yolo26n \
  --soc_version=Ascend310B4 \
  --input_shape="images:1,3,640,640" \
  --precision_mode=force_fp16
```

ATC 结果：

```text
ATC run success, welcome to the next use.
W11001: Op [/model.23/Mod] does not hit the high-priority operator information library, which might result in compromised performance.
W11001: Op [/model.23/Div_1] does not hit the high-priority operator information library, which might result in compromised performance.
```

这两个 W11001 是性能提示，不影响转换和推理成功。

## 性能测试记录

测试脚本：`tools/atlas_generic_bench.py`

测试设置：

- warmup：10 次
- loops：100 次
- 输入：随机 FP32 `1x3x640x640`
- 计时范围：纯模型 execute 循环，不含图像预处理和后处理

输出摘要：

```text
input_num 1
input 0 size 4915200
output_num 1
output 0 size 7200
output_count 1
output 0 (1, 300, 6) float32 min -1.5 max 659.0
loops 100
elapsed_sec 2.8759683329990366
avg_ms 28.759683329990366
fps 34.77089745829044
```

说明：第一次按 FP16 输入测试失败，因为 OM 输入大小为 `4915200` 字节，实际要求 FP32 输入。最终有效性能数据使用 FP32 输入。

## 单图检测记录

测试图：`bus.jpg`

本地文件：

- 输入图：`artifacts/atlas_yolo26/bus.jpg`
- 检测图：`artifacts/atlas_yolo26/bus_detect.jpg`
- ATC 日志：`artifacts/atlas_yolo26/atc_yolo26n.log`
- ONNX：`artifacts/atlas_yolo26/yolo26n.onnx`

检测输出：

```text
infer_ms 62.68805099534802
output_shape (1, 300, 6)
detections 5
bus 0.925 [8.6, 228.7, 807.5, 748.8]
person 0.918 [46.0, 398.2, 237.9, 902.0]
person 0.899 [223.2, 405.0, 345.1, 862.3]
person 0.860 [669.1, 391.3, 810.0, 879.2]
person 0.496 [0.0, 553.1, 67.9, 875.0]
```

## 与 YOLOv5n 初步对比

| 模型 | 输出格式 | 输入 dtype | 平均延迟 | 纯模型 FPS | 单图检测耗时 |
|---|---|---|---:|---:|---:|
| YOLOv5n | `1x25200x85`，脚本后处理 | FP16 | 28.24 ms | 35.41 FPS | 70.01 ms |
| YOLO26n | `1x300x6`，模型内 NMS 输出 | FP32 | 28.76 ms | 34.77 FPS | 62.69 ms |

YOLO26n 的纯模型 FPS 与 YOLOv5n 接近，但输出已是 NMS 后的 `300x6`，后处理更轻；单图检测结果中 bus 置信度明显更高。
