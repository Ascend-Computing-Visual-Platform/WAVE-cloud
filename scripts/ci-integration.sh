#!/usr/bin/env bash
# 与 .github/workflows/ci.yml 中 frontend / backend-test job 对齐（不含 pre-commit 自身）。
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT/frontend"
npm ci
npm run test
npm run build
test -f "$ROOT/frontend/dist/index.html"
cd "$ROOT"
python -m pip install -r requirements-dev.txt -q
cd "$ROOT/backend"
python -m pytest tests/ -v --tb=short
