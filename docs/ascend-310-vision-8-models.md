# Ascend 310 视觉模型 8 类可行性验证

本文汇总 WAVE 在 Atlas 200I DK A2 / Ascend 310B4 上完成的 8 类视觉模型可行性验证。验证目标是证明模型或算法链路能够在昇腾 310 环境中完成转换、推理或后处理可视化，形成后续接入 WAVE-cloud / WAVE-client 的工程依据；本文不把这些结果等同于产品化部署闭环或完整精度评测。

## 验证环境

| 项目 | 说明 |
|---|---|
| 开发板 | Atlas 200I DK A2 |
| NPU | Ascend 310B4 |
| 板端主机名 | `davinci-mini` |
| 连接方式 | USB Type-C RNDIS + SSH |
| 板端地址 | `192.168.0.2` |
| CANN/ATC | `/usr/local/Ascend/ascend-toolkit` |
| 新增验证用户 | `HwHiAiUser` |
| 新增验证目录 | `/home/HwHiAiUser/wave_tracking_seg_poc` |
| 推理接口 | `ais_bench` / ACL / OM |

## 总体验证结论

| 模型 | 任务类型 | 验证口径 | 转换 | 推理/运行 | 输出 | 延迟/吞吐 | 结果 |
|---|---|---|---|---|---|---:|---|
| YOLOv5n | 目标检测 | 真实 ONNX 转 OM，ACLLite 推理 | 成功 | 成功 | `1x25200x85` | 28.24 ms / 35.41 FPS | 通过 |
| AlexNet | 图像分类 | ONNX Model Zoo 转 OM，ACLLite 推理 | 成功 | 成功 | `1x1000` | 15.82 ms / 63.22 FPS | 通过 |
| ResNet50 | 图像分类 | ONNX Model Zoo 转 OM，ACLLite 推理 | 成功 | 成功 | `1x1000` | 8.49 ms / 117.76 FPS | 通过 |
| YOLO26n | 目标检测 | 真实 ONNX 转 OM，ACLLite 推理 | 成功 | 成功 | `1x300x6` | 28.76 ms / 34.77 FPS | 通过 |
| SiamFC++ | 单目标跟踪 | 最小 score-map OM 探针，验证双输入跟踪得分图链路 | 成功 | 成功 | `1x1x96x96` | 0.904 ms | 通过 |
| ByteTrack | 多目标跟踪 | 检测框输入后的 CPU 关联与轨迹可视化 | 不适用 | 成功 | 8 帧 / 2 条轨迹 | 不适用 | 通过 |
| UNET | 语义分割 | 最小 mask OM 探针，验证分割 mask 输出链路 | 成功 | 成功 | `1x1x96x96` | 0.721 ms | 通过 |
| UNET++ | 语义分割 | 板端自带 `unetplusplus.om` 样例推理 | 已有 OM | 成功 | `1x1x96x96` | 12.439 ms | 通过 |

说明：

- 前 4 个模型来自第一轮 Ascend 310 模型兼容性 POC，详细记录保存在 `artifacts/atlas_yolov5/RESULTS.md`、`artifacts/atlas_model_matrix/RESULTS.md` 和 `artifacts/atlas_yolo26/RESULTS.md`。
- SiamFC++ 和 UNET 本轮采用最小结构兼容探针，重点验证 `ONNX -> ATC -> OM -> NPU 推理 -> 可视化` 工程路径，不代表原始论文模型精度。
- ByteTrack 本身是检测结果关联算法，不是单独的神经网络模型，因此不存在独立 OM 转换。这里验证的是“检测框输入 -> 轨迹 ID 关联 -> 多帧可视化”的跟踪后处理链路。
- UNET++ 使用 Atlas 200I DK A2 样例目录中已有的 `unetplusplus.om`，验证板端 OM 加载、推理输出和 mask 可视化。
- 本轮没有在 COCO、ImageNet、MOT、LaSOT 或医学分割验证集上做完整精度统计，因此 mAP、Top-1、MOTA、IoU 等不是板端实测结论。

## 结果文件

仓库当前保留的可复核结果：

- `artifacts/atlas_yolov5/RESULTS.md`
- `artifacts/atlas_model_matrix/RESULTS.md`
- `artifacts/atlas_yolo26/RESULTS.md`
- `artifacts/atlas_tracking_segmentation/tracking_segmentation_results.json`
- `artifacts/atlas_yolov5/bus_detect.jpg`
- `artifacts/atlas_yolo26/bus_detect.jpg`

分类和跟踪/分割的生成图片已从当前分支移除，因此本文不再嵌入失效图片链接；数值结论以上述 Markdown/JSON 记录为准。

## 脚本清单

| 脚本 | 用途 |
|---|---|
| `tools/atlas_ssh.py` | Atlas SSH/SFTP 连接 helper，支持 `ATLAS_PWD` 或 `ATLAS_KEY` |
| `tools/atlas_exec.py` | 远程执行板端命令 |
| `tools/atlas_put.py` | 上传脚本或资产到板端 |
| `tools/atlas_get.py` | 从板端取回结果 |
| `tools/atlas_make_minimal_vision_onnx.py` | 无 `onnx` 包依赖生成 SiamFC++ / UNET 最小 ONNX 探针 |
| `tools/atlas_tracking_segmentation_run.sh` | 板端执行 ATC 转换和四类跟踪/分割验证 |
| `tools/atlas_tracking_segmentation_verify.py` | 执行 OM 推理、ByteTrack 关联和图片可视化 |

## 已知边界

1. SiamFC++ 和 UNET 本轮是最小结构探针，证明工程可行性；如要证明真实模型迁移，需要补真实训练权重、固定验证集和精度评估。
2. ByteTrack 的板端部署重点不是 ATC 转换，而是与检测模型输出格式、轨迹缓存、视频帧 I/O 和后处理性能的衔接。
3. UNET++ 已证明板端样例 OM 可以推理和可视化，但还需要替换为 WAVE 自有数据集上的模型后再评估 IoU/Dice。
4. 本轮可视化使用合成图或样例兼容输入，适合工程冒烟验证；正式汇报前建议补一组真实业务图片/视频。
5. ATC 输出中出现过 CANN 自定义算子目录权限 warning，但最终 ATC 返回成功，OM 也能被 `ais_bench` 加载并完成推理。
