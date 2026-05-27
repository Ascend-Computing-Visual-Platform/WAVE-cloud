#!/usr/bin/env bash
# 与 .github/workflows/ci.yml 中 frontend / backend-test job 对齐（不含 pre-commit 自身）。
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
VENV_DIR="$ROOT/backend/.venv"

log() {
  echo "[WAVE-CI] $*" >&2
}

resolve_venv_python() {
  if [ -x "$VENV_DIR/bin/python" ]; then
    echo "$VENV_DIR/bin/python"
    return 0
  fi
  if [ -x "$VENV_DIR/Scripts/python.exe" ]; then
    echo "$VENV_DIR/Scripts/python.exe"
    return 0
  fi
  if [ -x "$VENV_DIR/Scripts/python" ]; then
    echo "$VENV_DIR/Scripts/python"
    return 0
  fi
  return 1
}

is_valid_python() {
  local py="$1"
  [ -n "$py" ] && [ -x "$py" ] && "$py" -c "import sys" >/dev/null 2>&1
}

create_venv_if_missing() {
  local py
  py="$(resolve_venv_python 2>/dev/null || true)"
  if is_valid_python "$py"; then
    return 0
  fi

  if [ -d "$VENV_DIR" ]; then
    log "Removing invalid backend/.venv (e.g. Windows layout on Linux runner)"
    rm -rf "$VENV_DIR"
  fi

  log "Creating backend/.venv"
  local creator=""
  for c in python3 python; do
    if command -v "$c" &>/dev/null; then
      creator="$c"
      break
    fi
  done
  if [ -z "$creator" ] && command -v py &>/dev/null; then
    creator="py"
  fi
  if [ -z "$creator" ]; then
    log "ERROR: no python3/python found to create venv"
    exit 1
  fi

  if [ "$creator" = "py" ]; then
    "$creator" -3.12 -m venv "$VENV_DIR" || "$creator" -m venv "$VENV_DIR"
  else
    "$creator" -m venv "$VENV_DIR"
  fi

  py="$(resolve_venv_python)"
  if ! is_valid_python "$py"; then
    log "ERROR: venv creation failed at $VENV_DIR"
    exit 1
  fi
}

select_python_exe() {
  if [ -n "${WAVE_CI_PYTHON:-}" ]; then
    if ! is_valid_python "$WAVE_CI_PYTHON"; then
      log "ERROR: WAVE_CI_PYTHON is not executable: $WAVE_CI_PYTHON"
      exit 1
    fi
    echo "$WAVE_CI_PYTHON"
    return 0
  fi

  create_venv_if_missing

  local venv_py
  venv_py="$(resolve_venv_python)"
  if is_valid_python "$venv_py"; then
    echo "$venv_py"
    return 0
  fi

  if [ -n "${CONDA_PREFIX:-}" ] && is_valid_python "$CONDA_PREFIX/bin/python"; then
    echo "$CONDA_PREFIX/bin/python"
    return 0
  fi

  log "ERROR: no usable Python virtualenv"
  exit 1
}

PYTHON_EXE="$(select_python_exe)"
log "Using Python: $($PYTHON_EXE --version 2>&1)"

export PIP_INDEX_URL="https://mirrors.aliyun.com/pypi/simple/"
export PIP_TRUSTED_HOST="mirrors.aliyun.com"
export NPM_CONFIG_REGISTRY="https://registry.npmmirror.com"
export NPM_CONFIG_AUDIT=false
export NPM_CONFIG_DISTURL="https://npmmirror.com/mirrors/node/"
export NPM_CONFIG_ELECTRON_MIRROR="https://npmmirror.com/mirrors/electron/"
export NPM_CONFIG_SASS_BINARY_SITE="https://npmmirror.com/mirrors/node-sass/"

# 1. 前端体检（npmmirror 国内 npm 源）
cd "$ROOT/frontend"
# 不跑 postinstall：避免 copy-fontawesome 改写已提交的 public/fontawesome（pre-commit 会报 files were modified）
npm ci --ignore-scripts
npm run test
npm run build
test -f "$ROOT/frontend/dist/index.html"

# 2. 后端体检（始终在 venv 内安装依赖并跑 pytest）
cd "$ROOT"
"$PYTHON_EXE" -m pip install --index-url "$PIP_INDEX_URL" --trusted-host "$PIP_TRUSTED_HOST" -r requirements-dev.txt -q
cd "$ROOT/backend"
"$PYTHON_EXE" -m pytest tests/ -v --tb=short
