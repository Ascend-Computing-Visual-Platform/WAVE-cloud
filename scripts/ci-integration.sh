#!/usr/bin/env bash
# 与 .github/workflows/ci.yml 中 frontend / backend-test job 对齐（不含 pre-commit 自身）。
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
VENV_DIR="$ROOT/backend/.venv"

resolve_venv_python() {
  if [ -x "$VENV_DIR/bin/python" ]; then
    echo "$VENV_DIR/bin/python"
    return 0
  fi
  if [ -f "$VENV_DIR/Scripts/python.exe" ]; then
    echo "$VENV_DIR/Scripts/python.exe"
    return 0
  fi
  if [ -f "$VENV_DIR/Scripts/python" ]; then
    echo "$VENV_DIR/Scripts/python"
    return 0
  fi
  return 1
}

create_venv_if_missing() {
  if resolve_venv_python >/dev/null; then
    return 0
  fi
  echo "✨ [WAVE-CI] 创建 backend/.venv（避免 WSL/Debian 系统 Python 的 PEP 668 限制）…"
  for creator in python3 python py; do
    if ! command -v "$creator" &>/dev/null; then
      continue
    fi
    if [ "$creator" = "py" ]; then
      if "$creator" -3.12 -m venv "$VENV_DIR" 2>/dev/null; then
        return 0
      fi
      if "$creator" -m venv "$VENV_DIR" 2>/dev/null; then
        return 0
      fi
    else
      if "$creator" -m venv "$VENV_DIR" 2>/dev/null; then
        return 0
      fi
    fi
  done
  echo "❌ 无法创建 backend/.venv。请手动执行: python3 -m venv backend/.venv" >&2
  exit 1
}

select_python_exe() {
  # 显式指定时优先（调试 / CI 覆盖）
  if [ -n "${WAVE_CI_PYTHON:-}" ]; then
    echo "$WAVE_CI_PYTHON"
    return 0
  fi

  create_venv_if_missing
  local venv_py
  venv_py="$(resolve_venv_python)"
  if [ -n "$venv_py" ]; then
    echo "$venv_py"
    return 0
  fi

  # Conda 已激活时可用当前环境（可选）
  if [ -n "${CONDA_PREFIX:-}" ] && [ -x "$CONDA_PREFIX/bin/python" ]; then
    echo "$CONDA_PREFIX/bin/python"
    return 0
  fi

  echo "❌ 未找到可用的 Python 虚拟环境。" >&2
  exit 1
}

PYTHON_EXE="$(select_python_exe)"
echo "✨ [WAVE-CI] 正在使用 Python 解释器: $($PYTHON_EXE --version 2>&1)"

# 1. 前端体检
cd "$ROOT/frontend"
npm ci
npm run test
npm run build
test -f "$ROOT/frontend/dist/index.html"

# 2. 后端体检（始终在 venv 内安装依赖并跑 pytest）
cd "$ROOT"
"$PYTHON_EXE" -m pip install -r requirements-dev.txt -q
cd "$ROOT/backend"
"$PYTHON_EXE" -m pytest tests/ -v --tb=short
