# 開発と CI

[English](../../../development-and-ci.md) · [简体中文](../../zh-CN/docs/development-and-ci.md) · [繁體中文](../../zh-TW/docs/development-and-ci.md) · **日本語** · [Français](../../fr/docs/development-and-ci.md) · [Español](../../es/docs/development-and-ci.md)

本ドキュメントでは、ローカル / Docker での起動手順、テストコマンド、および `.github/workflows/ci.yml` の**現在の実際の挙動**を説明します。環境変数は [configuration.md](../../../configuration.md)、本番運用ゲートは [production-readiness.md](../../../production-readiness.md) を参照してください。

## 実行環境

| コンポーネント | 規約 |
|---|---|
| Python | `.python-version`（3.12）；`pyproject.toml` は `>=3.11,<3.14` を要求 |
| Node.js | `.nvmrc` / GitHub Actions では 22.x を使用 |
| Python 依存関係 | `requirements.txt`、`requirements-dev.txt` |
| フロントエンド依存関係 | `frontend/package.json`、`frontend/package-lock.json` |

## Docker 開発

```bash
cp .env.example .env
# .env を編集；少なくとも JWT_SECRET を置き換える

docker compose up --build
# バックグラウンド：docker compose up --build -d
# 停止：         docker compose down
```

| サービス | URL |
|---|---|
| フロントエンド | `http://127.0.0.1:5173` |
| バックエンドヘルスチェック | `http://127.0.0.1:5000/health` |

リモートアクセスとファイアウォール設定については [deploy-network.md](../../../deploy-network.md) を参照してください。

## ローカル開発

### バックエンド

```bash
python -m venv backend/.venv
# Windows: backend\.venv\Scripts\activate
source backend/.venv/bin/activate
pip install -r requirements.txt
cd backend
python -m alembic upgrade head
uvicorn app.main:asgi_app --reload --host 0.0.0.0 --port 5000
```

Socket.IO を含めるには必ず `app.main:asgi_app` を使用してください。`app.main:app` は REST のみを提供します。

### フロントエンド

```bash
cd frontend
npm ci
npm run dev
```

Vite はリポジトリルートから `.env*` を読み込み、開発プロキシはデフォルトで `http://127.0.0.1:5000` に向けられます。

## Training Agent のデバッグ

リポジトリには現在 2 つのモードが保持されています：

| モード | 用途 | 実ランナーを実行するか |
|---|---|---|
| `backend/scripts/agent_ingest_demo.py` | claim、ログ、メトリクス、および finish プロトコルのみを検証 | いいえ、デモメトリクスを送信 |
| `backend/app/tasks/training_agent_worker.py` | バックエンドの lifespan 内で任意起動するローカルワーカー | はい、`tools/wave_train.py` を起動 |

実際のワーカーを実行するには、次の両方を設定する必要があります：

```dotenv
JOB_AGENT_SECRET=replace-me
WAVE_TRAINING_AGENT_ENABLED=true
```

これは制御されたシングルプロセス開発環境に適しています。本番の Gunicorn が複数の Web ワーカーを起動する場合、すべてのワーカープロセスが lifespan を実行します——独立したキューや分散ロックを導入する前に、この方式で複数の Training Agent をデプロイしないでください。

プロトコルデモ：

```bash
python backend/scripts/agent_ingest_demo.py --steps 5
python backend/scripts/agent_ingest_demo.py --steps 5 --fail-at 3
```

## テストとチェック

### フロントエンド

```bash
cd frontend
npm ci --ignore-scripts
npm run lint:ci
npm run test:ci
npm run build
```

### バックエンド

```bash
pip install -r requirements-dev.txt
flake8 backend/ --config backend/.flake8
cd backend
pytest tests/ -n auto --dist worksteal -q --tb=short
```

ローカル実行には `requirements-dev.txt` で提供される `pytest-xdist` が必要です。

### ローカル結合スクリプト

| スクリプト | 用途 |
|---|---|
| `scripts/ci-local.ps1` | Windows でのローカル全体チェック |
| `scripts/ci-local.sh` | Unix でのローカル全体チェック |
| `scripts/ci-integration.sh` | フロントエンドの test/build + バックエンド pytest を実行する結合チェック |

これらのスクリプトはコミット前セルフチェック用であり、**現在の GitHub Actions ジョブの 1 行単位のミラーではありません**。正確な CI コマンドの正は `.github/workflows/ci.yml` です。

## GitHub Actions の実際の挙動

トリガー：`dev` および `main` への `pull_request` または `push`。同じ ref での新しい実行は、進行中の古い実行をキャンセルします。

現在、すべてのジョブが**パスフィルタリングなしで無条件に**実行されます：

| ジョブ | 毎回実行されるか | 実際のステップ |
|---|---|---|
| `frontend` | はい | Node 22 → `npm ci --ignore-scripts` → `lint:ci` → `test:ci` → `build` |
| `backend` | はい | Python バージョンファイル → `uv`/dev 依存関係インストール → Flake8 → `black==24.10.0 --check` → `pytest -n auto --dist worksteal` |
| `docs` | はい | `python3 scripts/check_md_links.py` |
| `secrets` | はい | ブランチで追加されたコミットに対する `gitleaks` スキャン |
| `hygiene` | はい | ファイル衛生用 `pre-commit` フック |
| `dependencies` | はい（参考情報） | `npm audit --omit=dev` + `pip-audit -r requirements.txt` |

したがって、`docs/**` のみを変更した場合でも frontend および backend ジョブが実行されます。本リポジトリには旧版ドキュメントに記載されていた `changes` や `backend-test` ジョブは**もはや存在せず**、docs のみの自動スキップも行われません。

## pre-commit

`.pre-commit-config.yaml` はローカルフック設定です（CI は `hygiene` ジョブでそのうちのファイル衛生フックのみを実行します）：

```bash
pip install pre-commit
pre-commit install
pre-commit install --hook-type pre-push
pre-commit run --all-files
```

主なフックには、ファイル衛生チェック、Black、Flake8、フロントエンド ESLint、フロントエンドテスト、および `pre-push` 段階の `ci-integration` が含まれます。CI を変更する際は、自動的に一致すると想定するのではなく、ローカルフックも更新すべきかを明示的に判断してください。

## 本番イメージ

```bash
docker build -f deploy/Dockerfile -t wave-cloud:latest .
docker compose -f deploy/docker-compose.prod.yml up -d
```

現在の本番イメージは Gunicorn + 4 つの Uvicorn ワーカーを実行します。デプロイ前に以下を必ず実施してください：

- `WAVE_PRODUCTION=true` を設定する。
- デフォルト以外の JWT シークレット、ワイルドカード以外の CORS、および SQLite 以外のデータベースを使用する。
- 実際の Nginx ドメインと TLS 証明書を設定する。
- プロセス内レート制限および各 Web ワーカーごとにバックグラウンドタスクが起動する問題に対処する。

完全なチェックリストは [production-readiness.md](../../../production-readiness.md) を参照してください。

## Copilot 対象テスト

```bash
python -m pytest backend/tests/test_copilot_api.py backend/tests/test_copilot_intent.py backend/tests/test_copilot_llm.py backend/tests/test_copilot_tools.py -v
```

機能と設定については [backend.md](../../../backend.md)（`/api/copilot`）を参照してください。
