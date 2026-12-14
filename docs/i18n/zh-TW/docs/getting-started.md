# 開發者入門（面向外部貢獻者）

[English](../../../getting-started.md) · [简体中文](../../zh-CN/docs/getting-started.md) · **繁體中文** · [日本語](../../ja/docs/getting-started.md) · [Français](../../fr/docs/getting-started.md) · [Español](../../es/docs/getting-started.md)

本指南專為**首次造訪本儲存庫的外部貢獻者**撰寫：如何將專案啟動執行、如何進行修改、提交前必須通過哪些檢查，以及常見的注意事項。
目標是讓您在 30 分鐘內成功跑通環境，並提交一個可供審查的 PR。

> 詳細的環境變數與 Training Agent 除錯方式，請參閱 [development-and-ci.md](development-and-ci.md) 與 [configuration.md](../../../configuration.md)；
> 目前專案狀態（哪些功能可用、哪些為部分實現），請參閱 [project-progress.md](project-progress.md)。

## 儲存庫目錄結構

| 目錄 | 內容 |
|---|---|
| `frontend/` | React + Vite + TypeScript 主控台（Zustand 狀態管理，UI 文案透過 i18n 管理） |
| `backend/` | FastAPI 服務：身分驗證、工作區/專案、資料集、訓練與部署 API、Agent（`backend/app/vela/`） |
| `tools/` | 訓練/推論/部署輔助腳本。**注意**：部分腳本會單獨上傳至遠端訓練環境，因此必須保持自包含（切勿匯入同目錄下的兄弟模組） |
| `deploy/` · `k8s/` | 華為雲 / CCE 部署清單與範例 |
| `packaging/wave-client/` | 本地客戶端封裝（Docker + 啟停腳本） |
| `docs/` | 文件。對外文件與內部資料的分層見 [docs/README.md](README.md) |
| `scripts/` | 與 CI 對齊的本地檢查腳本與工具 |

## 前置需求

| 相依項目 | 版本 | 說明 |
|---|---|---|
| Python | 3.12（相容於 3.11–3.13） | 見 `.python-version` 與 `pyproject.toml` |
| Node.js | 22 | 見 `.nvmrc`，與 `frontend/package.json` 的 `engines.node` 相符 |
| uv | 最新版本 | CI 用於安裝相依套件（`pip install uv`） |
| Docker | 選用 | 用於一鍵全端開發；您也可分別啟動前後端 |
| git + SSH key | — | 推送至本儲存庫時必須具備；見 [CONTRIBUTING.md](../CONTRIBUTING.md) |

## 啟動專案

### A. 一鍵 Docker 開發（最簡便）

```bash
cp .env.example .env      # 至少需替換 JWT_SECRET
docker compose up --build
```

| 服務 | 網址 |
|---|---|
| 前端 | http://127.0.0.1:5173 |
| API | http://127.0.0.1:5000 |

在 Windows 上請使用 `./scripts/docker-dev.ps1 --build`；停止服務請執行 `docker compose down`。

### B. 分別啟動行程（修改程式碼時更快速）

```bash
# 後端（相依套件從儲存庫根目錄安裝）
pip install -r requirements-dev.txt
cd backend && pytest tests/ -v          # 先確認環境可正常運作

# 前端
cd frontend
npm ci
npm run dev
```

## 先安裝本地 Hooks

`pre-commit` 與 `black` **不包含**在 `requirements-dev.txt` 中，必須另外安裝（與 [development-and-ci.md](development-and-ci.md) 一致）：

```bash
pip install pre-commit
pre-commit install                      # 於 commit 時觸發
pre-commit install --hook-type pre-push # 於 push 時觸發（執行 ci-integration）
pre-commit run --all-files              # 手動完整執行一次
```

## 提交前必須執行的自我檢查

下列指令即為 CI 採用的確切基準。**推送前請先於本地執行**，以避免整輪 CI 失敗重來：

```bash
# 與 CI 對齊的完整本地檢查（pre-commit + 整合測試）
bash scripts/ci-local.sh                # Windows: .\scripts\ci-local.ps1

# 或僅執行您修改的那一側
cd backend && flake8 . --config .flake8 && pytest tests/ -n auto --dist worksteal -q
pre-commit run black --all-files        # 或：uvx black==24.10.0 --check backend/（CI 使用 24.10.0）
cd frontend && npm run lint:ci && npm run test:ci && npm run build
python3 scripts/check_md_links.py       # 儲存庫內文件相對連結
```

常見注意事項：

- **`black` 與 `flake8` 的行寬設定不同**：`flake8` 設定為 120 字元寬度，而 CI 同時會執行 `black==24.10.0 --check`（預設 88 字元寬度）。兩者皆須通過，且長行該如何換行由 `black` 決定——僅通過其中一項不代表能通過 CI。`black` 透過 `pre-commit` 或單獨安裝提供，不包含於 `requirements-dev.txt` 中。
- **`npm run test:coverage` 不在 CI 執行路徑上**：它偶爾會因 vitest v8 provider 的上游競爭條件而失敗（見 issue #193）；CI 執行的是 `test:ci`。
- **後端測試耗時較長**（4 核心約 20 分鐘）：更改相依套件或框架版本時，建議先跑針對性關鍵字子集以快速取得回饋，最後再跑完整測試套件作為最終關卡；`-n auto --dist worksteal` 與 CI 分片方式一致。
- 安裝完成後，`pre-commit` 會在 commit/push 時自動執行；`scripts/ci-local.sh` 則是手動執行的等效腳本。

## PR 流程

1. **所有 PR 皆須以 `dev` 為目標分支**。`main` 為生產分支；不接受直接向 `main` 發起 PR 或強制推送（force-push）。
2. 請使用 Conventional Commits（`fix(detect):`、`ci(deploy):`、`docs:` …），並以模組名稱作為 scope。
3. CI 關卡：Frontend、Backend、Docs（相對連結）、Secret scan（僅針對本分支新增提交）、Repo hygiene（檔案衛生類 hook）、Dependency audit（建議性質，不阻斷合併）。
4. **至少需要一次審查通過。** 檢查全綠不等於已核准；若已請求審查但尚未執行（例如因機器人配額失敗），請等待審查完成後再合併。
5. 若是首次貢獻，建議先建立 issue 說明意圖，避免大型改動遭到退回。

## UI 語言支援範圍

**目前僅支援 `zh-CN`**——這是設定檔的事實，而非猜測：

- 在 `frontend/src/i18n/index.ts` 中，`lng` 與 `fallbackLng` 皆為 `zh-CN`，且 `resources` 僅註冊了 `zh-CN`；
- 字串資源存放於 `frontend/src/i18n/locales/zh-CN/*.json`（共 10 個命名空間：`common` / `nav` / `workspace` / `workflows` / `agent` / `projects` / `auth` / `deploy` / `models` / `trainStudio`）。

對貢獻者的要求：

- **新增或更新 UI 字串時，一律放入對應命名空間的 JSON 檔案中**——切勿在元件中硬編碼字串；
- 在未新增對應語系資源前，切勿將 UI 字串改為英文或其他語言；
- 若要新增 UI 語言：請建立 `i18n/locales/<lng>/` 目錄、於 `index.ts` 中註冊，並加入語系切換入口——建議先開啟 issue 對齊支援範圍。

## 選用相依套件與授權條款

- 預設安裝（`requirements.txt`）在 **Apache-2.0** 授權下是乾淨合規的。
- **YOLO 訓練/推論相依於 `ultralytics`，該套件以 AGPL-3.0 授權釋出**，因此**不包含在預設安裝中**。需要時請透過 `pip install -r requirements-yolo.txt` 顯式安裝；安裝並使用即代表您接受 AGPL-3.0 條款（適用於 `ultralytics` 本身及您透過網路服務分發或提供的任何組合作品）。缺少該相依套件時，程式碼會給出可採取行動的明確錯誤提示，而非拋出未處理的 `ImportError`。
- 第三方相依套件的授權條款與歸屬要求見 [THIRD-PARTY-NOTICES.md](../../../../THIRD-PARTY-NOTICES.md)。

## 安全與溝通管道

- **安全漏洞：切勿開啟公開 issue**——請使用 [SECURITY.md](../SECURITY.md) 中的私密管道。
- 一般問題與建議：請使用儲存庫的 issue 範本；提交前請先搜尋是否已有類似的 issue。
- 涉及 Agent 工具允許清單、proposal 審批與 MCP 邊界的變更屬於安全敏感範圍——請務必在 PR 描述中說明變更動機。
