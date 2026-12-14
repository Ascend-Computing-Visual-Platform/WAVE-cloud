# コントリビュートガイド

[English](../../../CONTRIBUTING.md) · [简体中文](../zh-CN/CONTRIBUTING.md) · [繁體中文](../zh-TW/CONTRIBUTING.md) · **日本語** · [Français](../fr/CONTRIBUTING.md) · [Español](../es/CONTRIBUTING.md)

リポジトリのコアドキュメントはデフォルトで英語で提供されており、`docs/i18n/` 配下に 6 言語の翻訳があります。Issue、Pull Request、ドキュメント改善は英語または中国語での提出を歓迎します。

## 始める前に

- フルスタック結合開発用の **Docker**、またはローカルの **Python 3.12**（`.python-version`）+ **Node.js 22**（`.nvmrc`）が必要です。
- フロントエンドは **npm のみを使用します**（`frontend/package.json` の `packageManager` で npm に固定されています）。pnpm / Bun などのロックファイルは受け付けず、`.gitignore` によってブロックされます。
- バックエンドの依存関係はリポジトリルート直下の `requirements.txt` / `requirements-dev.txt` で管理されています。ルート直下の `pyproject.toml` には pytest と coverage の設定のみが記述されています。

## ローカル開発

```bash
# フルスタックローカル開発（フロントエンド http://127.0.0.1:5173、API http://127.0.0.1:5000）
cp .env.example .env
docker compose up --build

# バックエンド：ローカル直接実行
pip install -r requirements-dev.txt
cd backend && pytest tests/ -v

# フロントエンド：ローカル直接実行
cd frontend
npm ci
npm run dev
```

Windows 環境では `./scripts/docker-dev.ps1 --build` や `./scripts/ci-local.ps1` などの同等スクリプトを使用してください。

## 提出前チェック

```bash
# CI と一致するローカル全体チェック（pre-commit + 結合テスト）
bash scripts/ci-local.sh        # Windows: .\scripts\ci-local.ps1

# 片側のみのチェック
cd backend && flake8 . --config .flake8 && pytest tests/ -n auto --dist worksteal -q
cd frontend && npm run lint:ci && npm run test:ci && npm run build
```

`npm run lint:ci` は eslint の前に `tsc -b`（型チェック）を実行します。`npm run test:ci` が CI で実際に実行されるテストコマンドです。`npm run test:coverage` は vitest v8 provider における上流の競合状態の影響を受ける場合があるため（[#193](https://github.com/Ascend-Computing-Visual-Platform/WAVE-cloud/issues/193) を参照）、CI では実行されません。

## コミット規約

- **Conventional Commits**：`feat:`、`fix(scope):`、`ci(scope):`、`docs:`、`chore:`、`refactor:` を使用します。scope にはモジュール名（`detect`、`deploy`、`annotate` など）を指定してください。
- 1 つの PR は 1 つの関心事に絞り、大きな変更は個別にレビュー可能なコミットへ分割してください。
- コミットメッセージには、何を変更したかだけでなく**なぜ変更したか**を説明してください。
- コミットの author には必ずご自身の GitHub アカウントを使用し、他者のアイデンティティを偽装しないでください。共有マシンでは `git config user.email` を確認してください。

## Pull Request

- ターゲットブランチ：`dev`（日常的な統合ブランチ）。`main` はリリースブランチであり、`dev` からのレビュー済みマージまたは緊急ホットフィックスのみを受け付けます。
- **変更内容 / 理由 / 検証方法**を明確に記載してください。単に「テストが通った」と書くのではなく、実際の実行コマンドと出力を添付してください。
- 動作を変更する場合はテストもあわせて更新してください。機能境界に影響する変更では、`docs/project-progress.md`（プロジェクト状態の唯一の事実情報源）も同時に更新してください。
- 必須 CI チェック（Frontend、Backend、Docs、Repo hygiene、Secret scan）がすべてグリーンである必要があります。
- 本プロジェクトでは **CLA / DCO への署名は不要**です。

## UI 言語と文言

- 現在 UI は **`zh-CN` のみを提供しています**：`frontend/src/i18n/index.ts` の `lng` と `fallbackLng` はいずれも `zh-CN` であり、リソースは `i18n/locales/zh-CN/*.json` 配下にのみ存在します。
- 新規追加または変更する UI 文言は必ず対応する名前空間の JSON ファイルに記述し、コンポーネント内に**ハードコードしないでください**。ロケールリソースを追加する前に UI 文言を英語などへ切り替えないでください。
- 外部コントリビューター向けの完全なオンボーディングガイド（環境構築、セルフチェックコマンド、PR ワークフロー）は [docs/getting-started.md](docs/getting-started.md) を参照してください。

## ドキュメント規約

- ドキュメント索引は [docs/README.md](docs/README.md) を参照してください。
- コアドキュメントはデフォルトで正規パスに英語で配置し、`docs/i18n/{zh-CN,zh-TW,ja,fr,es}/` 配下に翻訳を配置しています。コアドキュメントを更新する際は、各言語間でステータス記述の整合性を保ってください。
- 記載する機能範囲は `docs/project-progress.md` の「実装済み / 一部実装 / 未完了（未クローズ）」の定義と一致させる必要があります。アダプター、設定プレビュー、モック成功、または単発の POC を本番稼働可能な閉ループとして記述してはなりません。
- リポジトリ内の相対リンクは `python3 scripts/check_md_links.py`（CI の Docs ジョブ）で検証されます。
- 実際の認証情報、実際のパブリック IP、個人ドメイン、実際のバケット名、メンバーの本名をコミットしないでください。例示では常にプレースホルダーを使用してください。

## セキュリティ

セキュリティ脆弱性について公開 Issue を立てないでください。[SECURITY.md](SECURITY.md) に記載された非公開チャネルをご利用ください。

## メンテナーへの連絡方法

- **プロジェクト Linear ワークスペース**：[https://linear.app/wave-cloud](https://linear.app/wave-cloud) — チームのプロジェクトボードおよび内部連絡チャネルであり、**ワークスペースメンバーのみアクセス可能**です。
- メンバー以外の方は GitHub をご利用ください。機能要望やバグ報告には適切な Issue フォームを、セキュリティ問題には [SECURITY.md](SECURITY.md) の非公開チャネルを使用してください。
