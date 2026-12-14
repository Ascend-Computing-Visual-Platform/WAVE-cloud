# 開発者向け入門ガイド（外部コントリビューター向け）

[English](../../../getting-started.md) · [简体中文](../../zh-CN/docs/getting-started.md) · [繁體中文](../../zh-TW/docs/getting-started.md) · **日本語** · [Français](../../fr/docs/getting-started.md) · [Español](../../es/docs/getting-started.md)

本ガイドは**初めてこのリポジトリを訪れる外部コントリビューター**を対象に、プロジェクトの起動方法、変更方法、提出前にパスすべきチェック項目、およびよくある落とし穴をまとめたものです。
30 分以内に環境を立ち上げ、レビュー可能な PR を提出できる状態にすることを目標としています。

> 詳細な環境変数や Training Agent のデバッグ方法については [development-and-ci.md](development-and-ci.md) と [configuration.md](../../../configuration.md) を、
> 現在のプロジェクトステータス（何が動作し、何が一部実装にとどまるか）については [project-progress.md](project-progress.md) を参照してください。

## リポジトリ構成

| ディレクトリ | 内容 |
|---|---|
| `frontend/` | React + Vite + TypeScript コンソール（状態管理は Zustand、UI 文言は i18n 経由） |
| `backend/` | FastAPI サービス：認証、ワークスペース/プロジェクト、データセット、学習・デプロイ API、Agent（`backend/app/vela/`） |
| `tools/` | 学習/推論/デプロイ用補助スクリプト。**注意**：一部のスクリプトはリモート学習環境へ単体でアップロードされるため、自己完結性を保つ必要があります（同ディレクトリの兄弟モジュールを import しないでください） |
| `deploy/` · `k8s/` | Huawei Cloud / CCE 用デプロイマニフェストおよびサンプル |
| `packaging/wave-client/` | ローカルクライアントパッケージング（Docker + 起動/停止スクリプト） |
| `docs/` | ドキュメント。公開ドキュメントと内部資料の階層分けについては [docs/README.md](README.md) を参照 |
| `scripts/` | CI に合わせたローカルチェックスクリプトおよびツール群 |

## 前提条件

| 依存ツール | バージョン | 備考 |
|---|---|---|
| Python | 3.12（3.11–3.13 互換） | `.python-version` と `pyproject.toml` を参照 |
| Node.js | 22 | `.nvmrc` を参照（`frontend/package.json` の `engines.node` と一致） |
| uv | 最新 | CI が依存関係のインストールに使用（`pip install uv`） |
| Docker | 任意 | ワンコマンドでのフルスタック開発用。フロントエンドとバックエンドを個別に起動することも可能 |
| git + SSH key | — | 本リポジトリへの push に必要。[CONTRIBUTING.md](../CONTRIBUTING.md) を参照 |

## 起動方法

### A. Docker ワンコマンド開発（最も簡単）

```bash
cp .env.example .env      # 少なくとも JWT_SECRET を置き換える
docker compose up --build
```

| サービス | URL |
|---|---|
| フロントエンド | http://127.0.0.1:5173 |
| API | http://127.0.0.1:5000 |

Windows 環境では `./scripts/docker-dev.ps1 --build` を使用し、停止は `docker compose down` で行います。

### B. 個別プロセス起動（コード変更の反復が高速）

```bash
# バックエンド（依存関係はリポジトリルートからインストール）
pip install -r requirements-dev.txt
cd backend && pytest tests/ -v          # まず環境が動作することを確認

# フロントエンド
cd frontend
npm ci
npm run dev
```

## まずローカルフックをインストールする

`pre-commit` と `black` は `requirements-dev.txt` に含まれて**いない**ため、別途インストールする必要があります（[development-and-ci.md](development-and-ci.md) と一致）：

```bash
pip install pre-commit
pre-commit install                      # コミット時
pre-commit install --hook-type pre-push # push 時（ci-integration を実行）
pre-commit run --all-files              # 全体を手動で 1 回実行
```

## 提出前に必須のセルフチェック

以下のコマンドが CI で使用される厳密な基準です。CI での手戻りを防ぐため、**push する前にローカルで実行してください**：

```bash
# CI と一致するローカル全体チェック（pre-commit + 結合テスト）
bash scripts/ci-local.sh                # Windows: .\scripts\ci-local.ps1

# または変更した側のみを実行
cd backend && flake8 . --config .flake8 && pytest tests/ -n auto --dist worksteal -q
pre-commit run black --all-files        # または uvx black==24.10.0 --check backend/（CI は 24.10.0 を使用）
cd frontend && npm run lint:ci && npm run test:ci && npm run build
python3 scripts/check_md_links.py       # ドキュメント内の相対リンクチェック
```

よくある落とし穴：

- **`black` と `flake8` の行幅の違い**：`flake8` は 120 桁に設定されている一方、CI では `black==24.10.0 --check`（デフォルト 88 桁）も実行します。両方を通す必要があり、長い行をどう改行するかは `black` が決定します——片方だけ通っても CI が通るとは限りません。`black` は `pre-commit` または個別インストールで用意する必要があり、`requirements-dev.txt` には含まれません。
- **`npm run test:coverage` は CI パスに含まれない**：vitest v8 provider における上流の競合状態により断続的に失敗する場合があるため（Issue #193 を参照）、CI は `test:ci` を実行します。
- **バックエンドのテストは低速**（4 コアで約 20 分）：依存関係やフレームワークのバージョンを変更する際は、まずキーワード指定のサブセットを実行して素早く確認し、最終ゲートとして全スイートを実行してください。`-n auto --dist worksteal` が CI のシャーディング設定と一致します。
- `pre-commit` をインストールするとコミット/push 時に自動実行されます。`scripts/ci-local.sh` はその手動実行版です。

## PR ワークフロー

1. **すべての PR は `dev` をターゲットにする必要があります**。`main` は本番ブランチであり、直接 PR や `main` への強制 push は受け付けません。
2. Conventional Commits（`fix(detect):`、`ci(deploy):`、`docs:` …）を使用し、scope にはモジュール名を指定してください。
3. CI ゲート：Frontend、Backend、Docs（相対リンク）、Secret scan（当該ブランチで追加されたコミットのみ）、Repo hygiene（ファイル衛生チェックフック）、Dependency audit（参考情報・非ブロッキング）。
4. **少なくとも 1 名のレビューが必須です。** チェックがすべてグリーンでも承認にはなりません。レビューがリクエストされたにもかかわらず実行されなかった場合（ボットのクォータ制限による失敗など）は、レビュー完了を待ってからマージしてください。
5. 初回コントリビュートでは、大きな変更が却下されるのを防ぐため、まず Issue を立てて意図を共有することをおすすめします。

## UI 言語のサポート範囲

**現在 `zh-CN` のみがサポートされています** —— これは推測ではなく設定上の事実です：

- `frontend/src/i18n/index.ts` では `lng` と `fallbackLng` がどちらも `zh-CN` に設定されており、`resources` にも `zh-CN` のみが登録されています。
- 文言リソースは `frontend/src/i18n/locales/zh-CN/*.json`（10 個の名前空間：`common` / `nav` / `workspace` / `workflows` / `agent` / `projects` / `auth` / `deploy` / `models` / `trainStudio`）に格納されています。

コントリビューターへの要件：

- 新規追加または更新する UI 文言は**必ず対応する名前空間の JSON に配置し**、コンポーネント内に文字列をハードコードしないでください。
- 対応するロケールリソースを追加する前に、UI 文言を英語や他の言語へ書き換えないでください。
- 新しい UI 言語を追加したい場合は、`i18n/locales/<lng>/` ディレクトリを追加し、`index.ts` に登録して言語切り替え UI を追加します。まず Issue を立ててスコープをすり合わせてください。

## オプション依存関係とライセンス

- デフォルトのインストール（`requirements.txt`）は **Apache-2.0** の下でクリーンです。
- **YOLO の学習・推論は `ultralytics` に依存しており、これは AGPL-3.0 で配布されているため、デフォルトインストールから除外されています**。必要な場合は `pip install -r requirements-yolo.txt` で明示的にインストールしてください。これをインストールして使用することは、（`ultralytics` 本体およびネットワークサービスとして配布・提供するあらゆる結合著作物について）AGPL-3.0 に同意することを意味します。依存関係が未導入の場合、コードは捕捉されない `ImportError` を出すのではなく、対処可能なエラーメッセージを返します。
- サードパーティ依存関係のライセンスと帰属表示要件は [THIRD-PARTY-NOTICES.md](../../../../THIRD-PARTY-NOTICES.md) に記載されています。

## セキュリティと連絡チャネル

- **脆弱性：公開 Issue は立てないでください** — [SECURITY.md](../SECURITY.md) の非公開チャネルをご利用ください。
- 一般的な質問や提案：リポジトリの Issue テンプレートをご利用ください。投稿前に類似の既存 Issue がないか検索してください。
- Agent のツール許可リスト（allowlist）、プロポーザル承認、および MCP 境界に関する変更はセキュリティ上の重要領域です。PR の説明に必ず動機を記載してください。
