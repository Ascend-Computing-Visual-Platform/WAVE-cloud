# 開發與 CI

[English](../../../development-and-ci.md) · [简体中文](../../zh-CN/docs/development-and-ci.md) · **繁體中文** · [日本語](../../ja/docs/development-and-ci.md) · [Français](../../fr/docs/development-and-ci.md) · [Español](../../es/docs/development-and-ci.md)

本文件說明本地/Docker 啟動方式、測試指令，以及 `.github/workflows/ci.yml` 的**目前實際行為**。環境變數請參閱 [configuration.md](../../../configuration.md)，生產環境檢核條件請參閱 [production-readiness.md](../../../production-readiness.md)。

## 執行環境

| 元件 | 約定 |
|---|---|
| Python | `.python-version`（3.12）；`pyproject.toml` 要求 `>=3.11,<3.14` |
| Node.js | `.nvmrc` / GitHub Actions 使用 22.x |
| Python 相依套件 | `requirements.txt`、`requirements-dev.txt` |
| 前端相依套件 | `frontend/package.json`、`frontend/package-lock.json` |

## Docker 開發

```bash
cp .env.example .env
# 編輯 .env；至少需替換 JWT_SECRET

docker compose up --build
# 背景執行：docker compose up --build -d
# 停止執行：docker compose down
```

| 服務 | 網址 |
|---|---|
| 前端 | `http://127.0.0.1:5173` |
| 後端健康檢查 | `http://127.0.0.1:5000/health` |

遠端存取與防火牆設定請見 [deploy-network.md](../../../deploy-network.md)。

## 本地開發

### 後端

```bash
python -m venv backend/.venv
# Windows: backend\.venv\Scripts\activate
source backend/.venv/bin/activate
pip install -r requirements.txt
cd backend
python -m alembic upgrade head
uvicorn app.main:asgi_app --reload --host 0.0.0.0 --port 5000
```

必須使用 `app.main:asgi_app` 才能包含 Socket.IO；`app.main:app` 僅提供 REST 服務。

### 前端

```bash
cd frontend
npm ci
npm run dev
```

Vite 會從儲存庫根目錄讀取 `.env*`，開發代理預設指向 `http://127.0.0.1:5000`。

## Training Agent 除錯與聯調

儲存庫目前保留兩種運作模式：

| 模式 | 用途 | 是否執行真實 runner？ |
|---|---|---|
| `backend/scripts/agent_ingest_demo.py` | 僅驗證 claim、日誌、指標與 finish 協定 | 否，僅推送示範指標 |
| `backend/app/tasks/training_agent_worker.py` | 於後端 lifespan 中選擇性啟動的本地 worker | 是，會啟動 `tools/wave_train.py` |

執行真實 worker 需同時設定以下兩項：

```dotenv
JOB_AGENT_SECRET=replace-me
WAVE_TRAINING_AGENT_ENABLED=true
```

此方式適用於受控的單一行程開發環境。當生產環境 Gunicorn 執行多個 Web worker 時，每個 worker 行程都會執行 lifespan——在尚未引入獨立佇列或分散式鎖前，切勿以此方式部署多個 Training Agent。

協定示範：

```bash
python backend/scripts/agent_ingest_demo.py --steps 5
python backend/scripts/agent_ingest_demo.py --steps 5 --fail-at 3
```

## 測試與檢查

### 前端

```bash
cd frontend
npm ci --ignore-scripts
npm run lint:ci
npm run test:ci
npm run build
```

### 後端

```bash
pip install -r requirements-dev.txt
flake8 backend/ --config backend/.flake8
cd backend
pytest tests/ -n auto --dist worksteal -q --tb=short
```

本地執行需要 `pytest-xdist`，該套件由 `requirements-dev.txt` 提供。

### 本地整合腳本

| 腳本 | 用途 |
|---|---|
| `scripts/ci-local.ps1` | Windows 本地完整檢查 |
| `scripts/ci-local.sh` | Unix 本地完整檢查 |
| `scripts/ci-integration.sh` | 執行前端 test/build + 後端 pytest 的整合檢查 |

這些腳本用於提交前的自我檢查，但**並非目前 GitHub Actions job 的逐行鏡像**；確切的 CI 指令以 `.github/workflows/ci.yml` 為準。

## GitHub Actions 的實際行為

觸發條件：對 `dev` 與 `main` 發起 `pull_request` 或 `push`。同一 ref 的新執行會自動取消先前仍在進行中的執行。

目前所有 job 皆無條件執行，且**沒有路徑過濾**：

| Job | 是否每次執行 | 實際步驟 |
|---|---|---|
| `frontend` | 是 | Node 22 → `npm ci --ignore-scripts` → `lint:ci` → `test:ci` → `build` |
| `backend` | 是 | Python 版本檔 → 安裝 `uv`/dev 相依套件 → Flake8 → `black==24.10.0 --check` → `pytest -n auto --dist worksteal` |
| `docs` | 是 | `python3 scripts/check_md_links.py` |
| `secrets` | 是 | 對本分支新增的提交執行 `gitleaks` 掃描 |
| `hygiene` | 是 | 檔案衛生類 `pre-commit` hooks |
| `dependencies` | 是（建議模式） | `npm audit --omit=dev` + `pip-audit -r requirements.txt` |

因此，即使僅修改 `docs/**`，前端與後端 job 仍會執行。儲存庫目前**不再**包含舊版文件中所述的 `changes` 或 `backend-test` job，亦無僅修改文件時的自動略過機制。

## pre-commit

`.pre-commit-config.yaml` 為本地 hook 設定（CI 的 `hygiene` job 僅執行其中的檔案衛生類 hooks）：

```bash
pip install pre-commit
pre-commit install
pre-commit install --hook-type pre-push
pre-commit run --all-files
```

主要 hooks 包含檔案衛生檢查、Black、Flake8、前端 ESLint、前端測試，以及位於 `pre-push` 階段的 `ci-integration`。變更 CI 設定時，應明確決定是否同步更新本地 hooks，切勿預設兩者會自動保持一致。

## 生產映像檔

```bash
docker build -f deploy/Dockerfile -t wave-cloud:latest .
docker compose -f deploy/docker-compose.prod.yml up -d
```

目前的生產映像檔執行 Gunicorn + 4 個 Uvicorn worker。部署前必須完成：

- 設定 `WAVE_PRODUCTION=true`；
- 使用非預設 JWT 密鑰、非萬用字元 CORS 與非 SQLite 資料庫；
- 設定真實的 Nginx 網域與 TLS 憑證；
- 解決行程內限流與每個 Web worker 皆會啟動背景任務的問題。

完整檢核清單請參閱 [production-readiness.md](../../../production-readiness.md)。

## Copilot 專項測試

```bash
python -m pytest backend/tests/test_copilot_api.py backend/tests/test_copilot_intent.py backend/tests/test_copilot_llm.py backend/tests/test_copilot_tools.py -v
```

功能與設定請見 [backend.md](../../../backend.md)（`/api/copilot`）。
