#!/usr/bin/env bash
# 提交前手动跑完整本地 CI（pre-commit lint + ci-integration，与 GitHub Actions 一致）。
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"
python -m pre_commit run --all-files
exec "$ROOT/scripts/ci-integration.sh"
