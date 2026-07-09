#!/usr/bin/env bash
set -e
python3 - <<'PY'
import numpy
print(numpy.__version__)
PY
