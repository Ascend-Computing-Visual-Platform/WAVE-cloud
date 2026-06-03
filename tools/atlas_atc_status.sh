#!/usr/bin/env bash
set +e
echo "=== processes ==="
ps -ef | grep -E 'atc|ccec|fusion|te_fusion' | grep -v grep || true
echo "=== files ==="
ls -lh /root/wave_yolov5_poc/models /root/wave_yolov5_poc/logs 2>/dev/null || true
echo "=== log tail ==="
tail -80 /root/wave_yolov5_poc/logs/atc_yolov5n.log 2>/dev/null || true
