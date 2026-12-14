# Contributing

**English** · [简体中文](docs/i18n/zh-CN/CONTRIBUTING.md) · [繁體中文](docs/i18n/zh-TW/CONTRIBUTING.md) · [日本語](docs/i18n/ja/CONTRIBUTING.md) · [Français](docs/i18n/fr/CONTRIBUTING.md) · [Español](docs/i18n/es/CONTRIBUTING.md)

Core repository documentation defaults to English with translations in 6 languages under `docs/i18n/`. Issues, pull requests, and documentation improvements in English or Chinese are welcome.

## Before you start

- You need **Docker** (for full-stack integration) or local **Python 3.12** (`.python-version`) + **Node.js 22** (`.nvmrc`).
- The frontend **uses npm only** (`packageManager` in `frontend/package.json` is pinned to npm). Lockfiles from pnpm/Bun are not accepted and are blocked by `.gitignore`.
- Backend dependencies are defined in the repository root's `requirements.txt` / `requirements-dev.txt`; the root `pyproject.toml` holds pytest and coverage configuration only.

## Local development

```bash
# Full-stack local dev (frontend http://127.0.0.1:5173, API http://127.0.0.1:5000)
cp .env.example .env
docker compose up --build

# Backend: direct local run
pip install -r requirements-dev.txt
cd backend && pytest tests/ -v

# Frontend: direct local run
cd frontend
npm ci
npm run dev
```

On Windows, use equivalent scripts such as `./scripts/docker-dev.ps1 --build` and `./scripts/ci-local.ps1`.

## Pre-submission checks

```bash
# Full local check aligned with CI (pre-commit + integration tests)
bash scripts/ci-local.sh        # Windows: .\scripts\ci-local.ps1

# Single-side checks
cd backend && flake8 . --config .flake8 && pytest tests/ -n auto --dist worksteal -q
cd frontend && npm run lint:ci && npm run test:ci && npm run build
```

`npm run lint:ci` runs `tsc -b` (type checking) before eslint; `npm run test:ci` is the actual test command run in CI. `npm run test:coverage` is occasionally affected by an upstream race condition in the vitest v8 provider (see [#193](https://github.com/Ascend-Computing-Visual-Platform/WAVE-cloud/issues/193)) and is not run in CI.

## Commit conventions

- **Conventional Commits**: `feat:`, `fix(scope):`, `ci(scope):`, `docs:`, `chore:`, `refactor:`. Use the module name as scope (`detect`, `deploy`, `annotate`, ...).
- Keep each PR focused on one concern; split large changes into independently reviewable commits.
- Explain **why** in commit messages, not just what changed.
- Use your own GitHub account as the commit author and do not spoof someone else's identity; check `git config user.email` on shared machines.

## Pull requests

- Target branch: `dev` (daily integration). `main` is the release branch and only accepts reviewed merges from `dev` or urgent hotfixes.
- Clearly state: **What changed / Why / How it was verified**. Include actual commands and outputs rather than just "tests passed".
- Update tests alongside behavior changes; for changes affecting capability boundaries, also update `docs/project-progress.md` (the single source of truth for project status).
- All required CI checks must be green: Frontend, Backend, Docs, Repo hygiene, Secret scan.
- **No CLA / DCO signature is required** for this project.

## UI language and copy

- The UI currently **provides `zh-CN` only**: both `lng` and `fallbackLng` in `frontend/src/i18n/index.ts` are `zh-CN`, and resources exist only under `i18n/locales/zh-CN/*.json`.
- Always put new or modified UI strings into the corresponding namespace JSON files — **never hardcode text** in components; do not switch UI strings to English before adding locale resources.
- For the full onboarding guide for external contributors (environment setup, self-check commands, PR workflow), see [docs/getting-started.md](docs/getting-started.md).

## Documentation conventions

- See the documentation index at [docs/README.md](docs/README.md).
- Core documentation defaults to English at canonical paths, with translations under `docs/i18n/{zh-CN,zh-TW,ja,fr,es}/`. Keep status statements aligned across languages when updating core docs.
- Stated capabilities must align with the `implemented` / `partial` / `not closed` definitions in `docs/project-progress.md`: adapters, configuration previews, mocked success, or single POCs must not be described as production-ready closed loops.
- Repository-relative links are validated by `python3 scripts/check_md_links.py` (the CI Docs job).
- Never commit real credentials, real public IPs, personal domains, real bucket names, or members' real names; always use placeholders in examples.

## Security

Do not open a public issue for security vulnerabilities — use the private channels in [SECURITY.md](SECURITY.md).

## Contacting maintainers

- **Project Linear workspace**: [https://linear.app/wave-cloud](https://linear.app/wave-cloud) — the team's project board and internal communication channel, **accessible to workspace members only**.
- Non-members should use GitHub: use the appropriate issue forms for features and bugs, and the private channels in [SECURITY.md](SECURITY.md) for security issues.
