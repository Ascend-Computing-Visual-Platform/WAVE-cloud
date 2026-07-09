# 昇腾 310B4 分类模型支持性验证记录

日期：2026-06-03

## 结论摘要


| 模型       | 支持结论 | OM 转换 | ACL 推理 | 输入                 | 输出            | 平均延迟         | 纯模型 FPS        | OM 大小    |
| -------- | ---- | ----- | ------ | ------------------ | ------------- | ------------ | -------------- | -------- |
| AlexNet  | 支持   | 成功    | 成功     | FP32 `1x3x224x224` | FP32 `1x1000` | `15.8176 ms` | `63.2209 FPS`  | `117 MB` |
| ResNet50 | 支持   | 成功    | 成功     | FP32 `1x3x224x224` | FP32 `1x1000` | `8.4918 ms`  | `117.7603 FPS` | `50 MB`  |


说明：这里的 FPS 是 ACLLite 执行 OM 的纯模型推理吞吐，不包含图像读取、预处理、后处理、摄像头或视频流开销。

## 环境

- 开发板：Atlas 200I DK A2
- NPU：Ascend 310B4
- 主机名：`davinci-mini`
- CANN/ATC：`/usr/local/Ascend/ascend-toolkit`
- 工作目录：`/root/wave_model_matrix`
- 本地记录目录：`D:\GitHub\WAVE-cloud\artifacts\atlas_model_matrix`

## 模型来源


| 模型       | ONNX 文件               | 来源                                                                                                |
| -------- | --------------------- | ------------------------------------------------------------------------------------------------- |
| AlexNet  | `bvlcalexnet-12.onnx` | [Hugging Face ONNX Model Zoo: bvlcalexnet-12](https://huggingface.co/onnxmodelzoo/bvlcalexnet-12) |
| ResNet50 | `resnet50-v1-12.onnx` | [Hugging Face ONNX Model Zoo: resnet50-v1-12](https://huggingface.co/onnxmodelzoo/resnet50-v1-12) |
| YOLOv3   | `yolov3-12.onnx`      | 已下载到本地，但按用户要求本轮未转换                                                                                |


本地文件：

- `D:\GitHub\WAVE-cloud\artifacts\atlas_model_matrix\bvlcalexnet-12.onnx`
- `D:\GitHub\WAVE-cloud\artifacts\atlas_model_matrix\resnet50-v1-12.onnx`
- `D:\GitHub\WAVE-cloud\artifacts\atlas_model_matrix\yolov3-12.onnx`

Atlas 文件：

- `/root/wave_model_matrix/models/bvlcalexnet-12.onnx`
- `/root/wave_model_matrix/models/resnet50-v1-12.onnx`
- `/root/wave_model_matrix/models/alexnet.om`
- `/root/wave_model_matrix/models/resnet50.om`

## 转换记录

转换脚本：

- 本地：`D:\GitHub\WAVE-cloud\tools\atlas_convert_model_matrix.sh`
- Atlas：`/root/wave_model_matrix/atlas_convert_model_matrix.sh`

### AlexNet

ATC 结果：成功。

Atlas 日志：

- `/root/wave_model_matrix/logs/atc_alexnet.log`

OM 文件：

- `/root/wave_model_matrix/models/alexnet.om`
- 大小：`117 MB`

### ResNet50

ATC 结果：成功。

ResNet50 的 ONNX 输入 batch 维为动态 `-1`，ATC 首次转换失败并提示需要指定输入 shape。最终使用固定输入：

```bash
--input_shape=data:1,3,224,224
```

Atlas 日志：

- `/root/wave_model_matrix/logs/atc_resnet50.log`

OM 文件：

- `/root/wave_model_matrix/models/resnet50.om`
- 大小：`50 MB`

## 性能测试记录

测速脚本：

- 本地：`D:\GitHub\WAVE-cloud\tools\atlas_generic_bench.py`
- Atlas：`/root/wave_model_matrix/atlas_generic_bench.py`

测试配置：

- Warmup：10 次
- Measurement：100 次
- 输入数据：随机张量
- 输入 dtype：FP32
- 输入 shape：`1x3x224x224`

### AlexNet

输出：

- 输出数量：1
- 输出 shape：`(1, 1000)`
- 输出 dtype：`float32`

性能：

- 循环次数：`100`
- 总耗时：`1.5817553489996499 s`
- 平均延迟：`15.817553489996499 ms/frame`
- 纯模型 FPS：`63.22090205874318`

### ResNet50

输出：

- 输出数量：1
- 输出 shape：`(1, 1000)`
- 输出 dtype：`float32`

性能：

- 循环次数：`100`
- 总耗时：`0.8491824740003722 s`
- 平均延迟：`8.491824740003722 ms/frame`
- 纯模型 FPS：`117.76032014522733`

## 精度口径

本轮没有下载完整 ImageNet 验证集，也没有在 Atlas 上重跑 Top-1 / Top-5。因此下面是模型卡给出的官方 ImageNet 验证精度，用于说明模型源本身的参考精度，不代表本次 Atlas 转换后完整实测精度。


| 模型             | 官方 Top-1                                                               | 官方 Top-5                                       | 说明                                                                          |
| -------------- | ---------------------------------------------------------------------- | ---------------------------------------------- | --------------------------------------------------------------------------- |
| AlexNet        | `54.80%`（表格中 v1.9/opset12 版本）；模型卡文字还给出中心裁剪 `57.1% / 80.2%` 的 BVLC 快照说明 | `78.23%`（表格中 v1.9/opset12 版本）；模型卡文字说明为 `80.2%` | 来源：[bvlcalexnet-12 模型卡](https://huggingface.co/onnxmodelzoo/bvlcalexnet-12) |
| ResNet50-v1-12 | `74.97%`                                                               | `92.33%`                                       | 来源：[resnet50-v1-12 模型卡](https://huggingface.co/onnxmodelzoo/resnet50-v1-12) |


后续如果需要“转换后精度”而不是“模型卡参考精度”，需要准备 ImageNet val 或一个固定小验证集，并对 OM 输出执行相同预处理与 Top-K 统计。

## YOLOv3 状态

 YOLOv3 当前仅保留已下载的 ONNX：

- 本地：`D:\GitHub\WAVE-cloud\artifacts\atlas_model_matrix\yolov3-12.onnx`
- Atlas：`/root/wave_model_matrix/models/yolov3-12.onnx`
