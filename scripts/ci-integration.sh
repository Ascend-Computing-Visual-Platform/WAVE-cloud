#!/usr/bin/env bash
# 与 .github/workflows/ci.yml 中 frontend / backend-test job 对齐。
# CI 不在 pre-commit job 内调用本脚本；本地由 pre-push hook 或 ci-local.sh 使用。
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
CI_TMP_ROOT="${WAVE_CI_TMP_ROOT:-$ROOT/.pytest-tmp-codex/ci-temp}"
mkdir -p "$CI_TMP_ROOT"
export TMPDIR="$CI_TMP_ROOT"
export TMP="$CI_TMP_ROOT"
export TEMP="$CI_TMP_ROOT"

_venv_python() {
  # WSL 可调用 Windows 下创建的 venv
  if [ -f "$ROOT/backend/.venv/Scripts/python.exe" ]; then
    echo "$ROOT/backend/.venv/Scripts/python.exe"
  elif [ -x "$ROOT/backend/.venv/bin/python" ]; then
    echo "$ROOT/backend/.venv/bin/python"
  elif [ -x "$ROOT/backend/.venv/Scripts/python" ]; then
    echo "$ROOT/backend/.venv/Scripts/python"
  fi
}

_bootstrap_python() {
  if [ -n "${CONDA_PREFIX:-}" ] && [ -x "${CONDA_PREFIX}/bin/python" ]; then
    echo "${CONDA_PREFIX}/bin/python"
  elif [ -n "${CONDA_PREFIX:-}" ] && [ -x "${CONDA_PREFIX}/python" ]; then
    echo "${CONDA_PREFIX}/python"
  elif command -v python3 >/dev/null 2>&1; then
    echo python3
  else
    echo python
  fi
}

_has_pip() {
  "$1" -m pip --version >/dev/null 2>&1
}

_ensure_pip() {
  local py="$1"
  if _has_pip "$py"; then
    return 0
  fi
  if "$py" -m ensurepip --upgrade >/dev/null 2>&1 && _has_pip "$py"; then
    return 0
  fi
  if command -v curl >/dev/null 2>&1; then
    local tmp
    tmp="$(mktemp)"
    if curl -fsSL https://bootstrap.pypa.io/get-pip.py -o "$tmp"; then
      "$py" "$tmp" -q
      rm -f "$tmp"
      _has_pip "$py" && return 0
    fi
    rm -f "$tmp"
  fi
  return 1
}

_resolve_python() {
  local existing bootstrap

  existing="$(_venv_python)"
  if [ -n "$existing" ] && _ensure_pip "$existing"; then
    echo "$existing"
    return
  fi
  if [ -n "$existing" ]; then
    echo "✨ [WAVE-CI] backend/.venv 无效，将重新创建" >&2
    rm -rf "$ROOT/backend/.venv"
  fi

  # 已激活 Conda：环境内 pip 不受 PEP 668 限制
  if [ -n "${CONDA_PREFIX:-}" ]; then
    if [ -x "${CONDA_PREFIX}/bin/python" ] && _has_pip "${CONDA_PREFIX}/bin/python"; then
      echo "${CONDA_PREFIX}/bin/python"
      return
    fi
    if [ -x "${CONDA_PREFIX}/python" ] && _has_pip "${CONDA_PREFIX}/python"; then
      echo "${CONDA_PREFIX}/python"
      return
    fi
  fi

  # Debian/Ubuntu/WSL 系统 Python 受 PEP 668 保护，必须在 venv 内安装依赖
  bootstrap="$(_bootstrap_python)"
  echo "✨ [WAVE-CI] 创建 backend/.venv（避免系统 Python 全局 pip）" >&2
  if "$bootstrap" -m venv --help 2>/dev/null | grep -q -- '--upgrade-deps'; then
    "$bootstrap" -m venv --upgrade-deps "$ROOT/backend/.venv"
  else
    "$bootstrap" -m venv "$ROOT/backend/.venv"
  fi
  existing="$(_venv_python)"
  if [ -z "$existing" ]; then
    echo "✨ [WAVE-CI] 无法创建 backend/.venv" >&2
    exit 1
  fi
  if ! _ensure_pip "$existing"; then
    echo "✨ [WAVE-CI] 无法在 venv 中安装 pip；请安装 python3-venv 或在本机用 conda 创建 backend/.venv" >&2
    exit 1
  fi
  echo "$existing"
}

PYTHON_EXE="$(_resolve_python)"
echo "✨ [WAVE-CI] 正在使用 Python 解释器: $($PYTHON_EXE --version 2>&1)"

# 1. 前端体检
cd "$ROOT/frontend"
npm ci --ignore-scripts
npm run test
npm run build
test -f "$ROOT/frontend/dist/index.html"

# 2. 后端体检
cd "$ROOT"
"$PYTHON_EXE" -m pip install -r requirements-dev.txt -q

cd "$ROOT/backend"
"$PYTHON_EXE" -m pytest tests/ -v --tb=short
