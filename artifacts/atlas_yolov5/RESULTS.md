# Atlas YOLOv5n 验证测试报告

测试日期：2026-06-03

## 运行环境

- 硬件设备：Atlas 200I DK A2 / 昇腾310B4
- 开发板主机名：`davinci-mini`
- 源模型：Ultralytics YOLOv5 v7.0 轻量化模型 `yolov5n.onnx`
- 转换后离线模型路径：`/root/wave_yolov5_poc/models/yolov5n.om`
- 模型转换脚本（Windows本地）：`D:\GitHub\WAVE-cloud\tools\atlas_convert_yolov5.sh`
- 性能基准测试脚本（Windows本地）：`D:\GitHub\WAVE-cloud\tools\atlas_yolov5_bench.py`
- 图像检测推理脚本（Windows本地）：`D:\GitHub\WAVE-cloud\tools\atlas_yolov5_detect.py`

## 模型转换信息

- 开发板内ONNX源文件：`/root/wave_yolov5_poc/models/yolov5n.onnx`
- 开发板内昇腾OM离线模型：`/root/wave_yolov5_poc/models/yolov5n.om`
- OM模型占用大小：4.6 MB
- ATC转换日志（开发板）：`/root/wave_yolov5_poc/logs/atc_yolov5n.log`
- 转换结果：`ATC模型转换成功`

## 模型吞吐性能

基准输入：FP16格式随机张量，尺寸 `1×3×640×640`

- 预热迭代轮数：10轮
- 有效测试轮数：100轮
- 模型输出维度：`(1, 25200, 85)`
- 单帧平均推理耗时：`28.2416 ms/帧`
- 纯模型推理帧率：`35.4088 FPS`

> 说明：该帧率仅为ACLLite调用OM模型的**纯前向推理速度**，不含摄像头/视频流前后处理的全链路帧率。

## 单张图片检测测试

输入原图：

- Windows本地路径：`D:\GitHub\WAVE-cloud\artifacts\atlas_yolov5\bus.jpg`
- 开发板存放路径：`/root/wave_yolov5_poc/images/bus.jpg`

推理结果图：

- Windows本地路径：`D:\GitHub\WAVE-cloud\artifacts\atlas_yolov5\bus_detect.jpg`
- 开发板输出路径：`/root/wave_yolov5_poc/results/bus_detect.jpg`

单图全链路推理耗时：

- `70.0150 ms`

检出目标明细：


| 目标类别 | 置信度   | 检测框坐标[x1, y1, x2, y2]          |
| ---- | ----- | ------------------------------ |
| 行人   | 0.812 | `[49.8, 398.5, 206.7, 897.5]`  |
| 行人   | 0.801 | `[220.1, 408.8, 348.6, 864.4]` |
| 行人   | 0.599 | `[679.4, 384.3, 814.0, 872.9]` |
| 大巴车  | 0.547 | `[47.5, 241.5, 818.2, 778.6]`  |


## 精度补充备注

本次测试仅通过单张样图验证模型可正常检出COCO数据集类别，**未使用完整COCO val2017数据集做mAP精度全量评测**。

YOLOv5 v7.0官方 yolov5n(输入640尺寸)基准指标参考：

- `mAP@0.5:0.95`：`28.0`
- `mAP@0.5`：`45.7`
- 模型参数量：`190万`
- 运算量FLOPs：`4.5G`

若要出具正式工程级精度结论，需基于转换后的OM模型运行COCO128或COCO val2017完整数据集，并统计对应mAP指标。
