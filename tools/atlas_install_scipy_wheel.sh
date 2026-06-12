#!/usr/bin/env bash
set -e

WHEEL=/root/wave_yolov5_poc/wheels/scipy-1.10.1-cp310-cp310-manylinux2014_aarch64.whl
TARGET=/usr/local/lib/python3.10/dist-packages

mkdir -p "$TARGET"
python3 - <<PY
import zipfile
wheel = "$WHEEL"
target = "$TARGET"
with zipfile.ZipFile(wheel) as zf:
    zf.extractall(target)
print("installed", wheel, "to", target)
PY

python3 - <<'PY'
import scipy
print(scipy.__version__)
PY
