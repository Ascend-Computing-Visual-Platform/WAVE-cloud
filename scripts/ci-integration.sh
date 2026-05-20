#!/usr/bin/env bash
# 与 .github/workflows/ci.yml 中 frontend / backend-test job 对齐（不含 pre-commit 自身）。
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

# ==================== 🚀 智能 Python 解释器路由（解决多版本冲突） ====================
if [ -n "${CONDA_PREFIX:-}" ]; then
    # 1. 优先：如果用户激活了 Conda 环境，直接使用当前环境的 Python
    PYTHON_EXE="$CONDA_PREFIX/python"
elif [ -f "$ROOT/backend/.venv/Scripts/python" ]; then
    # 2. 其次：如果本地建立了标准的 Windows venv 虚拟环境
    PYTHON_EXE="$ROOT/backend/.venv/Scripts/python"
elif [ -f "D:/Anaconda3/python.exe" ]; then
    # 3. 兜底本地：定向锁定你本机的 Anaconda 3.12 绝对路径
    PYTHON_EXE="D:/Anaconda3/python.exe"
elif command -v python3 &> /dev/null; then
    # 4. 兼容 Linux/Mac/云端：若存在 python3 裸命令则使用
    PYTHON_EXE="python3"
else
    # 5. 最终回退
    PYTHON_EXE="python"
fi

echo "✨ [WAVE-CI] 正在使用 Python 解释器: $($PYTHON_EXE --version 2>&1)"
# ====================================================================================

# 1. 前端体检
cd "$ROOT/frontend"
npm ci
npm run test
npm run build
test -f "$ROOT/frontend/dist/index.html" # 检查构建产物是否存在

# 2. 后端体检（将裸 python 全部替换为精确路由的 $PYTHON_EXE）
cd "$ROOT"

# WSL/Linux 的 Python 3.12+ 禁止系统级 pip 安装（PEP 668），需要 --break-system-packages
PIP_FLAGS="-q"
if [[ "$PYTHON_EXE" == "python3" ]] && ! [[ -n "${CONDA_PREFIX:-}" || -d "$ROOT/backend/.venv" ]]; then
    PIP_FLAGS="-q --break-system-packages"
fi
$PYTHON_EXE -m pip install -r requirements-dev.txt $PIP_FLAGS

cd "$ROOT/backend"
$PYTHON_EXE -m pytest tests/ -v --tb=short
