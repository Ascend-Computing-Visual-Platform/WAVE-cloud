# 貢獻指南

[English](../../../CONTRIBUTING.md) · [简体中文](../zh-CN/CONTRIBUTING.md) · **繁體中文** · [日本語](../ja/CONTRIBUTING.md) · [Français](../fr/CONTRIBUTING.md) · [Español](../es/CONTRIBUTING.md)

儲存庫核心文件預設提供英文版，並在 `docs/i18n/` 下提供 6 種語言譯本。歡迎以英文或中文提交 issue、Pull Request 及文件改進。

## 開始之前

- 您需要 **Docker**（用於全端整合開發）或本地 **Python 3.12**（`.python-version`）+ **Node.js 22**（`.nvmrc`）。
- 前端**僅使用 npm**（`frontend/package.json` 中的 `packageManager` 已固定為 npm）。儲存庫不接受 pnpm/Bun 等鎖定檔，`.gitignore` 亦會將其攔截。
- 後端相依套件定義於儲存庫根目錄的 `requirements.txt` / `requirements-dev.txt`；根目錄的 `pyproject.toml` 僅放置 pytest 與覆蓋率（coverage）設定。

## 本地開發

```bash
# 全端本地整合開發（前端 http://127.0.0.1:5173，API http://127.0.0.1:5000）
cp .env.example .env
docker compose up --build

# 後端：直接於本地執行
pip install -r requirements-dev.txt
cd backend && pytest tests/ -v

# 前端：直接於本地執行
cd frontend
npm ci
npm run dev
```

在 Windows 上，請使用 `./scripts/docker-dev.ps1 --build`、`./scripts/ci-local.ps1` 等等效腳本。

## 提交前自我檢查

```bash
# 與 CI 對齊的完整本地檢查（pre-commit + 整合測試）
bash scripts/ci-local.sh        # Windows: .\scripts\ci-local.ps1

# 僅執行單側檢查
cd backend && flake8 . --config .flake8 && pytest tests/ -n auto --dist worksteal -q
cd frontend && npm run lint:ci && npm run test:ci && npm run build
```

`npm run lint:ci` 會在執行 eslint 前先執行 `tsc -b`（型別檢查）；`npm run test:ci` 為 CI 實際執行的測試指令。`npm run test:coverage` 偶爾會受到 vitest v8 provider 上游競爭條件的影響（見 [#193](https://github.com/Ascend-Computing-Visual-Platform/WAVE-cloud/issues/193)），因此未納入 CI 執行。

## 提交規範

- **Conventional Commits**：`feat:`、`fix(scope):`、`ci(scope):`、`docs:`、`chore:`、`refactor:`。請使用模組名稱作為 scope（`detect`、`deploy`、`annotate`…）。
- 每個 PR 應專注於單一關注點；大型變更請拆分為可獨立審查的提交。
- 請在提交訊息中說明**為什麼（why）**，而不僅是改動了什麼。
- 請使用您自己的 GitHub 帳號作為提交作者，切勿偽造他人身分；在共用機器上請留意檢查 `git config user.email`。

## Pull Request

- 目標分支：`dev`（日常整合）。`main` 為發布分支，僅接受來自 `dev` 且經審查通過的合併，或緊急熱修復（hotfix）。
- 請明確寫明：**改了什麼 / 為什麼 / 如何驗證**。請附上實際指令與輸出結果，而不僅只寫「測試通過」。
- 變更行為時請同步更新測試；若改動影響能力邊界，亦請一併更新 `docs/project-progress.md`（專案狀態的單一事實來源）。
- 所有必要 CI 檢查必須全數通過（綠燈）：Frontend、Backend、Docs、Repo hygiene、Secret scan。
- 本專案**不需要簽署 CLA / DCO**。

## UI 語言與文案

- UI 目前**僅提供 `zh-CN`**：`frontend/src/i18n/index.ts` 中的 `lng` 與 `fallbackLng` 皆為 `zh-CN`，且語言資源僅存在於 `i18n/locales/zh-CN/*.json`。
- 請務必將新增或修改的 UI 字串寫入對應命名空間的 JSON 檔案中——**切勿將文字硬編碼**於元件內；在尚未新增對應語系資源前，請勿將 UI 字串改為英文。
- 面向外部貢獻者的完整入門指南（環境建置、自我檢查指令、PR 工作流程）請參閱 [docs/getting-started.md](docs/getting-started.md)。

## 文件約定

- 文件索引請見 [docs/README.md](docs/README.md)。
- 核心文件預設以英文置於規範路徑，並在 `docs/i18n/{zh-CN,zh-TW,ja,fr,es}/` 下提供譯本；更新核心文件時，請注意保持各語言間的狀態口徑一致。
- 所表述的能力必須與 `docs/project-progress.md` 中「已實現 / 部分實現 / 未閉環」的定義一致：Adapter、設定預覽、模擬成功或單次 POC，皆不得描述為生產就緒的閉環。
- 儲存庫內的相對連結由 `python3 scripts/check_md_links.py` 進行驗證（CI 的 Docs job）。
- 切勿將真實憑證、真實公網 IP、個人網域、真實儲存貯體（bucket）名稱或成員真實姓名寫入儲存庫；範例請一律使用佔位符。

## 安全

發現安全漏洞請勿建立公開 issue——請使用 [SECURITY.md](SECURITY.md) 中的私密管道。

## 聯繫維護者

- **專案 Linear 工作區**：[https://linear.app/wave-cloud](https://linear.app/wave-cloud)——團隊的專案看板與內部溝通管道，**僅限工作區成員存取**。
- 非成員請使用 GitHub：功能需求與錯誤回報請使用對應的 issue 表單；安全問題請走 [SECURITY.md](SECURITY.md) 的私密管道。
