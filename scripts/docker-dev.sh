#!/usr/bin/env bash
# 开发用 Docker Compose 启动（禁用 v2 交互菜单，Ctrl+C 可正常退出）
set -euo pipefail
cd "$(dirname "$0")/.."
export COMPOSE_MENU=false
exec docker compose up "$@"
