#!/usr/bin/env bash
set -eo pipefail

source /usr/local/Ascend/ascend-toolkit/set_env.sh

WORK=/root/wave_yolo26_poc
mkdir -p "$WORK/models" "$WORK/logs" "$WORK/results"

atc \
  --model="$WORK/models/yolo26n.onnx" \
  --framework=5 \
  --output="$WORK/models/yolo26n" \
  --soc_version=Ascend310B4 \
  --input_shape="images:1,3,640,640" \
  --precision_mode=force_fp16 \
  > "$WORK/logs/atc_yolo26n.log" 2>&1

ls -lh "$WORK/models/yolo26n.om"
tail -40 "$WORK/logs/atc_yolo26n.log"
