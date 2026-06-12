#!/usr/bin/env bash
set -eo pipefail

source /usr/local/Ascend/ascend-toolkit/set_env.sh

ROOT=/root/wave_model_matrix
mkdir -p "$ROOT/models" "$ROOT/logs"

convert_model() {
  local name="$1"
  local onnx="$2"
  local extra="${3:-}"

  echo "=== converting ${name} ==="
  cd "$ROOT"
  atc \
    --framework=5 \
    --model="models/${onnx}" \
    --output="models/${name}" \
    --soc_version=Ascend310B4 \
    --precision_mode=force_fp16 \
    --log=info \
    ${extra} \
    2>&1 | tee "logs/atc_${name}.log"
  ls -lh "models/${name}.om"
}

case "${MODEL_NAME:-all}" in
  alexnet)
    convert_model alexnet bvlcalexnet-12.onnx
    ;;
  resnet50)
    convert_model resnet50 resnet50-v1-12.onnx '--input_shape=data:1,3,224,224'
    ;;
  yolov3)
    convert_model yolov3 yolov3-12.onnx
    ;;
  all)
    convert_model alexnet bvlcalexnet-12.onnx
    convert_model resnet50 resnet50-v1-12.onnx
    convert_model yolov3 yolov3-12.onnx
    ;;
  *)
    echo "Unknown MODEL_NAME=${MODEL_NAME}" >&2
    exit 2
    ;;
esac
