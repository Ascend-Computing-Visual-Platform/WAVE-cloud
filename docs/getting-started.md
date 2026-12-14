# Developer Getting Started (External Contributors)

**English** · [简体中文](i18n/zh-CN/docs/getting-started.md) · [繁體中文](i18n/zh-TW/docs/getting-started.md) · [日本語](i18n/ja/docs/getting-started.md) · [Français](i18n/fr/docs/getting-started.md) · [Español](i18n/es/docs/getting-started.md)

This guide is for **external contributors visiting the repository for the first time**: how to get the project running, how to make changes, what checks must pass before submitting, and common pitfalls.
The goal is to get you up and running with a reviewable PR within 30 minutes.

> For detailed environment variables and Training Agent debugging, see [development-and-ci.md](development-and-ci.md) and [configuration.md](configuration.md);
> for current project status (what works vs. what is partial), see [project-progress.md](project-progress.md).

## Repository layout

| Directory | Contents |
|---|---|
| `frontend/` | React + Vite + TypeScript console (Zustand state management, UI copy via i18n) |
| `backend/` | FastAPI service: auth, workspaces/projects, datasets, training & deploy APIs, Agent (`backend/app/vela/`) |
| `tools/` | Training/inference/deployment helper scripts. **Note**: some scripts are uploaded standalone to remote training environments and must remain self-contained (do not import sibling modules in the same directory) |
| `deploy/` · `k8s/` | Huawei Cloud / CCE deployment manifests and examples |
| `packaging/wave-client/` | Local client packaging (Docker + start/stop scripts) |
| `docs/` | Documentation. See [docs/README.md](README.md) for the public vs. internal layering |
| `scripts/` | Local check scripts and tooling aligned with CI |

## Prerequisites

| Dependency | Version | Notes |
|---|---|---|
| Python | 3.12 (compatible with 3.11–3.13) | See `.python-version` and `pyproject.toml` |
| Node.js | 22 | See `.nvmrc`, matching `engines.node` in `frontend/package.json` |
| uv | latest | Used by CI to install dependencies (`pip install uv`) |
| Docker | optional | For one-command full-stack dev; you can also start frontend/backend separately |
| git + SSH key | — | Required to push to this repository; see [CONTRIBUTING.md](../CONTRIBUTING.md) |

## Running the project

### A. One-command Docker dev (easiest)

```bash
cp .env.example .env      # Replace at least JWT_SECRET
docker compose up --build
```

| Service | URL |
|---|---|
| Frontend | http://127.0.0.1:5173 |
| API | http://127.0.0.1:5000 |

On Windows, use `./scripts/docker-dev.ps1 --build`; stop with `docker compose down`.

### B. Separate processes (faster when iterating on code)

```bash
# Backend (dependencies installed from repo root)
pip install -r requirements-dev.txt
cd backend && pytest tests/ -v          # Confirm environment works first

# Frontend
cd frontend
npm ci
npm run dev
```

## Install local hooks first

`pre-commit` and `black` are **not** in `requirements-dev.txt` and must be installed separately (consistent with [development-and-ci.md](development-and-ci.md)):

```bash
pip install pre-commit
pre-commit install                      # On commit
pre-commit install --hook-type pre-push # On push (runs ci-integration)
pre-commit run --all-files              # Run everything manually once
```

## Required pre-submission self-checks

These commands are the exact baseline used by CI. **Run them locally before pushing** to avoid a full CI round-trip failure:

```bash
# Full local check aligned with CI (pre-commit + integration tests)
bash scripts/ci-local.sh                # Windows: .\scripts\ci-local.ps1

# Or run only the side you changed
cd backend && flake8 . --config .flake8 && pytest tests/ -n auto --dist worksteal -q
pre-commit run black --all-files        # Or: uvx black==24.10.0 --check backend/ (CI uses 24.10.0)
cd frontend && npm run lint:ci && npm run test:ci && npm run build
python3 scripts/check_md_links.py       # Repo-relative documentation links
```

Common gotchas:

- **Different line widths between `black` and `flake8`**: `flake8` is configured for 120 columns, while CI also runs `black==24.10.0 --check` (88 columns by default). Both must pass, and `black` decides how long lines wrap — passing only one does not guarantee CI passes. `black` is provided via `pre-commit` or separate install, not `requirements-dev.txt`.
- **`npm run test:coverage` is not on the CI path**: it can intermittently fail due to an upstream race condition in the vitest v8 provider (see issue #193); CI runs `test:ci`.
- **Backend tests are slow** (~20 minutes on 4 cores): when changing dependencies or framework versions, run a targeted keyword subset first for fast signal, then run the full suite as the final gate; `-n auto --dist worksteal` matches CI sharding.
- Once installed, `pre-commit` runs automatically on commit/push; `scripts/ci-local.sh` is the manual equivalent.

## PR workflow

1. **All PRs must target `dev`**. `main` is the production branch; direct PRs and force-pushes to `main` are not accepted.
2. Use Conventional Commits (`fix(detect):`, `ci(deploy):`, `docs:`, ...), using the module name as scope.
3. CI gates: Frontend, Backend, Docs (relative links), Secret scan (commits added by the branch only), Repo hygiene (file-hygiene hooks), Dependency audit (advisory, non-blocking).
4. **At least one review is required.** Green checks alone do not equal approval; if a review was requested and did not run (for example due to bot quota failure), wait for review completion before merging.
5. For your first contribution, consider opening an issue first to describe your intent and avoid large changes getting rejected.

## UI language support scope

**Currently only `zh-CN` is supported** — this is a configuration fact, not an assumption:

- In `frontend/src/i18n/index.ts`, both `lng` and `fallbackLng` are `zh-CN`, and `resources` registers only `zh-CN`;
- String resources live in `frontend/src/i18n/locales/zh-CN/*.json` (10 namespaces: `common` / `nav` / `workspace` / `workflows` / `agent` / `projects` / `auth` / `deploy` / `models` / `trainStudio`).

Requirements for contributors:

- **Always place new or updated UI strings in the corresponding namespace JSON** — never hardcode strings in components;
- Do not change UI strings to English or another language before adding corresponding locale resources;
- To add a new UI language: add an `i18n/locales/<lng>/` directory, register it in `index.ts`, and add a language switcher entry — open an issue first to align on scope.

## Optional dependencies & licensing

- The default install (`requirements.txt`) is clean under **Apache-2.0**.
- **YOLO training/inference depends on `ultralytics`, which is distributed under AGPL-3.0** and is therefore **excluded from the default install**. Install it explicitly when needed via `pip install -r requirements-yolo.txt`; installing and using it means accepting AGPL-3.0 (for `ultralytics` itself and any combined work you distribute or provide as a network service). When the dependency is absent, the code provides an actionable error prompt rather than an unhandled `ImportError`.
- Third-party dependency licenses and attribution requirements are in [THIRD-PARTY-NOTICES.md](../THIRD-PARTY-NOTICES.md).

## Security & communication channels

- **Vulnerabilities: do not open a public issue** — use the private channels in [SECURITY.md](../SECURITY.md).
- General questions and suggestions: use the repository's issue templates; please search for existing similar issues first.
- Changes to the Agent tool allowlist, proposal approvals, and MCP boundaries are security-sensitive — explain the motivation in your PR description.
