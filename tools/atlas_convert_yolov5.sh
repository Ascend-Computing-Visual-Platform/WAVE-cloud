#!/usr/bin/env bash
set -eo pipefail

source /usr/local/Ascend/ascend-toolkit/set_env.sh

cd /root/wave_yolov5_poc
mkdir -p models logs

atc \
  --framework=5 \
  --model=models/yolov5n.onnx \
  --output=models/yolov5n \
  --soc_version=Ascend310B4 \
  --precision_mode=force_fp16 \
  --log=info \
  2>&1 | tee logs/atc_yolov5n.log

ls -lh models/yolov5n.om
