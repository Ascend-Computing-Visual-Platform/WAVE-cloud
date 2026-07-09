#!/usr/bin/env bash
set +e

source /usr/local/Ascend/ascend-toolkit/set_env.sh >/dev/null 2>&1 || true

echo "=== CANN ==="
command -v atc || true
atc --help | head -5 || true

echo "=== benchmark tools ==="
command -v ais_bench || true
python3 -m ais_bench --help 2>/dev/null | head -40 || true
find / -maxdepth 4 \( -iname "*ais_bench*" -o -iname "benchmark*" -o -iname "msame" \) 2>/dev/null | head -100 || true

echo "=== python modules ==="
python3 - <<'PY'
import importlib.util
import sys

print(sys.version)
for name in ["acl", "acllite", "numpy", "cv2", "PIL", "onnxruntime", "torch"]:
    spec = importlib.util.find_spec(name)
    print(name, bool(spec), spec.origin if spec else "")
PY

echo "=== samples ==="
find /root /usr/local/Ascend -maxdepth 6 -type f \( -iname "*yolo*" -o -iname "*.om" -o -iname "*.onnx" -o -iname "*.pipeline" \) 2>/dev/null | head -200 || true
