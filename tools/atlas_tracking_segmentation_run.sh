#!/usr/bin/env bash
set -euo pipefail

WORK_DIR="${WAVE_ATLAS_WORKDIR:-/home/HwHiAiUser/wave_tracking_seg_poc}"
PY="/usr/local/miniconda3/bin/python"

set +eu
source /usr/local/Ascend/ascend-toolkit/set_env.sh >/dev/null 2>&1
set -eu
mkdir -p "${WORK_DIR}/outputs"
cd "${WORK_DIR}"

"${PY}" atlas_make_minimal_vision_onnx.py --out-dir "${WORK_DIR}"

atc --framework=5 \
  --model="${WORK_DIR}/unet_minimal.onnx" \
  --input_format=NCHW \
  --input_shape="image:1,1,96,96" \
  --output="${WORK_DIR}/unet_minimal" \
  --log=error \
  --soc_version=Ascend310B4

atc --framework=5 \
  --model="${WORK_DIR}/siamfcpp_minimal.onnx" \
  --input_format=NCHW \
  --input_shape="template:1,1,96,96;search:1,1,96,96" \
  --output="${WORK_DIR}/siamfcpp_minimal" \
  --log=error \
  --soc_version=Ascend310B4

cp /home/HwHiAiUser/samples/notebooks/07-Unet++/unetplusplus.om "${WORK_DIR}/unetplusplus.om"
"${PY}" atlas_tracking_segmentation_verify.py
