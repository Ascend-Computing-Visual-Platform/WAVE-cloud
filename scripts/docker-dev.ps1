# 开发用 Docker Compose 启动（禁用 v2 交互菜单，Ctrl+C 可正常退出）
$ErrorActionPreference = "Stop"
$env:COMPOSE_MENU = "false"
Set-Location (Split-Path $PSScriptRoot -Parent)
docker compose up @args
